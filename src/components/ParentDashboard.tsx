import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Beaker,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  CreditCard,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { formatToman, toPersianDigits } from '../lib/jalali';
import { TelegramPanel } from './TelegramPanel';
import { ScienceLabsModule } from './ScienceLabsModule';
import { DigitalLibraryModule } from './DigitalLibraryModule';

interface ParentChild {
  id: number;
  firstName: string;
  lastName: string;
  classTitle: string;
  studentCode: string;
  avatarUrl: string;
  starsCount: number;
  attendance: Array<{ id: number; dateJalali: string; status: string; note: string }>;
  homeworks: Array<{
    id: number;
    title: string;
    subjectTitle: string;
    dueDateJalali: string;
    submission?: { status: string; teacherFeedback: string; descriptiveLevel: string };
  }>;
  observations: Array<{
    id: number;
    domain: string;
    indicator: string;
    observationText: string;
    dateJalali: string;
  }>;
  rewards: Array<{
    id: number;
    category: string;
    badgeTitle: string;
    points: number;
    note: string;
  }>;
  financials: Array<{
    id: number;
    title: string;
    category: string;
    amountToman: number;
    paidToman: number;
    status: string;
    dueDateJalali: string;
    receiptCode: string;
  }>;
}

interface ParentOverviewData {
  children: ParentChild[];
  announcements: Array<{
    id: number;
    title: string;
    body: string;
    scopeType: string;
    requiresAck: boolean;
    dateJalali: string;
    ack: { status: string } | null;
  }>;
  events: Array<{
    id: number;
    title: string;
    description: string;
    category: string;
    dateJalali: string;
    timeRange: string;
    requiredMaterials: string;
  }>;
  messages: Array<{
    id: number;
    requestType: string;
    recipientRole: string;
    subject: string;
    body: string;
    status: string;
    replyText: string;
  }>;
}

const ATTENDANCE_FA: Record<string, string> = {
  present: 'حاضر در کلاس',
  late: 'تاخیر در ورود',
  absent: 'غایب',
  early_leave: 'خروج زودهنگام',
};

export const ParentDashboard: React.FC = () => {
  const [data, setData] = useState<ParentOverviewData | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState('daily');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Messaging / Meeting Request form
  const [recipientRole, setRecipientRole] = useState('teacher');
  const [requestType, setRequestType] = useState('meeting_request');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [preferredDate, setPreferredDate] = useState('۱۴۰۵/۰۹/۲۷');

  // Parent AI Guidance
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<ParentOverviewData>('/api/parent/overview');
      setData(res);
      if (res.children.length > 0 && !selectedChildId) {
        setSelectedChildId(res.children[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری داشبورد اولیا');
    } finally {
      setLoading(false);
    }
  }, [selectedChildId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleAckAnnouncement = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/parent/announcements/${id}/ack`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setFeedback('تاییدیه شما با موفقیت ثبت شد.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت تاییدیه');
    }
  };

  const handleSendMessage = async (e: React.FormEvent, childId: number) => {
    e.preventDefault();
    try {
      await apiFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientRole,
          requestType,
          studentId: childId,
          subject: msgSubject,
          body: msgBody,
          preferredDateJalali: requestType === 'meeting_request' ? preferredDate : '',
        }),
      });
      setMsgSubject('');
      setMsgBody('');
      setFeedback('پیام یا درخواست شما بدون نیاز به اشتراک‌گذاری شماره شخصی در سامانه ثبت شد.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال پیام');
    }
  };

  const handleParentAi = async (e: React.FormEvent, child: ParentChild) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    try {
      setAiLoading(true);
      setError(null);
      const latestObs = child.observations
        .slice(0, 2)
        .map((o) => `${o.domain}: ${o.indicator}`)
        .join('، ');
      const res = await apiFetch<{ reply: string }>('/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({
          feature: 'parent_guidance',
          prompt: aiPrompt,
          anonymizedContext: `کلاس: ${child.classTitle}، مشاهدات اخیر: ${latestObs || 'ثبت‌نشده'}`,
        }),
      });
      setAiResponse(res.reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت راهنمای آموزشی');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading && !data) {
    return <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />;
  }

  if (!data || data.children.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-base font-semibold text-slate-900">پرونده دانش‌آموز متصل یافت نشد</p>
        <p className="mt-2 text-sm text-slate-500">
          لطفاً از طریق دبیرخانه مدرسه اتصال حساب کاربری اولیا به فرزند خود را تکمیل فرمایید.
        </p>
      </div>
    );
  }

  const activeChild =
    data.children.find((c) => c.id === selectedChildId) || data.children[0];
  const latestAttendance = activeChild.attendance[0];

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs underline cursor-pointer">
            بستن
          </button>
        </div>
      )}
      {feedback && (
        <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
            بستن
          </button>
        </div>
      )}

      {/* Calm Child Profile & Multi-child Switcher */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <img
            src={activeChild.avatarUrl}
            alt={activeChild.firstName}
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-full border border-slate-200 object-cover"
          />
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {activeChild.firstName} {activeChild.lastName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              کلاس {activeChild.classTitle} · کد دانش‌آموزی {activeChild.studentCode} ·{' '}
              {toPersianDigits(activeChild.starsCount)} ستاره تلاش
            </p>
          </div>
        </div>

        {data.children.length > 1 && (
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {data.children.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => setSelectedChildId(child.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  child.id === activeChild.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {child.firstName} ({child.classTitle})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {[
          { id: 'daily', label: 'گزارش روزانه و تکالیف', icon: BookOpen },
          { id: 'progress', label: 'رشد توصیفی و دستاوردها', icon: Award },
          { id: 'messages', label: 'ارتباط با مربی و مشاور', icon: MessageSquare },
          { id: 'telegram', label: 'اتصال به ربات تلگرام', icon: Bot },
          { id: 'resources', label: 'آزمایشگاه علوم و کتابخانه', icon: Beaker },
          { id: 'calendar', label: 'اطلاعیه‌ها و تقویم مدرسه', icon: Calendar },
          { id: 'finance', label: 'امور مالی و سرویس', icon: CreditCard },
          { id: 'ai', label: 'راهنمای آموزشی خانواده', icon: Sparkles },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'daily' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-semibold text-slate-900">خلاصه آرام امروز</h3>
            <div className="mt-4 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <p className="text-xs text-slate-500">وضعیت حضور اخیر</p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {latestAttendance
                    ? `${ATTENDANCE_FA[latestAttendance.status] || latestAttendance.status} (${latestAttendance.dateJalali})`
                    : 'حضور عادی ثبت شده است'}
                </p>
                {latestAttendance?.note && (
                  <p className="mt-1 text-xs text-slate-600">{latestAttendance.note}</p>
                )}
              </div>

              <div className="border-b border-slate-100 pb-3">
                <p className="text-xs text-slate-500">تازه ترین بازخورد آموزگار</p>
                {activeChild.observations[0] ? (
                  <div className="mt-1">
                    <p className="text-sm font-medium text-teal-800">
                      {activeChild.observations[0].domain} — {activeChild.observations[0].indicator}
                    </p>
                    <p className="mt-1 text-xs leading-6 text-slate-600">
                      {activeChild.observations[0].observationText}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">مورد جدیدی ثبت نشده است.</p>
                )}
              </div>

              <div>
                <p className="text-xs text-slate-500">دستاورد تشویقی اخیر</p>
                {activeChild.rewards[0] ? (
                  <p className="mt-1 text-sm font-medium text-amber-700">
                    {activeChild.rewards[0].badgeTitle} (+{toPersianDigits(activeChild.rewards[0].points)} ستاره)
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">هنوز نشانی ثبت نشده است.</p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-semibold text-slate-900">تکالیف و فعالیت‌های کلاس</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {activeChild.homeworks.map((hw) => (
                <div key={hw.id} className="py-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {hw.subjectTitle} · مهلت {hw.dueDateJalali}
                    </span>
                    <span className={hw.submission ? 'font-medium text-emerald-700' : 'text-amber-700'}>
                      {hw.submission ? 'ارسال شده' : 'در انتظار انجام'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{hw.title}</p>
                  {hw.submission?.teacherFeedback && (
                    <p className="mt-2 rounded-lg bg-teal-50 p-2.5 text-xs text-teal-900">
                      پاسخ آموزگار ({hw.submission.descriptiveLevel}): {hw.submission.teacherFeedback}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'progress' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-semibold text-slate-900">ارزیابی توصیفی و نقاط قوت فردی</h3>
            <p className="mt-1 text-xs text-slate-500">
              گزارش پیشرفت بر پایه رشد فردی دانش‌آموز و بدون مقایسه رقابتی تنظیم شده است.
            </p>
            <div className="mt-4 divide-y divide-slate-100">
              {activeChild.observations.map((obs) => (
                <div key={obs.id} className="py-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {obs.domain} · {obs.dateJalali}
                    </span>
                    <span className="font-semibold text-teal-800">{obs.indicator}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-6 text-slate-700">{obs.observationText}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-semibold text-slate-900">نشان‌ها و تشویق‌های ثبت‌شده</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {activeChild.rewards.map((rw) => (
                <div key={rw.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{rw.badgeTitle}</span>
                    <span className="text-xs font-semibold text-amber-700 tabular-nums">
                      +{toPersianDigits(rw.points)} ستاره
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{rw.category}</p>
                  {rw.note && <p className="mt-1 text-xs text-slate-600">{rw.note}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'messages' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-semibold text-slate-900">ارسال پیام یا درخواست جلسه</h3>
            <p className="mt-1 text-xs text-slate-500">
              تمام گفتگوها درون سامانه امن مدرسه انجام می‌شود و نیازی به اشتراک‌گذاری شماره همراه شخصی نیست.
            </p>
            <form onSubmit={(e) => handleSendMessage(e, activeChild.id)} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={recipientRole}
                  onChange={(e) => setRecipientRole(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="teacher">آموزگار کلاس</option>
                  <option value="counselor">مشاور مدرسه</option>
                  <option value="admin">مدیریت و دبیرخانه</option>
                </select>
                <select
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="meeting_request">درخواست ملاقات</option>
                  <option value="message">پیام خصوصی</option>
                  <option value="admin_request">درخواست اداری</option>
                </select>
              </div>
              {requestType === 'meeting_request' && (
                <input
                  placeholder="تاریخ پیشنهادی (شمسی)"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              )}
              <input
                placeholder="موضوع پیام"
                value={msgSubject}
                onChange={(e) => setMsgSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <textarea
                rows={3}
                placeholder="متن پیام یا درخواست خود را بنویسید..."
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 cursor-pointer"
              >
                ارسال پیام
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-semibold text-slate-900">تاریخچه گفتگوها و درخواست‌ها</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.messages.map((m) => (
                <div key={m.id} className="py-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>مخاطب: {m.recipientRole === 'teacher' ? 'آموزگار' : m.recipientRole === 'counselor' ? 'مشاور' : 'مدیریت'}</span>
                    <span>{m.status === 'resolved' ? 'پاسخ داده‌شده' : 'در حال پیگیری'}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{m.subject}</p>
                  <p className="mt-1 text-xs leading-6 text-slate-600">{m.body}</p>
                  {m.replyText && (
                    <p className="mt-2 rounded-lg bg-teal-50 p-2.5 text-xs text-teal-900">
                      پاسخ مدرسه: {m.replyText}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <h3 className="text-base font-semibold text-slate-900">اطلاعیه‌ها و رضایت‌نامه‌های مدرسه</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.announcements.map((a) => (
                <div key={a.id} className="py-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{a.dateJalali}</span>
                    <span>{a.scopeType === 'consent' ? 'رضایت‌نامه' : 'اطلاعیه'}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{a.title}</p>
                  <p className="mt-1 text-xs leading-6 text-slate-600">{a.body}</p>
                  {a.requiresAck && (
                    <div className="mt-3">
                      {a.ack ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>تاییدشده توسط شما</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleAckAnnouncement(
                              a.id,
                              a.scopeType === 'consent' ? 'consented' : 'acknowledged'
                            )
                          }
                          className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700 cursor-pointer"
                        >
                          {a.scopeType === 'consent' ? 'تایید رضایت‌نامه' : 'اعلام مطالعه و تایید'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <h3 className="text-base font-semibold text-slate-900">رویدادهای پیش‌رو (تقویم شمسی)</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.events.map((ev) => (
                <div key={ev.id} className="py-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{ev.dateJalali}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.timeRange}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.category}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{ev.title}</p>
                  <p className="mt-1 text-xs text-slate-600">{ev.description}</p>
                  {ev.requiredMaterials && (
                    <p className="mt-1 text-xs text-teal-800">لوازم مورد نیاز: {ev.requiredMaterials}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'finance' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-semibold text-slate-900">وضعیت مالی، سرویس مدرسه و رسیدها</h3>
          <p className="mt-1 text-xs text-slate-500">
            نمایش شفاف صورت‌حساب‌های آموزشی و فوق‌برنامه (پرداخت آنلاین پس از اتصال درگاه بانکی فعال می‌شود).
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 font-medium">شرح</th>
                  <th className="py-2.5 font-medium">دسته‌بندی</th>
                  <th className="py-2.5 font-medium">مبلغ کل</th>
                  <th className="py-2.5 font-medium">سررسید</th>
                  <th className="py-2.5 font-medium">وضعیت / رسید</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeChild.financials.map((f) => (
                  <tr key={f.id}>
                    <td className="py-3 font-medium text-slate-900">{f.title}</td>
                    <td className="py-3 text-slate-600">{f.category}</td>
                    <td className="py-3 tabular-nums text-slate-900">{formatToman(f.amountToman)}</td>
                    <td className="py-3 tabular-nums text-slate-500">{f.dueDateJalali}</td>
                    <td className="py-3 text-xs">
                      {f.status === 'paid' ? (
                        <span className="font-medium text-emerald-700">
                          پرداخت‌شده · رسید {f.receiptCode}
                        </span>
                      ) : (
                        <span className="font-medium text-amber-700">در انتظار تسویه</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'ai' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-600" />
            <h3 className="text-base font-semibold text-slate-900">راهنمای هوشمند همراهی با فرزند در خانه</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            گزارش‌های توصیفی را به زبان ساده توضیح می‌دهد و تمرین‌های شاد خانوادگی پیشنهاد می‌کند.
          </p>

          <form onSubmit={(e) => handleParentAi(e, activeChild)} className="mt-4 space-y-3">
            <textarea
              rows={3}
              placeholder="سوال خود را بنویسید (مثلاً: چطور با دخترم مفهوم کسرها را در خانه با بازی تمرین کنم؟)"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={aiLoading}
                className="rounded-lg bg-violet-600 px-5 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-60 cursor-pointer"
              >
                {aiLoading ? 'در حال آماده‌سازی پاسخ...' : 'دریافت راهنمایی'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setAiPrompt('شاخص «بسیار خوب» در تفکر علمی یعنی چه و چطور در خانه کنجکاوی علمی را تقویت کنیم؟')
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                نمونه: تقویت تفکر علمی در خانه
              </button>
            </div>
          </form>

          {aiResponse && (
            <div className="mt-6 rounded-xl border border-violet-200 bg-violet-50/40 p-5">
              <div className="whitespace-pre-wrap text-sm leading-7 text-slate-800">{aiResponse}</div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'telegram' && (
        <TelegramPanel
          mode="parent"
          students={data.children}
          defaultSelectedStudentId={activeChild.id}
        />
      )}

      {activeTab === 'resources' && (
        <div className="space-y-8">
          <ScienceLabsModule />
          <DigitalLibraryModule canManage={false} />
        </div>
      )}
    </div>
  );
};
