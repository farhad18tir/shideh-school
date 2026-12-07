import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, PlusCircle, Sparkles, Star, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';

export interface QuestionItem {
  id: number;
  gradeNumber: number;
  subjectTitle: string;
  chapterTitle: string;
  questionType: string;
  difficulty: string;
  questionText: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  aiProviderTag: string;
  myAttempt?: {
    selectedAnswer: string;
    isCorrect: boolean;
    scorePercent: number;
  } | null;
}

export interface SafeProviderStatus {
  id: number;
  providerKey: string;
  displayName: string;
  tier: 'free' | 'paid';
  modelName: string;
  configured: boolean;
  isActive: boolean;
  isDefault: boolean;
}

interface QuestionBankModuleProps {
  initialGrade?: number | null;
  canDesign?: boolean;
  onAttemptRecorded?: () => void;
}

export const QuestionBankModule: React.FC<QuestionBankModuleProps> = ({
  initialGrade = null,
  canDesign = false,
  onAttemptRecorded,
}) => {
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [providers, setProviders] = useState<SafeProviderStatus[]>([]);
  const [selectedGrade, setSelectedGrade] = useState<number | 'all'>(initialGrade || 'all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Interactive Quiz Answer State
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [feedbackByQ, setFeedbackByQ] = useState<
    Record<number, { isCorrect: boolean; correctAnswer: string; explanation: string; starsEarned: number }>
  >({});

  // AI Question Designer Form State
  const [designerOpen, setDesignerOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [aiGrade, setAiGrade] = useState(initialGrade || 4);
  const [aiChapter, setAiChapter] = useState('انرژی و تغییرهای ماده');
  const [aiType, setAiType] = useState<'mcq' | 'short_answer'>('mcq');
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [aiCount, setAiCount] = useState(2);
  const [aiProviderKey, setAiProviderKey] = useState('');
  const [designing, setDesigning] = useState(false);

  // Manual Question Form State
  const [mGrade, setMGrade] = useState(initialGrade || 4);
  const [mChapter, setMChapter] = useState('');
  const [mText, setMText] = useState('');
  const [mOpt1, setMOpt1] = useState('');
  const [mOpt2, setMOpt2] = useState('');
  const [mOpt3, setMOpt3] = useState('');
  const [mOpt4, setMOpt4] = useState('');
  const [mCorrect, setMCorrect] = useState('');
  const [mExplanation, setMExplanation] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const qData = await apiFetch<QuestionItem[]>('/api/questions');
      setQuestions(qData);
      if (canDesign) {
        const pData = await apiFetch<SafeProviderStatus[]>('/api/ai/providers');
        setProviders(pData.filter((p) => p.isActive));
        const def = pData.find((p) => p.isDefault && p.isActive) || pData.find((p) => p.isActive);
        if (def && !aiProviderKey) setAiProviderKey(def.providerKey);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری نمونه سوالات');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [canDesign]);

  const handleSubmitAttempt = async (q: QuestionItem) => {
    const answer = selectedAnswers[q.id];
    if (!answer) return;
    try {
      setError('');
      const res = await apiFetch<{
        isCorrect: boolean;
        correctAnswer: string;
        explanation: string;
        starsEarned: number;
      }>(`/api/student/questions/${q.id}/attempt`, {
        method: 'POST',
        body: JSON.stringify({ selectedAnswer: answer }),
      });
      setFeedbackByQ((prev) => ({ ...prev, [q.id]: res }));
      if (onAttemptRecorded) onAttemptRecorded();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در بررسی پاسخ');
    }
  };

  const handleDesignWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setDesigning(true);
      setError('');
      setNotice('');
      const res = await apiFetch<{
        providerDisplayName: string;
        savedQuestions: QuestionItem[];
      }>('/api/ai/design-questions', {
        method: 'POST',
        body: JSON.stringify({
          providerKey: aiProviderKey || undefined,
          gradeNumber: aiGrade,
          subjectTitle: `علوم تجربی پایه ${aiGrade}`,
          chapterTitle: aiChapter,
          questionType: aiType,
          difficulty: aiDifficulty,
          count: aiCount,
          saveToBank: true,
        }),
      });
      setNotice(
        `${res.savedQuestions.length} سوال جدید با «${res.providerDisplayName}» طراحی و به بانک سوال اضافه شد.`
      );
      setDesignerOpen(false);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در طراحی سوال با هوش مصنوعی');
    } finally {
      setDesigning(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      const options = [mOpt1, mOpt2, mOpt3, mOpt4].map((o) => o.trim()).filter(Boolean);
      await apiFetch('/api/questions', {
        method: 'POST',
        body: JSON.stringify({
          gradeNumber: mGrade,
          subjectTitle: `علوم تجربی پایه ${mGrade}`,
          chapterTitle: mChapter || 'فصل درسی',
          questionType: options.length > 0 ? 'mcq' : 'short_answer',
          difficulty: 'medium',
          questionText: mText,
          options,
          correctAnswer: mCorrect || options[0] || '',
          explanation: mExplanation,
        }),
      });
      setNotice('سوال جدید به بانک نمونه سوالات اضافه شد.');
      setMText('');
      setMOpt1('');
      setMOpt2('');
      setMOpt3('');
      setMOpt4('');
      setMCorrect('');
      setMExplanation('');
      setManualOpen(false);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت سوال');
    }
  };

  const filtered = questions.filter((q) => {
    if (selectedGrade !== 'all' && q.gradeNumber !== selectedGrade) return false;
    if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
    return true;
  });

  const difficultyLabel = (d: string) =>
    d === 'easy' ? 'آسان' : d === 'hard' ? 'چالشی' : 'متوسط';

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-indigo-600" />
            بانک نمونه سوالات و آزمونک‌های تعاملی علوم
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            تمرین آنلاین پایه‌های اول تا ششم با تصحیح فوری و دریافت ستاره تشویقی
          </p>
        </div>

        {canDesign && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDesignerOpen((v) => !v);
                setManualOpen(false);
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              طراحی سوال هوشمند (API رایگان / پولی)
            </button>
            <button
              type="button"
              onClick={() => {
                setManualOpen((v) => !v);
                setDesignerOpen(false);
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4" />
              ثبت دستی سوال
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
          {error}
        </div>
      )}

      {canDesign && designerOpen && (
        <form
          onSubmit={handleDesignWithAi}
          className="bg-white border border-indigo-200 rounded-xl p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            تولید سوال استاندارد با سرویس‌های متصل AI
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">سرویس و مدل هوش مصنوعی</label>
              <select
                value={aiProviderKey}
                onChange={(e) => setAiProviderKey(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
              >
                {providers.map((p) => (
                  <option key={p.providerKey} value={p.providerKey}>
                    {p.displayName} ({p.tier === 'free' ? 'رایگان' : 'پولی'}) —{' '}
                    {p.configured ? 'آماده' : 'نیازمند کلید سرور'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">پایه تحصیلی</label>
              <select
                value={aiGrade}
                onChange={(e) => setAiGrade(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
              >
                {[1, 2, 3, 4, 5, 6].map((g) => (
                  <option key={g} value={g}>
                    پایه {g} ابتدایی
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مبحث یا فصل کتاب علوم</label>
              <input
                type="text"
                value={aiChapter}
                onChange={(e) => setAiChapter(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نوع سوال</label>
              <select
                value={aiType}
                onChange={(e) => setAiType(e.target.value as 'mcq' | 'short_answer')}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
              >
                <option value="mcq">چهارگزینه‌ای</option>
                <option value="short_answer">تشریحی کوتاه‌‌پاسخ</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">سطح دشواری</label>
              <select
                value={aiDifficulty}
                onChange={(e) => setAiDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
              >
                <option value="easy">آسان</option>
                <option value="medium">متوسط</option>
                <option value="hard">چالشی</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تعداد سوال</label>
              <input
                type="number"
                min={1}
                max={5}
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDesignerOpen(false)}
              className="px-3 py-2 rounded-lg text-xs border border-slate-200 text-slate-600"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={designing}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {designing ? 'در حال طراحی سوال...' : 'طراحی و ذخیره در بانک سوال'}
            </button>
          </div>
        </form>
      )}

      {canDesign && manualOpen && (
        <form
          onSubmit={handleCreateManual}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900">افزودن دستی سوال به بانک علوم</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={mGrade}
              onChange={(e) => setMGrade(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
            >
              {[1, 2, 3, 4, 5, 6].map((g) => (
                <option key={g} value={g}>
                  پایه {g}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="عنوان فصل (مثلاً آب و چرخه آن)"
              value={mChapter}
              onChange={(e) => setMChapter(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={2}
            required
            placeholder="متن سوال..."
            value={mText}
            onChange={(e) => setMText(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <input
              type="text"
              placeholder="گزینه ۱"
              value={mOpt1}
              onChange={(e) => setMOpt1(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="گزینه ۲"
              value={mOpt2}
              onChange={(e) => setMOpt2(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="گزینه ۳"
              value={mOpt3}
              onChange={(e) => setMOpt3(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="گزینه ۴"
              value={mOpt4}
              onChange={(e) => setMOpt4(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="متن دقیق پاسخ صحیح"
              value={mCorrect}
              onChange={(e) => setMCorrect(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="توضیح علمی پاسخ"
              value={mExplanation}
              onChange={(e) => setMExplanation(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
            >
              ذخیره سوال
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedGrade('all')}
            className={`px-3 py-1.5 rounded-lg text-xs border ${
              selectedGrade === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            همه پایه‌ها
          </button>
          {[1, 2, 3, 4, 5, 6].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGrade(g)}
              className={`px-3 py-1.5 rounded-lg text-xs border ${
                selectedGrade === g
                  ? 'bg-indigo-600 text-white border-indigo-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              پایه {g}
            </button>
          ))}
        </div>

        <select
          value={difficultyFilter}
          onChange={(e) => setDifficultyFilter(e.target.value as typeof difficultyFilter)}
          className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs bg-slate-50"
        >
          <option value="all">همه سطوح دشواری</option>
          <option value="easy">آسان</option>
          <option value="medium">متوسط</option>
          <option value="hard">چالشی</option>
        </select>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          در حال بارگذاری سوالات...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((q) => {
            const fb = feedbackByQ[q.id];
            const currentAns = selectedAnswers[q.id] || q.myAttempt?.selectedAnswer || '';
            return (
              <div
                key={q.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold text-indigo-700">
                      پایه {q.gradeNumber} — {q.chapterTitle}
                    </span>
                    <div className="flex items-center gap-2">
                      <span>سطح: {difficultyLabel(q.difficulty)}</span>
                      {q.aiProviderTag !== 'manual' && q.aiProviderTag !== 'curriculum' && (
                        <span className="text-indigo-600">طراحی AI</span>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-bold text-slate-900 leading-relaxed">
                    {q.questionText}
                  </p>

                  {q.options && q.options.length > 0 ? (
                    <div className="space-y-1.5">
                      {q.options.map((opt) => {
                        const chosen = currentAns === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [q.id]: opt }))
                            }
                            className={`w-full text-right px-3 py-2 rounded-lg border text-xs transition-colors ${
                              chosen
                                ? 'bg-indigo-50 border-indigo-500 text-indigo-900 font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      placeholder="پاسخ کوتاه خود را بنویسید..."
                      value={currentAns}
                      onChange={(e) =>
                        setSelectedAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
                    />
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!currentAns}
                      onClick={() => handleSubmitAttempt(q)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-40"
                    >
                      بررسی پاسخ
                    </button>
                    {q.myAttempt && !fb && (
                      <span
                        className={`text-xs font-medium ${
                          q.myAttempt.isCorrect ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {q.myAttempt.isCorrect ? 'قبلاً پاسخ صحیح داده‌اید' : 'تلاش قبلی ثبت شده'}
                      </span>
                    )}
                  </div>

                  {fb && (
                    <div
                      className={`p-3 rounded-lg border text-xs space-y-1 ${
                        fb.isCorrect
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          {fb.isCorrect ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              آفرین! پاسخ کاملاً درست است.
                            </>
                          ) : (
                            <>
                              <XCircle className="w-4 h-4 text-rose-600" />
                              پاسخ صحیح: {fb.correctAnswer}
                            </>
                          )}
                        </span>
                        {fb.starsEarned > 0 && (
                          <span className="flex items-center gap-1 text-amber-700">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />+
                            {fb.starsEarned} ستاره
                          </span>
                        )}
                      </div>
                      {fb.explanation && <p className="leading-relaxed">{fb.explanation}</p>}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
