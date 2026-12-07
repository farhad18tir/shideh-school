import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;

function getAiClient(): GoogleGenAI {
  if (!apiKey) {
    throw new Error('سرویس هوش مصنوعی در حال حاضر پیکربندی نشده است (کلید API تنظیم نشده).');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface AiPromptInput {
  role: 'admin' | 'teacher' | 'parent' | 'student';
  feature: string;
  gradeLevel?: number;
  subject?: string;
  prompt: string;
  anonymizedContext?: string;
}

const ROLE_SYSTEM_INSTRUCTIONS: Record<AiPromptInput['role'], string> = {
  teacher:
    'شما دستیار آموزشی هوشمند برای آموزگاران دبستان دخترانه در ایران هستید. پاسخ‌ها را به زبان فارسی روان، ساختارمند و مطابق با نظام ارزشیابی توصیفی ابتدایی (خیلی خوب، خوب، قابل قبول، نیاز به تلاش بیشتر) بنویسید. هرگز تشخیص پزشکی یا روان‌شناختی ندهید، برچسب منفی نزنید و یادآوری کنید که پیش‌نویس نیازمند بررسی و تأیید نهایی آموزگار است.',
  parent:
    'شما راهنمای آموزشی آرام و حمایت‌گر برای والدین دانش‌آموزان دبستان دخترانه هستید. گزارش‌های توصیفی را به زبان ساده، محترمانه و بدون قضاوت نگران‌کننده توضیح دهید و تمرین‌های شاد و عملی در خانه پیشنهاد دهید. از پیش‌بینی آینده تحصیلی یا تشخیص اختلال پرهیز کنید.',
  student:
    'شما همیار مهربان و مشوق یادگیری برای یک دختر دانش‌آموز دبستانی هستید. با زبان گرم، ساده، کودک‌پسند و مثال‌های ملموس توضیح دهید. قانون بسیار مهم: هرگز پاسخ مستقیم و کامل تکلیف را ندهید! به جای آن، راهنمایی مرحله‌به‌مرحله، سرنخ و پرسش‌های هدایت‌گر بدهید تا دانش‌آموز خودش به پاسخ برسد.',
  admin:
    'شما تحلیل‌گر هوشمند مدیریت مدرسه برای مدیر دبستان دخترانه هستید. بر اساس شاخص‌های تجمیعی کلاس و مدرسه (بدون استفاده از اطلاعات هویتی)، روندهای حضور و غیاب، انجام تکالیف و نیازهای حمایتی کلاس‌ها را تحلیل کرده و مداخلات حمایتی پیشنهادی ارائه دهید.',
};

export async function generateEducationalAiResponse(input: AiPromptInput): Promise<string> {
  const ai = getAiClient();
  const systemInstruction = ROLE_SYSTEM_INSTRUCTIONS[input.role];

  const contextLines = [
    input.gradeLevel ? `پایه تحصیلی: ${input.gradeLevel}` : null,
    input.subject ? `درس: ${input.subject}` : null,
    input.anonymizedContext ? `زمینه آموزشی (بدون نام خانوادگی و اطلاعات شخصی): ${input.anonymizedContext}` : null,
    `درخواست: ${input.prompt}`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: contextLines,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('پاسخی از مدل هوش مصنوعی دریافت نشد.');
  }
  return text;
}
