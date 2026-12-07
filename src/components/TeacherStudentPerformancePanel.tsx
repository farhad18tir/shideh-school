import React, { useCallback, useEffect, useState } from 'react';
import { Award, BarChart3, Bot, CheckCircle2, Search, Sparkles, Star } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toPersianDigits } from '../lib/jalali';

interface StudentSummaryItem {
  id: number;
  firstName: string;
  lastName: string;
  studentCode: string;
  classId: number;
  classTitle?: string;
  gradeNumber?: number;
  avatarUrl: string;
  starsCount: number;
  attendanceRate?: number;
  homeworkRate?: number;
  quizAverage?: number;
  latestIndicator?: string;
}

interface StudentDashboardBundle {
  student: StudentSummaryItem;
  classInfo: { id: number; title: string; roomNumber: string } | null;
  gradeInfo: { id: number; number: number; title: string } | null;
  attendanceSummary: {
    present: number;
    late: number;
    absent: number;
    total: number;
    rate: number;
    recentRecords: Array<{ id: number; dateJalali: string; status: string; note: string }>;
  };
  homeworkSummary: {
    submitted: number;
    total: number;
    rate: number;
    items: Array<{
      id: number;
      title: string;
      dueDateJalali: string;
      submission: { status: string; descriptiveLevel: string; teacherFeedback: string } | null;
    }>;
  };
  observations: Array<{
    id: number;
    domain: string;
    indicator: string;
    observationText: string;
    dateJalali: string;
  }>;
  rewards: Array<{
    id: number;
    badgeTitle: string;
    category: string;
    points: number;
    note: string;
  }>;
  quizSummary: {
    attemptsCount: number;
    correctCount: number;
    averagePercent: number;
    recentAttempts: Array<{
      id: number;
      questionText: string;
      chapterTitle: string;
      selectedAnswer: string;
      isCorrect: boolean;
      scorePercent: number;
    }>;
  };
}

interface AiProviderOption {
  providerKey: string;
  displayName: string;
  tier: 'free' | 'paid';
  isActive: boolean;
  isDefault: boolean;
  configured: boolean;
}

interface TeacherStudentPerformancePanelProps {
  students: StudentSummaryItem[];
  assignedClasses: Array<{ id: number; title: string; gradeNumber?: number }>;
}

const ATTENDANCE_FA: Record<string, string> = {
  present: 'حاضر',
  late: 'تاخیر',
  absent: 'غایب',
  early_leave: 'خروج زودهنگام',
};

export const TeacherStudentPerformancePanel: React.FC<TeacherStudentPerformancePanelProps> = ({
  students,
  assignedClasses,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(
    students[0]?.id || null
  );
  const [bundle, setBundle] = useState<StudentDashboardBundle | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(false);

  const [providers, setProviders] = useState<AiProviderOption[]>([]);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [teacherNote, setTeacherNote] = useState('');
  const [evaluationText, setEvaluationText] = useState<string | null>(null);
  const [evaluationProvider, setEvaluationProvider] = useState<string>('');
  const [evaluating, setEvaluating] = useState(false);

  const [telegramChatTarget, setTelegramChatTarget] = useState('');
  const [telegramStatusMsg, setTelegramStatusMsg] = useState<string | null>(null);
  const [sendingTg, setSendingTg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(students[0].id);
    }
  }, [selectedStudentId, students]);

  useEffect(() => {
    (async () => {
      try {
        const provs = await apiFetch<AiProviderOption[]>('/api/ai/providers');
        const active = provs.filter((p) => p.isActive);
        setProviders(active);
        const def = active.find((p) => p.isDefault) || active[0];
        if (def) setSelectedProvider(def.providerKey);
      } catch {
        // ignore provider load errors here
      }
    })();
  }, []);

  const loadStudentBundle = useCallback(async (studentId: number) => {
    try {
      setLoadingBundle(true);
      setError(null);
      setEvaluationText(null);
      setTelegramStatusMsg(null);
      const data = await apiFetch<StudentDashboardBundle>(
        `/api/teacher/students/${studentId}/dashboard`
      );
      setBundle(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری داشبورد دانش‌آموز');
    } finally {
      setLoadingBundle(false);
    }
  }, []);

  useEffect(() => {
    if (selectedStudentId) {
      loadStudentBundle(selectedStudentId);
    }
  }, [loadStudentBundle, selectedStudentId]);

  const handleEvaluateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) return;
    try {
      setEvaluating(true);
      setError(null);
      const res = await apiFetch<{
        providerDisplayName: string;
        evaluationText: string;
      }>('/api/ai/evaluate-student', {
        method: 'POST',
        body: JSON.stringify({
          studentId: selectedStudentId,
          providerKey: selectedProvider || undefined,
          teacherFocusNote: teacherNote,
        }),
      });
      setEvaluationText(res.evaluationText);
      setEvaluationProvider(res.providerDisplayName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارزیابی هوشمند عملکرد');
    } finally {
      setEvaluating(false);
    }
  };

  const handleSendStudentTelegram = async () => {
    if (!selectedStudentId) return;
    try {
      setSendingTg(true);
      setError(null);
      setTelegramStatusMsg(null);
      const res = await apiFetch<{
        sentCount: number;
        results: Array<{ deliveryNote: string }>;
      }>('/api/telegram/send-report', {
        method: 'POST',
        body: JSON.stringify({
          studentId: selectedStudentId,
          targetChatIds: telegramChatTarget.trim() ? [telegramChatTarget.trim()] : undefined,
        }),
      });
      setTelegramStatusMsg(
        `گزارش عملکرد برای ${toPersianDigits(res.sentCount)} گیرنده ارسال/ثبت شد. ${
          res.results[0]?.deliveryNote || ''
        }`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال گزارش تلگرام');
    } finally {
      setSendingTg(false);
    }
  };

  const filteredStudents = students.filter((st) => {
    if (selectedClassId !== 'all' && st.classId !== selectedClassId) return false;
    const q = search.trim().toLowerCase();
    if (q) {
      const fullName = `${st.firstName} ${st.lastName}`.toLowerCase();
      if (!fullName.includes(q) && !st.studentCode.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  if (students.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        هنوز دانش‌آموزی در کلاس‌های تخصیص‌داده‌شده به شما ثبت نشده است.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Sidebar: Selectable Student Directory */}
      <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 space-y-3 h-fit">
        <div>
          <h3 className="text-sm font-bold text-slate-900">انتخاب دانش‌آموز</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            روی نام هر دانش‌آموز کلیک کنید تا داشبورد عملکرد فردی باز شود
          </p>
        </div>

        <select
          value={selectedClassId}
          onChange={(e) =>
            setSelectedClassId(e.target.value === 'all' ? 'all' : Number(e.target.value))
          }
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
        >
          <option value="all">همه کلاس‌ها ({toPersianDigits(students.length)} نفر)</option>
          {assignedClasses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
          <input
            type="text"
            placeholder="جستجوی نام یا کد..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pr-8 pl-3 py-1.5 rounded-lg border border-slate-200 text-xs"
          />
        </div>

        <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
          {filteredStudents.map((st) => {
            const isSelected = st.id === selectedStudentId;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStudentId(st.id)}
                className={`w-full text-right p-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected ? 'bg-teal-50 border-r-2 border-r-teal-600' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <img
                    src={st.avatarUrl}
                    alt={st.firstName}
                    className="w-9 h-9 rounded-full border border-slate-200 object-cover"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      {st.firstName} {st.lastName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {st.classTitle || 'کلاس'} · <span className="font-mono">{st.studentCode}</span>
                    </p>
                  </div>
                </div>
                <div className="text-left text-[11px] tabular-nums">
                  <p className="font-semibold text-teal-700">
                    حضور {toPersianDigits(st.attendanceRate ?? 100)}٪
                  </p>
                  <p className="text-slate-500">
                    آزمون {st.quizAverage ? `${toPersianDigits(st.quizAverage)}٪` : '—'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Column: Individual Student Performance Dashboard */}
      <div className="lg:col-span-8 space-y-5">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {error}
          </div>
        )}

        {loadingBundle || !bundle ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            در حال بارگذاری داشبورد عملکرد دانش‌آموز...
          </div>
        ) : (
          <>
            {/* Student Header */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={bundle.student.avatarUrl}
                  alt={bundle.student.firstName}
                  className="w-14 h-14 rounded-full border border-slate-200 object-cover"
                />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {bundle.student.firstName} {bundle.student.lastName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {bundle.gradeInfo?.title} · کلاس {bundle.classInfo?.title} · کد{' '}
                    <span className="font-mono">{bundle.student.studentCode}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 px-3.5 py-2 rounded-lg text-xs font-bold text-amber-800 tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                {toPersianDigits(bundle.student.starsCount)} ستاره تلاش
              </div>
            </div>

            {/* 4 Performance KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] text-slate-500">نرخ حضور منظم</p>
                <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
                  {toPersianDigits(bundle.attendanceSummary.rate)}٪
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {toPersianDigits(bundle.attendanceSummary.present)} حاضر /{' '}
                  {toPersianDigits(bundle.attendanceSummary.absent)} غایب
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] text-slate-500">انجام تکالیف</p>
                <p className="text-xl font-bold text-teal-700 mt-1 tabular-nums">
                  {toPersianDigits(bundle.homeworkSummary.rate)}٪
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {toPersianDigits(bundle.homeworkSummary.submitted)} از{' '}
                  {toPersianDigits(bundle.homeworkSummary.total)} تکلیف
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] text-slate-500">میانگین آزمونک علوم</p>
                <p className="text-xl font-bold text-indigo-700 mt-1 tabular-nums">
                  {bundle.quizSummary.attemptsCount > 0
                    ? `${toPersianDigits(bundle.quizSummary.averagePercent)}٪`
                    : '—'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {toPersianDigits(bundle.quizSummary.correctCount)} پاسخ صحیح از{' '}
                  {toPersianDigits(bundle.quizSummary.attemptsCount)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] text-slate-500">آخرین شاخص توصیفی</p>
                <p className="text-sm font-bold text-slate-900 mt-1.5">
                  {bundle.observations[0]?.indicator || 'ثبت نشده'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {toPersianDigits(bundle.observations.length)} مشاهده ثبت‌شده
                </p>
              </div>
            </div>

            {/* Visual Progress Bars + Quick Telegram Report */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-teal-600" />
                  نمودار شاخص‌های عملکرد دانش‌آموز
                </h3>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-700">حضور و انضباط کلاسی</span>
                    <span className="font-semibold tabular-nums">
                      {toPersianDigits(bundle.attendanceSummary.rate)}٪
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${bundle.attendanceSummary.rate}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-700">تکمیل تکالیف</span>
                    <span className="font-semibold tabular-nums">
                      {toPersianDigits(bundle.homeworkSummary.rate)}٪
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full"
                      style={{ width: `${bundle.homeworkSummary.rate}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-700">تسلط بر سوالات علوم</span>
                    <span className="font-semibold tabular-nums">
                      {toPersianDigits(bundle.quizSummary.averagePercent)}٪
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${bundle.quizSummary.averagePercent}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <Bot className="w-4 h-4 text-sky-600" />
                <input
                  type="text"
                  dir="ltr"
                  placeholder="Chat ID ولی (یا خالی برای ارسال به چت متصل‌شده)"
                  value={telegramChatTarget}
                  onChange={(e) => setTelegramChatTarget(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-left font-mono"
                />
                <button
                  type="button"
                  disabled={sendingTg}
                  onClick={handleSendStudentTelegram}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                >
                  {sendingTg ? 'در حال ارسال...' : 'ارسال گزارش به تلگرام ولی / مدیر'}
                </button>
              </div>
              {telegramStatusMsg && (
                <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg p-2.5">
                  {telegramStatusMsg}
                </p>
              )}
            </div>

            {/* AI Performance Evaluation */}
            <div className="rounded-xl border border-indigo-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                ارزیابی هوشمند عملکرد دانش‌آموز (با API رایگان یا پولی)
              </h3>
              <p className="text-xs text-slate-500">
                شاخص‌های عددی بدون ارسال نام خانوادگی دانش‌آموز تحلیل شده و پیشنهادهای آموزشی برای کلاس و منزل ارائه می‌شود.
              </p>
              <form onSubmit={handleEvaluateStudent} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <select
                  value={selectedProvider}
                  onChange={(e) => setSelectedProvider(e.target.value)}
                  className="md:col-span-5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  {providers.map((p) => (
                    <option key={p.providerKey} value={p.providerKey}>
                      {p.displayName} ({p.tier === 'free' ? 'رایگان' : 'پولی'})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="نکته تکمیلی آموزگار (مثلاً تمرکز روی آزمایش مدار الکتریکی)..."
                  value={teacherNote}
                  onChange={(e) => setTeacherNote(e.target.value)}
                  className="md:col-span-5 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={evaluating}
                  className="md:col-span-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {evaluating ? 'در حال تحلیل...' : 'تحلیل عملکرد'}
                </button>
              </form>

              {evaluationText && (
                <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-2">
                  <p className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                    گزارش تحلیلی تولیدشده توسط: {evaluationProvider}
                  </p>
                  <div className="text-xs leading-7 text-slate-800 whitespace-pre-wrap">
                    {evaluationText}
                  </div>
                </div>
              )}
            </div>

            {/* Detailed Records Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h4 className="text-sm font-bold text-slate-900">مشاهدات توصیفی و حضور</h4>
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {bundle.observations.map((o) => (
                    <div key={o.id} className="py-2.5 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span className="text-slate-800">{o.domain}</span>
                        <span className="text-teal-700">{o.indicator}</span>
                      </div>
                      <p className="text-slate-600 mt-1 leading-relaxed">{o.observationText}</p>
                    </div>
                  ))}
                  {bundle.attendanceSummary.recentRecords.slice(0, 5).map((a) => (
                    <div key={`att-${a.id}`} className="py-2 flex justify-between text-xs text-slate-600">
                      <span>حضور تاریخ {a.dateJalali}</span>
                      <span className="font-semibold">{ATTENDANCE_FA[a.status] || a.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-500" />
                  نتایج آزمونک‌های علوم و نشان‌ها
                </h4>
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {bundle.quizSummary.recentAttempts.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3">هنوز آزمونک علوم ثبت نشده است.</p>
                  ) : (
                    bundle.quizSummary.recentAttempts.map((q) => (
                      <div key={q.id} className="py-2.5 text-xs">
                        <p className="font-semibold text-slate-800 line-clamp-1">{q.questionText}</p>
                        <div className="flex justify-between mt-1 text-[11px]">
                          <span className="text-slate-500">{q.chapterTitle}</span>
                          <span className={q.isCorrect ? 'text-emerald-700 font-semibold' : 'text-rose-700'}>
                            {q.isCorrect ? 'پاسخ صحیح (۱۰۰٪)' : 'نیازمند مرور'}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                  {bundle.rewards.map((r) => (
                    <div key={`rew-${r.id}`} className="py-2 flex justify-between text-xs">
                      <span className="font-medium text-slate-800">{r.badgeTitle}</span>
                      <span className="text-amber-700 font-semibold tabular-nums">
                        +{toPersianDigits(r.points)} ستاره
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
