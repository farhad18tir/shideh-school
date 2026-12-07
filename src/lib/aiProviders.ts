import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { aiProviderConfigs } from '../db/schema.ts';

export interface SafeAiProviderStatus {
  id: number;
  providerKey: string;
  displayName: string;
  tier: 'free' | 'paid';
  modelName: string;
  baseUrl: string;
  isActive: boolean;
  isDefault: boolean;
  notes: string;
  configured: boolean;
  envHint: string;
}

export interface DesignedQuestionItem {
  questionText: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface AnonymizedStudentMetrics {
  gradeNumber: number;
  attendancePresent: number;
  attendanceLate: number;
  attendanceAbsent: number;
  attendanceRate: number;
  homeworkSubmitted: number;
  homeworkTotal: number;
  homeworkRate: number;
  quizAttemptsCount: number;
  quizAveragePercent: number;
  starsCount: number;
  recentIndicators: string[];
  teacherFocusNote?: string;
}

const PROVIDER_ENV_HINTS: Record<string, string> = {
  gemini_free: 'GEMINI_API_KEY',
  openrouter_free: 'OPENROUTER_API_KEY',
  local_offline: 'بدون نیاز به کلید (داخلی)',
  gemini_paid: 'GEMINI_PAID_API_KEY / GEMINI_API_KEY',
  openai_paid: 'OPENAI_API_KEY',
  custom_paid: 'CUSTOM_AI_BASE_URL + CUSTOM_AI_API_KEY',
};

function resolveProviderSecret(providerKey: string): string | undefined {
  switch (providerKey) {
    case 'gemini_free':
      return process.env.GEMINI_API_KEY?.trim() || undefined;
    case 'gemini_paid':
      return (
        process.env.GEMINI_PAID_API_KEY?.trim() ||
        process.env.GEMINI_API_KEY?.trim() ||
        undefined
      );
    case 'openrouter_free':
      return process.env.OPENROUTER_API_KEY?.trim() || undefined;
    case 'openai_paid':
      return process.env.OPENAI_API_KEY?.trim() || undefined;
    case 'custom_paid':
      return process.env.CUSTOM_AI_API_KEY?.trim() || undefined;
    case 'local_offline':
      return 'offline-ready';
    default:
      return undefined;
  }
}

function isPlaceholderSecret(val: string | undefined): boolean {
  if (!val) return true;
  return val === 'MY_GEMINI_API_KEY' || val.startsWith('MY_');
}

export function isProviderConfigured(providerKey: string, dbBaseUrl?: string): boolean {
  if (providerKey === 'local_offline') return true;
  const secret = resolveProviderSecret(providerKey);
  if (isPlaceholderSecret(secret)) return false;
  if (providerKey === 'custom_paid') {
    const url = (process.env.CUSTOM_AI_BASE_URL?.trim() || dbBaseUrl || '').trim();
    return Boolean(url && validateExternalHttpsUrl(url).valid);
  }
  return true;
}

export function validateExternalHttpsUrl(rawUrl: string): { valid: boolean; reason?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { valid: true };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'نشانی اینترنتی واردشده معتبر نیست.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'برای امنیت ارتباط، آدرس درگاه خارجی باید با HTTPS آغاز شود.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { valid: false, reason: 'استفاده از نشانی‌های داخلی یا محلی مجاز نیست.' };
  }

  // Block IPv4 private, loopback, and link-local ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return { valid: false, reason: 'نشانی IP خصوصی یا داخلی مسدود شده است.' };
    }
  }

  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return { valid: false, reason: 'نشانی IPv6 داخلی مسدود شده است.' };
  }

  return { valid: true };
}

export async function getProviderStatuses(): Promise<SafeAiProviderStatus[]> {
  const rows = await db.select().from(aiProviderConfigs);
  return rows
    .sort((a, b) => a.id - b.id)
    .map((row) => ({
      id: row.id,
      providerKey: row.providerKey,
      displayName: row.displayName,
      tier: row.tier === 'paid' ? 'paid' : 'free',
      modelName: row.modelName,
      baseUrl: row.baseUrl,
      isActive: row.isActive,
      isDefault: row.isDefault,
      notes: row.notes,
      configured: isProviderConfigured(row.providerKey, row.baseUrl),
      envHint: PROVIDER_ENV_HINTS[row.providerKey] || 'SERVER_ENV',
    }));
}

async function resolveSelectedProvider(requestedKey?: string) {
  const rows = await db.select().from(aiProviderConfigs);
  if (requestedKey) {
    const match = rows.find((r) => r.providerKey === requestedKey && r.isActive);
    if (match) return match;
  }
  const defaultRow = rows.find((r) => r.isDefault && r.isActive);
  if (defaultRow) return defaultRow;
  return rows.find((r) => r.isActive) || rows[0] || null;
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callOpenAiCompatibleChat(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string> {
  const urlCheck = validateExternalHttpsUrl(params.baseUrl);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.reason || 'نشانی درگاه هوش مصنوعی معتبر نیست.');
  }
  const cleanBase = params.baseUrl.replace(/\/+$/, '');
  const endpoint = `${cleanBase}/chat/completions`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`خطای سرویس هوش مصنوعی (${response.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('پاسخ معتبری از سرویس هوش مصنوعی دریافت نشد.');
  }
  return content;
}

function buildOfflineScienceQuestions(params: {
  gradeNumber: number;
  subjectTitle: string;
  chapterTitle: string;
  questionType: string;
  difficulty: string;
  count: number;
}): DesignedQuestionItem[] {
  const chapter = params.chapterTitle || `فصل علوم پایه ${params.gradeNumber}`;
  const bankByGrade: Record<number, DesignedQuestionItem[]> = {
    1: [
      {
        questionText: `در مبحث «${chapter}» علوم اول، برای رشد بهتر دانه لوبیا چه چیزهایی لازم است؟`,
        options: ['آب مناسب، نور و هوای سالم', 'فقط سنگ‌ریزه خشک', 'تاریکی مطلق و یخ', 'رنگ و کاغذ'],
        correctAnswer: 'آب مناسب، نور و هوای سالم',
        explanation: 'دانه‌ها برای جوانه زدن به رطوبت، دمای مناسب و هوا نیاز دارند و پس از سبز شدن به نور خورشید محتاج‌اند.',
      },
      {
        questionText: 'کدام حس به ما کمک می‌کند گرمی یا سردی یک لیوان شیر را بفهمیم؟',
        options: ['حس لامسه (پوست)', 'حس شنوایی', 'حس بویایی', 'حس چشایی'],
        correctAnswer: 'حس لامسه (پوست)',
        explanation: 'پوست بدن با حس لامسه دما و زبری یا نرمی اجسام را تشخیص می‌دهد.',
      },
      {
        questionText: 'حرکت کدام وسیله به کمک نیروی باد انجام می‌شود؟',
        options: ['بادبادک در آسمان', 'مداد روی میز', 'کتاب بسته', 'سنگ کنار باغچه'],
        correctAnswer: 'بادبادک در آسمان',
        explanation: 'جریان هوا یا همان باد به بادبادک نیرو وارد می‌کند و آن را به حرکت درمی‌آورد.',
      },
    ],
    2: [
      {
        questionText: `در درس «${chapter}» علوم دوم، آب باران چگونه دوباره به ابر تبدیل می‌شود؟`,
        options: [
          'با گرمای خورشید تبخیر شده و در ارتفاع سرد متراکم می‌شود',
          'به سنگ تبدیل می‌شود',
          'زیر خاک ناپدید می‌شود و برنمی‌گردد',
          'با آهنربا بالا می‌رود',
        ],
        correctAnswer: 'با گرمای خورشید تبخیر شده و در ارتفاع سرد متراکم می‌شود',
        explanation: 'گرمای خورشید آب را بخار می‌کند و بخار در آسمان سرد به قطرات ریز ابر تبدیل می‌شود.',
      },
      {
        questionText: 'کدام جانور در مرحله نوزادی با آبشش در آب نفس می‌کشد و در بزرگسالی دوزیست است؟',
        options: ['قورباغه', 'گنجشک', 'گربه', 'ملخ'],
        correctAnswer: 'قورباغه',
        explanation: 'نوزاد قورباغه در آب زندگی می‌کند و با آبشش تنفس می‌کند و پس از رشد در خشکی و آب زیست می‌کند.',
      },
      {
        questionText: 'برای سالم ماندن هوای شهر کدام کار درست‌تر است؟',
        options: [
          'استفاده از دوچرخه و کاشت درخت',
          'سوزاندن برگ‌های خشک',
          'استفاده زیاد از خودروهای تک‌سرنشین',
          'قطع درختان پارک',
        ],
        correctAnswer: 'استفاده از دوچرخه و کاشت درخت',
        explanation: 'درختان هوا را پاکیزه می‌کنند و وسایل نقلیه بدون سوخت فسیلی آلودگی ایجاد نمی‌کنند.',
      },
    ],
    3: [
      {
        questionText: `در موضوع «${chapter}» علوم سوم، چرا از منشور شیشه‌ای هفت رنگ دیده می‌شود؟`,
        options: [
          'زیرا نور سفید از ترکیب هفت رنگ ساخته شده و در منشور تجزیه می‌شود',
          'چون منشور خودش رنگ می‌پاشد',
          'زیرا هوا قرمز رنگ است',
          'چون شیشه نور را نابود می‌کند',
        ],
        correctAnswer: 'زیرا نور سفید از ترکیب هفت رنگ ساخته شده و در منشور تجزیه می‌شود',
        explanation: 'هر رنگ در شیشه منشور مقدار متفاوتی می‌شکند و طیف رنگین‌کمانی دیده می‌شود.',
      },
      {
        questionText: 'موادی که مثل آب شکل مشخصی ندارند و به شکل ظرف خود درمی‌آیند چه نام دارند؟',
        options: ['مایع', 'جامد', 'فلز سخت', 'چوب'],
        correctAnswer: 'مایع',
        explanation: 'مایعات حجم مشخصی دارند اما شکل ظرف خود را می‌گیرند.',
      },
      {
        questionText: 'کدام یک از موارد زیر نمونه‌ای از تغییر شیمیایی است؟',
        options: ['پختن نان از خمیر', 'پاره کردن کاغذ', 'ذوب شدن یخ', 'شکستن لیوان شیشه‌ای'],
        correctAnswer: 'پختن نان از خمیر',
        explanation: 'در پختن نان ماده جدیدی با ویژگی‌های تازه به وجود می‌آید که تغییر شیمیایی است.',
      },
    ],
    4: [
      {
        questionText: `در مبحث «${chapter}» علوم چهارم، برای روشن شدن لامپ در مدار ساده چه شرطی لازم است؟`,
        options: [
          'مدار باید کاملاً بسته باشد و سیم‌های رسانا متصل باشند',
          'کلید مدار باید قطع باشد',
          'به جای سیم از نخ پلاستیکی استفاده کنیم',
          'باتری را از مدار خارج کنیم',
        ],
        correctAnswer: 'مدار باید کاملاً بسته باشد و سیم‌های رسانا متصل باشند',
        explanation: 'جریان الکتریکی فقط زمانی حرکت می‌کند که مسیر رفت و برگشت آن از باتری تا لامپ بسته و رسانا باشد.',
      },
      {
        questionText: 'کدام جسم در مدار الکتریکی نقش رسانا دارد و جریان برق را عبور می‌دهد؟',
        options: ['سیم مسی', 'تکه چوب خشک', 'نی پلاستیکی', 'پاک‌کن لاستیکی'],
        correctAnswer: 'سیم مسی',
        explanation: 'فلزاتی مانند مس و آهن رسانای خوب جریان الکتریکی هستند.',
      },
      {
        questionText: 'سنگ‌های رسوبی معمولاً چگونه تشکیل می‌شوند؟',
        options: [
          'از ته‌نشین شدن و فشرده‌شدن ذرات گل‌ولای و شن در طول زمان',
          'از انجماد فوری بخار آب',
          'فقط از ذوب فلزات در کارخانه',
          'از تبدیل برگ درختان به پلاستیک',
        ],
        correctAnswer: 'از ته‌نشین شدن و فشرده‌شدن ذرات گل‌ولای و شن در طول زمان',
        explanation: 'در بستر دریاها و رودخانه‌ها لایه‌های رسوب روی هم جمع شده و به سنگ رسوبی تبدیل می‌شوند.',
      },
    ],
    5: [
      {
        questionText: `در فصل «${chapter}» علوم پنجم، اگر قطب N دو آهنربا را نزدیک هم ببریم چه رخ می‌دهد؟`,
        options: [
          'همدیگر را دفع می‌کنند و از هم دور می‌شوند',
          'با شدت به هم می‌چسبند',
          'تبدیل به پلاستیک می‌شوند',
          'نور قرمز تولید می‌کنند',
        ],
        correctAnswer: 'همدیگر را دفع می‌کنند و از هم دور می‌شوند',
        explanation: 'قطب‌های هم‌نام آهنربا (N با N یا S با S) یکدیگر را دفع و قطب‌های ناهم‌نام همدیگر را جذب می‌کنند.',
      },
      {
        questionText: 'کدام عامل باعث کاهش اصطکاک بین دو سطح لغزنده می‌شود؟',
        options: ['استفاده از روغن یا سطح صیقلی', 'افزایش زبری سطح', 'پاشیدن ماسه زبر', 'سنگین‌تر کردن بیش از حد جسم'],
        correctAnswer: 'استفاده از روغن یا سطح صیقلی',
        explanation: 'سطوح صاف و روان‌کارها پستی‌وبلندی بین دو سطح را کم کرده و اصطکاک را کاهش می‌دهند.',
      },
      {
        questionText: 'در زنجیره غذایی طبیعت، گیاهان سبز چه نقشی دارند؟',
        options: ['تولیدکننده', 'تجزیه‌کننده', 'مصرف‌کننده دوم', 'شکارچی'],
        correctAnswer: 'تولیدکننده',
        explanation: 'گیاهان با استفاده از نور خورشید، آب و دی‌اکسیدکربن غذا می‌سازند و تولیدکننده هستند.',
      },
    ],
    6: [
      {
        questionText: `در مبحث «${chapter}» علوم ششم، کدام سیاره‌ها به زمین نزدیک‌تر هستند و به صورت سنگی شناخته می‌شوند؟`,
        options: [
          'عطارد، زهره، زمین و مریخ',
          'مشتری و زحل و اورانوس',
          'نپتون و پلوتو',
          'فقط قمرهای مشتری',
        ],
        correctAnswer: 'عطارد، زهره، زمین و مریخ',
        explanation: 'چهار سیاره درونی منظومه شمسی (عطارد، زهره، زمین و مریخ) ساختار سنگی دارند.',
      },
      {
        questionText: 'در یک توربین بادی چه تبدیل انرژی‌ای رخ می‌دهد؟',
        options: [
          'انرژی جنبشی باد به انرژی الکتریکی تبدیل می‌شود',
          'انرژی الکتریکی به انرژی هسته‌ای تبدیل می‌شود',
          'انرژی گرمایی به انرژی شیمیایی چوب تبدیل می‌شود',
          'انرژی صوتی به نور خورشید تبدیل می‌شود',
        ],
        correctAnswer: 'انرژی جنبشی باد به انرژی الکتریکی تبدیل می‌شود',
        explanation: 'حرکت پره‌های توربین بر اثر باد، ژنراتور را می‌چرخاند و برق پاک تولید می‌کند.',
      },
      {
        questionText: 'بازیافت کاغذ باطله چه کمکی به محیط زیست می‌کند؟',
        options: [
          'کاهش قطع درختان و صرفه‌جویی در مصرف آب و انرژی',
          'افزایش زباله‌های شهری',
          'افزایش آلودگی هوا',
          'کم شدن اکسیژن جنگل‌ها',
        ],
        correctAnswer: 'کاهش قطع درختان و صرفه‌جویی در مصرف آب و انرژی',
        explanation: 'با بازیافت هر تن کاغذ می‌توان از قطع چندین درخت بالغ جلوگیری کرد و مصرف آب را به شدت کاهش داد.',
      },
    ],
  };

  const list = bankByGrade[params.gradeNumber] || bankByGrade[4];
  const requested = Math.max(1, Math.min(5, params.count));
  const results: DesignedQuestionItem[] = [];
  for (let i = 0; i < requested; i++) {
    const template = list[i % list.length];
    if (params.questionType === 'short_answer') {
      results.push({
        questionText: `${template.questionText} (پاسخ کوتاه و توضیحی)`,
        options: [],
        correctAnswer: template.correctAnswer,
        explanation: template.explanation,
      });
    } else {
      results.push(template);
    }
  }
  return results;
}

function buildOfflineEvaluation(metrics: AnonymizedStudentMetrics): string {
  const levelLabel =
    metrics.attendanceRate >= 90 && metrics.quizAveragePercent >= 80 && metrics.homeworkRate >= 80
      ? 'خیلی خوب'
      : metrics.attendanceRate >= 75 && metrics.quizAveragePercent >= 60
        ? 'خوب'
        : 'قابل قبول / نیازمند همراهی بیشتر';

  const strengths: string[] = [];
  const nextSteps: string[] = [];

  if (metrics.attendanceRate >= 90) {
    strengths.push(`حضور منظم و پیوسته در کلاس (${metrics.attendanceRate}٪)`);
  } else {
    nextSteps.push('هماهنگی با اولیا برای بهبود نظم حضور و کاهش تاخیرها یا غیبت‌ها');
  }

  if (metrics.homeworkRate >= 80) {
    strengths.push(`تعهد بالا در انجام و ارسال تکالیف (${metrics.homeworkRate}٪)`);
  } else {
    nextSteps.push('تقسیم تکالیف علوم به گام‌های کوتاه و زمان‌بندی روزانه در خانه');
  }

  if (metrics.quizAveragePercent >= 75) {
    strengths.push(`درک علمی مناسب در آزمونک‌های علوم (میانگین ${metrics.quizAveragePercent}٪)`);
  } else {
    nextSteps.push('مرور مفاهیم پایه با آزمایش‌های انیمیشنی علوم همین پایه و حل ۳ نمونه سوال هدایت‌شده');
  }

  if (strengths.length === 0) {
    strengths.push('داشتن انگیزه برای مشارکت در فعالیت‌های کلاسی و جمع‌آوری ستاره تشویقی');
  }

  return [
    `جمع‌بندی سطح پیشنهادی (نظام توصیفی): ${levelLabel}`,
    '',
    'نقاط قوت مشاهده‌شده:',
    ...strengths.map((s) => `• ${s}`),
    '',
    'پیشنهادهای حمایتی برای کلاس و منزل:',
    ...(nextSteps.length > 0
      ? nextSteps.map((n) => `• ${n}`)
      : ['• تشویق به انجام پروژه‌های پژوهشی و مطالعه کتاب‌های داستان علمی در کتابخانه دیجیتالی']),
    '',
    'یادآوری حرفه‌ای: این گزارش بر اساس شاخص‌های عددی و مشاهدات ثبت‌شده آماده شده و تایید نهایی آن بر عهده آموزگار محترم است.',
  ].join('\n');
}

export async function designQuestionsWithAi(params: {
  providerKey?: string;
  gradeNumber: number;
  subjectTitle: string;
  chapterTitle: string;
  questionType: 'mcq' | 'short_answer';
  difficulty: 'easy' | 'medium' | 'hard';
  count: number;
}): Promise<{
  providerUsed: string;
  providerDisplayName: string;
  tier: string;
  questions: DesignedQuestionItem[];
}> {
  const config = await resolveSelectedProvider(params.providerKey);
  const effectiveKey = config?.providerKey || 'local_offline';
  const count = Math.max(1, Math.min(5, params.count || 3));

  if (effectiveKey === 'local_offline') {
    return {
      providerUsed: 'local_offline',
      providerDisplayName: config?.displayName || 'موتور هوشمند داخلی (آفلاین)',
      tier: 'free',
      questions: buildOfflineScienceQuestions({ ...params, count }),
    };
  }

  const secret = resolveProviderSecret(effectiveKey);
  if (isPlaceholderSecret(secret)) {
    throw new Error(
      `کلید سرویس «${config?.displayName || effectiveKey}» در تنظیمات محیطی سرور (${PROVIDER_ENV_HINTS[effectiveKey] || 'ENV'}) پیکربندی نشده است. می‌توانید موقتاً از «موتور هوشمند داخلی مدرسه (آفلاین)» استفاده کنید.`
    );
  }

  const difficultyFa =
    params.difficulty === 'easy' ? 'آسان' : params.difficulty === 'hard' ? 'چالشی' : 'متوسط';
  const typeFa = params.questionType === 'short_answer' ? 'تشریحی کوتاه‌‌پاسخ' : 'چهارگزینه‌ای';

  const systemPrompt =
    'شما طراح سوال حرفه‌ای کتاب علوم تجربی دوره ابتدایی ایران (پایه‌های اول تا ششم) هستید. سوالات را دقیقاً متناسب با سن دانش‌آموزان دختر ابتدایی، به زبان فارسی روان، دقیق و آموزشی طراحی کنید.';

  const userPrompt = `لطفاً دقیقاً ${count} سوال ${typeFa} با سطح دشواری «${difficultyFa}» برای پایه ${params.gradeNumber} ابتدایی، درس «${params.subjectTitle}»، مبحث «${params.chapterTitle}» طراحی کن.
خروجی باید دقیقاً یک آرایه JSON معتبر با کلیدهای زیر باشد و هیچ متن اضافی قبل یا بعد از JSON ننویس:
[
  {
    "questionText": "متن پرسش",
    "options": ${params.questionType === 'mcq' ? '["گزینه ۱", "گزینه ۲", "گزینه ۳", "گزینه ۴"]' : '[]'},
    "correctAnswer": "متن دقیق پاسخ صحیح",
    "explanation": "توضیح علمی کوتاه و آموزنده برای دانش‌آموز"
  }
]`;

  if (effectiveKey === 'gemini_free' || effectiveKey === 'gemini_paid') {
    const ai = createGeminiClient(secret!);
    const model =
      config?.modelName || (effectiveKey === 'gemini_paid' ? 'gemini-4-neon' : 'gemini-4-hydrogen');

    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionText: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: ['questionText', 'options', 'correctAnswer', 'explanation'],
          },
        },
      },
    });

    const raw = response.text?.trim();
    if (!raw) throw new Error('پاسخی از مدل Gemini دریافت نشد.');
    const parsed = JSON.parse(raw) as DesignedQuestionItem[];
    return {
      providerUsed: effectiveKey,
      providerDisplayName: config?.displayName || effectiveKey,
      tier: config?.tier || 'free',
      questions: parsed.slice(0, count),
    };
  }

  // OpenAI / OpenRouter / Custom OpenAI-compatible provider
  const baseUrl =
    effectiveKey === 'custom_paid'
      ? (process.env.CUSTOM_AI_BASE_URL?.trim() || config?.baseUrl || '').trim()
      : (config?.baseUrl || '').trim();

  if (!baseUrl) {
    throw new Error(`نشانی درگاه (Base URL) برای سرویس «${config?.displayName}» تنظیم نشده است.`);
  }

  const rawText = await callOpenAiCompatibleChat({
    baseUrl,
    apiKey: secret!,
    model: config?.modelName || 'gpt-4o-mini',
    systemPrompt,
    userPrompt,
  });

  const jsonMatch = rawText.match(/\[[\s\S]*\]/);
  const jsonSlice = jsonMatch ? jsonMatch[0] : rawText;
  const parsed = JSON.parse(jsonSlice) as DesignedQuestionItem[];
  return {
    providerUsed: effectiveKey,
    providerDisplayName: config?.displayName || effectiveKey,
    tier: config?.tier || 'paid',
    questions: parsed.slice(0, count),
  };
}

export async function evaluateStudentPerformanceWithAi(params: {
  providerKey?: string;
  metrics: AnonymizedStudentMetrics;
}): Promise<{
  providerUsed: string;
  providerDisplayName: string;
  tier: string;
  evaluationText: string;
}> {
  const config = await resolveSelectedProvider(params.providerKey);
  const effectiveKey = config?.providerKey || 'local_offline';

  if (effectiveKey === 'local_offline') {
    return {
      providerUsed: 'local_offline',
      providerDisplayName: config?.displayName || 'موتور هوشمند داخلی (آفلاین)',
      tier: 'free',
      evaluationText: buildOfflineEvaluation(params.metrics),
    };
  }

  const secret = resolveProviderSecret(effectiveKey);
  if (isPlaceholderSecret(secret)) {
    throw new Error(
      `کلید سرویس «${config?.displayName || effectiveKey}» در متغیرهای سرور (${PROVIDER_ENV_HINTS[effectiveKey] || 'ENV'}) تنظیم نشده است. می‌توانید از موتور داخلی آفلاین یا سرویس پیکربندی‌شده دیگر استفاده کنید.`
    );
  }

  const m = params.metrics;
  const systemPrompt =
    'شما مشاور آموزشی و ارزیاب توصیفی دبستان دخترانه در ایران هستید. بر اساس شاخص‌های عملکردی بدون نام دانش‌آموز، تحلیل توصیفی محترمانه، نقاط قوت و ۳ راهکار عملی برای کلاس و خانه بنویسید. از تشخیص پزشکی یا برچسب منفی خودداری کنید و بر نظام ارزشیابی توصیفی (خیلی خوب، خوب، قابل قبول، نیاز به تلاش بیشتر) تکیه کنید.';

  const userPrompt = `تحلیل عملکرد تحصیلی (بدون اطلاعات هویتی) برای دانش‌آموز پایه ${m.gradeNumber}:
- حضور و غیاب: ${m.attendancePresent} حاضر، ${m.attendanceLate} تاخیر، ${m.attendanceAbsent} غیبت (نرخ حضور: ${m.attendanceRate}٪)
- تکالیف: ${m.homeworkSubmitted} از ${m.homeworkTotal} ارسال‌شده (${m.homeworkRate}٪)
- آزمونک‌های علوم: ${m.quizAttemptsCount} پاسخ ثبت‌شده با میانگین ${m.quizAveragePercent}٪
- ستاره‌های تشویقی: ${m.starsCount}
- شاخص‌های مشاهدات اخیر آموزگار: ${m.recentIndicators.join('، ') || 'ثبت نشده'}
${m.teacherFocusNote ? `- نکته آموزگار: ${m.teacherFocusNote}` : ''}

لطفاً در ۴ بخش کوتاه و کاربردی پاسخ دهید: ۱) سطح توصیفی پیشنهادی ۲) نقاط قوت ۳) محورهای نیازمند همراهی ۴) دو تمرین یا آزمایش خانگی جذاب.`;

  if (effectiveKey === 'gemini_free' || effectiveKey === 'gemini_paid') {
    const ai = createGeminiClient(secret!);
    const model =
      config?.modelName || (effectiveKey === 'gemini_paid' ? 'gemini-4-neon' : 'gemini-4-hydrogen');

    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = response.text?.trim();
    if (!text) throw new Error('پاسخی از مدل Gemini دریافت نشد.');
    return {
      providerUsed: effectiveKey,
      providerDisplayName: config?.displayName || effectiveKey,
      tier: config?.tier || 'free',
      evaluationText: text,
    };
  }

  const baseUrl =
    effectiveKey === 'custom_paid'
      ? (process.env.CUSTOM_AI_BASE_URL?.trim() || config?.baseUrl || '').trim()
      : (config?.baseUrl || '').trim();

  if (!baseUrl) {
    throw new Error(`نشانی درگاه برای سرویس «${config?.displayName}» تنظیم نشده است.`);
  }

  const text = await callOpenAiCompatibleChat({
    baseUrl,
    apiKey: secret!,
    model: config?.modelName || 'gpt-4o-mini',
    systemPrompt,
    userPrompt,
  });

  return {
    providerUsed: effectiveKey,
    providerDisplayName: config?.displayName || effectiveKey,
    tier: config?.tier || 'paid',
    evaluationText: text,
  };
}

export async function updateAiProviderConfig(
  providerKey: string,
  updates: { isActive?: boolean; isDefault?: boolean; modelName?: string; baseUrl?: string }
) {
  const [existing] = await db
    .select()
    .from(aiProviderConfigs)
    .where(eq(aiProviderConfigs.providerKey, providerKey));
  if (!existing) {
    throw new Error('سرویس مورد نظر یافت نشد.');
  }

  if (typeof updates.baseUrl === 'string' && updates.baseUrl.trim()) {
    const check = validateExternalHttpsUrl(updates.baseUrl);
    if (!check.valid) {
      throw new Error(check.reason || 'نشانی درگاه مجاز نیست.');
    }
  }

  if (updates.isDefault) {
    await db.update(aiProviderConfigs).set({ isDefault: false });
  }

  const [updated] = await db
    .update(aiProviderConfigs)
    .set({
      isActive: typeof updates.isActive === 'boolean' ? updates.isActive : existing.isActive,
      isDefault: typeof updates.isDefault === 'boolean' ? updates.isDefault : existing.isDefault,
      modelName: updates.modelName ? updates.modelName.trim() : existing.modelName,
      baseUrl:
        typeof updates.baseUrl === 'string' ? updates.baseUrl.trim() : existing.baseUrl,
      updatedAt: new Date(),
    })
    .where(eq(aiProviderConfigs.id, existing.id))
    .returning();

  return updated;
}
