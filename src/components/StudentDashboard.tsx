import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Beaker,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  HelpCircle,
  Library,
  Palette,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toPersianDigits } from '../lib/jalali';
import { ScienceLabsModule } from './ScienceLabsModule';
import { QuestionBankModule } from './QuestionBankModule';
import { DigitalLibraryModule } from './DigitalLibraryModule';

interface StudentWorkspaceData {
  student: {
    id: number;
    firstName: string;
    lastName: string;
    avatarUrl: string;
    starsCount: number;
    uiTier: string;
  };
  classTitle: string;
  tasks: Array<{
    id: number;
    title: string;
    description: string;
    subjectTitle: string;
    dueDateJalali: string;
    submissionType: string;
    submission: {
      contentText: string;
      status: string;
      teacherFeedback: string;
      descriptiveLevel: string;
    } | null;
  }>;
  rewards: Array<{
    id: number;
    category: string;
    badgeTitle: string;
    points: number;
    note: string;
  }>;
  myCreativeWorks: Array<{
    id: number;
    category: string;
    title: string;
    description: string;
    moderationStatus: string;
    teacherComment: string;
  }>;
  featuredCreativeWorks: Array<{
    id: number;
    category: string;
    title: string;
    description: string;
    authorFirstName: string;
  }>;
  questionBox: Array<{
    id: number;
    recipientRole: string;
    subject: string;
    body: string;
    status: string;
    replyText: string;
  }>;
  events: Array<{
    id: number;
    title: string;
    dateJalali: string;
    category: string;
  }>;
}

const AVATAR_CHOICES = [
  {
    url: '/src/assets/images/student_avatar_1_1796643092099.jpg',
    label: 'دختر کتابخوان',
  },
  {
    url: '/src/assets/images/student_avatar_2_1796643091037.jpg',
    label: 'هنرمند کوچک',
  },
  {
    url: '/src/assets/images/student_avatar_3_1796643091014.jpg',
    label: 'پژوهشگر کنجکاو',
  },
];

export const StudentDashboard: React.FC = () => {
  const [data, setData] = useState<StudentWorkspaceData | null>(null);
  const [activeSection, setActiveSection] = useState('tasks');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cheerMessage, setCheerMessage] = useState<string | null>(null);

  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});
  const [creativeCategory, setCreativeCategory] = useState('نقاشی');
  const [creativeTitle, setCreativeTitle] = useState('');
  const [creativeDesc, setCreativeDesc] = useState('');

  const [qRecipient, setQRecipient] = useState('counselor');
  const [qSubject, setQSubject] = useState('');
  const [qBody, setQBody] = useState('');

  const [aiQuestion, setAiQuestion] = useState('');
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<StudentWorkspaceData>('/api/student/workspace');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری میز یادگیری');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleSubmitTask = async (assignmentId: number) => {
    const contentText = answerDrafts[assignmentId];
    if (!contentText?.trim()) return;
    try {
      await apiFetch(`/api/student/homework/${assignmentId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ contentText }),
      });
      setCheerMessage('آفرین! تکلیف تو با موفقیت ارسال شد و ۲ ستاره تلاش گرفتی!');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال تکلیف');
    }
  };

  const handleChangeAvatar = async (avatarUrl: string) => {
    try {
      await apiFetch('/api/student/avatar', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl }),
      });
      setCheerMessage('آواتار زیبای تو با موفقیت تغییر کرد!');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در تغییر آواتار');
    }
  };

  const handleSubmitCreative = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/student/creative', {
        method: 'POST',
        body: JSON.stringify({
          category: creativeCategory,
          title: creativeTitle,
          description: creativeDesc,
        }),
      });
      setCreativeTitle('');
      setCreativeDesc('');
      setCheerMessage('اثر خلاقانه تو به دست آموزگار رسید و پس از تایید در گالری نمایش داده می‌شود!');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال اثر');
    }
  };

  const handleSendQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientRole: qRecipient,
          requestType: 'student_question',
          subject: qSubject,
          body: qBody,
        }),
      });
      setQSubject('');
      setQBody('');
      setCheerMessage('پیام تو با امن‌ترین شکل برای خانم معلم یا مشاور ارسال شد.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال پیام');
    }
  };

  const handleStudentAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuestion.trim() || !data) return;
    try {
      setAiLoading(true);
      setError(null);
      const gradeNum = data.student.uiTier === 'lower' ? 2 : 4;
      const res = await apiFetch<{ reply: string }>('/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({
          feature: 'student_hint',
          gradeLevel: gradeNum,
          prompt: aiQuestion,
        }),
      });
      setAiHint(res.reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'همیار یادگیری الان در دسترس نیست');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading && !data) {
    return <div className="h-72 rounded-2xl border border-slate-200 bg-white animate-pulse" />;
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error || 'امکان بارگذاری صفحه دانش‌آموز وجود ندارد.'}
      </div>
    );
  }

  const completedTasks = data.tasks.filter((t) => Boolean(t.submission)).length;
  const progressPct = data.tasks.length > 0 ? Math.round((completedTasks / data.tasks.length) * 100) : 100;

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs underline cursor-pointer">
            بستن
          </button>
        </div>
      )}
      {cheerMessage && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          <span>{cheerMessage}</span>
          <button type="button" onClick={() => setCheerMessage(null)} className="text-xs underline cursor-pointer">
            بستن
          </button>
        </div>
      )}

      {/* Friendly Greeting Hero */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-teal-200 bg-gradient-to-l from-teal-50/80 via-white to-violet-50/70 p-6 md:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <img
            src={data.student.avatarUrl}
            alt={data.student.firstName}
            referrerPolicy="no-referrer"
            className="h-20 w-20 rounded-2xl border-2 border-white object-cover shadow-sm"
          />
          <div>
            <p className="text-xs font-medium text-teal-800">کلاس {data.classTitle}</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">
              سلام {data.student.firstName} جان!
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              امروز آماده کشف چیزهای تازه و کسب ستاره‌های بیشتر هستی؟
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-center">
            <div className="flex items-center justify-center gap-1.5 text-amber-600">
              <Star className="h-5 w-5 fill-amber-400" />
              <span className="text-xl font-bold tabular-nums">
                {toPersianDigits(data.student.starsCount)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-amber-900">ستاره‌های تلاش من</p>
          </div>

          <div className="rounded-xl border border-teal-200 bg-white px-5 py-3 text-center">
            <p className="text-xl font-bold text-teal-700 tabular-nums">
              {toPersianDigits(progressPct)}٪
            </p>
            <p className="mt-0.5 text-xs text-slate-600">پیشرفت کارهای امروز</p>
          </div>
        </div>
      </div>

      {/* Big Friendly Navigation Buttons */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { id: 'tasks', label: 'کارهای امروز من', icon: BookOpen, color: 'bg-teal-600' },
          { id: 'labs', label: 'آزمایشگاه علوم', icon: Beaker, color: 'bg-emerald-600' },
          { id: 'quizzes', label: 'نمونه سوالات', icon: ClipboardList, color: 'bg-indigo-600' },
          { id: 'library', label: 'کتابخانه دیجیتالی', icon: Library, color: 'bg-cyan-600' },
          { id: 'badges', label: 'ستاره‌ها و آواتار', icon: Award, color: 'bg-amber-500' },
          { id: 'club', label: 'باشگاه خلاقیت', icon: Palette, color: 'bg-violet-600' },
          { id: 'helper', label: 'همیار هوشمند', icon: Sparkles, color: 'bg-sky-600' },
          { id: 'box', label: 'صندوق پرسش امن', icon: HelpCircle, color: 'bg-rose-500' },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`flex flex-col items-center justify-center gap-2 rounded-2xl border p-4 text-center transition-all cursor-pointer ${
                active
                  ? `${item.color} border-transparent text-white shadow-sm`
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-6 w-6" />
              <span className="text-xs font-semibold sm:text-sm">{item.label}</span>
            </button>
          );
        })}
      </div>

      {activeSection === 'tasks' && (
        <div className="space-y-4">
          {data.tasks.map((task) => (
            <div key={task.id} className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {task.subjectTitle} · مهلت: {task.dueDateJalali}
                </span>
                {task.submission ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>انجام شد!</span>
                  </span>
                ) : (
                  <span className="font-semibold text-amber-700">منتظر پاسخ تو</span>
                )}
              </div>

              <h3 className="mt-2 text-lg font-bold text-slate-900">{task.title}</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">{task.description}</p>

              {task.submission ? (
                <div className="mt-4 rounded-xl bg-teal-50/70 p-4">
                  <p className="text-xs font-semibold text-teal-900">پاسخ ارسال‌شده تو:</p>
                  <p className="mt-1 text-sm text-slate-800">{task.submission.contentText}</p>
                  {task.submission.teacherFeedback && (
                    <p className="mt-2 border-t border-teal-200 pt-2 text-xs font-medium text-teal-800">
                      پیام خانم معلم ({task.submission.descriptiveLevel}): {task.submission.teacherFeedback}
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <textarea
                    rows={2}
                    placeholder="اینجا پاسخ خودت را بنویس یا درباره کاری که انجام دادی توضیح بده..."
                    value={answerDrafts[task.id] || ''}
                    onChange={(e) =>
                      setAnswerDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleSubmitTask(task.id)}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    <span>ارسال تکلیف (+۲ ستاره)</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {activeSection === 'badges' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-bold text-slate-900">شخصی‌سازی آواتار من</h3>
            <p className="mt-1 text-xs text-slate-500">تصویر دلخواهت را برای پروفایل انتخاب کن!</p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {AVATAR_CHOICES.map((av) => (
                <button
                  key={av.url}
                  type="button"
                  onClick={() => handleChangeAvatar(av.url)}
                  className={`rounded-2xl border p-2 text-center transition-all cursor-pointer ${
                    data.student.avatarUrl === av.url
                      ? 'border-teal-500 bg-teal-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <img
                    src={av.url}
                    alt={av.label}
                    referrerPolicy="no-referrer"
                    className="mx-auto h-20 w-20 rounded-xl object-cover"
                  />
                  <p className="mt-2 text-xs font-medium text-slate-800">{av.label}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-bold text-slate-900">گنجینه نشان‌ها و تشویق‌های من</h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {data.rewards.map((rw) => (
                <div
                  key={rw.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/40 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">{rw.badgeTitle}</span>
                    <span className="text-xs font-bold text-amber-700 tabular-nums">
                      +{toPersianDigits(rw.points)} ستاره
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{rw.category}</p>
                  {rw.note && <p className="mt-2 text-xs leading-5 text-slate-700">{rw.note}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'club' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-5">
            <img
              src="/src/assets/images/creative_club_art_1796643092960.jpg"
              alt="باشگاه خلاقیت و کشف علوم"
              referrerPolicy="no-referrer"
              className="h-44 w-full object-cover"
            />
            <div className="p-6">
              <h3 className="text-base font-bold text-slate-900">ارسال اثر به باشگاه خلاقیت</h3>
              <form onSubmit={handleSubmitCreative} className="mt-4 space-y-3">
                <select
                  value={creativeCategory}
                  onChange={(e) => setCreativeCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="نقاشی">نقاشی و کاردستی</option>
                  <option value="داستان‌نویسی">داستان‌نویسی و قصه</option>
                  <option value="آزمایش علمی">آزمایش علمی</option>
                  <option value="چالش کتابخوانی">معرفی کتاب</option>
                </select>
                <input
                  placeholder="عنوان اثر قشنگت"
                  value={creativeTitle}
                  onChange={(e) => setCreativeTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  required
                />
                <textarea
                  rows={3}
                  placeholder="درباره نقاشی، داستان یا آزمایش خودت بنویس..."
                  value={creativeDesc}
                  onChange={(e) => setCreativeDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  required
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 cursor-pointer"
                >
                  ارسال برای تایید آموزگار
                </button>
              </form>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-bold text-slate-900">نمایشگاه برگزیده‌های کلاس و آثار من</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.featuredCreativeWorks.map((w) => (
                <div key={`feat-${w.id}`} className="py-3.5">
                  <p className="text-xs text-violet-700 font-medium">
                    اثر برگزیده · {w.authorFirstName} · {w.category}
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{w.title}</p>
                  <p className="mt-1 text-xs leading-6 text-slate-600">{w.description}</p>
                </div>
              ))}
              {data.myCreativeWorks.map((w) => (
                <div key={`mine-${w.id}`} className="py-3.5">
                  <p className="text-xs text-slate-500">
                    اثر من ({w.category}) ·{' '}
                    {w.moderationStatus === 'pending' ? 'در انتظار تایید آموزگار' : 'تاییدشده'}
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{w.title}</p>
                  {w.teacherComment && (
                    <p className="mt-1 text-xs text-teal-800">نظر خانم معلم: {w.teacherComment}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'helper' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-sky-600" />
            <h3 className="text-base font-bold text-slate-900">همیار مهربان یادگیری (راهنما با سرنخ)</h3>
          </div>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            من به جای گفتن جواب آماده، با مثال و سرنخ کمکت می‌کنم تا خودت پاسخ درست را کشف کنی!
          </p>

          <form onSubmit={handleStudentAi} className="mt-4 space-y-3">
            <textarea
              rows={3}
              placeholder="کدام قسمت از درست را می‌خواهی برایت با مثال ساده توضیح بدهم؟"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={aiLoading}
                className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer"
              >
                {aiLoading ? 'دارم فکر می‌کنم...' : 'راهنمایی بگیرم'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setAiQuestion('چطور بفهمم کسر ۱/۲ با کسر ۲/۴ برابر است؟ یک مثال با پیتزا یا کاغذ بزن.')
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                مثال: راهنمای کسرهای مساوی
              </button>
            </div>
          </form>

          {aiHint && (
            <div className="mt-6 rounded-2xl border border-sky-200 bg-sky-50/50 p-5">
              <div className="whitespace-pre-wrap text-sm leading-8 text-slate-800">{aiHint}</div>
            </div>
          )}
        </div>
      )}

      {activeSection === 'box' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="text-base font-bold text-slate-900">صندوق پرسش امن دانش‌آموز</h3>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              این صندوق فقط برای گفتگو با آموزگار یا مشاور مدرسه است. اگر موضوعی مربوط به ایمنی و مراقبت از تو باشد، کادر دلسوز مدرسه برای حمایت از تو در جریان قرار می‌گیرند.
            </p>
            <form onSubmit={handleSendQuestion} className="mt-4 space-y-3">
              <select
                value={qRecipient}
                onChange={(e) => setQRecipient(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="counselor">مشاور مهربان مدرسه</option>
                <option value="teacher">آموزگار کلاس</option>
              </select>
              <input
                placeholder="موضوع سوال یا گفتگو"
                value={qSubject}
                onChange={(e) => setQSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <textarea
                rows={3}
                placeholder="سوالت را راحت و با آرامش بنویس..."
                value={qBody}
                onChange={(e) => setQBody(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-rose-500 py-2.5 text-sm font-semibold text-white hover:bg-rose-600 cursor-pointer"
              >
                ارسال به صندوق امن
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="text-base font-bold text-slate-900">پیام‌ها و پاسخ‌های دریافت‌شده</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {data.questionBox.map((q) => (
                <div key={q.id} className="py-3.5">
                  <p className="text-xs text-slate-500">
                    به: {q.recipientRole === 'counselor' ? 'مشاور مدرسه' : 'آموزگار'} ·{' '}
                    {q.status === 'resolved' ? 'پاسخ داده شده' : 'در حال بررسی'}
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{q.subject}</p>
                  <p className="mt-1 text-xs text-slate-600">{q.body}</p>
                  {q.replyText && (
                    <p className="mt-2 rounded-xl bg-teal-50 p-3 text-xs text-teal-900">
                      پاسخ: {q.replyText}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'labs' && <ScienceLabsModule />}

      {activeSection === 'quizzes' && (
        <QuestionBankModule canDesign={false} onAttemptRecorded={loadWorkspace} />
      )}

      {activeSection === 'library' && <DigitalLibraryModule canManage={false} />}
    </div>
  );
};
