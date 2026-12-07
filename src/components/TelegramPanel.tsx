import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Link2, Send, Trash2, ArrowDownLeft, ArrowUpRight, Settings2 } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toPersianDigits } from '../lib/jalali';

interface TelegramStatusResponse {
  settings: {
    id: number;
    botUsername: string;
    isEnabled: boolean;
    sendDailyAttendance: boolean;
    sendHomeworkAlerts: boolean;
    sendPerformanceReports: boolean;
    allowInboundMessages: boolean;
    defaultAdminChatId: string;
  } | null;
  readiness: {
    tokenConfigured: boolean;
    webhookSecretConfigured: boolean;
  };
  links: Array<{
    id: number;
    userId: number | null;
    studentId: number | null;
    role: string;
    chatId: string;
    displayLabel: string;
    isActive: boolean;
  }>;
  recentMessages: Array<{
    id: number;
    direction: string;
    chatId: string;
    senderName: string;
    senderRole: string;
    messageType: string;
    messageText: string;
    status: string;
    createdAt: string;
  }>;
}

interface StudentOption {
  id: number;
  firstName: string;
  lastName: string;
  studentCode: string;
  classTitle?: string;
}

interface TelegramPanelProps {
  mode: 'admin' | 'teacher' | 'parent';
  students?: StudentOption[];
  defaultSelectedStudentId?: number | null;
}

export const TelegramPanel: React.FC<TelegramPanelProps> = ({
  mode,
  students = [],
  defaultSelectedStudentId = null,
}) => {
  const [data, setData] = useState<TelegramStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Settings form (admin)
  const [botUsername, setBotUsername] = useState('');
  const [defaultAdminChatId, setDefaultAdminChatId] = useState('');

  // Link chat form
  const [chatIdInput, setChatIdInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [linkRole, setLinkRole] = useState(mode === 'parent' ? 'parent' : 'parent');
  const [linkStudentId, setLinkStudentId] = useState(
    defaultSelectedStudentId ? String(defaultSelectedStudentId) : ''
  );

  // Send Report form (admin / teacher)
  const [reportStudentId, setReportStudentId] = useState(
    defaultSelectedStudentId ? String(defaultSelectedStudentId) : ''
  );
  const [recipientScope, setRecipientScope] = useState<'student_linked' | 'parent' | 'teacher' | 'admin' | 'all'>('student_linked');
  const [targetChatOverride, setTargetChatOverride] = useState('');
  const [customReportMsg, setCustomReportMsg] = useState('');
  const [sendingReport, setSendingReport] = useState(false);

  // Inbound Data / Message Ingest form (admin / teacher)
  const [ingestChatId, setIngestChatId] = useState('tg-parent-101');
  const [ingestSender, setIngestSender] = useState('ولی دانش‌آموز');
  const [ingestText, setIngestText] = useState('');
  const [ingesting, setIngesting] = useState(false);

  const loadTelegram = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<TelegramStatusResponse>('/api/telegram/status');
      setData(res);
      if (res.settings) {
        setBotUsername(res.settings.botUsername || '');
        setDefaultAdminChatId(res.settings.defaultAdminChatId || '');
      }
      if (!linkStudentId && students.length > 0) {
        setLinkStudentId(String(students[0].id));
      }
      if (!reportStudentId && students.length > 0) {
        setReportStudentId(String(students[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری وضعیت ربات تلگرام');
    } finally {
      setLoading(false);
    }
  }, [linkStudentId, reportStudentId, students]);

  useEffect(() => {
    loadTelegram();
  }, [loadTelegram]);

  useEffect(() => {
    if (defaultSelectedStudentId) {
      setReportStudentId(String(defaultSelectedStudentId));
      setLinkStudentId(String(defaultSelectedStudentId));
    }
  }, [defaultSelectedStudentId]);

  const handleSaveSettings = async (
    patch?: Partial<NonNullable<TelegramStatusResponse['settings']>>
  ) => {
    try {
      setError(null);
      await apiFetch('/api/admin/telegram/settings', {
        method: 'PATCH',
        body: JSON.stringify(
          patch || {
            botUsername,
            defaultAdminChatId,
          }
        ),
      });
      setNotice('تنظیمات ربات تلگرام ذخیره شد.');
      await loadTelegram();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات تلگرام');
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await apiFetch('/api/telegram/links', {
        method: 'POST',
        body: JSON.stringify({
          chatId: chatIdInput,
          displayLabel: labelInput || 'حساب متصل‌شده تلگرام',
          role: mode === 'admin' ? linkRole : mode,
          studentId: linkStudentId ? Number(linkStudentId) : null,
        }),
      });
      setChatIdInput('');
      setLabelInput('');
      setNotice('شناسه چت تلگرام با موفقیت متصل شد.');
      await loadTelegram();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت اتصال تلگرام');
    }
  };

  const handleDeleteLink = async (id: number) => {
    try {
      await apiFetch(`/api/telegram/links/${id}`, { method: 'DELETE' });
      await loadTelegram();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در حذف اتصال');
    }
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSendingReport(true);
      setError(null);
      setNotice(null);
      const res = await apiFetch<{
        sentCount: number;
        results: Array<{ status: string; deliveryNote: string }>;
      }>('/api/telegram/send-report', {
        method: 'POST',
        body: JSON.stringify({
          studentId: reportStudentId ? Number(reportStudentId) : undefined,
          recipientScope: recipientScope === 'student_linked' ? undefined : recipientScope,
          targetChatIds: targetChatOverride.trim() ? [targetChatOverride.trim()] : undefined,
          customMessage: customReportMsg,
        }),
      });
      const firstNote = res.results[0]?.deliveryNote || '';
      setNotice(`گزارش برای ${toPersianDigits(res.sentCount)} گیرنده پردازش شد. ${firstNote}`);
      setCustomReportMsg('');
      await loadTelegram();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال گزارش تلگرامی');
    } finally {
      setSendingReport(false);
    }
  };

  const handleIngestTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingestText.trim()) return;
    try {
      setIngesting(true);
      setError(null);
      const res = await apiFetch<{ summary: string }>('/api/telegram/ingest', {
        method: 'POST',
        body: JSON.stringify({
          chatId: ingestChatId,
          senderName: ingestSender,
          text: ingestText,
        }),
      });
      setNotice(res.summary);
      setIngestText('');
      await loadTelegram();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ورود پیام تلگرامی');
    } finally {
      setIngesting(false);
    }
  };

  if (loading && !data) {
    return <div className="h-48 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">در حال بارگذاری ماژول ربات تلگرام...</div>;
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline cursor-pointer">
            بستن
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-900">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
            بستن
          </button>
        </div>
      )}

      {/* Status Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Bot className="w-5 h-5 text-sky-600" />
            درگاه هوشمند ربات تلگرام (ارسال گزارش و دریافت داده)
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            ارسال خودکار گزارش حضور، تکالیف و عملکرد به والدین، آموزگاران و مدیر + ثبت پیام‌ها و داده‌های ورودی از تلگرام
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          <div className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            وضعیت توکن ربات در سرور:{' '}
            <strong className={data?.readiness.tokenConfigured ? 'text-emerald-700' : 'text-amber-700'}>
              {data?.readiness.tokenConfigured
                ? 'متصل (TELEGRAM_BOT_TOKEN)'
                : 'تنظیم‌نشده (ذخیره در صندوق داخلی)'}
            </strong>
          </div>
          <div className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            وب‌هوک امن:{' '}
            <strong className={data?.readiness.webhookSecretConfigured ? 'text-emerald-700' : 'text-slate-600'}>
              {data?.readiness.webhookSecretConfigured ? 'فعال' : 'نیازمند TELEGRAM_WEBHOOK_SECRET'}
            </strong>
          </div>
        </div>
      </div>

      {/* Admin Bot Settings */}
      {mode === 'admin' && data?.settings && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-slate-600" />
            تنظیمات کلان ربات تلگرام (بدون نیاز به نمایش توکن)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">شناسه کاربری ربات (Bot Username)</label>
              <input
                type="text"
                dir="ltr"
                placeholder="shokoofeha_school_bot"
                value={botUsername}
                onChange={(e) => setBotUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-left font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">شناسه چت پیش‌فرض مدیر (Admin Chat ID)</label>
              <input
                type="text"
                dir="ltr"
                placeholder="مثلاً 123456789"
                value={defaultAdminChatId}
                onChange={(e) => setDefaultAdminChatId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-left font-mono"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => handleSaveSettings()}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                ذخیره تنظیمات شناسه ربات
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-2 border-t border-slate-100 text-xs">
            {[
              { key: 'isEnabled', label: 'فعال بودن ربات' },
              { key: 'sendDailyAttendance', label: 'گزارش غیبت روزانه' },
              { key: 'sendHomeworkAlerts', label: 'هشدار تکالیف' },
              { key: 'sendPerformanceReports', label: 'کارنامه و عملکرد' },
              { key: 'allowInboundMessages', label: 'ورود داده از تلگرام' },
            ].map((item) => {
              const checked = Boolean(
                data.settings?.[item.key as keyof NonNullable<TelegramStatusResponse['settings']>]
              );
              return (
                <label key={item.key} className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => handleSaveSettings({ [item.key]: e.target.checked })}
                    className="h-4 w-4 accent-sky-600"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Link Telegram Chat ID */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Link2 className="w-4 h-4 text-teal-600" />
            اتصال حساب تلگرام (Chat ID)
          </h4>
          <form onSubmit={handleCreateLink} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                dir="ltr"
                required
                placeholder="Chat ID (مثلاً 987654321)"
                value={chatIdInput}
                onChange={(e) => setChatIdInput(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-left font-mono"
              />
              <input
                type="text"
                required
                placeholder="نام نمایشی (مثلاً ولی آوا)"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {mode === 'admin' && (
                <select
                  value={linkRole}
                  onChange={(e) => setLinkRole(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="parent">ولی دانش‌آموز</option>
                  <option value="teacher">آموزگار</option>
                  <option value="admin">مدیر مدرسه</option>
                </select>
              )}
              {students.length > 0 && (
                <select
                  value={linkStudentId}
                  onChange={(e) => setLinkStudentId(e.target.value)}
                  className={`rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs ${
                    mode !== 'admin' ? 'col-span-2' : ''
                  }`}
                >
                  <option value="">بدون اتصال به دانش‌آموز خاص</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.firstName} {st.lastName} ({st.studentCode})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-700 cursor-pointer"
            >
              ثبت و اتصال شناسه تلگرام
            </button>
          </form>

          <div className="border-t border-slate-100 pt-3 space-y-2 max-h-56 overflow-y-auto">
            <p className="text-xs font-semibold text-slate-700">شناسه‌های متصل‌شده:</p>
            {data?.links.length === 0 ? (
              <p className="text-xs text-slate-500">هنوز شناسه تلگرامی ثبت نشده است.</p>
            ) : (
              data?.links.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-100 bg-slate-50 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{l.displayLabel}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Chat: {l.chatId} · نقش: {l.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteLink(l.id)}
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                    aria-label="حذف اتصال"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Send Report & Inbound Data */}
        {mode !== 'parent' && (
          <div className="lg:col-span-7 space-y-5">
            {/* Send Outbound Report */}
            <form
              onSubmit={handleSendReport}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-sky-600" />
                ارسال گزارش به تلگرام (والدین / مدیریت / آموزگار)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <select
                  value={reportStudentId}
                  onChange={(e) => setReportStudentId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="">گزارش متنی عمومی (بدون دانش‌آموز)</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      گزارش {st.firstName} {st.lastName} ({st.studentCode})
                    </option>
                  ))}
                </select>
                <select
                  value={recipientScope}
                  onChange={(e) => setRecipientScope(e.target.value as typeof recipientScope)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="student_linked">چت‌های متصل به دانش‌آموز</option>
                  <option value="parent">همه والدین متصل</option>
                  <option value="teacher">همه آموزگاران متصل</option>
                  <option value="admin">مدیریت مدرسه</option>
                  <option value="all">همه گیرندگان متصل</option>
                </select>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="یا Chat ID مستقیم (اختیاری)"
                  value={targetChatOverride}
                  onChange={(e) => setTargetChatOverride(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-left font-mono"
                />
              </div>
              <textarea
                rows={2}
                placeholder="یادداشت تکمیلی همراه با گزارش عملکرد (اختیاری اگر دانش‌آموز انتخاب شده باشد)..."
                value={customReportMsg}
                onChange={(e) => setCustomReportMsg(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={sendingReport}
                className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
              >
                {sendingReport ? 'در حال ارسال...' : 'ارسال گزارش در تلگرام'}
              </button>
            </form>

            {/* Ingest / Receive Messages & Data from Telegram */}
            <form
              onSubmit={handleIngestTelegram}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                وارد کردن پیام و داده از طریق بات تلگرام
              </h4>
              <p className="text-[11px] text-slate-500">
                دستورات خودکار قابل پردازش: <code className="bg-slate-100 px-1 rounded">/absent STD-101 علت</code> (ثبت غیبت)،{' '}
                <code className="bg-slate-100 px-1 rounded">/note STD-101 متن مشاهده</code> (ثبت مشاهده کلاسی)،{' '}
                <code className="bg-slate-100 px-1 rounded">/report STD-101</code> (دریافت کارنامه) یا پیام آزاد.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  dir="ltr"
                  placeholder="Chat ID فرستنده"
                  value={ingestChatId}
                  onChange={(e) => setIngestChatId(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-left font-mono"
                />
                <input
                  type="text"
                  placeholder="نام فرستنده"
                  value={ingestSender}
                  onChange={(e) => setIngestSender(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {students[0] && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setIngestText(`/absent ${students[0].studentCode} به دلیل سرماخوردگی امروز غایب است`)
                      }
                      className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      الگو: اعلام غیبت
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setIngestText(`/note ${students[0].studentCode} آزمایش علوم را با دقت بسیار خوب انجام داد`)
                      }
                      className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      الگو: ورود مشاهده آموزشی
                    </button>
                    <button
                      type="button"
                      onClick={() => setIngestText(`/report ${students[0].studentCode}`)}
                      className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      الگو: درخواست گزارش
                    </button>
                  </>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="متن پیام یا دستور تلگرامی..."
                  value={ingestText}
                  onChange={(e) => setIngestText(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={ingesting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {ingesting ? 'در حال ثبت...' : 'پردازش و ورود داده'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Recent Telegram Messages Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h4 className="text-sm font-bold text-slate-900">تاریخچه تبادلات ربات تلگرام (ارسالی و دریافتی)</h4>
        {data?.recentMessages.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">هنوز پیامی از طریق ربات تلگرام ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {data?.recentMessages.map((msg) => (
              <div key={msg.id} className="py-3 flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                    {msg.direction === 'inbound' ? (
                      <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <ArrowUpRight className="w-3.5 h-3.5 text-sky-600" />
                    )}
                    {msg.direction === 'inbound' ? 'ورودی از تلگرام' : 'ارسالی از سامانه'} · {msg.senderName}
                  </span>
                  <span className="font-mono">
                    Chat: {msg.chatId} · وضعیت: {msg.status}
                  </span>
                </div>
                <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {msg.messageText}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
