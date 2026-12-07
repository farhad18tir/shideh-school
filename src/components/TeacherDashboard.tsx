import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Beaker,
  BookOpen,
  Bot,
  Check,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Library,
  Palette,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toPersianDigits } from '../lib/jalali';
import { TeacherStudentPerformancePanel } from './TeacherStudentPerformancePanel';
import { ScienceLabsModule } from './ScienceLabsModule';
import { QuestionBankModule } from './QuestionBankModule';
import { DigitalLibraryModule } from './DigitalLibraryModule';
import { TelegramPanel } from './TelegramPanel';

interface TeacherWorkspaceData {
  teacher: { id: number; specialty: string; personnelCode: string } | null;
  assignedClasses: Array<{
    id: number;
    title: string;
    roomNumber: string;
    gradeNumber?: number;
    gradeTitle?: string;
  }>;
  subjects: Array<{ id: number; title: string }>;
  students: Array<{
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
  }>;
  todayAttendance: Array<{
    studentId: number;
    status: string;
    note: string;
    parentNotified: boolean;
  }>;
  homeworks: Array<{
    id: number;
    classId: number;
    subjectId: number;
    title: string;
    description: string;
    dueDateJalali: string;
    submissionType: string;
  }>;
  submissions: Array<{
    id: number;
    assignmentId: number;
    studentId: number;
    contentText: string;
    attachmentName: string;
    status: string;
    teacherFeedback: string;
    descriptiveLevel: string;
  }>;
  observations: Array<{
    id: number;
    studentId: number;
    domain: string;
    indicator: string;
    observationText: string;
    dateJalali: string;
  }>;
  rewards: Array<{
    id: number;
    studentId: number;
    category: string;
    badgeTitle: string;
    points: number;
  }>;
  creativeWorks: Array<{
    id: number;
    studentId: number;
    category: string;
    title: string;
    description: string;
    moderationStatus: string;
    teacherComment: string;
  }>;
  todayJalali: string;
}

const ATTENDANCE_LABELS: Record<string, string> = {
  present: 'حاضر',
  absent: 'غایب',
  late: 'تاخیر',
  early_leave: 'خروج زودهنگام',
};

const OBSERVATION_DOMAINS = [
  'خواندن و نوشتن',
  'ریاضی',
  'تفکر علمی',
  'مهارت‌های اجتماعی',
  'خلاقیت',
  'مشارکت کلاسی',
  'استقلال',
  'پیشرفت یادگیری',
];

const INDICATORS = ['بسیار خوب', 'خوب', 'قابل قبول', 'نیاز به تلاش بیشتر'];

const BADGE_CATEGORIES = [
  'همکاری',
  'مسئولیت‌پذیری',
  'مشارکت کلاسی',
  'عادت کتابخوانی',
  'خلاقیت',
  'کمک به همکلاسی',
  'پیشرفت فردی',
];

export const TeacherDashboard: React.FC = () => {
  const [data, setData] = useState<TeacherWorkspaceData | null>(null);
  const [activeTab, setActiveTab] = useState('performance');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Attendance state
  const [attDraft, setAttDraft] = useState<Record<number, { status: string; note: string }>>({});
  const [savingAtt, setSavingAtt] = useState(false);

  // Homework form
  const [hwClassId, setHwClassId] = useState('');
  const [hwTitle, setHwTitle] = useState('');
  const [hwDesc, setHwDesc] = useState('');
  const [hwSubjectId, setHwSubjectId] = useState('');
  const [hwDue, setHwDue] = useState('۱۴۰۵/۰۹/۲۲');
  const [hwType, setHwType] = useState('text');
  const [subFeedbackDrafts, setSubFeedbackDrafts] = useState<Record<number, string>>({});

  // Observation form
  const [obsStudentId, setObsStudentId] = useState('');
  const [obsDomain, setObsDomain] = useState(OBSERVATION_DOMAINS[0]);
  const [obsIndicator, setObsIndicator] = useState(INDICATORS[0]);
  const [obsText, setObsText] = useState('');

  // Reward form
  const [rewStudentId, setRewStudentId] = useState('');
  const [rewCategory, setRewCategory] = useState(BADGE_CATEGORIES[0]);
  const [rewTitle, setRewTitle] = useState('ستاره همکاری و مهربانی');
  const [rewPoints, setRewPoints] = useState(5);
  const [rewNote, setRewNote] = useState('');

  // Teacher AI Assistant
  const [aiFeature, setAiFeature] = useState('lesson_plan');
  const [aiGrade, setAiGrade] = useState(4);
  const [aiSubject, setAiSubject] = useState('ریاضی');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResult, setAiResult] = useState<{ reply: string; logId: number; approved: boolean } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<TeacherWorkspaceData>('/api/teacher/workspace');
      setData(res);

      const initialAtt: Record<number, { status: string; note: string }> = {};
      for (const st of res.students) {
        const rec = res.todayAttendance.find((a) => a.studentId === st.id);
        initialAtt[st.id] = {
          status: rec?.status || 'present',
          note: rec?.note || '',
        };
      }
      setAttDraft(initialAtt);

      if (!hwClassId && res.assignedClasses.length > 0) setHwClassId(String(res.assignedClasses[0].id));
      if (!hwSubjectId && res.subjects.length > 0) setHwSubjectId(String(res.subjects[0].id));
      if (!obsStudentId && res.students.length > 0) setObsStudentId(String(res.students[0].id));
      if (!rewStudentId && res.students.length > 0) setRewStudentId(String(res.students[0].id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری میز کار آموزگار');
    } finally {
      setLoading(false);
    }
  }, [hwClassId, hwSubjectId, obsStudentId, rewStudentId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleBulkPresent = () => {
    if (!data) return;
    const next: Record<number, { status: string; note: string }> = {};
    for (const st of data.students) {
      next[st.id] = { status: 'present', note: attDraft[st.id]?.note || '' };
    }
    setAttDraft(next);
  };

  const handleSaveAttendance = async () => {
    if (!data) return;
    try {
      setSavingAtt(true);
      const records = data.students.map((st) => ({
        studentId: st.id,
        classId: st.classId,
        status: attDraft[st.id]?.status || 'present',
        note: attDraft[st.id]?.note || '',
      }));
      await apiFetch('/api/teacher/attendance', {
        method: 'POST',
        body: JSON.stringify({ records }),
      });
      setFeedback('حضور و غیاب امروز ثبت و اعلان‌های لازم بر اساس سیاست مدرسه ارسال شد.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره حضور و غیاب');
    } finally {
      setSavingAtt(false);
    }
  };

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || data.assignedClasses.length === 0) return;
    try {
      await apiFetch('/api/teacher/homework', {
        method: 'POST',
        body: JSON.stringify({
          classId: Number(hwClassId || data.assignedClasses[0].id),
          subjectId: Number(hwSubjectId),
          title: hwTitle,
          description: hwDesc,
          dueDateJalali: hwDue,
          submissionType: hwType,
        }),
      });
      setHwTitle('');
      setHwDesc('');
      setFeedback('تکلیف جدید برای دانش‌آموزان کلاس ثبت شد.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت تکلیف');
    }
  };

  const handleReviewSubmission = async (subId: number, level: string) => {
    try {
      await apiFetch(`/api/teacher/homework/submissions/${subId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          teacherFeedback: subFeedbackDrafts[subId] || 'بسیار عالی و منظم بود، آفرین.',
          descriptiveLevel: level,
          status: level === 'نیاز به تلاش بیشتر' ? 'needs_support' : 'reviewed',
        }),
      });
      setFeedback('بازخورد توصیفی برای تکلیف ثبت شد.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت بازخورد');
    }
  };

  const handleSaveObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher/observations', {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(obsStudentId),
          domain: obsDomain,
          indicator: obsIndicator,
          observationText: obsText,
          sharedWithParent: true,
        }),
      });
      setObsText('');
      setFeedback('مشاهده ارزشیابی توصیفی ثبت و برای ولی دانش‌آموز قابل مشاهده شد.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت مشاهده');
    }
  };

  const handleAwardBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher/rewards', {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(rewStudentId),
          category: rewCategory,
          badgeTitle: rewTitle,
          points: rewPoints,
          note: rewNote,
        }),
      });
      setRewNote('');
      setFeedback('نشان تشویقی و ستاره‌های مثبت با موفقیت ثبت شد.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت نشان تشویقی');
    }
  };

  const handleModerateCreative = async (id: number, moderationStatus: string) => {
    try {
      await apiFetch(`/api/teacher/creative/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          moderationStatus,
          teacherComment:
            moderationStatus === 'featured'
              ? 'اثر برگزیده کلاس برای نمایش در گالری خلاقیت!'
              : 'تاییدشده توسط آموزگار',
        }),
      });
      setFeedback('وضعیت اثر خلاقانه دانش‌آموز بروزرسانی شد.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در تایید اثر');
    }
  };

  const handleTeacherAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    try {
      setAiLoading(true);
      setError(null);
      const res = await apiFetch<{ reply: string; logId: number }>('/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({
          feature: aiFeature,
          gradeLevel: aiGrade,
          subject: aiSubject,
          prompt: aiPrompt,
        }),
      });
      setAiResult({ reply: res.reply, logId: res.logId, approved: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارتباط با دستیار هوشمند');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveAiDraft = async () => {
    if (!aiResult) return;
    try {
      await apiFetch(`/api/ai/logs/${aiResult.logId}/approve`, { method: 'PATCH' });
      setAiResult({ ...aiResult, approved: true });
      setFeedback('پیش‌نویس هوشمند توسط آموزگار بررسی و تایید شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در تایید پیش‌نویس');
    }
  };

  if (loading && !data) {
    return <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />;
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error || 'امکان بارگذاری میز کار آموزگار وجود ندارد.'}
      </div>
    );
  }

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

      {/* Teacher quick summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4">
        <div>
          <p className="text-xs text-slate-500">
            {data.assignedClasses.length === 0
              ? 'هنوز کلاسی به شما تخصیص داده نشده است'
              : `کلاس‌های فعال: ${data.assignedClasses.map((c) => c.title).join('، ')}`}{' '}
            · {data.todayJalali}
          </p>
          <h2 className="mt-1 text-lg font-bold text-slate-900">میز کار روزانه آموزگار</h2>
        </div>
        <div className="flex items-center gap-6 text-xs text-slate-600 tabular-nums">
          <span>{toPersianDigits(data.students.length)} دانش‌آموز</span>
          <span aria-hidden="true">·</span>
          <span>{toPersianDigits(data.submissions.filter((s) => s.status === 'submitted').length)} تکلیف در انتظار بررسی</span>
          <span aria-hidden="true">·</span>
          <span>{toPersianDigits(data.creativeWorks.filter((c) => c.moderationStatus === 'pending').length)} اثر نیازمند تایید</span>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {[
          { id: 'performance', label: 'داشبورد عملکرد دانش‌آموزان', icon: UserCheck },
          { id: 'attendance', label: 'حضور و غیاب سریع', icon: ClipboardCheck },
          { id: 'homework', label: 'تکالیف و بررسی ارسال‌ها', icon: BookOpen },
          { id: 'observations', label: 'ارزشیابی توصیفی', icon: FileText },
          { id: 'rewards', label: 'تشویق مثبت و نشان‌ها', icon: Award },
          { id: 'creative', label: 'تایید آثار خلاقانه', icon: Palette },
          { id: 'labs', label: 'آزمایشگاه انیمیشنی علوم', icon: Beaker },
          { id: 'questions', label: 'طراحی و بانک سوال', icon: HelpCircle },
          { id: 'library', label: 'کتابخانه دیجیتالی', icon: Library },
          { id: 'telegram', label: 'ربات تلگرام', icon: Bot },
          { id: 'ai', label: 'دستیار هوشمند آموزگار', icon: Sparkles },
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

      {activeTab === 'attendance' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">ثبت تک‌کلیکی حضور و غیاب کلاس</h3>
              <p className="mt-1 text-xs text-slate-500">
                تغییرات با تاریخچه ممیزی ثبت شده و در صورت غیبت یا تاخیر مطابق سیاست مدرسه به خانواده اطلاع داده می‌شود.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBulkPresent}
                disabled={data.students.length === 0}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                انتخاب همه به عنوان حاضر
              </button>
              <button
                type="button"
                onClick={handleSaveAttendance}
                disabled={savingAtt || data.students.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>{savingAtt ? 'در حال ثبت...' : 'ذخیره حضور و غیاب امروز'}</span>
              </button>
            </div>
          </div>

          <div className="mt-5 divide-y divide-slate-100">
            {data.students.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                {data.assignedClasses.length === 0
                  ? 'هنوز کلاسی از طرف مدیریت به شما تخصیص داده نشده است.'
                  : 'هنوز دانش‌آموزی در کلاس‌های شما ثبت‌نام نشده است.'}
              </p>
            ) : (
              data.students.map((st) => {
              const current = attDraft[st.id] || { status: 'present', note: '' };
              return (
                <div
                  key={st.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={st.avatarUrl}
                      alt={st.firstName}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-full border border-slate-200 object-cover"
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {st.firstName} {st.lastName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">{st.studentCode}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                      {(['present', 'late', 'absent', 'early_leave'] as const).map((statusKey) => (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() =>
                            setAttDraft((prev) => ({
                              ...prev,
                              [st.id]: { ...current, status: statusKey },
                            }))
                          }
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            current.status === statusKey
                              ? statusKey === 'present'
                                ? 'bg-emerald-600 text-white'
                                : statusKey === 'absent'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {ATTENDANCE_LABELS[statusKey]}
                        </button>
                      ))}
                    </div>
                    <input
                      placeholder="یادداشت کوتاه (اختیاری)"
                      value={current.note}
                      onChange={(e) =>
                        setAttDraft((prev) => ({
                          ...prev,
                          [st.id]: { ...current, note: e.target.value },
                        }))
                      }
                      className="w-44 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>
      )}

      {activeTab === 'homework' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-semibold text-slate-900">تعریف تکلیف یا فعالیت جدید</h3>
            {data.assignedClasses.length === 0 || data.subjects.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                برای تعریف تکلیف، لازم است کلاس و درس توسط مدیریت در سامانه تعریف و به شما تخصیص داده شده باشد.
              </p>
            ) : (
              <form onSubmit={handleCreateHomework} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={hwClassId}
                    onChange={(e) => setHwClassId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {data.assignedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={hwSubjectId}
                    onChange={(e) => setHwSubjectId(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {data.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.title}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  placeholder="عنوان تکلیف"
                  value={hwTitle}
                  onChange={(e) => setHwTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  required
                />
                <textarea
                  rows={3}
                  placeholder="توضیحات راهنما برای دانش‌آموز و خانواده..."
                  value={hwDesc}
                  onChange={(e) => setHwDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    placeholder="مهلت تحویل (شمسی)"
                    value={hwDue}
                    onChange={(e) => setHwDue(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                  <select
                    value={hwType}
                    onChange={(e) => setHwType(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="text">پاسخ متنی</option>
                    <option value="image">تصویر دفتر/کاربرگ</option>
                    <option value="audio">فایل صوتی روخوانی</option>
                    <option value="creative">پروژه خلاقانه</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 cursor-pointer"
                >
                  انتشار تکلیف برای کلاس
                </button>
              </form>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-semibold text-slate-900">ارسال‌های دانش‌آموزان و بازخورد توصیفی</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.submissions.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">هنوز تکلیفی ارسال نشده است.</p>
              ) : (
                data.submissions.map((sub) => {
                  const st = data.students.find((s) => s.id === sub.studentId);
                  const hw = data.homeworks.find((h) => h.id === sub.assignmentId);
                  return (
                    <div key={sub.id} className="py-4">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {st ? `${st.firstName} ${st.lastName}` : 'دانش‌آموز'} · {hw?.title || ''}
                        </span>
                        <span>
                          {sub.status === 'reviewed'
                            ? `بازبینی‌شده (${sub.descriptiveLevel})`
                            : 'در انتظار بازخورد'}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-800">{sub.contentText}</p>
                      {sub.teacherFeedback ? (
                        <p className="mt-2 rounded-lg bg-teal-50 p-2.5 text-xs text-teal-900">
                          بازخورد شما: {sub.teacherFeedback}
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          <input
                            placeholder="بازخورد تشویقی و راهنما برای دانش‌آموز..."
                            value={subFeedbackDrafts[sub.id] || ''}
                            onChange={(e) =>
                              setSubFeedbackDrafts((prev) => ({ ...prev, [sub.id]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {INDICATORS.map((ind) => (
                              <button
                                key={ind}
                                type="button"
                                onClick={() => handleReviewSubmission(sub.id, ind)}
                                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-teal-50 hover:border-teal-300 cursor-pointer"
                              >
                                ثبت: {ind}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'observations' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-semibold text-slate-900">ثبت مشاهده آموزشی و مهارتی (توصیفی)</h3>
            <form onSubmit={handleSaveObservation} className="mt-4 space-y-3">
              <select
                value={obsStudentId}
                onChange={(e) => setObsStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {data.students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.firstName} {st.lastName}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={obsDomain}
                  onChange={(e) => setObsDomain(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {OBSERVATION_DOMAINS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={obsIndicator}
                  onChange={(e) => setObsIndicator(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {INDICATORS.map((i) => (
                    <option key={i} value={i}>
                      {i}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                placeholder="شرح کیفی مشاهده در کلاس و پیشنهاد سازنده..."
                value={obsText}
                onChange={(e) => setObsText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <button
                type="submit"
                disabled={data.students.length === 0}
                className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
              >
                ثبت مشاهده توصیفی
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-semibold text-slate-900">مشاهدات ثبت‌شده اخیر</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.observations.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">هنوز مشاهده توصیفی ثبت نشده است.</p>
              ) : (
                data.observations.map((obs) => {
                  const st = data.students.find((s) => s.id === obs.studentId);
                  return (
                    <div key={obs.id} className="py-3.5">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {st ? `${st.firstName} ${st.lastName}` : ''} · {obs.domain} · {obs.dateJalali}
                        </span>
                        <span className="font-semibold text-teal-800">{obs.indicator}</span>
                      </div>
                      <p className="mt-1.5 text-sm leading-6 text-slate-700">{obs.observationText}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'rewards' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-semibold text-slate-900">اعطای نشان تشویق مثبت</h3>
            <p className="mt-1 text-xs text-slate-500">
              تمرکز بر تلاش، همکاری و پیشرفت فردی بدون رتبه‌بندی رقابتی یا مقایسه تنبیهی
            </p>
            <form onSubmit={handleAwardBadge} className="mt-4 space-y-3">
              <select
                value={rewStudentId}
                onChange={(e) => setRewStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {data.students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.firstName} {st.lastName}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={rewCategory}
                  onChange={(e) => setRewCategory(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {BADGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={rewPoints}
                  onChange={(e) => setRewPoints(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <input
                placeholder="عنوان نشان"
                value={rewTitle}
                onChange={(e) => setRewTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <input
                placeholder="یادداشت تشویقی برای دانش‌آموز"
                value={rewNote}
                onChange={(e) => setRewNote(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={data.students.length === 0}
                className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
              >
                اعطای نشان و ستاره
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-semibold text-slate-900">نشان‌های اهداشده اخیر</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.rewards.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">هنوز نشان تشویقی اهدا نشده است.</p>
              ) : (
                data.rewards.map((rw) => {
                  const st = data.students.find((s) => s.id === rw.studentId);
                  return (
                    <div key={rw.id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{rw.badgeTitle}</p>
                        <p className="text-xs text-slate-500">
                          {st ? `${st.firstName} ${st.lastName}` : ''} · {rw.category}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-amber-700 tabular-nums">
                        +{toPersianDigits(rw.points)} ستاره
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'creative' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-semibold text-slate-900">صف تایید و نمایش آثار باشگاه خلاقیت</h3>
          <p className="mt-1 text-xs text-slate-500">
            هیچ اثری پیش از بررسی و تایید آموزگار در گالری عمومی کلاس نمایش داده نمی‌شود.
          </p>
          <div className="mt-4 divide-y divide-slate-100">
            {data.creativeWorks.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">هنوز اثری برای بررسی ارسال نشده است.</p>
            ) : (
              data.creativeWorks.map((w) => {
                const st = data.students.find((s) => s.id === w.studentId);
                return (
                  <div key={w.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span>{st ? `${st.firstName} ${st.lastName}` : ''}</span>
                        <span aria-hidden="true">·</span>
                        <span>{w.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {w.moderationStatus === 'featured'
                            ? 'برگزیده در گالری'
                            : w.moderationStatus === 'approved'
                            ? 'تاییدشده'
                            : 'در انتظار بررسی'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{w.title}</p>
                      <p className="mt-1 text-xs text-slate-600">{w.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleModerateCreative(w.id, 'approved')}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        تایید
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerateCreative(w.id, 'featured')}
                        className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-700 cursor-pointer"
                      >
                        برگزیده گالری
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === 'ai' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-600" />
            <h3 className="text-base font-semibold text-slate-900">دستیار هوشمند طراحی درس و بازخورد آموزگار</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            تمامی خروجی‌ها به صورت پیش‌نویس تولید می‌شوند و پیش از اشتراک‌گذاری با دانش‌آموز یا خانواده باید توسط آموزگار تایید شوند.
          </p>

          <form onSubmit={handleTeacherAi} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={aiFeature}
                onChange={(e) => setAiFeature(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="lesson_plan">طراحی طرح درس خلاق</option>
                <option value="group_activity">فعالیت گروهی کلاسی</option>
                <option value="quiz">طراحی کاربرگ و پرسش تمرینی</option>
                <option value="differentiated">تمرین متناسب‌سازی‌شده</option>
                <option value="parent_letter">پیش‌نویس پیام سازنده به خانواده</option>
              </select>
              <select
                value={aiGrade}
                onChange={(e) => setAiGrade(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                {[1, 2, 3, 4, 5, 6].map((g) => (
                  <option key={g} value={g}>
                    پایه {toPersianDigits(g)}
                  </option>
                ))}
              </select>
              <input
                value={aiSubject}
                onChange={(e) => setAiSubject(e.target.value)}
                placeholder="درس"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <textarea
              rows={3}
              placeholder="موضوع یا نیاز آموزشی کلاس را بنویسید (بدون نام خانوادگی دانش‌آموزان)..."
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
                {aiLoading ? 'در حال تولید پیش‌نویس...' : 'تولید پیش‌نویس هوشمند'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setAiPrompt('یک بازی کلاسی ۲۵ دقیقه‌ای برای آموزش کسرهای مساوی با کاغذ رنگی طراحی کن.')
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                نمونه: بازی کسرهای مساوی
              </button>
            </div>
          </form>

          {aiResult && (
            <div className="mt-6 rounded-xl border border-violet-200 bg-violet-50/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-violet-900">
                  پیش‌نویس پیشنهادی هوش مصنوعی
                </span>
                <button
                  type="button"
                  onClick={handleApproveAiDraft}
                  disabled={aiResult.approved}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    aiResult.approved
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white border border-violet-300 text-violet-800 hover:bg-violet-100'
                  }`}
                >
                  {aiResult.approved ? 'تاییدشده توسط آموزگار' : 'بررسی و تایید نهایی پیش‌نویس'}
                </button>
              </div>
              <div className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-800">
                {aiResult.reply}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'performance' && (
        <TeacherStudentPerformancePanel
          students={data.students}
          assignedClasses={data.assignedClasses}
        />
      )}

      {activeTab === 'labs' && <ScienceLabsModule />}

      {activeTab === 'questions' && <QuestionBankModule canDesign={true} />}

      {activeTab === 'library' && <DigitalLibraryModule canManage={true} />}

      {activeTab === 'telegram' && (
        <TelegramPanel mode="teacher" students={data.students} />
      )}
    </div>
  );
};
