import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  BookOpen,
  Calendar,
  Clock,
  FlaskConical,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  Newspaper,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { toPersianDigits } from '../lib/jalali';

export type PublicPageKey = 'home' | 'sections' | 'about' | 'contact' | 'news';

interface PublicAnnouncement {
  id: number;
  title: string;
  body: string;
  scopeType: string;
  dateJalali: string;
}

interface PublicEvent {
  id: number;
  title: string;
  description: string;
  category: string;
  dateJalali: string;
  timeRange: string;
}

interface LandingPublicPagesProps {
  page: Exclude<PublicPageKey, 'home'>;
  schoolName: string;
  academicYearTitle: string;
  todayJalali: string;
  botUsername?: string;
  onGoToLogin: () => void;
}

const SECTION_DETAILS = [
  {
    id: 'admin-reports',
    title: 'پنل مدیریت و گزارش تجمیعی عملکرد',
    audience: 'مدیر مدرسه و معاون آموزشی',
    icon: BarChart3,
    accentClass: 'text-teal-700',
    description:
      'مدیریت مدرسه برای هر یک از معلمان، والدین، دانش‌آموزان و کادر اجرایی به‌صورت تک‌تک نام کاربری و رمز عبور تعریف می‌کند و گزارش مدیریتی تجمیعی عملکرد پایه‌های اول تا ششم را بر اساس داده‌های ثبت‌شده معلمان مشاهده و با فرمت CSV دریافت می‌کند.',
    capabilities: [
      'تعریف دسترسی فردی و نقش‌های چندگانه بدون ورود خودکار یا نمونه',
      'پلتفرم گزارش مدیریتی مبتنی بر داده‌های حضور، تکلیف، آزمونک و مشاهده معلمان',
      'پیکربندی APIهای رایگان و پولی هوش مصنوعی برای ارزیابی و طراحی سوال',
    ],
  },
  {
    id: 'teacher-workspace',
    title: 'میز کار آموزگار و داشبورد فردی دانش‌آموزان',
    audience: 'آموزگاران پایه‌های اول تا ششم',
    icon: Users,
    accentClass: 'text-violet-700',
    description:
      'در پروفایل هر آموزگار، دانش‌آموزان کلاس به‌صورت فردی قابل انتخاب هستند و برای هر دانش‌آموز داشبورد اختصاصی شامل نمودار روند پیشرفت، حضور و غیاب، وضعیت تکالیف، ستاره‌های تشویقی و ارزشیابی توصیفی نمایش داده می‌شود.',
    capabilities: [
      'انتخاب هر دانش‌آموز و بررسی کامل روند علمی و مهارتی او',
      'تحلیل عملکرد دانش‌آموز با کمک مدل‌های هوشمند انتخابی یا موتور آفلاین',
      'ثبت سریع حضور و غیاب روزانه و یادداشت‌های آموزشی برای والدین',
    ],
  },
  {
    id: 'science-labs',
    title: 'آزمایشگاه‌های انیمیشنی علوم پایه‌های اول تا ششم',
    audience: 'دانش‌آموزان و آموزگاران',
    icon: FlaskConical,
    accentClass: 'text-amber-600',
    description:
      'برای دروس کتاب علوم تجربی هر شش پایه، آزمایشگاه‌های تعاملی و انیمیشنی طراحی شده است تا دانش‌آموزان با تغییر متغیرها، نتیجه آزمایش‌ها را به‌صورت زنده مشاهده کنند و یادگیری تجربی داشته باشند.',
    capabilities: [
      'پایه اول: رشد دانه و حواس پنج‌گانه / پایه دوم: چرخه آب و تبخیر',
      'پایه سوم: شکست نور با منشور / پایه چهارم: ساخت مدار الکتریکی ساده',
      'پایه پنجم: میدان مغناطیسی و قطب‌ها / پایه ششم: مدار منظومه شمسی',
    ],
  },
  {
    id: 'question-bank',
    title: 'بانک نمونه سوالات و طراحی هوشمند آزمون',
    audience: 'دانش‌آموزان و آموزگاران',
    icon: HelpCircle,
    accentClass: 'text-teal-700',
    description:
      'دانش‌آموزان به نمونه سوالات طبقه‌بندی‌شده هر پایه پاسخ می‌دهند و بازخورد فوری دریافت می‌کنند. معلمان و مدیر نیز می‌توانند از طریق APIهای رایگان یا پولی سوالات جدید با پاسخ تشریحی طراحی کنند.',
    capabilities: [
      'طراحی سوال چندگزینه‌ای با انتخاب سطح دشواری و فصل کتاب علوم',
      'ثبت خودکار نمره آزمونک‌های دانش‌آموز در کارنامه عملکردی و گزارش مدیر',
      'پشتیبانی کامل از حالت آفلاین در نبود دسترسی به سرویس‌های خارجی',
    ],
  },
  {
    id: 'digital-library',
    title: 'کتابخانه دیجیتالی علوم و داستان‌های علمی',
    audience: 'همه دانش‌آموزان و خانواده‌ها',
    icon: BookMarked,
    accentClass: 'text-violet-700',
    description:
      'مجموعه‌ای از کتاب‌های درسی علوم، داستان‌های علمی متناسب با سن دانش‌آموزان، آزمایش‌نامه‌ها و کاربرگ‌های تمرینی بر اساس پایه تحصیلی با امکان مطالعه فصل‌به‌فصل در محیطی امن و بدون تبلیغات.',
    capabilities: [
      'فیلتر بر اساس پایه اول تا ششم و نوع منبع آموزشی',
      'مطالعه مستقیم فصل‌ها با قلم خوانای فارسی در دسکتاپ و موبایل',
      'افزودن منابع و کاربرگ‌های جدید توسط آموزگار و مدیریت',
    ],
  },
  {
    id: 'telegram-gateway',
    title: 'درگاه دوطرفه ربات تلگرام مدرسه',
    audience: 'والدین، آموزگاران و مدیریت',
    icon: Send,
    accentClass: 'text-amber-600',
    description:
      'امکان اتصال شناسه تلگرام به حساب کاربری برای ارسال فوری گزارش‌های عملکرد دانش‌آموز به والدین، آموزگاران و مدیر و همچنین ثبت پیام‌ها و دستورات دریافتی از تلگرام درون سامانه.',
    capabilities: [
      'ارسال گزارش تجمیعی یا فردی دانش‌آموز با یک کلیک از پنل',
      'دریافت خودکار درخواست گزارش (/report کد دانش‌آموز) از ربات',
      'ثبت پیام‌های ورودی اولیا و کادر از تلگرام در صندوق پیام‌های سامانه',
    ],
  },
];

const GRADE_CURRICULUM_HIGHLIGHTS = [
  { grade: 'پایه اول', focus: 'مشاهده محیط، حواس پنج‌گانه و رشد گیاهان' },
  { grade: 'پایه دوم', focus: 'چرخه آب، حالت‌های ماده، صدا و زیستگاه جانوران' },
  { grade: 'پایه سوم', focus: 'نور و منشور، خواص مواد، نیرو و حرکت' },
  { grade: 'پایه چهارم', focus: 'مدارهای الکتریکی، رساناها، گرما و سنگ‌ها' },
  { grade: 'پایه پنجم', focus: 'مغناطیس و قطب‌ها، تغییرات ماده و بدن انسان' },
  { grade: 'پایه ششم', focus: 'منظومه شمسی، انرژی‌های پاک و فناوری کاغذ' },
];

export const LandingPublicPages: React.FC<LandingPublicPagesProps> = ({
  page,
  schoolName,
  academicYearTitle,
  todayJalali,
  botUsername,
  onGoToLogin,
}) => {
  const [announcements, setAnnouncements] = useState<PublicAnnouncement[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);

  const loadNews = useCallback(async () => {
    setNewsLoading(true);
    setNewsError(null);
    try {
      const res = await fetch('/api/public/news');
      if (!res.ok) {
        throw new Error('امکان دریافت اخبار مدرسه در این لحظه وجود ندارد.');
      }
      const data = await res.json();
      setAnnouncements(Array.isArray(data.announcements) ? data.announcements : []);
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch (err) {
      setNewsError(err instanceof Error ? err.message : 'خطا در ارتباط با سرور');
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (page === 'news') {
      loadNews();
    }
  }, [page, loadNews]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{schoolName}</span>
            <span aria-hidden="true">·</span>
            <span>سال تحصیلی {academicYearTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{todayJalali}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            {page === 'sections' && 'معرفی بخش‌های سایت و امکانات سامانه'}
            {page === 'about' && `درباره ${schoolName}`}
            {page === 'contact' && `ارتباط با ${schoolName}`}
            {page === 'news' && `اخبار و اطلاعیه‌های ${schoolName}`}
          </h1>
        </div>

        <button
          type="button"
          onClick={onGoToLogin}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-700 cursor-pointer"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به صفحه ورود</span>
        </button>
      </div>

      {page === 'sections' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {SECTION_DETAILS.map((sec) => {
              const Icon = sec.icon;
              return (
                <article
                  key={sec.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
                          <Icon className={`h-5 w-5 ${sec.accentClass}`} />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-slate-900">{sec.title}</h2>
                          <p className="text-xs text-slate-500">مخاطب: {sec.audience}</p>
                        </div>
                      </div>
                    </div>

                    <p className="mt-4 text-sm leading-7 text-slate-600">{sec.description}</p>

                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs leading-6 text-slate-700">
                      {sec.capabilities.map((cap, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-sm bg-teal-600" />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              );
            })}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">جدول دسترسی نقش‌ها پس از ورود</h2>
            <p className="mt-1 text-xs text-slate-600">
              پس از تعریف حساب توسط مدیر مدرسه، هر کاربر تنها به بخش‌های مجاز نقش خود دسترسی دارد.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pl-4 font-semibold">نقش کاربری</th>
                    <th className="py-2.5 pl-4 font-semibold">بخش‌های قابل دسترس</th>
                    <th className="py-2.5 font-semibold">امکانات کلیدی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="py-3 pl-4 font-semibold text-slate-900">مدیر و معاون آموزشی</td>
                    <td className="py-3 pl-4">کاربران، کلاس‌ها، گزارش مدیریتی، AI، تلگرام</td>
                    <td className="py-3">تعریف حساب‌های فردی، مشاهده گزارش عملکرد کل مدرسه، مدیریت تنظیمات</td>
                  </tr>
                  <tr>
                    <td className="py-3 pl-4 font-semibold text-slate-900">آموزگار</td>
                    <td className="py-3 pl-4">داشبورد دانش‌آموزان، حضور، تکالیف، آزمایشگاه و سوالات</td>
                    <td className="py-3">انتخاب تک‌تک دانش‌آموزان، ثبت مشاهده توصیفی، طراحی سوال با AI</td>
                  </tr>
                  <tr>
                    <td className="py-3 pl-4 font-semibold text-slate-900">اولیا</td>
                    <td className="py-3 pl-4">وضعیت فرزندان، پیام به مربی، امور مالی، ربات تلگرام</td>
                    <td className="py-3">دریافت گزارش‌های دقیق حضور، تکالیف، کارنامه توصیفی و تایید رضایت‌نامه‌ها</td>
                  </tr>
                  <tr>
                    <td className="py-3 pl-4 font-semibold text-slate-900">دانش‌آموز</td>
                    <td className="py-3 pl-4">آزمایشگاه علوم، نمونه سوالات، کتابخانه و باشگاه خلاقیت</td>
                    <td className="py-3">اجرای آزمایش‌های انیمیشنی، شرکت در آزمونک‌های علوم و ارسال تکالیف</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {page === 'about' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h2 className="text-lg font-bold text-slate-900">چشم‌انداز و رویکرد تربیتی {schoolName}</h2>
              <p className="mt-3 text-sm leading-8 text-slate-600">
                {schoolName} با هدف ایجاد محیطی شاد، ایمن و پژوهش‌محور برای دانش‌آموزان دختر دوره ابتدایی (پایه‌های
                اول تا ششم) طراحی و راه‌اندازی شده است. در این مدرسه، آموزش صرفاً به حفظ مطالب محدود نمی‌شود؛ بلکه
                دانش‌آموزان مفاهیم علمی را از طریق آزمایش‌های عملی و شبیه‌سازی‌های انیمیشنی تجربه می‌کنند و مهارت
                پرسشگری، تفکر علمی و همکاری را می‌آموزند.
              </p>
              <p className="mt-3 text-sm leading-8 text-slate-600">
                سامانه یکپارچه مدرسه ارتباط شفاف و بی‌وقفه میان مدیریت، آموزگاران و خانواده‌ها را برقرار می‌کند تا
                پیشرفت تحصیلی، حضور و غیاب، فعالیت‌های پرورشی و نیازهای یادگیری هر دانش‌آموز به‌صورت دقیق و فردی
                پایش شود.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <BookOpen className="h-5 w-5 text-teal-700" />
                <h3 className="mt-3 text-sm font-bold text-slate-900">ارزشیابی توصیفی و فردی</h3>
                <p className="mt-1.5 text-xs leading-6 text-slate-600">
                  ثبت منظم مشاهدات آموزگار در حوزه‌های علمی، پرورشی و مهارتی متناسب با نظام آموزش ابتدایی.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <FlaskConical className="h-5 w-5 text-amber-600" />
                <h3 className="mt-3 text-sm font-bold text-slate-900">علوم تجربی تعاملی</h3>
                <p className="mt-1.5 text-xs leading-6 text-slate-600">
                  آزمایشگاه‌های مجازی اختصاصی برای کتاب‌های علوم پایه‌های اول تا ششم همراه با کتابخانه دیجیتال.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <ShieldCheck className="h-5 w-5 text-teal-700" />
                <h3 className="mt-3 text-sm font-bold text-slate-900">حفاظت از حریم کودک</h3>
                <p className="mt-1.5 text-xs leading-6 text-slate-600">
                  دسترسی کنترل‌شده بدون ثبت‌نام عمومی؛ تمام داده‌های دانش‌آموزان فقط با مجوز نقش مربوطه نمایش
                  داده می‌شود.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <Sparkles className="h-5 w-5 text-violet-700" />
                <h3 className="mt-3 text-sm font-bold text-slate-900">هوش مصنوعی و پایداری آفلاین</h3>
                <p className="mt-1.5 text-xs leading-6 text-slate-600">
                  امکان استفاده از دستیار هوشمند برای طراحی سوال و تحلیل آموزشی با قابلیت ادامه کار در حالت آفلاین.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">ساختار آموزشی پایه‌های اول تا ششم در سال {academicYearTitle}</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {GRADE_CURRICULUM_HIGHLIGHTS.map((item) => (
                <div key={item.grade} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm font-bold text-slate-900">{item.grade}</p>
                  <p className="mt-1.5 text-xs leading-6 text-slate-600">{item.focus}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {page === 'contact' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">راه‌های ارتباطی و ساعات پاسخگویی دبیرخانه</h2>
              <p className="mt-2 text-xs leading-6 text-slate-600">
                دبیرخانه و دفتر مدیریت {schoolName} در روزهای کاری آماده پاسخگویی به والدین گرامی، همکاران آموزشی و
                متقاضیان ثبت‌نام است.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Clock className="h-4 w-4 text-teal-700" />
                    <span>ساعات فعالیت مدرسه</span>
                  </div>
                  <p className="mt-2 text-xs leading-6 text-slate-600 tabular-nums">
                    شنبه تا چهارشنبه: ۰۷:۳۰ تا ۱۴:۰۰
                    <br />
                    امور اداری و دبیرخانه: ۰۸:۰۰ تا ۱۳:۳۰
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Phone className="h-4 w-4 text-teal-700" />
                    <span>مراجعه و تماس با دفتر مدیریت</span>
                  </div>
                  <p className="mt-2 text-xs leading-6 text-slate-600">
                    برای دریافت نام کاربری و رمز عبور اختصاصی والدین و دانش‌آموزان یا هماهنگی جلسه حضوری، با واحد
                    مدیریت سامانه در دبیرخانه مدرسه هماهنگ فرمایید.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Mail className="h-4 w-4 text-violet-700" />
                    <span>مکاتبه امن درون‌سامانه‌ای</span>
                  </div>
                  <p className="mt-2 text-xs leading-6 text-slate-600">
                    والدین گرامی پس از ورود به پنل اولیا می‌توانند درخواست جلسه حضوری، مرخصی یا پیام مستقیم به
                    آموزگار، مشاور و مدیریت را ثبت نمایند.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Send className="h-4 w-4 text-amber-600" />
                    <span>ربات تلگرام مدرسه</span>
                  </div>
                  <p className="mt-2 text-xs leading-6 text-slate-600">
                    {botUsername ? (
                      <>
                        شناسه ربات فعال مدرسه:{' '}
                        <span dir="ltr" className="font-mono font-semibold text-slate-900">
                          @{botUsername.replace(/^@/, '')}
                        </span>
                        <br />
                        برای اتصال حساب خود، از تب ربات تلگرام داخل پنل کاربری اقدام کنید.
                      </>
                    ) : (
                      'اتصال ربات تلگرام پس از ورود به پنل اولیا یا آموزگار از بخش «ربات تلگرام» قابل انجام است.'
                    )}
                  </p>
                </div>
              </div>
            </section>
          </div>

          <aside className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Lock className="h-4 w-4 text-teal-700" />
                <span>نحوه دریافت حساب کاربری</span>
              </div>
              <p className="mt-3 text-xs leading-7 text-slate-600">
                به منظور حفظ امنیت اطلاعات دانش‌آموزان، امکان ثبت‌نام عمومی در سایت وجود ندارد. حساب کاربری هر
                آموزگار، ولی و دانش‌آموز به‌صورت فردی توسط مدیر {schoolName} ایجاد و فعال‌سازی می‌شود.
              </p>

              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <MapPin className="h-4 w-4 text-teal-700" />
                  <span>راهنمای والدین و دانش‌آموزان</span>
                </div>
                <ol className="mt-2 space-y-1.5 text-xs leading-6 text-slate-600 list-decimal list-inside">
                  <li>نام کاربری و رمز عبور اولیه را از دفتر مدرسه دریافت کنید.</li>
                  <li>از بخش «ورود به سامانه» وارد پروفایل اختصاصی خود شوید.</li>
                  <li>در صورت نیاز شناسه تلگرام را در پنل ثبت کنید تا گزارش‌ها دریافت شود.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoToLogin}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-700 cursor-pointer"
            >
              <span>ورود به پنل کاربری</span>
            </button>
          </aside>
        </div>
      )}

      {page === 'news' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-slate-600">
              اطلاعیه‌های عمومی و رویدادهای ثبت‌شده توسط مدیریت {schoolName} به‌صورت زنده از پایگاه داده مدرسه
              نمایش داده می‌شوند.
            </p>
            <button
              type="button"
              onClick={loadNews}
              disabled={newsLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${newsLoading ? 'animate-spin' : ''}`} />
              <span>به‌روزرسانی</span>
            </button>
          </div>

          {newsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800">
              {newsError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-7">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Newspaper className="h-5 w-5 text-teal-700" />
                <h2>اطلاعیه‌ها و اخبار مدرسه</h2>
                <span className="text-xs font-normal text-slate-500 tabular-nums">
                  ({toPersianDigits(announcements.length)} مورد)
                </span>
              </div>

              {newsLoading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                  در حال دریافت اخبار و اطلاعیه‌ها...
                </div>
              ) : announcements.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <p className="text-sm font-semibold text-slate-900">هنوز اطلاعیه عمومی ثبت نشده است</p>
                  <p className="mt-1.5 text-xs leading-6 text-slate-600">
                    پس از انتشار اطلاعیه‌های عمومی توسط مدیر مدرسه در پنل مدیریت، متن کامل و تاریخ شمسی آن‌ها به
                    صورت خودکار در این صفحه قرار می‌گیرد.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {announcements.map((item) => (
                    <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-teal-700">
                          {item.scopeType === 'emergency' ? 'اطلاعیه فوری مدرسه' : 'اطلاعیه عمومی مدرسه'}
                        </span>
                        <span className="tabular-nums">{item.dateJalali}</span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900">{item.title}</h3>
                      <p className="mt-2 text-sm leading-7 text-slate-600 whitespace-pre-line">{item.body}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Calendar className="h-5 w-5 text-amber-600" />
                <h2>تقویم و رویدادهای عمومی</h2>
                <span className="text-xs font-normal text-slate-500 tabular-nums">
                  ({toPersianDigits(events.length)} مورد)
                </span>
              </div>

              {newsLoading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                  در حال بارگذاری رویدادها...
                </div>
              ) : events.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <p className="text-sm font-semibold text-slate-900">رویداد عمومی ثبت نشده است</p>
                  <p className="mt-1.5 text-xs leading-6 text-slate-600">
                    برنامه‌های علمی، اردوهای مدرسه و همایش‌های والدین پس از ثبت در تقویم مدرسه در اینجا نمایش داده
                    می‌شوند.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {events.map((ev) => (
                    <article key={ev.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-violet-700">{ev.category}</span>
                        <span className="tabular-nums">{ev.dateJalali}</span>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-slate-900">{ev.title}</h3>
                      <p className="mt-1.5 text-xs leading-6 text-slate-600">{ev.description}</p>
                      {ev.timeRange && (
                        <p className="mt-2 text-[11px] text-slate-500 tabular-nums">ساعت: {ev.timeRange}</p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
