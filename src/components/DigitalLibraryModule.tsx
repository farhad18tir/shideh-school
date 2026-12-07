import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, PlusCircle, X } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';

export interface DigitalBookItem {
  id: number;
  gradeNumber: number;
  category: string;
  title: string;
  author: string;
  description: string;
  pagesCount: number;
  coverColor: string;
  chapters: Array<{ title: string; content: string }>;
}

interface DigitalLibraryModuleProps {
  initialGrade?: number | null;
  canManage?: boolean;
}

const COVER_ACCENTS: Record<string, string> = {
  teal: 'border-t-4 border-t-teal-600',
  amber: 'border-t-4 border-t-amber-500',
  rose: 'border-t-4 border-t-rose-500',
  indigo: 'border-t-4 border-t-indigo-600',
  emerald: 'border-t-4 border-t-emerald-600',
  violet: 'border-t-4 border-t-violet-600',
};

export const DigitalLibraryModule: React.FC<DigitalLibraryModuleProps> = ({
  initialGrade = null,
  canManage = false,
}) => {
  const [books, setBooks] = useState<DigitalBookItem[]>([]);
  const [selectedGrade, setSelectedGrade] = useState<number | 'all'>(initialGrade || 'all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeBook, setActiveBook] = useState<DigitalBookItem | null>(null);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [newGrade, setNewGrade] = useState(initialGrade || 4);
  const [newCategory, setNewCategory] = useState('کتاب درسی علوم');
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('فصل اول');
  const [newChapterContent, setNewChapterContent] = useState('');

  const loadBooks = async () => {
    try {
      setLoading(true);
      const data = await apiFetch<DigitalBookItem[]>('/api/library/books');
      setBooks(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری کتابخانه دیجیتالی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooks();
  }, []);

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      await apiFetch('/api/library/books', {
        method: 'POST',
        body: JSON.stringify({
          gradeNumber: newGrade,
          category: newCategory,
          title: newTitle,
          author: newAuthor,
          description: newDesc,
          pagesCount: 14,
          coverColor: 'teal',
          chapters: [
            {
              title: newChapterTitle || 'فصل اول',
              content: newChapterContent || newDesc,
            },
          ],
        }),
      });
      setNewTitle('');
      setNewAuthor('');
      setNewDesc('');
      setNewChapterContent('');
      setCreateOpen(false);
      await loadBooks();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت کتاب جدید');
    }
  };

  const categories = ['all', 'کتاب درسی علوم', 'داستان علمی', 'آزمایش‌نامه', 'کاربرگ'];

  const filteredBooks = books.filter((b) => {
    if (selectedGrade !== 'all' && b.gradeNumber !== selectedGrade) return false;
    if (selectedCategory !== 'all' && b.category !== selectedCategory) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-600" />
            کتابخانه دیجیتالی دبستان (پایه‌های اول تا ششم)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            کتاب‌های درسی علوم، داستان‌های علمی، آزمایش‌نامه‌ها و کاربرگ‌های قابل مطالعه آنلاین
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            افزودن کتاب / جزوه جدید
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
          {error}
        </div>
      )}

      {canManage && createOpen && (
        <form
          onSubmit={handleCreateBook}
          className="bg-white border border-emerald-200 rounded-xl p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900">ثبت کتاب یا جزوه آموزشی جدید</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={newGrade}
              onChange={(e) => setNewGrade(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
            >
              {[1, 2, 3, 4, 5, 6].map((g) => (
                <option key={g} value={g}>
                  پایه {g}
                </option>
              ))}
            </select>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
            >
              {categories
                .filter((c) => c !== 'all')
                .map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
            </select>
            <input
              type="text"
              required
              placeholder="عنوان کتاب یا جزوه"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="نویسنده / گروه تالیف"
              value={newAuthor}
              onChange={(e) => setNewAuthor(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
          </div>
          <input
            type="text"
            required
            placeholder="توضیح کوتاه کتاب..."
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="عنوان فصل اول"
              value={newChapterTitle}
              onChange={(e) => setNewChapterTitle(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              placeholder="متن خواندنی فصل..."
              value={newChapterContent}
              onChange={(e) => setNewChapterContent(e.target.value)}
              className="md:col-span-2 border border-slate-300 rounded-lg px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 text-slate-600"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700"
            >
              ثبت در کتابخانه
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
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
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              پایه {g}
            </button>
          ))}
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs bg-slate-50"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'all' ? 'همه دسته‌بندی‌ها' : c}
            </option>
          ))}
        </select>
      </div>

      {/* Inline Book Reader */}
      {activeBook && (
        <div className="bg-white border-2 border-emerald-500 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-semibold text-emerald-700">
                پایه {activeBook.gradeNumber} — {activeBook.category}
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-1">{activeBook.title}</h3>
              <p className="text-xs text-slate-500">نویسنده: {activeBook.author}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveBook(null)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="بستن کتاب‌خوان"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {activeBook.chapters.length > 0 ? (
            <div className="bg-amber-50/40 border border-amber-200/70 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  {activeBook.chapters[chapterIndex]?.title}
                </h4>
                <span className="text-xs text-slate-500 tabular-nums">
                  بخش {chapterIndex + 1} از {activeBook.chapters.length}
                </span>
              </div>
              <p className="text-sm text-slate-800 leading-8">
                {activeBook.chapters[chapterIndex]?.content}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-700">{activeBook.description}</p>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={chapterIndex === 0}
              onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
              className="px-3 py-1.5 rounded-lg text-xs border border-slate-200 text-slate-700 disabled:opacity-40 flex items-center gap-1"
            >
              <ChevronRight className="w-4 h-4" />
              بخش قبلی
            </button>
            <button
              type="button"
              disabled={chapterIndex >= activeBook.chapters.length - 1}
              onClick={() =>
                setChapterIndex((i) => Math.min(activeBook.chapters.length - 1, i + 1))
              }
              className="px-3 py-1.5 rounded-lg text-xs bg-emerald-600 text-white disabled:opacity-40 flex items-center gap-1"
            >
              بخش بعدی
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          در حال بارگذاری کتاب‌ها...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBooks.map((book) => (
            <div
              key={book.id}
              className={`bg-white border border-slate-200 ${
                COVER_ACCENTS[book.coverColor] || COVER_ACCENTS.teal
              } rounded-xl p-4 flex flex-col justify-between gap-3`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-emerald-700">پایه {book.gradeNumber}</span>
                  <span>{book.category}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{book.title}</h3>
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {book.description}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-500 tabular-nums">{book.pagesCount} صفحه</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveBook(book);
                    setChapterIndex(0);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium"
                >
                  مطالعه کتاب
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
