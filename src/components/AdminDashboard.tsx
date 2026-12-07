import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Link2,
  Megaphone,
  Plus,
  Settings,
  Shield,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toPersianDigits } from '../lib/jalali';
import { AdminManagementReportPanel } from './AdminManagementReportPanel';
import { AdminAiProvidersPanel } from './AdminAiProvidersPanel';
import { TelegramPanel } from './TelegramPanel';
import { ScienceLabsModule } from './ScienceLabsModule';
import { DigitalLibraryModule } from './DigitalLibraryModule';

interface AdminOverviewResponse {
  kpis: {
    totalStudents: number;
    totalTeachers: number;
    activeClasses: number;
    attendanceToday: {
      present: number;
      late: number;
      absent: number;
      totalRecorded: number;
    };
    homeworkRate: number;
    pendingRequests: number;
    pendingCreativeApprovals: number;
    upcomingEventsCount: number;
  };
  earlyWarnings: Array<{
    studentId: number;
    studentName: string;
    classTitle: string;
    signalType: string;
    evidence: string;
    uncertaintyNote: string;
    recommendedSupport: string;
  }>;
  structure: {
    academicYears: Array<{
      id: number;
      title: string;
      startDateJalali: string;
      endDateJalali: string;
      isCurrent: boolean;
    }>;
    grades: Array<{ id: number; number: number; title: string }>;
    classes: Array<{
      id: number;
      gradeId: number;
      academicYearId: number;
      section: string;
      title: string;
      roomNumber: string;
      capacity: number;
    }>;
    subjects: Array<{ id: number; title: string; code: string; gradeId: number }>;
    teachers: Array<{
      id: number;
      userId: number;
      fullName: string;
      username: string;
      email: string;
      specialty: string;
      personnelCode: string;
      assignments: Array<{
        id: number;
        classId: number;
        subjectId: number;
        isHomeroom: boolean;
        classTitle: string;
        subjectTitle: string;
      }>;
    }>;
    students: Array<{
      id: number;
      studentCode: string;
      firstName: string;
      lastName: string;
      classId: number;
      classTitle: string;
      username: string;
      email: string;
      starsCount: number;
      enrollmentStatus: string;
    }>;
    parents: Array<{
      id: number;
      userId: number;
      fullName: string;
      username: string;
      email: string;
      relationTitle: string;
      childrenNames: string[];
    }>;
    users: Array<{
      id: number;
      username: string;
      email: string;
      fullName: string;
      role: string;
      isActive: boolean;
    }>;
  };
  pendingRequests: Array<{
    id: number;
    requestType: string;
    subject: string;
    body: string;
    status: string;
    replyText: string;
    recipientRole: string;
  }>;
  auditLogs: Array<{
    id: number;
    actorRole: string;
    action: string;
    entityType: string;
    details: string;
    createdAt: string;
  }>;
}

interface AdminDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  settings: {
    schoolName: string;
    academicYearTitle: string;
    notifyOnAbsence: boolean;
    aiAssistantEnabled: boolean;
    mediaConsentDefault: boolean;
  } | null;
  onRefreshShell: () => void;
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

const GRADE_DEFAULT_TITLES: Record<number, string> = {
  1: 'پایه اول',
  2: 'پایه دوم',
  3: 'پایه سوم',
  4: 'پایه چهارم',
  5: 'پایه پنجم',
  6: 'پایه ششم',
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  activeTab,
  onTabChange,
  settings,
  onRefreshShell,
}) => {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [announcements, setAnnouncements] = useState<
    Array<{ id: number; title: string; body: string; scopeType: string; dateJalali: string; ackCount: number }>
  >([]);
  const [events, setEvents] = useState<
    Array<{ id: number; title: string; description: string; category: string; dateJalali: string; timeRange: string; scope: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Individual User Provisioning Form
  const [newUserName, setNewUserName] = useState('');
  const [newUserUsername, setNewUserUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('teacher');
  const [newUserPersonnelCode, setNewUserPersonnelCode] = useState('');
  const [newUserSpecialty, setNewUserSpecialty] = useState('آموزگار ابتدایی');
  const [newUserRelation, setNewUserRelation] = useState('مادر');
  const [newUserStudentCode, setNewUserStudentCode] = useState('');
  const [newUserClassId, setNewUserClassId] = useState('');
  const [newUserBirthDate, setNewUserBirthDate] = useState('۱۳۹۶/۰۱/۰۱');
  const [resetPasswordDrafts, setResetPasswordDrafts] = useState<Record<number, string>>({});

  // Teacher Assignment Form
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignClassId, setAssignClassId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignIsHomeroom, setAssignIsHomeroom] = useState(true);

  // Parent-Student Link Form
  const [linkParentId, setLinkParentId] = useState('');
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkRelType, setLinkRelType] = useState('مادر');

  // Academic Structure Forms
  const [yearTitle, setYearTitle] = useState('۱۴۰۵-۱۴۰۶');
  const [yearIsCurrent, setYearIsCurrent] = useState(true);

  const [gradeNumber, setGradeNumber] = useState(1);
  const [gradeTitle, setGradeTitle] = useState('پایه اول');

  const [subjectTitle, setSubjectTitle] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectGradeId, setSubjectGradeId] = useState('');

  const [newClassYearId, setNewClassYearId] = useState('');
  const [newClassGradeId, setNewClassGradeId] = useState('');
  const [newClassSection, setNewClassSection] = useState('الف');
  const [newClassRoom, setNewClassRoom] = useState('۱۰۱');
  const [newClassCapacity, setNewClassCapacity] = useState(24);

  const [newStudentFirst, setNewStudentFirst] = useState('');
  const [newStudentLast, setNewStudentLast] = useState('');
  const [newStudentCode, setNewStudentCode] = useState('');
  const [newStudentClassId, setNewStudentClassId] = useState('');
  const [newStudentUsername, setNewStudentUsername] = useState('');
  const [newStudentPassword, setNewStudentPassword] = useState('');
  const [newStudentBirthDate, setNewStudentBirthDate] = useState('۱۳۹۶/۰۱/۰۱');

  // Comms Forms
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annScope, setAnnScope] = useState('school');
  const [annAck, setAnnAck] = useState(false);

  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evDate, setEvDate] = useState('۱۴۰۵/۱۰/۰۲');
  const [evCategory, setEvCategory] = useState('فرهنگی');

  // AI Form
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [overview, annList, evList] = await Promise.all([
        apiFetch<AdminOverviewResponse>('/api/admin/overview'),
        apiFetch<Array<{ id: number; title: string; body: string; scopeType: string; dateJalali: string; ackCount: number }>>('/api/announcements'),
        apiFetch<Array<{ id: number; title: string; description: string; category: string; dateJalali: string; timeRange: string; scope: string }>>('/api/events'),
      ]);
      setData(overview);
      setAnnouncements(annList);
      setEvents(evList);

      const s = overview.structure;
      if (s.academicYears.length > 0 && !newClassYearId) {
        const cur = s.academicYears.find((y) => y.isCurrent) || s.academicYears[0];
        setNewClassYearId(String(cur.id));
      }
      if (s.grades.length > 0) {
        if (!newClassGradeId) setNewClassGradeId(String(s.grades[0].id));
        if (!subjectGradeId) setSubjectGradeId(String(s.grades[0].id));
      }
      if (s.classes.length > 0) {
        if (!newStudentClassId) setNewStudentClassId(String(s.classes[0].id));
        if (!newUserClassId) setNewUserClassId(String(s.classes[0].id));
        if (!assignClassId) setAssignClassId(String(s.classes[0].id));
      }
      if (s.teachers.length > 0 && !assignTeacherId) {
        setAssignTeacherId(String(s.teachers[0].id));
      }
      if (s.subjects.length > 0 && !assignSubjectId) {
        setAssignSubjectId(String(s.subjects[0].id));
      }
      if (s.parents.length > 0 && !linkParentId) {
        setLinkParentId(String(s.parents[0].id));
      }
      if (s.students.length > 0 && !linkStudentId) {
        setLinkStudentId(String(s.students[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات مدیریت');
    } finally {
      setLoading(false);
    }
  }, [
    assignClassId,
    assignSubjectId,
    assignTeacherId,
    linkParentId,
    linkStudentId,
    newClassGradeId,
    newClassYearId,
    newStudentClassId,
    newUserClassId,
    subjectGradeId,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newUserName,
          username: newUserUsername,
          password: newUserPassword,
          role: newUserRole,
          personnelCode: newUserPersonnelCode,
          specialty: newUserSpecialty,
          relationTitle: newUserRelation,
          studentCode: newUserStudentCode,
          classId: newUserClassId ? Number(newUserClassId) : undefined,
          birthDateJalali: newUserBirthDate,
        }),
      });
      setNewUserName('');
      setNewUserUsername('');
      setNewUserPassword('');
      setNewUserPersonnelCode('');
      setNewUserStudentCode('');
      setFeedback('حساب کاربری با نام کاربری و رمز عبور تعریف شد. این شخص اکنون می‌تواند وارد سامانه شود.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در تعریف دسترسی کاربر');
    }
  };

  const handleAssignTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/teacher-assignments', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: Number(assignTeacherId),
          classId: Number(assignClassId),
          subjectId: Number(assignSubjectId),
          isHomeroom: assignIsHomeroom,
        }),
      });
      setFeedback('کلاس و درس به آموزگار تخصیص داده شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در تخصیص کلاس به آموزگار');
    }
  };

  const handleLinkParent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/parent-links', {
        method: 'POST',
        body: JSON.stringify({
          parentId: Number(linkParentId),
          studentId: Number(linkStudentId),
          relationshipType: linkRelType,
        }),
      });
      setFeedback('حساب ولی با موفقیت به پرونده دانش‌آموز متصل شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در اتصال ولی به دانش‌آموز');
    }
  };

  const handleCreateAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/academic-years', {
        method: 'POST',
        body: JSON.stringify({
          title: yearTitle,
          isCurrent: yearIsCurrent,
        }),
      });
      setFeedback('سال تحصیلی با موفقیت ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت سال تحصیلی');
    }
  };

  const handleCreateGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/grades', {
        method: 'POST',
        body: JSON.stringify({
          number: gradeNumber,
          title: gradeTitle,
        }),
      });
      setFeedback(`${gradeTitle} با موفقیت ثبت شد.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت پایه تحصیلی');
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify({
          title: subjectTitle,
          code: subjectCode,
          gradeId: Number(subjectGradeId),
        }),
      });
      setSubjectTitle('');
      setSubjectCode('');
      setFeedback('درس جدید با موفقیت ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت درس');
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassYearId || !newClassGradeId) {
      setError('ابتدا سال تحصیلی و پایه تحصیلی را تعریف کنید.');
      return;
    }
    setError(null);
    try {
      await apiFetch('/api/admin/classes', {
        method: 'POST',
        body: JSON.stringify({
          academicYearId: Number(newClassYearId),
          gradeId: Number(newClassGradeId),
          section: newClassSection,
          roomNumber: newClassRoom,
          capacity: newClassCapacity,
        }),
      });
      setFeedback('کلاس جدید با موفقیت ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ایجاد کلاس');
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentClassId) {
      setError('ابتدا یک کلاس ایجاد کنید تا امکان ثبت‌نام دانش‌آموز وجود داشته باشد.');
      return;
    }
    setError(null);
    try {
      await apiFetch('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          firstName: newStudentFirst,
          lastName: newStudentLast,
          studentCode: newStudentCode,
          classId: Number(newStudentClassId),
          username: newStudentUsername,
          password: newStudentPassword,
          birthDateJalali: newStudentBirthDate,
        }),
      });
      setNewStudentFirst('');
      setNewStudentLast('');
      setNewStudentCode('');
      setNewStudentUsername('');
      setNewStudentPassword('');
      setFeedback('پرونده دانش‌آموز جدید با موفقیت ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت‌نام دانش‌آموز');
    }
  };

  const handleUpdateUserRole = async (userId: number, role: string, isActive: boolean) => {
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role, isActive }),
      });
      setFeedback('سطح دسترسی کاربر بروزرسانی شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در تغییر دسترسی');
    }
  };

  const handleResetUserPassword = async (userId: number) => {
    const newPassword = resetPasswordDrafts[userId];
    if (!newPassword || newPassword.length < 6) {
      setError('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    try {
      setError(null);
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword }),
      });
      setResetPasswordDrafts((prev) => ({ ...prev, [userId]: '' }));
      setFeedback('رمز عبور جدید برای کاربر ثبت و نشست‌های قبلی بسته شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بازنشانی رمز عبور');
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          body: annBody,
          scopeType: annScope,
          requiresAck: annAck,
        }),
      });
      setAnnTitle('');
      setAnnBody('');
      setFeedback('اطلاعیه با موفقیت منتشر شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در انتشار اطلاعیه');
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          title: evTitle,
          description: evDesc,
          category: evCategory,
          dateJalali: evDate,
        }),
      });
      setEvTitle('');
      setEvDesc('');
      setFeedback('رویداد در تقویم شمسی مدرسه ثبت شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت رویداد');
    }
  };

  const handleReplyRequest = async (id: number) => {
    const replyText = replyDrafts[id];
    if (!replyText) return;
    try {
      await apiFetch(`/api/messages/${id}/reply`, {
        method: 'PATCH',
        body: JSON.stringify({ replyText, status: 'resolved' }),
      });
      setFeedback('پاسخ درخواست ثبت و ارسال شد.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت پاسخ');
    }
  };

  const handleToggleSetting = async (
    key: 'notifyOnAbsence' | 'aiAssistantEnabled' | 'mediaConsentDefault',
    value: boolean
  ) => {
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ [key]: value }),
      });
      setFeedback('تنظیمات مدرسه ذخیره شد.');
      onRefreshShell();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات');
    }
  };

  const handleAdminAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || !data) return;
    try {
      setAiLoading(true);
      setError(null);
      const summaryContext = `تعداد دانش‌آموزان: ${data.kpis.totalStudents}، کلاس‌های فعال: ${data.kpis.activeClasses}، نرخ انجام تکالیف: ${data.kpis.homeworkRate}%، هشدارهای حمایتی باز: ${data.earlyWarnings.length}`;
      const res = await apiFetch<{ reply: string }>('/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({
          feature: 'admin_analytics',
          prompt: aiPrompt,
          anonymizedContext: summaryContext,
        }),
      });
      setAiResponse(res.reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تحلیل هوشمند');
    } finally {
      setAiLoading(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error || 'امکان بارگذاری اطلاعات وجود ندارد.'}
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

      {/* Segmented sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {[
          { id: 'users', label: 'تعریف دسترسی فردی و کاربران' },
          { id: 'structure', label: 'سال تحصیلی، پایه‌ها، کلاس‌ها و دروس' },
          { id: 'management_report', label: 'گزارش مدیریتی عملکرد (داده‌های معلم‌ها)' },
          { id: 'ai_providers', label: 'اتصال APIها (رایگان/پولی) و طراحی سوال' },
          { id: 'telegram', label: 'ربات تلگرام (گزارش و ورود داده)' },
          { id: 'science_hub', label: 'آزمایشگاه علوم و کتابخانه' },
          { id: 'overview', label: 'نمای کلی و هشدارهای حمایتی' },
          { id: 'comms', label: 'مرکز اطلاعیه‌ها و تقویم' },
          { id: 'requests', label: 'درخواست‌ها و گزارش ممیزی' },
          { id: 'ai', label: 'تحلیلگر هوشمند مدیریت' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-teal-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Form 1: Individual user creation */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    تعریف کاربر جدید با نام کاربری و رمز عبور
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    هر عضو کادر، آموزگار، ولی یا دانش‌آموز صرفاً با نام کاربری و رمز عبور تعریف‌شده در این بخش وارد سامانه می‌شود.
                  </p>
                </div>
                <UserPlus className="h-5 w-5 text-teal-600 shrink-0" />
              </div>

              <form onSubmit={handleCreateUser} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">نام و نام خانوادگی</label>
                  <input
                    placeholder="مثلاً: زهرا احمدی"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">نام کاربری (انگلیسی)</label>
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="z.ahmadi"
                      value={newUserUsername}
                      onChange={(e) => setNewUserUsername(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-left font-mono"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">رمز عبور (حداقل ۶ کاراکتر)</label>
                    <input
                      type="password"
                      dir="ltr"
                      placeholder="••••••"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-left"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">نقش و سطح دسترسی</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(ROLE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {newUserRole === 'teacher' && (
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">کد پرسنلی</label>
                      <input
                        placeholder="مثلاً TCH-101"
                        value={newUserPersonnelCode}
                        onChange={(e) => setNewUserPersonnelCode(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">تخصص تدریس</label>
                      <input
                        placeholder="آموزگار ابتدایی"
                        value={newUserSpecialty}
                        onChange={(e) => setNewUserSpecialty(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                {newUserRole === 'parent' && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <label className="block text-xs font-medium text-slate-600">نسبت با دانش‌آموز</label>
                    <select
                      value={newUserRelation}
                      onChange={(e) => setNewUserRelation(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="مادر">مادر</option>
                      <option value="پدر">پدر</option>
                      <option value="سرپرست قانونی">سرپرست قانونی</option>
                    </select>
                  </div>
                )}

                {newUserRole === 'student' && (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    {data.structure.classes.length === 0 ? (
                      <div className="text-xs text-amber-800">
                        <p>برای تعریف دانش‌آموز، ابتدا باید حداقل یک کلاس در بخش ساختار آموزشی ایجاد شود.</p>
                        <button
                          type="button"
                          onClick={() => onTabChange('structure')}
                          className="mt-1.5 font-semibold text-teal-700 underline cursor-pointer"
                        >
                          رفتن به بخش پایه‌ها و کلاس‌ها
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-600">کد دانش‌آموزی</label>
                            <input
                              placeholder="STD-101"
                              value={newUserStudentCode}
                              onChange={(e) => setNewUserStudentCode(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-600">تاریخ تولد شمسی</label>
                            <input
                              placeholder="۱۳۹۶/۰۱/۰۱"
                              value={newUserBirthDate}
                              onChange={(e) => setNewUserBirthDate(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600">کلاس</label>
                          <select
                            value={newUserClassId}
                            onChange={(e) => setNewUserClassId(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          >
                            {data.structure.classes.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={newUserRole === 'student' && data.structure.classes.length === 0}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>ثبت دسترسی فردی</span>
                </button>
              </form>
            </div>

            {/* Forms 2 & 3: Teacher Assignments and Parent Links */}
            <div className="space-y-6 lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">تخصیص آموزگار به کلاس و درس</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      هر آموزگار تنها به دانش‌آموزان و داده‌های کلاس‌های تخصیص‌یافته به خود دسترسی دارد.
                    </p>
                  </div>
                  <BookOpen className="h-5 w-5 text-slate-400" />
                </div>

                {data.structure.teachers.length === 0 ||
                data.structure.classes.length === 0 ||
                data.structure.subjects.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">
                    برای تخصیص کلاس، ابتدا باید حداقل یک آموزگار، یک کلاس و یک درس تعریف شده باشد.
                  </p>
                ) : (
                  <form onSubmit={handleAssignTeacher} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <select
                      value={assignTeacherId}
                      onChange={(e) => setAssignTeacherId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      {data.structure.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.fullName}
                        </option>
                      ))}
                    </select>
                    <select
                      value={assignClassId}
                      onChange={(e) => setAssignClassId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      {data.structure.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={assignSubjectId}
                      onChange={(e) => setAssignSubjectId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      {data.structure.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.title}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={assignIsHomeroom}
                        onChange={(e) => setAssignIsHomeroom(e.target.checked)}
                        className="h-4 w-4 accent-teal-600"
                      />
                      <span>آموزگار اصلی (راهنمای کلاس)</span>
                    </label>
                    <button
                      type="submit"
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                    >
                      ثبت تخصیص کلاس
                    </button>
                  </form>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">اتصال ولی به پرونده دانش‌آموز</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      والدین پس از ورود، تنها وضعیت تحصیلی و حضور فرزندان متصل‌شده خود را مشاهده می‌کنند.
                    </p>
                  </div>
                  <Link2 className="h-5 w-5 text-slate-400" />
                </div>

                {data.structure.parents.length === 0 || data.structure.students.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">
                    برای ایجاد پیوند خانوادگی، ابتدا کاربر ولی و پرونده دانش‌آموز را تعریف کنید.
                  </p>
                ) : (
                  <form onSubmit={handleLinkParent} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <select
                      value={linkParentId}
                      onChange={(e) => setLinkParentId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      {data.structure.parents.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                    <select
                      value={linkStudentId}
                      onChange={(e) => setLinkStudentId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      {data.structure.students.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.firstName} {st.lastName} ({st.classTitle})
                        </option>
                      ))}
                    </select>
                    <select
                      value={linkRelType}
                      onChange={(e) => setLinkRelType(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <option value="مادر">مادر</option>
                      <option value="پدر">پدر</option>
                      <option value="سرپرست قانونی">سرپرست قانونی</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-700 cursor-pointer"
                    >
                      اتصال ولی به فرزند
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>

          {/* Users directory table */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">فهرست کاربران مجاز و نقش‌های دسترسی</h2>
                <p className="mt-1 text-xs text-slate-500">
                  تغییر نقش و فعال‌سازی یا تعلیق حساب کاربری با ثبت در گزارش ممیزی امنیتی
                </p>
              </div>
              <Shield className="h-5 w-5 text-teal-600" />
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 font-medium">نام و نام خانوادگی</th>
                    <th className="py-3 font-medium">نام کاربری</th>
                    <th className="py-3 font-medium">نقش اصلی</th>
                    <th className="py-3 font-medium">وضعیت حساب</th>
                    <th className="py-3 font-medium">بازنشانی رمز عبور</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.structure.users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-3 font-medium text-slate-900">{u.fullName}</td>
                      <td className="py-3 font-mono text-xs text-slate-600">{u.username}</td>
                      <td className="py-3">
                        <select
                          value={u.role}
                          onChange={(e) => handleUpdateUserRole(u.id, e.target.value, u.isActive)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {Object.entries(ROLE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => handleUpdateUserRole(u.id, u.role, !u.isActive)}
                          className={`text-xs font-medium underline cursor-pointer ${
                            u.isActive ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {u.isActive ? 'فعال (تعلیق)' : 'غیرفعال (فعال‌سازی)'}
                        </button>
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="password"
                            dir="ltr"
                            placeholder="رمز جدید"
                            value={resetPasswordDrafts[u.id] || ''}
                            onChange={(e) =>
                              setResetPasswordDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-xs text-left"
                          />
                          <button
                            type="button"
                            onClick={() => handleResetUserPassword(u.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                          >
                            ثبت رمز
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Teachers and Parents overview */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900">آموزگاران و کلاس‌های تخصیص‌یافته</h3>
              <div className="mt-4 divide-y divide-slate-100">
                {data.structure.teachers.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">هنوز آموزگاری تعریف نشده است.</p>
                ) : (
                  data.structure.teachers.map((t) => (
                    <div key={t.id} className="py-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {t.fullName} · <span className="font-mono text-xs text-slate-500">{t.personnelCode}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {t.assignments.length === 0
                          ? 'کلاسی تخصیص داده نشده است'
                          : t.assignments.map((a) => `${a.classTitle} (${a.subjectTitle})`).join(' · ')}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900">اولیا و فرزندان متصل</h3>
              <div className="mt-4 divide-y divide-slate-100">
                {data.structure.parents.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">هنوز کاربری با نقش اولیا تعریف نشده است.</p>
                ) : (
                  data.structure.parents.map((p) => (
                    <div key={p.id} className="py-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {p.fullName} · <span className="text-xs font-normal text-slate-500">{p.relationTitle}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {p.childrenNames.length === 0
                          ? 'فرزندی متصل نشده است'
                          : `فرزندان: ${p.childrenNames.join('، ')}`}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'structure' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            {/* Step 1: Academic Year & Grades */}
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-slate-900">۱. سال تحصیلی و پایه‌ها (اول تا ششم)</h2>
              <form onSubmit={handleCreateAcademicYear} className="mt-4 space-y-2.5 border-b border-slate-100 pb-4">
                <label className="block text-xs font-medium text-slate-600">تعریف سال تحصیلی</label>
                <div className="flex gap-2">
                  <input
                    placeholder="مثلاً ۱۴۰۵-۱۴۰۶"
                    value={yearTitle}
                    onChange={(e) => setYearTitle(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    required
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-700 cursor-pointer"
                  >
                    ثبت سال
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={yearIsCurrent}
                    onChange={(e) => setYearIsCurrent(e.target.checked)}
                    className="h-3.5 w-3.5 accent-teal-600"
                  />
                  <span>تنظیم به عنوان سال تحصیلی جاری</span>
                </label>
              </form>

              <form onSubmit={handleCreateGrade} className="mt-4 space-y-2.5 border-b border-slate-100 pb-4">
                <label className="block text-xs font-medium text-slate-600">افزودن پایه تحصیلی</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={gradeNumber}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setGradeNumber(n);
                      setGradeTitle(GRADE_DEFAULT_TITLES[n] || `پایه ${n}`);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {GRADE_DEFAULT_TITLES[n]}
                      </option>
                    ))}
                  </select>
                  <input
                    value={gradeTitle}
                    onChange={(e) => setGradeTitle(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  ثبت پایه تحصیلی
                </button>
              </form>

              <form onSubmit={handleCreateSubject} className="mt-4 space-y-2.5">
                <label className="block text-xs font-medium text-slate-600">افزودن درس</label>
                {data.structure.grades.length === 0 ? (
                  <p className="text-xs text-slate-500">ابتدا یک پایه تحصیلی ثبت کنید.</p>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        placeholder="عنوان درس"
                        value={subjectTitle}
                        onChange={(e) => setSubjectTitle(e.target.value)}
                        className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                        required
                      />
                      <input
                        placeholder="کد (MATH-1)"
                        value={subjectCode}
                        onChange={(e) => setSubjectCode(e.target.value)}
                        className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                        required
                      />
                      <select
                        value={subjectGradeId}
                        onChange={(e) => setSubjectGradeId(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      >
                        {data.structure.grades.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      ثبت درس
                    </button>
                  </>
                )}
              </form>
            </div>

            {/* Step 2: Class & Student Enrollment */}
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-slate-900">۲. ایجاد کلاس و ثبت‌نام دانش‌آموز</h2>
              {data.structure.academicYears.length === 0 || data.structure.grades.length === 0 ? (
                <p className="mt-3 text-xs text-amber-800">
                  برای ایجاد کلاس، ابتدا در بخش بالا سال تحصیلی و حداقل یک پایه تحصیلی تعریف کنید.
                </p>
              ) : (
                <form onSubmit={handleCreateClass} className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">سال تحصیلی</label>
                      <select
                        value={newClassYearId}
                        onChange={(e) => setNewClassYearId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        {data.structure.academicYears.map((y) => (
                          <option key={y.id} value={y.id}>
                            {y.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">پایه تحصیلی</label>
                      <select
                        value={newClassGradeId}
                        onChange={(e) => setNewClassGradeId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        {data.structure.grades.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">شعبه</label>
                      <input
                        value={newClassSection}
                        onChange={(e) => setNewClassSection(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">اتاق</label>
                      <input
                        value={newClassRoom}
                        onChange={(e) => setNewClassRoom(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">ظرفیت</label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={newClassCapacity}
                        onChange={(e) => setNewClassCapacity(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>ثبت کلاس</span>
                  </button>
                </form>
              )}

              <h3 className="mt-8 border-t border-slate-100 pt-6 text-base font-semibold text-slate-900">
                ثبت‌نام دانش‌آموز جدید
              </h3>
              {data.structure.classes.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">ابتدا یک کلاس ایجاد کنید.</p>
              ) : (
                <form onSubmit={handleEnrollStudent} className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      placeholder="نام"
                      value={newStudentFirst}
                      onChange={(e) => setNewStudentFirst(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      required
                    />
                    <input
                      placeholder="نام خانوادگی"
                      value={newStudentLast}
                      onChange={(e) => setNewStudentLast(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      placeholder="کد دانش‌آموزی"
                      value={newStudentCode}
                      onChange={(e) => setNewStudentCode(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      required
                    />
                    <select
                      value={newStudentClassId}
                      onChange={(e) => setNewStudentClassId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      {data.structure.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="نام کاربری ورود (اختیاری)"
                      value={newStudentUsername}
                      onChange={(e) => setNewStudentUsername(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-left font-mono"
                    />
                    <input
                      type="password"
                      dir="ltr"
                      placeholder="رمز عبور دانش‌آموز (اختیاری)"
                      value={newStudentPassword}
                      onChange={(e) => setNewStudentPassword(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-left"
                    />
                  </div>
                  <input
                    placeholder="تاریخ تولد شمسی (مثلاً ۱۳۹۶/۰۱/۰۱)"
                    value={newStudentBirthDate}
                    onChange={(e) => setNewStudentBirthDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>ثبت‌نام دانش‌آموز</span>
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-slate-900">ساختار ثبت‌شده مدرسه</h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-700">سال‌های تحصیلی و پایه‌ها</p>
                  <p className="mt-1.5 text-xs text-slate-600">
                    سال‌ها:{' '}
                    {data.structure.academicYears.length === 0
                      ? 'تعریف نشده'
                      : data.structure.academicYears.map((y) => `${y.title}${y.isCurrent ? ' (جاری)' : ''}`).join('، ')}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    پایه‌ها:{' '}
                    {data.structure.grades.length === 0
                      ? 'تعریف نشده'
                      : data.structure.grades.map((g) => g.title).join('، ')}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-700">کلاس‌ها و دروس</p>
                  <p className="mt-1.5 text-xs text-slate-600">
                    کلاس‌ها:{' '}
                    {data.structure.classes.length === 0
                      ? 'تعریف نشده'
                      : data.structure.classes.map((c) => `${c.title} (اتاق ${c.roomNumber})`).join('، ')}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    دروس:{' '}
                    {data.structure.subjects.length === 0
                      ? 'تعریف نشده'
                      : data.structure.subjects.map((sub) => sub.title).join('، ')}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-slate-900">فهرست دانش‌آموزان ثبت‌نام‌شده</h2>
              {data.structure.students.length === 0 ? (
                <p className="mt-4 py-6 text-center text-xs text-slate-500">
                  هنوز دانش‌آموزی ثبت‌نام نشده است.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-right text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-2.5 font-medium">کد</th>
                        <th className="py-2.5 font-medium">نام دانش‌آموز</th>
                        <th className="py-2.5 font-medium">کلاس</th>
                        <th className="py-2.5 font-medium">نام کاربری ورود</th>
                        <th className="py-2.5 font-medium">ستاره‌ها</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.structure.students.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                            {s.studentCode}
                          </td>
                          <td className="py-2.5 font-medium text-slate-900">
                            {s.firstName} {s.lastName}
                          </td>
                          <td className="py-2.5 text-slate-600">{s.classTitle}</td>
                          <td className="py-2.5 font-mono text-xs text-slate-500">
                            {s.username || 'بدون حساب ورود'}
                          </td>
                          <td className="py-2.5 text-slate-700 tabular-nums">
                            {toPersianDigits(s.starsCount)} ستاره
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'overview' && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>کل دانش‌آموزان</span>
                <Users className="h-4 w-4 text-teal-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {toPersianDigits(data.kpis.totalStudents)} نفر
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {toPersianDigits(data.kpis.activeClasses)} کلاس فعال · پایه‌های ۱ تا ۶
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>حضور و غیاب امروز</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {toPersianDigits(data.kpis.attendanceToday.present)} حاضر
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {toPersianDigits(data.kpis.attendanceToday.late)} تاخیر ·{' '}
                {toPersianDigits(data.kpis.attendanceToday.absent)} غیبت
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>نرخ ارسال تکالیف</span>
                <BookOpen className="h-4 w-4 text-violet-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {toPersianDigits(data.kpis.homeworkRate)}٪
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {toPersianDigits(data.kpis.totalTeachers)} آموزگار و کادر آموزشی
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>درخواست‌ها و تاییدیه‌ها</span>
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {toPersianDigits(data.kpis.pendingRequests + data.kpis.pendingCreativeApprovals)} مورد
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {toPersianDigits(data.kpis.pendingRequests)} پیام باز ·{' '}
                {toPersianDigits(data.kpis.pendingCreativeApprovals)} اثر نیازمند تایید
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h2 className="text-base font-semibold text-slate-900">
                سامانه هشدار زودهنگام و حمایت آموزشی (توضیح‌پذیر)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                سیگنال‌های زیر صرفاً بر مبنای داده‌های ثبت‌شده حضور و ارزیابی هستند و برای تصمیم‌گیری حمایتی کادر آموزشی ارائه می‌شوند.
              </p>

              <div className="mt-5 divide-y divide-slate-100">
                {data.earlyWarnings.length === 0 ? (
                  <p className="py-6 text-sm text-slate-500">مورد نیازمند پیگیری فوری ثبت نشده است.</p>
                ) : (
                  data.earlyWarnings.map((w, idx) => (
                    <div key={idx} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {w.studentName} · {w.classTitle}
                        </span>
                        <span className="text-xs font-medium text-amber-700">{w.signalType}</span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-700">شواهد: {w.evidence}</p>
                      <p className="mt-1 text-xs text-slate-500">محدودیت داده: {w.uncertaintyNote}</p>
                      <p className="mt-1.5 text-xs font-medium text-teal-800">
                        اقدام حمایتی پیشنهادی: {w.recommendedSupport}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">تنظیمات و سیاست‌های مدرسه</h2>
                <Settings className="h-4 w-4 text-slate-400" />
              </div>

              {settings && (
                <div className="mt-5 space-y-4">
                  <label className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">اطلاع‌رسانی خودکار غیبت به اولیا</p>
                      <p className="text-xs text-slate-500">ارسال پیام درون‌برنامه‌ای هنگام ثبت غیبت یا تاخیر</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.notifyOnAbsence}
                      onChange={(e) => handleToggleSetting('notifyOnAbsence', e.target.checked)}
                      className="h-4 w-4 accent-teal-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">فعال‌سازی دستیار هوش مصنوعی</p>
                      <p className="text-xs text-slate-500">بخش هوش مصنوعی اختیاری با داده‌های ناشناس</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.aiAssistantEnabled}
                      onChange={(e) => handleToggleSetting('aiAssistantEnabled', e.target.checked)}
                      className="h-4 w-4 accent-teal-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">الزام رضایت‌نامه انتشار آثار</p>
                      <p className="text-xs text-slate-500">نیاز به تایید مربی قبل از نمایش عمومی آثار دانش‌آموزان</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.mediaConsentDefault}
                      onChange={(e) => handleToggleSetting('mediaConsentDefault', e.target.checked)}
                      className="h-4 w-4 accent-teal-600 cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === 'comms' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-teal-600" />
              <h2 className="text-base font-semibold text-slate-900">ارسال اطلاعیه و رضایت‌نامه</h2>
            </div>
            <form onSubmit={handlePublishAnnouncement} className="mt-4 space-y-3">
              <input
                placeholder="عنوان اطلاعیه یا بخشنامه"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <textarea
                placeholder="متن کامل اطلاعیه..."
                rows={3}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={annScope}
                  onChange={(e) => setAnnScope(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="school">عمومی کل مدرسه</option>
                  <option value="grade">مختص یک پایه</option>
                  <option value="consent">فرم رضایت‌نامه</option>
                  <option value="emergency">اطلاعیه فوری</option>
                </select>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={annAck}
                    onChange={(e) => setAnnAck(e.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                  <span>نیاز به تایید مطالعه اولیا</span>
                </label>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 cursor-pointer"
              >
                انتشار اطلاعیه
              </button>
            </form>

            <div className="mt-6 divide-y divide-slate-100 border-t border-slate-100 pt-4">
              {announcements.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">هنوز اطلاعیه‌ای ثبت نشده است.</p>
              ) : (
                announcements.map((a) => (
                  <div key={a.id} className="py-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{a.dateJalali}</span>
                      <span className="tabular-nums">{toPersianDigits(a.ackCount)} تاییدیه اولیا</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{a.title}</p>
                    <p className="mt-1 text-xs leading-6 text-slate-600">{a.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-violet-600" />
              <h2 className="text-base font-semibold text-slate-900">تقویم رویدادهای شمسی مدرسه</h2>
            </div>
            <form onSubmit={handleCreateEvent} className="mt-4 space-y-3">
              <input
                placeholder="عنوان رویداد"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <textarea
                placeholder="توضیحات رویداد و وسایل مورد نیاز"
                rows={2}
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="تاریخ شمسی (مثلاً ۱۴۰۵/۱۰/۰۲)"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  required
                />
                <select
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="فرهنگی">فرهنگی</option>
                  <option value="آموزشی">آموزشی</option>
                  <option value="هفته کتاب">هفته کتاب</option>
                  <option value="جشنواره هنر">جشنواره هنر</option>
                  <option value="ورزشی">ورزشی</option>
                  <option value="دیدار اولیا">دیدار اولیا</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 cursor-pointer"
              >
                ثبت رویداد در تقویم
              </button>
            </form>

            <div className="mt-6 divide-y divide-slate-100 border-t border-slate-100 pt-4">
              {events.length === 0 ? (
                <p className="py-4 text-xs text-slate-500">رویدادی در تقویم ثبت نشده است.</p>
              ) : (
                events.map((ev) => (
                  <div key={ev.id} className="py-3">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{ev.dateJalali}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.timeRange}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.category}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{ev.title}</p>
                    <p className="mt-1 text-xs text-slate-600">{ev.description}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'requests' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="text-base font-semibold text-slate-900">صندوق درخواست‌های اولیا و دانش‌آموزان</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {data.pendingRequests.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">درخواست یا پیامی ثبت نشده است.</p>
              ) : (
                data.pendingRequests.map((reqItem) => (
                  <div key={reqItem.id} className="py-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>مخاطب: {ROLE_LABELS[reqItem.recipientRole] || reqItem.recipientRole}</span>
                      <span>وضعیت: {reqItem.status === 'resolved' ? 'پاسخ داده‌شده' : 'در انتظار بررسی'}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{reqItem.subject}</p>
                    <p className="mt-1 text-sm text-slate-600">{reqItem.body}</p>
                    {reqItem.replyText ? (
                      <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                        پاسخ ثبت‌شده: {reqItem.replyText}
                      </p>
                    ) : (
                      <div className="mt-3 flex gap-2">
                        <input
                          placeholder="پاسخ رسمی مدرسه..."
                          value={replyDrafts[reqItem.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [reqItem.id]: e.target.value }))
                          }
                          className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReplyRequest(reqItem.id)}
                          className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700 cursor-pointer"
                        >
                          ثبت پاسخ
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="text-base font-semibold text-slate-900">گزارش ممیزی و رویدادهای امنیتی</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {data.auditLogs.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">رویداد ممیزی ثبت نشده است.</p>
              ) : (
                data.auditLogs.map((log) => (
                  <div key={log.id} className="py-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{ROLE_LABELS[log.actorRole] || log.actorRole}</span>
                      <span>{log.entityType}</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-800">{log.action}</p>
                    {log.details && <p className="mt-0.5 text-xs text-slate-500">{log.details}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ai' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-600" />
            <h2 className="text-base font-semibold text-slate-900">تحلیلگر هوشمند برنامه‌ریزی مدرسه</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            برای حفظ حریم خصوصی کودکان، تنها آمارهای تجمیعی و بدون نام دانش‌آموزان به سرویس هوش مصنوعی ارسال می‌شود.
          </p>

          <form onSubmit={handleAdminAi} className="mt-4 space-y-3">
            <textarea
              rows={3}
              placeholder="مثلاً: بر اساس نرخ ارسال تکالیف و هشدارهای حضور و غیاب، چه برنامه حمایتی برای نیمسال اول پیشنهاد می‌دهید؟"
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
                {aiLoading ? 'در حال تحلیل...' : 'دریافت تحلیل مدیریتی'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setAiPrompt('یک برنامه عملیاتی یک‌ماهه برای افزایش مشارکت والدین و بهبود حضور منظم دانش‌آموزان پیشنهاد بده.')
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                نمونه: برنامه افزایش مشارکت خانواده‌ها
              </button>
            </div>
          </form>

          {aiResponse && (
            <div className="mt-6 rounded-xl border border-violet-200 bg-violet-50/40 p-5">
              <p className="text-xs font-semibold text-violet-900">پیشنهاد تحلیلگر هوشمند (نیازمند تصمیم مدیر)</p>
              <div className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-800">
                {aiResponse}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'management_report' && <AdminManagementReportPanel />}

      {activeTab === 'ai_providers' && <AdminAiProvidersPanel />}

      {activeTab === 'telegram' && (
        <TelegramPanel mode="admin" students={data.structure.students} />
      )}

      {activeTab === 'science_hub' && (
        <div className="space-y-8">
          <ScienceLabsModule />
          <DigitalLibraryModule canManage={true} />
        </div>
      )}
    </div>
  );
};
