import React, { useEffect, useState } from 'react';
import { BarChart3, Download, Search, Users } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toPersianDigits } from '../lib/jalali';

interface ManagementReportResponse {
  totals: {
    totalStudents: number;
    averageAttendanceRate: number;
    averageHomeworkRate: number;
    averageQuizScore: number;
    needsSupportStudents: number;
  };
  classSummaries: Array<{
    classId: number;
    classTitle: string;
    gradeNumber: number;
    gradeTitle: string;
    teacherName: string;
    studentCount: number;
    attendanceRate: number;
    homeworkRate: number;
    quizAverage: number;
    needsSupportCount: number;
  }>;
  studentReports: Array<{
    studentId: number;
    studentCode: string;
    fullName: string;
    gradeNumber: number;
    gradeTitle: string;
    classId: number;
    classTitle: string;
    teacherName: string;
    attendancePresent: number;
    attendanceLate: number;
    attendanceAbsent: number;
    attendanceRate: number;
    homeworkSubmitted: number;
    homeworkTotal: number;
    homeworkRate: number;
    quizAttempts: number;
    quizAverage: number;
    starsCount: number;
    latestIndicator: string;
    latestObservationText: string;
    supportNeeded: boolean;
  }>;
}

export const AdminManagementReportPanel: React.FC = () => {
  const [data, setData] = useState<ManagementReportResponse | null>(null);
  const [gradeFilter, setGradeFilter] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [onlySupport, setOnlySupport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await apiFetch<ManagementReportResponse>('/api/admin/management-report');
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'خطا در دریافت گزارش مدیریتی');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        در حال تجمیع داده‌های آموزگاران و تهیه گزارش مدیریتی...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error || 'امکان بارگذاری گزارش مدیریتی وجود ندارد.'}
      </div>
    );
  }

  const filteredStudents = data.studentReports.filter((r) => {
    if (gradeFilter !== 'all' && r.gradeNumber !== gradeFilter) return false;
    if (onlySupport && !r.supportNeeded) return false;
    if (
      search.trim() &&
      !r.fullName.includes(search.trim()) &&
      !r.studentCode.toLowerCase().includes(search.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleExportCsv = () => {
    const header = [
      'کد دانش‌آموز',
      'نام و نام خانوادگی',
      'پایه',
      'کلاس',
      'آموزگار',
      'نرخ حضور (%)',
      'تکلیف (%)',
      'میانگین آزمون علوم (%)',
      'ستاره‌ها',
      'آخرین ارزیابی توصیفی',
      'نیازمند همراهی',
    ];
    const rows = filteredStudents.map((r) => [
      r.studentCode,
      r.fullName,
      r.gradeTitle || `پایه ${r.gradeNumber}`,
      r.classTitle,
      r.teacherName,
      String(r.attendanceRate),
      String(r.homeworkRate),
      String(r.quizAverage),
      String(r.starsCount),
      r.latestIndicator,
      r.supportNeeded ? 'بله' : 'خیر',
    ]);
    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'school-management-report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">کل دانش‌آموزان گزارش</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {toPersianDigits(data.totals.totalStudents)} نفر
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">میانگین حضور و غیاب</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {toPersianDigits(data.totals.averageAttendanceRate)}٪
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">میانگین انجام تکالیف</p>
          <p className="mt-1.5 text-2xl font-bold text-teal-700 tabular-nums">
            {toPersianDigits(data.totals.averageHomeworkRate)}٪
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">میانگین آزمونک علوم</p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-700 tabular-nums">
            {toPersianDigits(data.totals.averageQuizScore)}٪
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">نیازمند پیگیری آموزشی</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {toPersianDigits(data.totals.needsSupportStudents)} نفر
          </p>
        </div>
      </div>

      {/* Class-by-class Teacher Data Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-teal-600" />
              خلاصه عملکرد کلاس‌ها بر اساس داده‌های ثبت‌شده آموزگاران
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              مقایسه وضعیت حضور، تکلیف و ارزیابی علوم در پایه‌های اول تا ششم
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 font-medium">پایه و کلاس</th>
                <th className="py-2.5 font-medium">آموزگار مسئول</th>
                <th className="py-2.5 font-medium">تعداد دانش‌آموز</th>
                <th className="py-2.5 font-medium">میانگین حضور</th>
                <th className="py-2.5 font-medium">میانگین تکلیف</th>
                <th className="py-2.5 font-medium">میانگین آزمون علوم</th>
                <th className="py-2.5 font-medium">نیازمند همراهی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.classSummaries.map((cls) => (
                <tr key={cls.classId} className="hover:bg-slate-50">
                  <td className="py-3 font-semibold text-slate-900">
                    {cls.classTitle} ({cls.gradeTitle})
                  </td>
                  <td className="py-3 text-slate-600">{cls.teacherName}</td>
                  <td className="py-3 tabular-nums">{toPersianDigits(cls.studentCount)} نفر</td>
                  <td className="py-3 tabular-nums font-medium text-emerald-700">
                    {toPersianDigits(cls.attendanceRate)}٪
                  </td>
                  <td className="py-3 tabular-nums font-medium text-teal-700">
                    {toPersianDigits(cls.homeworkRate)}٪
                  </td>
                  <td className="py-3 tabular-nums font-medium text-indigo-700">
                    {toPersianDigits(cls.quizAverage)}٪
                  </td>
                  <td className="py-3 tabular-nums">
                    <span className={cls.needsSupportCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                      {toPersianDigits(cls.needsSupportCount)} نفر
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Student Management Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              پلتفرم اطلاعات عملکرد دانش‌آموزان (پایه‌های اول تا ششم)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              مشاهده شاخص‌های تجمیعی تک‌به‌تک دانش‌آموزان با امکان فیلتر پایه و دریافت خروجی گزارش
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            دریافت خروجی اکسل (CSV)
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGradeFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                gradeFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              همه ({toPersianDigits(data.studentReports.length)})
            </button>
            {[1, 2, 3, 4, 5, 6].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGradeFilter(g)}
                className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                  gradeFilter === g
                    ? 'bg-teal-600 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                پایه {toPersianDigits(g)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlySupport}
                onChange={(e) => setOnlySupport(e.target.checked)}
                className="h-4 w-4 accent-amber-600"
              />
              <span>فقط نیازمند همراهی</span>
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
              <input
                type="text"
                placeholder="جستجوی نام یا کد..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pr-8 pl-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-48"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 font-medium">کد</th>
                <th className="py-2.5 font-medium">نام دانش‌آموز</th>
                <th className="py-2.5 font-medium">کلاس / پایه</th>
                <th className="py-2.5 font-medium">حضور</th>
                <th className="py-2.5 font-medium">تکالیف</th>
                <th className="py-2.5 font-medium">آزمون علوم</th>
                <th className="py-2.5 font-medium">ستاره</th>
                <th className="py-2.5 font-medium">آخرین ارزیابی آموزگار</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((r) => (
                <tr key={r.studentId} className="hover:bg-slate-50">
                  <td className="py-2.5 font-mono text-slate-500">{r.studentCode}</td>
                  <td className="py-2.5 font-semibold text-slate-900">
                    {r.fullName}
                    {r.supportNeeded && (
                      <span className="mr-2 text-[11px] font-medium text-amber-700">
                        (نیازمند پیگیری)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 text-slate-600">{r.classTitle}</td>
                  <td className="py-2.5 tabular-nums text-emerald-700">
                    {toPersianDigits(r.attendanceRate)}٪
                  </td>
                  <td className="py-2.5 tabular-nums text-teal-700">
                    {toPersianDigits(r.homeworkRate)}٪
                  </td>
                  <td className="py-2.5 tabular-nums text-indigo-700">
                    {r.quizAttempts > 0 ? `${toPersianDigits(r.quizAverage)}٪` : '—'}
                  </td>
                  <td className="py-2.5 tabular-nums text-amber-700">
                    {toPersianDigits(r.starsCount)}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`font-medium ${
                        r.latestIndicator === 'نیاز به تلاش بیشتر'
                          ? 'text-amber-700'
                          : 'text-teal-800'
                      }`}
                    >
                      {r.latestIndicator}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
