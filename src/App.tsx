import { useCallback, useEffect, useState } from 'react';
import { Bell, LogOut } from 'lucide-react';
import { apiFetch, getSessionToken, setSessionToken } from './lib/apiClient';
import { LandingAuthView } from './components/LandingAuthView';
import { AdminDashboard } from './components/AdminDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { ParentDashboard } from './components/ParentDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { OfflineBanner, PWAInstallButton } from './components/PWAControls';
import { formatJalaliLong, toPersianDigits } from './lib/jalali';

interface MeResponse {
  user: {
    id: number;
    username: string;
    email: string;
    fullName: string;
    primaryRole: string;
    effectiveRole: string;
    avatarUrl: string | null;
  };
  settings: {
    schoolName: string;
    academicYearTitle: string;
    notifyOnAbsence: boolean;
    aiAssistantEnabled: boolean;
    mediaConsentDefault: boolean;
  } | null;
  notifications: Array<{
    id: number;
    title: string;
    body: string;
    category: string;
    isRead: boolean;
  }>;
  todayJalali: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'مدیر مدرسه',
  teacher: 'آموزگار',
  parent: 'اولیا',
  student: 'دانش‌آموز',
  counselor: 'مشاور مدرسه',
  coordinator: 'معاون آموزشی',
  financial: 'مسئول مالی',
  secretary: 'منشی دبیرخانه',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [me, setMe] = useState<MeResponse | null>(null);
  const [adminTab, setAdminTab] = useState('users');
  const [showNotifications, setShowNotifications] = useState(false);

  const [publicInfo, setPublicInfo] = useState({
    schoolName: 'دبستان دخترانه هوشمند شیده',
    academicYearTitle: '۱۴۰۵-۱۴۰۶',
    todayJalali: formatJalaliLong(new Date()),
    needsAdminSetup: false,
    botUsername: '',
  });

  const loadPublicInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/public/school-info');
      if (res.ok) {
        const d = await res.json();
        setPublicInfo({
          schoolName: d.schoolName || 'دبستان دخترانه هوشمند شیده',
          academicYearTitle: d.academicYearTitle || '۱۴۰۵-۱۴۰۶',
          todayJalali: formatJalaliLong(new Date()),
          needsAdminSetup: Boolean(d.needsAdminSetup),
          botUsername: d.botUsername || '',
        });
      }
    } catch {
      // keep fallback metadata if offline
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    loadPublicInfo();
  }, [loadPublicInfo]);

  const loadMe = useCallback(async () => {
    if (!getSessionToken()) {
      setMe(null);
      return;
    }
    try {
      setAuthError(null);
      const data = await apiFetch<MeResponse>('/api/me');
      setMe(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در دریافت اطلاعات حساب';
      setAuthError(message);
      setSessionToken(null);
      setMe(null);
    }
  }, []);

  const handleLogin = async (username: string, password: string) => {
    try {
      setSubmitting(true);
      setAuthError(null);
      const res = await apiFetch<{ token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setSessionToken(res.token);
      await loadMe();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ورود انجام نشد');
      setSessionToken(null);
      setMe(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (
    fullName: string,
    username: string,
    password: string
  ) => {
    try {
      setSubmitting(true);
      setAuthError(null);
      const res = await apiFetch<{ token: string }>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({ fullName, username, password }),
      });
      setSessionToken(res.token);
      setPublicInfo((prev) => ({ ...prev, needsAdminSetup: false }));
      await loadMe();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'راه‌اندازی حساب مدیر انجام نشد');
      setSessionToken(null);
      setMe(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    try {
      if (getSessionToken()) {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore logout transport error
    } finally {
      setSessionToken(null);
      setMe(null);
      setShowNotifications(false);
      await loadPublicInfo();
    }
  };

  const handleMarkNotifRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await loadMe();
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-600">
        در حال بارگذاری سامانه...
      </div>
    );
  }

  if (!me) {
    return (
      <>
        <LandingAuthView
          schoolName={publicInfo.schoolName}
          todayJalali={publicInfo.todayJalali}
          academicYearTitle={publicInfo.academicYearTitle}
          needsAdminSetup={publicInfo.needsAdminSetup}
          botUsername={publicInfo.botUsername}
          onLogin={handleLogin}
          onBootstrapAdmin={handleBootstrapAdmin}
          submitting={submitting}
          authError={authError}
        />
        <OfflineBanner />
      </>
    );
  }

  const effectiveRole = me.user.effectiveRole;
  const unreadCount = me.notifications.filter((n) => !n.isRead).length;
  const schoolTitle = me.settings?.schoolName || publicInfo.schoolName;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-lg">
            {schoolTitle}
          </span>

          <div className="hidden lg:flex items-center gap-6 text-xs font-medium text-slate-600">
            <span className="whitespace-nowrap shrink-0">{formatJalaliLong(new Date())}</span>
            <span className="whitespace-nowrap shrink-0">
              {me.user.fullName} ({me.user.username})
            </span>
            <span className="whitespace-nowrap shrink-0">
              نقش: {ROLE_LABELS[effectiveRole] || effectiveRole}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label="اعلان‌ها"
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              <span className="tabular-nums">{toPersianDigits(unreadCount)}</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      {showNotifications && (
        <div className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-6 py-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">مرکز اعلان‌ها</h3>
              <button
                type="button"
                onClick={() => setShowNotifications(false)}
                className="text-xs text-slate-500 underline cursor-pointer"
              >
                بستن
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {me.notifications.length === 0 ? (
                <p className="py-3 text-xs text-slate-500">اعلان جدیدی ثبت نشده است.</p>
              ) : (
                me.notifications.map((n) => (
                  <div key={n.id} className="flex items-center justify-between gap-4 py-2.5">
                    <div>
                      <p className={`text-xs font-semibold ${n.isRead ? 'text-slate-500' : 'text-slate-900'}`}>
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-600">{n.body}</p>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkNotifRead(n.id)}
                        className="text-xs font-medium text-teal-700 underline whitespace-nowrap cursor-pointer"
                      >
                        خواندم
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {(effectiveRole === 'admin' ||
          effectiveRole === 'coordinator' ||
          effectiveRole === 'counselor' ||
          effectiveRole === 'secretary') && (
          <AdminDashboard
            activeTab={adminTab}
            onTabChange={setAdminTab}
            settings={me.settings}
            onRefreshShell={loadMe}
          />
        )}

        {effectiveRole === 'teacher' && <TeacherDashboard />}

        {(effectiveRole === 'parent' || effectiveRole === 'financial') && <ParentDashboard />}

        {effectiveRole === 'student' && <StudentDashboard />}
      </main>

      <OfflineBanner />
    </div>
  );
}
