import React, { useState } from 'react';
import { BarChart3, BookMarked, FlaskConical, KeyRound, Lock, User, Users } from 'lucide-react';
import { PWAInstallButton } from './PWAControls';
import { LandingPublicPages, PublicPageKey } from './LandingPublicPages';

interface LandingAuthViewProps {
  schoolName: string;
  todayJalali: string;
  academicYearTitle: string;
  needsAdminSetup: boolean;
  botUsername?: string;
  onLogin: (username: string, password: string) => Promise<void>;
  onBootstrapAdmin: (fullName: string, username: string, password: string) => Promise<void>;
  submitting: boolean;
  authError: string | null;
}

export const LandingAuthView: React.FC<LandingAuthViewProps> = ({
  schoolName,
  todayJalali,
  academicYearTitle,
  needsAdminSetup,
  botUsername,
  onLogin,
  onBootstrapAdmin,
  submitting,
  authError,
}) => {
  const [activePage, setActivePage] = useState<PublicPageKey>('home');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [adminFullName, setAdminFullName] = useState('');
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    await onLogin(username, password);
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (adminPassword.length < 8) {
      setLocalError('رمز عبور مدیر باید حداقل ۸ کاراکتر باشد.');
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setLocalError('رمز عبور و تکرار آن یکسان نیست.');
      return;
    }
    await onBootstrapAdmin(adminFullName, adminUsername, adminPassword);
  };

  const handleNavigate = (page: PublicPageKey) => {
    setActivePage(page);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const displayError = localError || authError;

  const navLinkClass = (page: PublicPageKey) =>
    `transition-colors whitespace-nowrap shrink-0 py-1 ${
      activePage === page
        ? 'text-teal-700 font-semibold border-b-2 border-teal-600'
        : 'text-slate-600 hover:text-teal-700'
    }`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('home');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {schoolName}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#sections"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate('sections');
              }}
              className={navLinkClass('sections')}
            >
              بخش‌های سایت
            </a>
            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate('about');
              }}
              className={navLinkClass('about')}
            >
              درباره دبستان
            </a>
            <a
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate('contact');
              }}
              className={navLinkClass('contact')}
            >
              ارتباط با ما
            </a>
            <a
              href="#news"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate('news');
              }}
              className={navLinkClass('news')}
            >
              اخبار
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <a
              href="#auth-panel"
              onClick={(e) => {
                if (activePage !== 'home') {
                  e.preventDefault();
                  handleNavigate('home');
                }
              }}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700 whitespace-nowrap shrink-0"
            >
              {needsAdminSetup ? 'راه‌اندازی مدیر' : 'ورود به سامانه'}
            </a>
          </div>
        </div>

        <div className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs font-medium">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap cursor-pointer ${
              activePage === 'home' ? 'bg-teal-600 text-white' : 'text-slate-600'
            }`}
          >
            ورود به سامانه
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('sections')}
            className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap cursor-pointer ${
              activePage === 'sections' ? 'bg-teal-600 text-white' : 'text-slate-600'
            }`}
          >
            بخش‌های سایت
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('about')}
            className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap cursor-pointer ${
              activePage === 'about' ? 'bg-teal-600 text-white' : 'text-slate-600'
            }`}
          >
            درباره دبستان
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('contact')}
            className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap cursor-pointer ${
              activePage === 'contact' ? 'bg-teal-600 text-white' : 'text-slate-600'
            }`}
          >
            ارتباط با ما
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('news')}
            className={`px-2.5 py-1.5 rounded-lg whitespace-nowrap cursor-pointer ${
              activePage === 'news' ? 'bg-teal-600 text-white' : 'text-slate-600'
            }`}
          >
            اخبار
          </button>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-6 py-10">
        {activePage !== 'home' ? (
          <LandingPublicPages
            page={activePage}
            schoolName={schoolName}
            academicYearTitle={academicYearTitle}
            todayJalali={todayJalali}
            botUsername={botUsername}
            onGoToLogin={() => handleNavigate('home')}
          />
        ) : (
          <>
            <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
              <div
                id="auth-panel"
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-8 lg:col-span-6"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>پایه‌های اول تا ششم ابتدایی</span>
                    <span aria-hidden="true">·</span>
                    <span>سال تحصیلی {academicYearTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>{todayJalali}</span>
                  </div>

                  <h1 className="mt-4 text-2xl font-bold leading-snug text-slate-900 text-balance lg:text-3xl">
                    {needsAdminSetup
                      ? `راه‌اندازی نخستین حساب مدیر ${schoolName}`
                      : `ورود به سامانه هوشمند ${schoolName}`}
                  </h1>

                  <p className="mt-2.5 text-sm leading-7 text-slate-600">
                    {needsAdminSetup
                      ? 'هیچ کاربری در سامانه ثبت نشده است. برای شروع، نام کاربری و رمز عبور مدیر سامانه را تعریف کنید تا سپس دسترسی معلمان، اولیا و دانش‌آموزان را به‌صورت فردی ایجاد نمایید.'
                      : 'ورود صرفاً با نام کاربری و رمز عبور اختصاصی که توسط مدیر مدرسه برای شما تعریف شده است انجام می‌شود.'}
                  </p>

                  {displayError && (
                    <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                      {displayError}
                    </div>
                  )}

                  {needsAdminSetup ? (
                    <form onSubmit={handleSetupSubmit} className="mt-6 space-y-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">نام و نام خانوادگی مدیر</label>
                        <input
                          type="text"
                          placeholder="مثلاً: مریم رضایی"
                          value={adminFullName}
                          onChange={(e) => setAdminFullName(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">
                          نام کاربری مدیر (حروف انگلیسی و عدد)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          autoComplete="username"
                          placeholder="admin"
                          value={adminUsername}
                          onChange={(e) => setAdminUsername(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-left font-mono focus:border-teal-600 focus:outline-none"
                          required
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            رمز عبور (حداقل ۸ کاراکتر)
                          </label>
                          <input
                            type="password"
                            dir="ltr"
                            autoComplete="new-password"
                            value={adminPassword}
                            onChange={(e) => setAdminPassword(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-left focus:border-teal-600 focus:outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700">تکرار رمز عبور</label>
                          <input
                            type="password"
                            dir="ltr"
                            autoComplete="new-password"
                            value={adminConfirmPassword}
                            onChange={(e) => setAdminConfirmPassword(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-left focus:border-teal-600 focus:outline-none"
                            required
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
                      >
                        <KeyRound className="h-4 w-4" />
                        <span>{submitting ? 'در حال ثبت...' : 'ایجاد حساب مدیر و ورود به پنل'}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">نام کاربری</label>
                        <div className="relative mt-1">
                          <User className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-slate-400" />
                          <input
                            type="text"
                            dir="ltr"
                            autoComplete="username"
                            placeholder="username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 pr-10 pl-3 py-2.5 text-sm text-left font-mono focus:border-teal-600 focus:outline-none"
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">رمز عبور</label>
                        <div className="relative mt-1">
                          <Lock className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-slate-400" />
                          <input
                            type="password"
                            dir="ltr"
                            autoComplete="current-password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 pr-10 pl-3 py-2.5 text-sm text-left focus:border-teal-600 focus:outline-none"
                            required
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
                      >
                        <KeyRound className="h-4 w-4" />
                        <span>{submitting ? 'در حال بررسی...' : 'ورود با نام کاربری و رمز عبور'}</span>
                      </button>
                    </form>
                  )}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-6">
                <img
                  src="/src/assets/images/school_hero_banner_1796643092058.jpg"
                  alt="کتابخانه و حیاط روشن دبستان دخترانه هوشمند شیده"
                  referrerPolicy="no-referrer"
                  className="h-72 w-full object-cover lg:h-full"
                />
              </div>
            </section>

            <section id="site-sections" className="mt-10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">آشنایی با بخش‌های سایت</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    مروری بر ابزارهای مدیریت مدرسه، میز کار آموزگار، آزمایشگاه علوم، کتابخانه دیجیتالی و ربات
                    تلگرام در {schoolName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigate('sections')}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-slate-50 cursor-pointer"
                >
                  مشاهده توضیح کامل بخش‌های سایت
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <BarChart3 className="h-5 w-5 text-teal-700" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">مدیریت و گزارش عملکرد</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    تعریف دسترسی تک‌تک افراد، مدیریت کلاس‌های پایه‌های ۱ تا ۶ و گزارش تجمیعی از داده‌های معلم‌ها.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <Users className="h-5 w-5 text-violet-700" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">میز کار آموزگار و داشبورد فردی</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    انتخاب هر دانش‌آموز در پروفایل معلم برای مشاهده داشبورد پیشرفت، حضور، تکالیف و ارزیابی توصیفی.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <FlaskConical className="h-5 w-5 text-amber-600" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">آزمایشگاه انیمیشنی و سوالات</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    آزمایشگاه‌های انیمیشنی علوم پایه‌های اول تا ششم و طراحی نمونه سوال با APIهای رایگان و پولی.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <BookMarked className="h-5 w-5 text-teal-700" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900">کتابخانه دیجیتال و ربات تلگرام</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    مخزن کتب علوم و داستان‌های علمی همراه با ارسال و دریافت گزارش از طریق ربات تلگرام مدرسه.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
