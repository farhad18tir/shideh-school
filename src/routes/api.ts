import { Router } from 'express';
import { and, count, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  academicYears,
  aiInteractionLogs,
  aiProviderConfigs,
  announcementAcks,
  announcements,
  attendanceRecords,
  auditLogs,
  classes,
  creativeWorks,
  digitalBooks,
  educationalObservations,
  financialRecords,
  grades,
  homeworkAssignments,
  homeworkSubmissions,
  messagesAndRequests,
  notifications,
  parents,
  questionBank,
  rewardsAndBadges,
  schoolEvents,
  schoolSettings,
  scienceLabs,
  studentParentRelationships,
  studentQuizAttempts,
  students,
  subjects,
  teacherClassAssignments,
  teachers,
  telegramLinks,
  telegramMessages,
  telegramSettings,
  users,
} from '../db/schema.ts';
import { ensureSchoolBaseline } from '../db/seed.ts';
import {
  AuthRequest,
  requireAuth,
  requireRoles,
  SchoolRole,
  VALID_SCHOOL_ROLES,
} from '../middleware/auth.ts';
import {
  createSessionForUser,
  hashPassword,
  isValidUsername,
  normalizeUsername,
  revokeAllUserSessions,
  revokeSessionToken,
  verifyPassword,
} from '../lib/authCrypto.ts';
import { generateEducationalAiResponse } from '../lib/gemini.ts';
import {
  AnonymizedStudentMetrics,
  designQuestionsWithAi,
  evaluateStudentPerformanceWithAi,
  getProviderStatuses,
  updateAiProviderConfig,
} from '../lib/aiProviders.ts';
import {
  getTelegramRuntimeReadiness,
  processInboundTelegramPayload,
  sendTelegramMessage,
  verifyWebhookSecret,
} from '../lib/telegram.ts';
import { formatJalaliFromDate, getTodayIso } from '../lib/jalali.ts';

export const apiRouter = Router();

const DUMMY_PASSWORD_HASH =
  'scrypt:0123456789abcdef0123456789abcdef:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

apiRouter.get('/public/school-info', async (_req, res) => {
  try {
    await ensureSchoolBaseline();
    const [settings] = await db.select().from(schoolSettings).limit(1);
    const [tg] = await db.select().from(telegramSettings).limit(1);
    const [{ value: userCount }] = await db.select({ value: count() }).from(users);
    res.json({
      schoolName: settings?.schoolName || 'دبستان دخترانه هوشمند شیده',
      academicYearTitle: settings?.academicYearTitle || '۱۴۰۵-۱۴۰۶',
      todayJalali: formatJalaliFromDate(new Date()),
      needsAdminSetup: Number(userCount) === 0,
      botUsername: tg?.isEnabled ? tg.botUsername || '' : '',
    });
  } catch (error) {
    console.error('Failed to load public school info:', error);
    res.status(500).json({ error: 'خطا در دریافت اطلاعات مدرسه' });
  }
});

apiRouter.get('/public/news', async (_req, res) => {
  try {
    await ensureSchoolBaseline();
    const publicAnnouncements = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        body: announcements.body,
        scopeType: announcements.scopeType,
        dateJalali: announcements.dateJalali,
        createdAt: announcements.createdAt,
      })
      .from(announcements)
      .where(inArray(announcements.scopeType, ['school', 'emergency']))
      .orderBy(desc(announcements.createdAt))
      .limit(20);

    const publicEvents = await db
      .select({
        id: schoolEvents.id,
        title: schoolEvents.title,
        description: schoolEvents.description,
        category: schoolEvents.category,
        dateJalali: schoolEvents.dateJalali,
        timeRange: schoolEvents.timeRange,
      })
      .from(schoolEvents)
      .where(and(eq(schoolEvents.scope, 'school'), eq(schoolEvents.requiresConsent, false)))
      .orderBy(desc(schoolEvents.createdAt))
      .limit(20);

    res.json({
      announcements: publicAnnouncements,
      events: publicEvents,
    });
  } catch (error) {
    console.error('Failed to load public news:', error);
    res.status(500).json({ error: 'خطا در دریافت اخبار و اطلاعیه‌های مدرسه' });
  }
});

// First-run atomic Admin setup (locks itself permanently once first user exists)
apiRouter.post('/auth/bootstrap-admin', async (req, res) => {
  try {
    await ensureSchoolBaseline();
    const { fullName, username, password } = req.body;
    const cleanName = String(fullName || '').trim();
    const cleanUsername = normalizeUsername(username);
    const cleanPassword = String(password || '');

    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: 'نام و نام خانوادگی مدیر الزامی است.' });
    }
    if (!isValidUsername(cleanUsername)) {
      return res.status(400).json({
        error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و شامل حروف انگلیسی کوچک، عدد، نقطه یا خط‌تیره باشد.',
      });
    }
    if (cleanPassword.length < 8) {
      return res.status(400).json({ error: 'رمز عبور مدیر باید حداقل ۸ کاراکتر باشد.' });
    }

    const passwordHash = await hashPassword(cleanPassword);

    const createdAdmin = await db.transaction(async (tx) => {
      const [{ value: userCount }] = await tx.select({ value: count() }).from(users);
      if (Number(userCount) > 0) {
        return null;
      }
      const [inserted] = await tx
        .insert(users)
        .values({
          username: cleanUsername,
          passwordHash,
          email: '',
          fullName: cleanName,
          role: 'admin',
          secondaryRoles: '[]',
          isActive: true,
        })
        .returning({
          id: users.id,
          username: users.username,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
          avatarUrl: users.avatarUrl,
        });

      await tx.insert(auditLogs).values({
        actorUserId: inserted.id,
        actorRole: 'admin',
        action: `راه‌اندازی حساب نخستین مدیر (${inserted.username})`,
        entityType: 'user',
        entityId: String(inserted.id),
        details: 'تنظیم اولیه سامانه',
      });

      return inserted;
    });

    if (!createdAdmin) {
      return res.status(403).json({
        error: 'مدیر سامانه قبلاً راه‌اندازی شده است. لطفاً با نام کاربری و رمز عبور وارد شوید.',
      });
    }

    const token = await createSessionForUser(createdAdmin.id);
    res.status(201).json({ token, user: createdAdmin });
  } catch (error) {
    console.error('Bootstrap admin failed:', error);
    res.status(500).json({ error: 'خطا در راه‌اندازی حساب مدیر سامانه' });
  }
});

// Username & Password login
apiRouter.post('/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const cleanUsername = normalizeUsername(username);
    const cleanPassword = String(password || '');

    if (!cleanUsername || !cleanPassword) {
      return res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است.' });
    }

    const [foundUser] = await db
      .select()
      .from(users)
      .where(eq(users.username, cleanUsername))
      .limit(1);

    if (!foundUser) {
      await verifyPassword(cleanPassword, DUMMY_PASSWORD_HASH);
      return res.status(401).json({ error: 'نام کاربری یا رمز عبور نادرست است.' });
    }

    const valid = await verifyPassword(cleanPassword, foundUser.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'نام کاربری یا رمز عبور نادرست است.' });
    }

    if (!foundUser.isActive) {
      return res.status(403).json({
        error: 'حساب کاربری شما غیرفعال شده است. لطفاً با مدیر مدرسه تماس بگیرید.',
      });
    }

    const token = await createSessionForUser(foundUser.id);
    res.json({
      token,
      user: {
        id: foundUser.id,
        username: foundUser.username,
        email: foundUser.email,
        fullName: foundUser.fullName,
        role: foundUser.role,
        isActive: foundUser.isActive,
        avatarUrl: foundUser.avatarUrl,
      },
    });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'خطا در ورود به سامانه' });
  }
});

apiRouter.post('/auth/logout', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (token) {
        await revokeSessionToken(token);
      }
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Logout failed:', error);
    res.status(500).json({ error: 'خطا در خروج از سامانه' });
  }
});

// Resolve strictly the authenticated user's own profile (no sample/demo impersonation)
async function resolvePersonaContext(req: AuthRequest) {
  const effectiveRole = req.effectiveRole || 'parent';
  const dbUser = req.dbUser!;

  let teacherRecord = null;
  let parentRecord = null;
  let studentRecord = null;

  if (effectiveRole === 'teacher') {
    const own = await db.select().from(teachers).where(eq(teachers.userId, dbUser.id));
    teacherRecord = own[0] || null;
  }

  if (effectiveRole === 'parent') {
    const own = await db.select().from(parents).where(eq(parents.userId, dbUser.id));
    parentRecord = own[0] || null;
  }

  if (effectiveRole === 'student') {
    const own = await db.select().from(students).where(eq(students.userId, dbUser.id));
    studentRecord = own[0] || null;
  }

  return { teacherRecord, parentRecord, studentRecord };
}

async function getTeacherAuthorizedClassIds(
  req: AuthRequest,
  teacherId?: number | null
): Promise<number[] | null> {
  if (req.dbUser?.role === 'admin') {
    return null;
  }
  if (!teacherId) return [];
  const assignments = await db
    .select()
    .from(teacherClassAssignments)
    .where(eq(teacherClassAssignments.teacherId, teacherId));
  return assignments.map((a) => a.classId);
}

apiRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSchoolBaseline();
    const dbUser = req.dbUser!;
    const effectiveRole = req.effectiveRole!;
    const [settings] = await db.select().from(schoolSettings).limit(1);
    const userNotifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, dbUser.id))
      .orderBy(desc(notifications.createdAt))
      .limit(20);

    const persona = await resolvePersonaContext(req);

    res.json({
      user: {
        id: dbUser.id,
        username: dbUser.username,
        email: dbUser.email,
        fullName: dbUser.fullName,
        primaryRole: dbUser.role,
        effectiveRole,
        avatarUrl: dbUser.avatarUrl,
      },
      persona,
      settings,
      notifications: userNotifs,
      todayJalali: formatJalaliFromDate(new Date()),
    });
  } catch (error) {
    console.error('Failed to load /api/me:', error);
    res.status(500).json({ error: 'خطا در بارگذاری پروفایل کاربری' });
  }
});

// ======================== ADMIN ENDPOINTS ========================
apiRouter.get(
  '/admin/overview',
  requireAuth,
  requireRoles('admin', 'coordinator', 'counselor', 'secretary'),
  async (_req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const [
        allStudents,
        allTeachers,
        allClasses,
        allAttendance,
        allAssignments,
        allSubmissions,
        allObservations,
        allRequests,
        allCreative,
        allEvents,
        recentAudits,
        allYears,
        allGrades,
        allSubjects,
        allUsers,
        allParents,
        allLinks,
        allTeacherAssignments,
      ] = await Promise.all([
        db.select().from(students),
        db.select().from(teachers),
        db.select().from(classes),
        db.select().from(attendanceRecords),
        db.select().from(homeworkAssignments),
        db.select().from(homeworkSubmissions),
        db.select().from(educationalObservations),
        db.select().from(messagesAndRequests).orderBy(desc(messagesAndRequests.createdAt)),
        db.select().from(creativeWorks).orderBy(desc(creativeWorks.createdAt)),
        db.select().from(schoolEvents),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(15),
        db.select().from(academicYears),
        db.select().from(grades),
        db.select().from(subjects),
        db.select().from(users).orderBy(desc(users.createdAt)),
        db.select().from(parents),
        db.select().from(studentParentRelationships),
        db.select().from(teacherClassAssignments),
      ]);

      const todayIso = getTodayIso();
      const todayAttendance = allAttendance.filter((a) => a.dateIso === todayIso);
      const presentCount = todayAttendance.filter((a) => a.status === 'present').length;
      const lateCount = todayAttendance.filter((a) => a.status === 'late').length;
      const absentCount = todayAttendance.filter((a) => a.status === 'absent').length;

      const warnings: Array<{
        studentId: number;
        studentName: string;
        classTitle: string;
        signalType: string;
        evidence: string;
        uncertaintyNote: string;
        recommendedSupport: string;
      }> = [];

      for (const st of allStudents) {
        const cls = allClasses.find((c) => c.id === st.classId);
        const stAbsences = allAttendance.filter(
          (a) => a.studentId === st.id && a.status === 'absent'
        );
        const stNeedsSupportObs = allObservations.filter(
          (o) => o.studentId === st.id && o.indicator === 'نیاز به تلاش بیشتر'
        );

        if (stAbsences.length >= 2) {
          warnings.push({
            studentId: st.id,
            studentName: `${st.firstName} ${st.lastName}`,
            classTitle: cls?.title || 'کلاس نامشخص',
            signalType: 'الگوی غیبت مکرر',
            evidence: `${stAbsences.length} مورد غیبت ثبت‌شده در هفته‌های اخیر`,
            uncertaintyNote:
              'این شاخص صرفاً بر پایه تعداد غیبت‌های ثبت‌شده است و علت موجه یا بیماری در آن لحاظ نشده است.',
            recommendedSupport:
              'گفتگوی صمیمی و محترمانه با خانواده برای اطمینان از سلامت و آمادگی دانش‌آموز',
          });
        }
        if (stNeedsSupportObs.length > 0) {
          warnings.push({
            studentId: st.id,
            studentName: `${st.firstName} ${st.lastName}`,
            classTitle: cls?.title || 'کلاس نامشخص',
            signalType: 'نیاز به همراهی آموزشی',
            evidence: `ثبت یادداشت توصیفی «نیاز به تلاش بیشتر» در بخش ${stNeedsSupportObs[0].domain}`,
            uncertaintyNote:
              'ارزیابی توصیفی نشان‌دهنده نیاز به تمرین بیشتر در یک مبحث است و به هیچ وجه به معنای اختلال یادگیری نیست.',
            recommendedSupport:
              'ارائه تمرین‌های ملموس و دست‌ورزی با همراهی آموزگار و خانواده',
          });
        }
      }

      const expectedSubmissions = Math.max(allAssignments.length * Math.max(allStudents.length, 1), 1);
      const homeworkRate =
        allAssignments.length === 0
          ? 0
          : Math.min(100, Math.round((allSubmissions.length / expectedSubmissions) * 100));

      res.json({
        kpis: {
          totalStudents: allStudents.length,
          totalTeachers: allTeachers.length,
          activeClasses: allClasses.length,
          attendanceToday: {
            present: presentCount,
            late: lateCount,
            absent: absentCount,
            totalRecorded: todayAttendance.length,
          },
          homeworkRate,
          pendingRequests: allRequests.filter((r) => r.status === 'open').length,
          pendingCreativeApprovals: allCreative.filter(
            (c) => c.moderationStatus === 'pending'
          ).length,
          upcomingEventsCount: allEvents.length,
        },
        earlyWarnings: warnings,
        structure: {
          academicYears: allYears,
          grades: allGrades,
          classes: allClasses,
          subjects: allSubjects,
          teachers: allTeachers.map((t) => {
            const u = allUsers.find((usr) => usr.id === t.userId);
            return {
              ...t,
              fullName: u?.fullName || '',
              username: u?.username || '',
              email: u?.email || '',
              assignments: allTeacherAssignments
                .filter((ta) => ta.teacherId === t.id)
                .map((ta) => ({
                  ...ta,
                  classTitle: allClasses.find((c) => c.id === ta.classId)?.title || '',
                  subjectTitle: allSubjects.find((s) => s.id === ta.subjectId)?.title || '',
                })),
            };
          }),
          students: allStudents.map((s) => {
            const u = allUsers.find((usr) => usr.id === s.userId);
            return {
              ...s,
              classTitle: allClasses.find((c) => c.id === s.classId)?.title || '',
              username: u?.username || '',
              email: u?.email || '',
            };
          }),
          parents: allParents.map((p) => {
            const u = allUsers.find((usr) => usr.id === p.userId);
            return {
              ...p,
              fullName: u?.fullName || '',
              username: u?.username || '',
              email: u?.email || '',
              childrenNames: allLinks
                .filter((l) => l.parentId === p.id)
                .map((l) => {
                  const st = allStudents.find((s) => s.id === l.studentId);
                  return st ? `${st.firstName} ${st.lastName}` : '';
                })
                .filter(Boolean),
            };
          }),
          users: allUsers.map((u) => ({
            id: u.id,
            username: u.username,
            email: u.email,
            fullName: u.fullName,
            role: u.role,
            isActive: u.isActive,
            createdAt: u.createdAt,
          })),
        },
        pendingRequests: allRequests,
        creativeQueue: allCreative,
        auditLogs: recentAudits,
      });
    } catch (error) {
      console.error('Admin overview failed:', error);
      res.status(500).json({ error: 'خطا در بارگذاری داشبورد مدیریت' });
    }
  }
);

apiRouter.post(
  '/admin/academic-years',
  requireAuth,
  requireRoles('admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const { title, startDateJalali, endDateJalali, isCurrent } = req.body;
      if (!title) {
        return res.status(400).json({ error: 'عنوان سال تحصیلی الزامی است.' });
      }
      if (isCurrent) {
        await db.update(academicYears).set({ isCurrent: false });
      }
      const [created] = await db
        .insert(academicYears)
        .values({
          title: String(title).trim(),
          startDateJalali: String(startDateJalali || '۱۴۰۵/۰۷/۰۱').trim(),
          endDateJalali: String(endDateJalali || '۱۴۰۶/۰۳/۳۱').trim(),
          isCurrent: Boolean(isCurrent),
        })
        .returning();
      res.status(201).json(created);
    } catch (error) {
      console.error('Create academic year failed:', error);
      res.status(500).json({ error: 'خطا در ثبت سال تحصیلی (ممکن است تکراری باشد)' });
    }
  }
);

apiRouter.post(
  '/admin/grades',
  requireAuth,
  requireRoles('admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const { number, title } = req.body;
      const num = Number(number);
      if (!num || num < 1 || num > 6 || !title) {
        return res.status(400).json({ error: 'شماره پایه (۱ تا ۶) و عنوان الزامی است.' });
      }
      const [created] = await db
        .insert(grades)
        .values({ number: num, title: String(title).trim() })
        .returning();
      res.status(201).json(created);
    } catch (error) {
      console.error('Create grade failed:', error);
      res.status(500).json({ error: 'خطا در ثبت پایه تحصیلی' });
    }
  }
);

apiRouter.post(
  '/admin/subjects',
  requireAuth,
  requireRoles('admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const { title, code, gradeId } = req.body;
      if (!title || !code || !gradeId) {
        return res.status(400).json({ error: 'عنوان درس، کد درس و پایه الزامی است.' });
      }
      const [created] = await db
        .insert(subjects)
        .values({
          title: String(title).trim(),
          code: String(code).trim().toUpperCase(),
          gradeId: Number(gradeId),
        })
        .returning();
      res.status(201).json(created);
    } catch (error) {
      console.error('Create subject failed:', error);
      res.status(500).json({ error: 'خطا در ثبت درس جدید' });
    }
  }
);

apiRouter.post(
  '/admin/classes',
  requireAuth,
  requireRoles('admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const { academicYearId, gradeId, section, roomNumber, capacity } = req.body;
      if (!academicYearId || !gradeId || !section || !roomNumber) {
        return res.status(400).json({ error: 'تمامی فیلدهای کلاس الزامی است.' });
      }
      const [gradeRow] = await db
        .select()
        .from(grades)
        .where(eq(grades.id, Number(gradeId)));
      if (!gradeRow) {
        return res.status(404).json({ error: 'پایه تحصیلی یافت نشد.' });
      }
      const gradeLabel = gradeRow.title.replace('پایه ', '');
      const title = `${gradeLabel} ${String(section).trim()}`;
      const [created] = await db
        .insert(classes)
        .values({
          academicYearId: Number(academicYearId),
          gradeId: Number(gradeId),
          section: String(section).trim(),
          title,
          roomNumber: String(roomNumber).trim(),
          capacity: Number(capacity) || 24,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: req.effectiveRole!,
        action: `ایجاد کلاس جدید ${title}`,
        entityType: 'class',
        entityId: String(created.id),
        details: `اتاق ${roomNumber}`,
      });

      res.status(201).json(created);
    } catch (error) {
      console.error('Failed to create class:', error);
      res.status(500).json({ error: 'خطا در ثبت کلاس جدید' });
    }
  }
);

// Individual user creation & credential provisioning by Admin
apiRouter.post(
  '/admin/users',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res) => {
    try {
      const {
        fullName,
        username,
        password,
        email,
        role,
        personnelCode,
        specialty,
        relationTitle,
        studentCode,
        classId,
        birthDateJalali,
      } = req.body;

      const cleanName = String(fullName || '').trim();
      const cleanUsername = normalizeUsername(username);
      const cleanPassword = String(password || '');
      const cleanEmail = String(email || '').trim().toLowerCase();

      if (!cleanName) {
        return res.status(400).json({ error: 'نام و نام خانوادگی الزامی است.' });
      }
      if (!isValidUsername(cleanUsername)) {
        return res.status(400).json({
          error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و شامل حروف انگلیسی کوچک، عدد، نقطه یا خط‌تیره باشد.',
        });
      }
      if (cleanPassword.length < 6) {
        return res.status(400).json({ error: 'رمز عبور کاربر باید حداقل ۶ کاراکتر باشد.' });
      }
      if (!VALID_SCHOOL_ROLES.includes(role as SchoolRole)) {
        return res.status(400).json({ error: 'نقش انتخاب‌شده معتبر نیست.' });
      }

      const existingUsername = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, cleanUsername));
      if (existingUsername.length > 0) {
        return res.status(409).json({ error: 'این نام کاربری قبلاً برای شخص دیگری ثبت شده است.' });
      }

      let studentClass: typeof classes.$inferSelect | null = null;
      let studentUiTier: 'lower' | 'upper' = 'upper';
      if (role === 'student') {
        if (!classId) {
          return res.status(400).json({
            error: 'برای تعریف دانش‌آموز، انتخاب کلاس الزامی است.',
          });
        }
        const [cls] = await db.select().from(classes).where(eq(classes.id, Number(classId)));
        if (!cls) {
          return res.status(404).json({ error: 'کلاس انتخاب‌شده یافت نشد.' });
        }
        studentClass = cls;
        const [gradeRow] = await db.select().from(grades).where(eq(grades.id, cls.gradeId));
        studentUiTier = gradeRow && gradeRow.number <= 3 ? 'lower' : 'upper';
      }

      const passwordHash = await hashPassword(cleanPassword);
      const [createdUser] = await db
        .insert(users)
        .values({
          username: cleanUsername,
          passwordHash,
          email: cleanEmail,
          fullName: cleanName,
          role,
          secondaryRoles: '[]',
          isActive: true,
        })
        .returning({
          id: users.id,
          username: users.username,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        });

      if (role === 'teacher') {
        await db.insert(teachers).values({
          userId: createdUser.id,
          personnelCode: String(personnelCode || `TCH-${createdUser.id}`).trim(),
          specialty: String(specialty || 'آموزگار ابتدایی').trim(),
          bio: '',
        });
      } else if (role === 'parent') {
        await db.insert(parents).values({
          userId: createdUser.id,
          relationTitle: String(relationTitle || 'ولی دانش‌آموز').trim(),
          preferredContactMode: 'in_app',
        });
      } else if (role === 'student' && studentClass) {
        const nameParts = cleanName.split(/\s+/);
        const firstName = nameParts[0] || cleanName;
        const lastName = nameParts.slice(1).join(' ') || '-';

        await db.insert(students).values({
          userId: createdUser.id,
          studentCode: String(studentCode || `STD-${createdUser.id}`).trim(),
          firstName,
          lastName,
          classId: studentClass.id,
          academicYearId: studentClass.academicYearId,
          birthDateJalali: String(birthDateJalali || '۱۳۹۶/۰۱/۰۱').trim(),
          avatarUrl: '/src/assets/images/student_avatar_1_1796643092099.jpg',
          starsCount: 0,
          uiTier: studentUiTier,
          enrollmentStatus: 'active',
        });
      }

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: 'admin',
        action: `تعریف حساب فردی برای ${createdUser.fullName}`,
        entityType: 'user',
        entityId: String(createdUser.id),
        details: `نام کاربری: ${cleanUsername} | نقش: ${role}`,
      });

      res.status(201).json(createdUser);
    } catch (error) {
      console.error('Failed to create individual user:', error);
      res.status(500).json({ error: 'خطا در تعریف کاربر جدید' });
    }
  }
);

apiRouter.post(
  '/admin/teacher-assignments',
  requireAuth,
  requireRoles('admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const { teacherId, classId, subjectId, isHomeroom } = req.body;
      if (!teacherId || !classId || !subjectId) {
        return res.status(400).json({ error: 'انتخاب آموزگار، کلاس و درس الزامی است.' });
      }
      const [created] = await db
        .insert(teacherClassAssignments)
        .values({
          teacherId: Number(teacherId),
          classId: Number(classId),
          subjectId: Number(subjectId),
          isHomeroom: Boolean(isHomeroom),
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: req.effectiveRole!,
        action: `تخصیص آموزگار به کلاس و درس`,
        entityType: 'teacher_assignment',
        entityId: String(created.id),
        details: `teacherId=${teacherId}, classId=${classId}, subjectId=${subjectId}`,
      });

      res.status(201).json(created);
    } catch (error) {
      console.error('Failed to assign teacher:', error);
      res.status(500).json({ error: 'خطا در تخصیص کلاس به آموزگار' });
    }
  }
);

apiRouter.post(
  '/admin/parent-links',
  requireAuth,
  requireRoles('admin', 'secretary'),
  async (req: AuthRequest, res) => {
    try {
      const { parentId, studentId, relationshipType } = req.body;
      if (!parentId || !studentId) {
        return res.status(400).json({ error: 'انتخاب ولی و دانش‌آموز الزامی است.' });
      }
      const existing = await db
        .select()
        .from(studentParentRelationships)
        .where(
          and(
            eq(studentParentRelationships.parentId, Number(parentId)),
            eq(studentParentRelationships.studentId, Number(studentId))
          )
        );
      if (existing.length > 0) {
        return res.status(409).json({ error: 'این اتصال قبلاً ثبت شده است.' });
      }
      const [created] = await db
        .insert(studentParentRelationships)
        .values({
          parentId: Number(parentId),
          studentId: Number(studentId),
          relationshipType: String(relationshipType || 'ولی').trim(),
          isPrimary: true,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: req.effectiveRole!,
        action: `اتصال ولی به پرونده دانش‌آموز`,
        entityType: 'parent_link',
        entityId: String(created.id),
        details: `parentId=${parentId}, studentId=${studentId}`,
      });

      res.status(201).json(created);
    } catch (error) {
      console.error('Failed to link parent and student:', error);
      res.status(500).json({ error: 'خطا در اتصال ولی و دانش‌آموز' });
    }
  }
);

apiRouter.post(
  '/admin/students',
  requireAuth,
  requireRoles('admin', 'secretary'),
  async (req: AuthRequest, res) => {
    try {
      const { firstName, lastName, studentCode, classId, birthDateJalali, username, password } =
        req.body;
      if (!firstName || !lastName || !studentCode || !classId) {
        return res.status(400).json({ error: 'اطلاعات دانش‌آموز کامل نیست.' });
      }
      const [cls] = await db.select().from(classes).where(eq(classes.id, Number(classId)));
      if (!cls) {
        return res.status(404).json({ error: 'کلاس انتخاب‌شده یافت نشد.' });
      }
      const [gradeRow] = await db.select().from(grades).where(eq(grades.id, cls.gradeId));
      const uiTier = gradeRow && gradeRow.number <= 3 ? 'lower' : 'upper';

      let linkedUserId: number | null = null;
      const cleanUsername = normalizeUsername(username);
      const cleanPassword = String(password || '');
      if (cleanUsername) {
        if (!isValidUsername(cleanUsername)) {
          return res.status(400).json({
            error: 'نام کاربری دانش‌آموز باید بین ۳ تا ۳۲ کاراکتر انگلیسی، عدد، نقطه یا خط‌تیره باشد.',
          });
        }
        if (cleanPassword.length < 6) {
          return res.status(400).json({
            error: 'برای ایجاد حساب ورود دانش‌آموز، رمز عبور حداقل ۶ کاراکتری الزامی است.',
          });
        }
        const existingUser = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.username, cleanUsername));
        if (existingUser.length > 0) {
          return res.status(409).json({ error: 'این نام کاربری قبلاً ثبت شده است.' });
        }
        const passwordHash = await hashPassword(cleanPassword);
        const [studentUser] = await db
          .insert(users)
          .values({
            username: cleanUsername,
            passwordHash,
            email: '',
            fullName: `${String(firstName).trim()} ${String(lastName).trim()}`,
            role: 'student',
            secondaryRoles: '[]',
            isActive: true,
          })
          .returning({ id: users.id });
        linkedUserId = studentUser.id;
      }

      const [created] = await db
        .insert(students)
        .values({
          userId: linkedUserId,
          studentCode: String(studentCode).trim(),
          firstName: String(firstName).trim(),
          lastName: String(lastName).trim(),
          classId: cls.id,
          academicYearId: cls.academicYearId,
          birthDateJalali: String(birthDateJalali || '۱۳۹۶/۰۱/۰۱').trim(),
          avatarUrl: '/src/assets/images/student_avatar_1_1796643092099.jpg',
          starsCount: 0,
          uiTier,
          enrollmentStatus: 'active',
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: req.effectiveRole!,
        action: `ثبت‌نام دانش‌آموز ${firstName} ${lastName}`,
        entityType: 'student',
        entityId: String(created.id),
        details: `کلاس ${cls.title}`,
      });

      res.status(201).json(created);
    } catch (error) {
      console.error('Failed to enroll student:', error);
      res.status(500).json({ error: 'خطا در ثبت‌نام دانش‌آموز (ممکن است کد دانش‌آموزی تکراری باشد)' });
    }
  }
);

apiRouter.patch(
  '/admin/users/:id',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      const { role, isActive, fullName, newPassword } = req.body;
      if (role && !VALID_SCHOOL_ROLES.includes(role as SchoolRole)) {
        return res.status(400).json({ error: 'نقش انتخاب‌شده معتبر نیست.' });
      }
      const updatePayload: Record<string, unknown> = {};
      if (role) updatePayload.role = role;
      if (typeof isActive === 'boolean') updatePayload.isActive = isActive;
      if (fullName) updatePayload.fullName = String(fullName).trim();
      if (newPassword) {
        const cleanNewPass = String(newPassword);
        if (cleanNewPass.length < 6) {
          return res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
        }
        updatePayload.passwordHash = await hashPassword(cleanNewPass);
      }

      if (Object.keys(updatePayload).length === 0) {
        return res.status(400).json({ error: 'هیچ تغییری ارسال نشده است.' });
      }

      const [updated] = await db
        .update(users)
        .set(updatePayload)
        .where(eq(users.id, targetId))
        .returning({
          id: users.id,
          username: users.username,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        });

      if (!updated) {
        return res.status(404).json({ error: 'کاربر یافت نشد.' });
      }

      // Revoke active sessions if user is suspended or password was reset
      if (isActive === false || newPassword) {
        await revokeAllUserSessions(updated.id);
      }

      // Ensure corresponding role profile exists when promoted to teacher or parent
      if (role === 'teacher') {
        const existingT = await db.select().from(teachers).where(eq(teachers.userId, updated.id));
        if (existingT.length === 0) {
          await db.insert(teachers).values({
            userId: updated.id,
            personnelCode: `TCH-${updated.id}`,
            specialty: 'آموزگار ابتدایی',
            bio: '',
          });
        }
      } else if (role === 'parent') {
        const existingP = await db.select().from(parents).where(eq(parents.userId, updated.id));
        if (existingP.length === 0) {
          await db.insert(parents).values({
            userId: updated.id,
            relationTitle: 'ولی دانش‌آموز',
            preferredContactMode: 'in_app',
          });
        }
      }

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: 'admin',
        action: `بروزرسانی دسترسی کاربر ${updated.fullName}`,
        entityType: 'user',
        entityId: String(updated.id),
        details: `نقش: ${updated.role} | وضعیت: ${updated.isActive ? 'فعال' : 'غیرفعال'}${newPassword ? ' | بازنشانی رمز عبور' : ''}`,
      });

      res.json(updated);
    } catch (error) {
      console.error('Failed to update user:', error);
      res.status(500).json({ error: 'خطا در بروزرسانی کاربر' });
    }
  }
);

apiRouter.patch(
  '/admin/settings',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res) => {
    try {
      const { schoolName, notifyOnAbsence, aiAssistantEnabled, mediaConsentDefault } = req.body;
      const [existing] = await db.select().from(schoolSettings).limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'تنظیمات یافت نشد.' });
      }
      const [updated] = await db
        .update(schoolSettings)
        .set({
          schoolName: schoolName ? String(schoolName).trim() : existing.schoolName,
          notifyOnAbsence:
            typeof notifyOnAbsence === 'boolean' ? notifyOnAbsence : existing.notifyOnAbsence,
          aiAssistantEnabled:
            typeof aiAssistantEnabled === 'boolean'
              ? aiAssistantEnabled
              : existing.aiAssistantEnabled,
          mediaConsentDefault:
            typeof mediaConsentDefault === 'boolean'
              ? mediaConsentDefault
              : existing.mediaConsentDefault,
          updatedAt: new Date(),
        })
        .where(eq(schoolSettings.id, existing.id))
        .returning();
      res.json(updated);
    } catch (error) {
      console.error('Failed to update settings:', error);
      res.status(500).json({ error: 'خطا در ذخیره تنظیمات' });
    }
  }
);

// ======================== TEACHER ENDPOINTS ========================
apiRouter.get(
  '/teacher/workspace',
  requireAuth,
  requireRoles('teacher', 'admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const { teacherRecord } = await resolvePersonaContext(req);
      const [allClasses, allGrades, allSubjects] = await Promise.all([
        db.select().from(classes),
        db.select().from(grades),
        db.select().from(subjects),
      ]);

      let assignedClassIds: number[] = [];
      if (teacherRecord) {
        const assignments = await db
          .select()
          .from(teacherClassAssignments)
          .where(eq(teacherClassAssignments.teacherId, teacherRecord.id));
        assignedClassIds = Array.from(new Set(assignments.map((a) => a.classId)));
      } else if (req.dbUser?.role === 'admin' || req.dbUser?.role === 'coordinator') {
        assignedClassIds = allClasses.map((c) => c.id);
      }

      const assignedClasses = allClasses
        .filter((c) => assignedClassIds.includes(c.id))
        .map((c) => {
          const g = allGrades.find((gr) => gr.id === c.gradeId);
          return {
            ...c,
            gradeNumber: g?.number || 1,
            gradeTitle: g?.title || '',
          };
        })
        .sort((a, b) => a.gradeNumber - b.gradeNumber);

      const classStudents =
        assignedClassIds.length > 0
          ? await db.select().from(students).where(inArray(students.classId, assignedClassIds))
          : [];

      const todayIso = getTodayIso();
      const studentIds = classStudents.map((s) => s.id);
      const [allStudentAttendance, allQuizAttempts] =
        studentIds.length > 0
          ? await Promise.all([
              db
                .select()
                .from(attendanceRecords)
                .where(inArray(attendanceRecords.studentId, studentIds)),
              db
                .select()
                .from(studentQuizAttempts)
                .where(inArray(studentQuizAttempts.studentId, studentIds)),
            ])
          : [[], []];

      const todayAttendance = allStudentAttendance.filter((a) => a.dateIso === todayIso);

      const homeworks =
        assignedClassIds.length > 0
          ? await db
              .select()
              .from(homeworkAssignments)
              .where(inArray(homeworkAssignments.classId, assignedClassIds))
              .orderBy(desc(homeworkAssignments.createdAt))
          : [];

      const hwIds = homeworks.map((h) => h.id);
      const submissions =
        hwIds.length > 0
          ? await db
              .select()
              .from(homeworkSubmissions)
              .where(inArray(homeworkSubmissions.assignmentId, hwIds))
              .orderBy(desc(homeworkSubmissions.submittedAt))
          : [];

      const observations =
        studentIds.length > 0
          ? await db
              .select()
              .from(educationalObservations)
              .where(inArray(educationalObservations.studentId, studentIds))
              .orderBy(desc(educationalObservations.createdAt))
          : [];

      const rewards =
        studentIds.length > 0
          ? await db
              .select()
              .from(rewardsAndBadges)
              .where(inArray(rewardsAndBadges.studentId, studentIds))
              .orderBy(desc(rewardsAndBadges.createdAt))
          : [];

      const creativeList =
        studentIds.length > 0
          ? await db
              .select()
              .from(creativeWorks)
              .where(inArray(creativeWorks.studentId, studentIds))
              .orderBy(desc(creativeWorks.createdAt))
          : [];

      const enrichedStudents = classStudents.map((st) => {
        const cls = assignedClasses.find((c) => c.id === st.classId);
        const stAtt = allStudentAttendance.filter((a) => a.studentId === st.id);
        const presentOrLate = stAtt.filter(
          (a) => a.status === 'present' || a.status === 'late'
        ).length;
        const attendanceRate =
          stAtt.length > 0 ? Math.round((presentOrLate / stAtt.length) * 100) : 100;

        const classHws = homeworks.filter((h) => h.classId === st.classId);
        const stSubs = submissions.filter((sub) => sub.studentId === st.id);
        const homeworkRate =
          classHws.length > 0
            ? Math.min(100, Math.round((stSubs.length / classHws.length) * 100))
            : 100;

        const stQuizzes = allQuizAttempts.filter((q) => q.studentId === st.id);
        const quizAverage =
          stQuizzes.length > 0
            ? Math.round(stQuizzes.reduce((acc, q) => acc + q.scorePercent, 0) / stQuizzes.length)
            : 0;

        const latestObs = observations.find((o) => o.studentId === st.id);

        return {
          ...st,
          classTitle: cls?.title || '',
          gradeNumber: cls?.gradeNumber || 1,
          attendanceRate,
          homeworkRate,
          quizAverage,
          quizAttemptsCount: stQuizzes.length,
          latestIndicator: latestObs?.indicator || 'ثبت نشده',
        };
      });

      res.json({
        teacher: teacherRecord,
        assignedClasses,
        subjects: allSubjects,
        students: enrichedStudents,
        todayAttendance,
        homeworks,
        submissions,
        observations,
        rewards,
        creativeWorks: creativeList,
        todayJalali: formatJalaliFromDate(new Date()),
      });
    } catch (error) {
      console.error('Teacher workspace failed:', error);
      res.status(500).json({ error: 'خطا در بارگذاری میز کار آموزگار' });
    }
  }
);

apiRouter.post(
  '/teacher/attendance',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { records } = req.body as {
        records: Array<{ studentId: number; classId: number; status: string; note?: string }>;
      };
      if (!Array.isArray(records) || records.length === 0) {
        return res.status(400).json({ error: 'فهرست حضور و غیاب خالی است.' });
      }
      const { teacherRecord } = await resolvePersonaContext(req);
      const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord?.id);
      const [settings] = await db.select().from(schoolSettings).limit(1);
      const todayIso = getTodayIso();
      const todayJalali = formatJalaliFromDate(new Date());

      const saved = [];
      for (const item of records) {
        if (allowedClasses !== null && !allowedClasses.includes(Number(item.classId))) {
          return res.status(403).json({ error: 'شما مجاز به ثبت حضور و غیاب برای این کلاس نیستید.' });
        }
        const validStatus = ['present', 'absent', 'late', 'early_leave'].includes(item.status)
          ? item.status
          : 'present';

        const existing = await db
          .select()
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.studentId, Number(item.studentId)),
              eq(attendanceRecords.dateIso, todayIso)
            )
          );

        const shouldNotify =
          (validStatus === 'absent' || validStatus === 'late') &&
          (settings?.notifyOnAbsence ?? true);

        if (existing.length > 0) {
          const [updated] = await db
            .update(attendanceRecords)
            .set({
              status: validStatus,
              note: String(item.note || ''),
              parentNotified: shouldNotify || existing[0].parentNotified,
              auditNote: `بروزرسانی از ${existing[0].status} به ${validStatus}`,
              updatedAt: new Date(),
            })
            .where(eq(attendanceRecords.id, existing[0].id))
            .returning();
          saved.push(updated);
        } else {
          const [inserted] = await db
            .insert(attendanceRecords)
            .values({
              studentId: Number(item.studentId),
              classId: Number(item.classId),
              recordedByTeacherId: teacherRecord?.id || null,
              dateJalali: todayJalali,
              dateIso: todayIso,
              status: validStatus,
              note: String(item.note || ''),
              parentNotified: shouldNotify,
            })
            .returning();
          saved.push(inserted);
        }

        if (shouldNotify) {
          const links = await db
            .select()
            .from(studentParentRelationships)
            .where(eq(studentParentRelationships.studentId, Number(item.studentId)));
          const [studentRow] = await db
            .select()
            .from(students)
            .where(eq(students.id, Number(item.studentId)));
          for (const link of links) {
            const [parentRow] = await db
              .select()
              .from(parents)
              .where(eq(parents.id, link.parentId));
            if (parentRow && studentRow) {
              const statusLabel = validStatus === 'absent' ? 'غیبت' : 'تاخیر ورود';
              await db.insert(notifications).values({
                userId: parentRow.userId,
                title: `اطلاع‌رسانی حضور و غیاب (${studentRow.firstName})`,
                body: `امروز (${todayJalali}) وضعیت ${statusLabel} برای ${studentRow.firstName} ثبت شد. ${item.note ? `توضیح: ${item.note}` : ''}`,
                category: 'attendance',
              });
            }
          }
        }
      }

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: req.effectiveRole!,
        action: `ثبت حضور و غیاب برای ${saved.length} دانش‌آموز`,
        entityType: 'attendance',
        entityId: todayIso,
        details: todayJalali,
      });

      res.json({ savedCount: saved.length, records: saved });
    } catch (error) {
      console.error('Attendance save failed:', error);
      res.status(500).json({ error: 'خطا در ثبت حضور و غیاب' });
    }
  }
);

apiRouter.post(
  '/teacher/homework',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { classId, subjectId, title, description, dueDateJalali, submissionType, attachmentLabel } =
        req.body;
      if (!classId || !subjectId || !title || !description) {
        return res.status(400).json({ error: 'عنوان، توضیح، کلاس و درس الزامی است.' });
      }
      const { teacherRecord } = await resolvePersonaContext(req);
      if (!teacherRecord) {
        return res.status(403).json({ error: 'پروفایل آموزگار برای حساب شما تعریف نشده است.' });
      }
      const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord.id);
      if (allowedClasses !== null && !allowedClasses.includes(Number(classId))) {
        return res.status(403).json({ error: 'شما مجاز به تعریف تکلیف برای این کلاس نیستید.' });
      }

      const [created] = await db
        .insert(homeworkAssignments)
        .values({
          classId: Number(classId),
          subjectId: Number(subjectId),
          teacherId: teacherRecord.id,
          title: String(title).trim(),
          description: String(description).trim(),
          dueDateJalali: String(dueDateJalali || formatJalaliFromDate(new Date())).trim(),
          submissionType: String(submissionType || 'text'),
          attachmentLabel: String(attachmentLabel || ''),
        })
        .returning();

      res.status(201).json(created);
    } catch (error) {
      console.error('Create homework failed:', error);
      res.status(500).json({ error: 'خطا در ایجاد تکلیف جدید' });
    }
  }
);

apiRouter.patch(
  '/teacher/homework/submissions/:id',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const submissionId = Number(req.params.id);
      const { teacherFeedback, descriptiveLevel, status } = req.body;
      const [updated] = await db
        .update(homeworkSubmissions)
        .set({
          teacherFeedback: String(teacherFeedback || '').trim(),
          descriptiveLevel: String(descriptiveLevel || 'بسیار خوب'),
          status: status === 'needs_support' ? 'needs_support' : 'reviewed',
        })
        .where(eq(homeworkSubmissions.id, submissionId))
        .returning();
      if (!updated) {
        return res.status(404).json({ error: 'تکلیف ارسالی یافت نشد.' });
      }
      res.json(updated);
    } catch (error) {
      console.error('Review submission failed:', error);
      res.status(500).json({ error: 'خطا در ثبت بازخورد تکلیف' });
    }
  }
);

apiRouter.post(
  '/teacher/observations',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { studentId, domain, indicator, observationText, sharedWithParent } = req.body;
      if (!studentId || !domain || !indicator || !observationText) {
        return res.status(400).json({ error: 'تمامی فیلدهای مشاهده آموزشی الزامی است.' });
      }
      const { teacherRecord } = await resolvePersonaContext(req);
      if (!teacherRecord) {
        return res.status(403).json({ error: 'پروفایل آموزگار برای حساب شما تعریف نشده است.' });
      }
      const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord.id);
      if (allowedClasses !== null) {
        const [st] = await db.select().from(students).where(eq(students.id, Number(studentId)));
        if (!st || !allowedClasses.includes(st.classId)) {
          return res.status(403).json({ error: 'شما مجاز به ثبت مشاهده برای این دانش‌آموز نیستید.' });
        }
      }

      const [created] = await db
        .insert(educationalObservations)
        .values({
          studentId: Number(studentId),
          teacherId: teacherRecord.id,
          domain: String(domain),
          indicator: String(indicator),
          observationText: String(observationText).trim(),
          dateJalali: formatJalaliFromDate(new Date()),
          sharedWithParent: sharedWithParent !== false,
        })
        .returning();

      res.status(201).json(created);
    } catch (error) {
      console.error('Create observation failed:', error);
      res.status(500).json({ error: 'خطا در ثبت مشاهده توصیفی' });
    }
  }
);

apiRouter.post(
  '/teacher/rewards',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { studentId, category, badgeTitle, points, note } = req.body;
      if (!studentId || !category || !badgeTitle) {
        return res.status(400).json({ error: 'دانش‌آموز، دسته‌بندی و عنوان نشان الزامی است.' });
      }
      const { teacherRecord } = await resolvePersonaContext(req);
      const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord?.id);
      if (allowedClasses !== null) {
        const [stCheck] = await db.select().from(students).where(eq(students.id, Number(studentId)));
        if (!stCheck || !allowedClasses.includes(stCheck.classId)) {
          return res.status(403).json({ error: 'شما مجاز به ثبت نشان برای این دانش‌آموز نیستید.' });
        }
      }
      const pts = Math.max(1, Math.min(25, Number(points) || 5));

      const [created] = await db
        .insert(rewardsAndBadges)
        .values({
          studentId: Number(studentId),
          awardedByTeacherId: teacherRecord?.id || null,
          category: String(category),
          badgeTitle: String(badgeTitle).trim(),
          points: pts,
          note: String(note || '').trim(),
          approved: true,
        })
        .returning();

      const [st] = await db.select().from(students).where(eq(students.id, Number(studentId)));
      if (st) {
        await db
          .update(students)
          .set({ starsCount: st.starsCount + pts })
          .where(eq(students.id, st.id));
      }

      res.status(201).json(created);
    } catch (error) {
      console.error('Award badge failed:', error);
      res.status(500).json({ error: 'خطا در اعطای نشان تشویقی' });
    }
  }
);

apiRouter.patch(
  '/teacher/creative/:id',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const workId = Number(req.params.id);
      const { moderationStatus, teacherComment } = req.body;
      const status = ['approved', 'featured', 'pending'].includes(moderationStatus)
        ? moderationStatus
        : 'approved';
      const [updated] = await db
        .update(creativeWorks)
        .set({
          moderationStatus: status,
          teacherComment: String(teacherComment || '').trim(),
        })
        .where(eq(creativeWorks.id, workId))
        .returning();
      if (!updated) {
        return res.status(404).json({ error: 'اثر خلاقانه یافت نشد.' });
      }
      res.json(updated);
    } catch (error) {
      console.error('Moderate creative work failed:', error);
      res.status(500).json({ error: 'خطا در تایید اثر دانش‌آموز' });
    }
  }
);

// ======================== PARENT ENDPOINTS ========================
apiRouter.get(
  '/parent/overview',
  requireAuth,
  requireRoles('parent', 'admin', 'financial'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const { parentRecord } = await resolvePersonaContext(req);
      if (!parentRecord) {
        return res.json({ children: [], announcements: [], events: [], messages: [] });
      }

      const links = await db
        .select()
        .from(studentParentRelationships)
        .where(eq(studentParentRelationships.parentId, parentRecord.id));
      const childIds = links.map((l) => l.studentId);

      const [allAnnouncements, userAcks, allEvents, myMessages] = await Promise.all([
        db.select().from(announcements).orderBy(desc(announcements.createdAt)),
        db.select().from(announcementAcks).where(eq(announcementAcks.userId, req.dbUser!.id)),
        db.select().from(schoolEvents),
        db
          .select()
          .from(messagesAndRequests)
          .where(eq(messagesAndRequests.senderUserId, parentRecord.userId))
          .orderBy(desc(messagesAndRequests.createdAt)),
      ]);

      if (childIds.length === 0) {
        return res.json({
          parent: parentRecord,
          children: [],
          announcements: allAnnouncements.map((a) => ({
            ...a,
            ack: userAcks.find((ack) => ack.announcementId === a.id) || null,
          })),
          events: allEvents,
          messages: myMessages,
        });
      }

      const [
        childrenRows,
        allClasses,
        allSubjects,
        allAttendance,
        allHomeworks,
        allSubmissions,
        allObservations,
        allRewards,
        allFinancials,
      ] = await Promise.all([
        db.select().from(students).where(inArray(students.id, childIds)),
        db.select().from(classes),
        db.select().from(subjects),
        db
          .select()
          .from(attendanceRecords)
          .where(inArray(attendanceRecords.studentId, childIds))
          .orderBy(desc(attendanceRecords.updatedAt)),
        db.select().from(homeworkAssignments).orderBy(desc(homeworkAssignments.createdAt)),
        db
          .select()
          .from(homeworkSubmissions)
          .where(inArray(homeworkSubmissions.studentId, childIds)),
        db
          .select()
          .from(educationalObservations)
          .where(
            and(
              inArray(educationalObservations.studentId, childIds),
              eq(educationalObservations.sharedWithParent, true)
            )
          )
          .orderBy(desc(educationalObservations.createdAt)),
        db
          .select()
          .from(rewardsAndBadges)
          .where(
            and(inArray(rewardsAndBadges.studentId, childIds), eq(rewardsAndBadges.approved, true))
          )
          .orderBy(desc(rewardsAndBadges.createdAt)),
        db
          .select()
          .from(financialRecords)
          .where(eq(financialRecords.parentId, parentRecord.id))
          .orderBy(desc(financialRecords.createdAt)),
      ]);

      const children = childrenRows.map((child) => {
        const cls = allClasses.find((c) => c.id === child.classId);
        const childHomeworks = allHomeworks
          .filter((h) => h.classId === child.classId)
          .map((h) => ({
            ...h,
            subjectTitle: allSubjects.find((s) => s.id === h.subjectId)?.title || 'درس',
            submission: allSubmissions.find(
              (sub) => sub.assignmentId === h.id && sub.studentId === child.id
            ),
          }));

        return {
          ...child,
          classTitle: cls?.title || '',
          attendance: allAttendance.filter((a) => a.studentId === child.id),
          homeworks: childHomeworks,
          observations: allObservations.filter((o) => o.studentId === child.id),
          rewards: allRewards.filter((r) => r.studentId === child.id),
          financials: allFinancials.filter((f) => f.studentId === child.id),
        };
      });

      res.json({
        parent: parentRecord,
        children,
        announcements: allAnnouncements.map((a) => ({
          ...a,
          ack: userAcks.find((ack) => ack.announcementId === a.id) || null,
        })),
        events: allEvents,
        messages: myMessages,
      });
    } catch (error) {
      console.error('Parent overview failed:', error);
      res.status(500).json({ error: 'خطا در بارگذاری داشبورد اولیا' });
    }
  }
);

apiRouter.post('/parent/announcements/:id/ack', requireAuth, async (req: AuthRequest, res) => {
  try {
    const announcementId = Number(req.params.id);
    const { status, note } = req.body;
    const existing = await db
      .select()
      .from(announcementAcks)
      .where(
        and(
          eq(announcementAcks.announcementId, announcementId),
          eq(announcementAcks.userId, req.dbUser!.id)
        )
      );
    if (existing.length > 0) {
      const [updated] = await db
        .update(announcementAcks)
        .set({
          status: status || 'acknowledged',
          note: String(note || ''),
          respondedAt: new Date(),
        })
        .where(eq(announcementAcks.id, existing[0].id))
        .returning();
      return res.json(updated);
    }
    const [created] = await db
      .insert(announcementAcks)
      .values({
        announcementId,
        userId: req.dbUser!.id,
        status: status || 'acknowledged',
        note: String(note || ''),
      })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    console.error('Ack failed:', error);
    res.status(500).json({ error: 'خطا در ثبت تاییدیه' });
  }
});

// ======================== STUDENT ENDPOINTS ========================
apiRouter.get(
  '/student/workspace',
  requireAuth,
  requireRoles('student', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const { studentRecord } = await resolvePersonaContext(req);
      if (!studentRecord) {
        return res.status(404).json({
          error: 'پرونده دانش‌آموز برای حساب شما ثبت نشده است. با دبیرخانه مدرسه تماس بگیرید.',
        });
      }

      const [cls] = await db.select().from(classes).where(eq(classes.id, studentRecord.classId));
      const allSubjects = await db.select().from(subjects);
      const classHomeworks = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.classId, studentRecord.classId))
        .orderBy(desc(homeworkAssignments.createdAt));

      const mySubmissions = await db
        .select()
        .from(homeworkSubmissions)
        .where(eq(homeworkSubmissions.studentId, studentRecord.id));

      const myRewards = await db
        .select()
        .from(rewardsAndBadges)
        .where(
          and(eq(rewardsAndBadges.studentId, studentRecord.id), eq(rewardsAndBadges.approved, true))
        )
        .orderBy(desc(rewardsAndBadges.createdAt));

      const myCreative = await db
        .select()
        .from(creativeWorks)
        .where(eq(creativeWorks.studentId, studentRecord.id))
        .orderBy(desc(creativeWorks.createdAt));

      const featuredCreative = await db
        .select()
        .from(creativeWorks)
        .where(eq(creativeWorks.moderationStatus, 'featured'))
        .orderBy(desc(creativeWorks.createdAt));

      const allStudents = await db.select().from(students);

      const myQuestions = await db
        .select()
        .from(messagesAndRequests)
        .where(eq(messagesAndRequests.studentId, studentRecord.id))
        .orderBy(desc(messagesAndRequests.createdAt));

      const events = await db.select().from(schoolEvents);

      res.json({
        student: studentRecord,
        classTitle: cls?.title || '',
        tasks: classHomeworks.map((h) => ({
          ...h,
          subjectTitle: allSubjects.find((s) => s.id === h.subjectId)?.title || 'درس',
          submission: mySubmissions.find((s) => s.assignmentId === h.id) || null,
        })),
        rewards: myRewards,
        myCreativeWorks: myCreative,
        featuredCreativeWorks: featuredCreative.map((w) => {
          const author = allStudents.find((s) => s.id === w.studentId);
          return {
            ...w,
            authorFirstName: author?.firstName || 'دانش‌آموز',
          };
        }),
        questionBox: myQuestions.filter((q) => q.requestType === 'student_question'),
        events,
      });
    } catch (error) {
      console.error('Student workspace failed:', error);
      res.status(500).json({ error: 'خطا در بارگذاری فضای یادگیری دانش‌آموز' });
    }
  }
);

apiRouter.post(
  '/student/homework/:assignmentId/submit',
  requireAuth,
  requireRoles('student', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const assignmentId = Number(req.params.assignmentId);
      const { contentText, attachmentName } = req.body;
      if (!contentText || !String(contentText).trim()) {
        return res.status(400).json({ error: 'لطفاً پاسخ یا توضیح تکلیف خود را بنویس.' });
      }
      const { studentRecord } = await resolvePersonaContext(req);
      if (!studentRecord) {
        return res.status(404).json({ error: 'پروفایل دانش‌آموز یافت نشد.' });
      }

      const [hw] = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.id, assignmentId));
      if (!hw || hw.classId !== studentRecord.classId) {
        return res.status(403).json({ error: 'این تکلیف برای کلاس شما تعریف نشده است.' });
      }

      const existing = await db
        .select()
        .from(homeworkSubmissions)
        .where(
          and(
            eq(homeworkSubmissions.assignmentId, assignmentId),
            eq(homeworkSubmissions.studentId, studentRecord.id)
          )
        );

      if (existing.length > 0) {
        const [updated] = await db
          .update(homeworkSubmissions)
          .set({
            contentText: String(contentText).trim(),
            attachmentName: String(attachmentName || '').trim(),
            submittedAt: new Date(),
          })
          .where(eq(homeworkSubmissions.id, existing[0].id))
          .returning();
        return res.json(updated);
      }

      const [created] = await db
        .insert(homeworkSubmissions)
        .values({
          assignmentId,
          studentId: studentRecord.id,
          contentText: String(contentText).trim(),
          attachmentName: String(attachmentName || '').trim(),
          status: 'submitted',
        })
        .returning();

      await db
        .update(students)
        .set({ starsCount: studentRecord.starsCount + 2 })
        .where(eq(students.id, studentRecord.id));

      res.status(201).json(created);
    } catch (error) {
      console.error('Student homework submit failed:', error);
      res.status(500).json({ error: 'خطا در ارسال تکلیف' });
    }
  }
);

apiRouter.patch(
  '/student/avatar',
  requireAuth,
  requireRoles('student', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { avatarUrl } = req.body;
      const allowed = [
        '/src/assets/images/student_avatar_1_1796643092099.jpg',
        '/src/assets/images/student_avatar_2_1796643091037.jpg',
        '/src/assets/images/student_avatar_3_1796643091014.jpg',
      ];
      if (!allowed.includes(avatarUrl)) {
        return res.status(400).json({ error: 'آواتار انتخاب‌شده مجاز نیست.' });
      }
      const { studentRecord } = await resolvePersonaContext(req);
      if (!studentRecord) {
        return res.status(404).json({ error: 'پروفایل دانش‌آموز یافت نشد.' });
      }
      const [updated] = await db
        .update(students)
        .set({ avatarUrl })
        .where(eq(students.id, studentRecord.id))
        .returning();
      res.json(updated);
    } catch (error) {
      console.error('Avatar update failed:', error);
      res.status(500).json({ error: 'خطا در تغییر آواتار' });
    }
  }
);

apiRouter.post(
  '/student/creative',
  requireAuth,
  requireRoles('student', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { category, title, description } = req.body;
      if (!category || !title || !description) {
        return res.status(400).json({ error: 'عنوان، دسته‌بندی و توضیح اثر را بنویس.' });
      }
      const { studentRecord } = await resolvePersonaContext(req);
      if (!studentRecord) {
        return res.status(404).json({ error: 'پروفایل دانش‌آموز یافت نشد.' });
      }

      const [created] = await db
        .insert(creativeWorks)
        .values({
          studentId: studentRecord.id,
          category: String(category),
          title: String(title).trim(),
          description: String(description).trim(),
          moderationStatus: 'pending',
        })
        .returning();

      res.status(201).json(created);
    } catch (error) {
      console.error('Create creative work failed:', error);
      res.status(500).json({ error: 'خطا در ثبت اثر خلاقانه' });
    }
  }
);

// ======================== SHARED COMMUNICATION, CALENDAR & AI ========================
apiRouter.post(
  '/announcements',
  requireAuth,
  requireRoles('admin', 'teacher', 'secretary'),
  async (req: AuthRequest, res) => {
    try {
      const { title, body, scopeType, requiresAck } = req.body;
      if (!title || !body) {
        return res.status(400).json({ error: 'عنوان و متن اطلاعیه الزامی است.' });
      }
      const [created] = await db
        .insert(announcements)
        .values({
          authorUserId: req.dbUser!.id,
          title: String(title).trim(),
          body: String(body).trim(),
          scopeType: String(scopeType || 'school'),
          requiresAck: Boolean(requiresAck),
          dateJalali: formatJalaliFromDate(new Date()),
        })
        .returning();
      res.status(201).json(created);
    } catch (error) {
      console.error('Publish announcement failed:', error);
      res.status(500).json({ error: 'خطا در انتشار اطلاعیه' });
    }
  }
);

apiRouter.get('/announcements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await db.select().from(announcements).orderBy(desc(announcements.createdAt));
    const acks = await db.select().from(announcementAcks);
    res.json(
      list.map((a) => ({
        ...a,
        ackCount: acks.filter((ack) => ack.announcementId === a.id).length,
        myAck:
          acks.find((ack) => ack.announcementId === a.id && ack.userId === req.dbUser!.id) || null,
      }))
    );
  } catch (error) {
    console.error('Load announcements failed:', error);
    res.status(500).json({ error: 'خطا در بارگذاری اطلاعیه‌ها' });
  }
});

apiRouter.post(
  '/events',
  requireAuth,
  requireRoles('admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const { title, description, category, dateJalali, timeRange, scope, requiresConsent, requiredMaterials } =
        req.body;
      if (!title || !description || !dateJalali) {
        return res.status(400).json({ error: 'عنوان، توضیح و تاریخ رویداد الزامی است.' });
      }
      const [created] = await db
        .insert(schoolEvents)
        .values({
          title: String(title).trim(),
          description: String(description).trim(),
          category: String(category || 'آموزشی'),
          dateJalali: String(dateJalali).trim(),
          dateIso: getTodayIso(),
          timeRange: String(timeRange || '۰۹:۰۰ تا ۱۱:۰۰'),
          scope: String(scope || 'school'),
          requiresConsent: Boolean(requiresConsent),
          requiredMaterials: String(requiredMaterials || ''),
        })
        .returning();
      res.status(201).json(created);
    } catch (error) {
      console.error('Create event failed:', error);
      res.status(500).json({ error: 'خطا در ثبت رویداد تقویم' });
    }
  }
);

apiRouter.get('/events', requireAuth, async (_req, res) => {
  try {
    const list = await db.select().from(schoolEvents).orderBy(desc(schoolEvents.createdAt));
    res.json(list);
  } catch (error) {
    console.error('Load events failed:', error);
    res.status(500).json({ error: 'خطا در بارگذاری رویدادها' });
  }
});

apiRouter.post('/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { recipientRole, studentId, requestType, subject, body, preferredDateJalali } = req.body;
    if (!subject || !body) {
      return res.status(400).json({ error: 'موضوع و متن پیام الزامی است.' });
    }

    const { studentRecord, parentRecord } = await resolvePersonaContext(req);
    let resolvedStudentId = studentId ? Number(studentId) : studentRecord?.id || null;
    let senderId = req.dbUser!.id;
    if (req.effectiveRole === 'parent' && parentRecord) {
      senderId = parentRecord.userId;
    } else if (req.effectiveRole === 'student' && studentRecord?.userId) {
      senderId = studentRecord.userId;
      resolvedStudentId = studentRecord.id;
    }

    const [created] = await db
      .insert(messagesAndRequests)
      .values({
        senderUserId: senderId,
        recipientRole: String(recipientRole || 'teacher'),
        studentId: resolvedStudentId,
        requestType: String(requestType || 'message'),
        subject: String(subject).trim(),
        body: String(body).trim(),
        preferredDateJalali: String(preferredDateJalali || ''),
        status: 'open',
      })
      .returning();

    res.status(201).json(created);
  } catch (error) {
    console.error('Send message failed:', error);
    res.status(500).json({ error: 'خطا در ارسال پیام' });
  }
});

apiRouter.patch(
  '/messages/:id/reply',
  requireAuth,
  requireRoles('admin', 'teacher', 'counselor', 'secretary'),
  async (req: AuthRequest, res) => {
    try {
      const msgId = Number(req.params.id);
      const { replyText, status, escalatedToSafeguarding } = req.body;
      const [updated] = await db
        .update(messagesAndRequests)
        .set({
          replyText: String(replyText || '').trim(),
          status: ['open', 'in_review', 'scheduled', 'resolved'].includes(status)
            ? status
            : 'resolved',
          escalatedToSafeguarding: Boolean(escalatedToSafeguarding),
        })
        .where(eq(messagesAndRequests.id, msgId))
        .returning();
      if (!updated) {
        return res.status(404).json({ error: 'پیام یافت نشد.' });
      }
      res.json(updated);
    } catch (error) {
      console.error('Reply message failed:', error);
      res.status(500).json({ error: 'خطا در ثبت پاسخ' });
    }
  }
);

apiRouter.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id)))
      .returning();
    res.json(updated || { ok: true });
  } catch (error) {
    console.error('Mark notification read failed:', error);
    res.status(500).json({ error: 'خطا در بروزرسانی اعلان' });
  }
});

// ======================== GEMINI AI EDUCATIONAL INTELLIGENCE ========================
apiRouter.post('/ai/assist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [settings] = await db.select().from(schoolSettings).limit(1);
    if (settings && !settings.aiAssistantEnabled) {
      return res.status(403).json({ error: 'دستیار هوشمند در تنظیمات مدرسه غیرفعال شده است.' });
    }

    const { feature, gradeLevel, subject, prompt, anonymizedContext } = req.body;
    if (!prompt || !String(prompt).trim()) {
      return res.status(400).json({ error: 'متن درخواست هوش مصنوعی خالی است.' });
    }

    const effectiveRole = req.effectiveRole!;
    const aiRole: 'admin' | 'teacher' | 'parent' | 'student' =
      effectiveRole === 'teacher' ||
      effectiveRole === 'parent' ||
      effectiveRole === 'student' ||
      effectiveRole === 'admin'
        ? effectiveRole
        : 'teacher';

    const reply = await generateEducationalAiResponse({
      role: aiRole,
      feature: String(feature || 'general'),
      gradeLevel: gradeLevel ? Number(gradeLevel) : undefined,
      subject: subject ? String(subject) : undefined,
      prompt: String(prompt).trim(),
      anonymizedContext: anonymizedContext ? String(anonymizedContext).trim() : undefined,
    });

    const [log] = await db
      .insert(aiInteractionLogs)
      .values({
        userId: req.dbUser!.id,
        userRole: aiRole,
        feature: String(feature || 'general'),
        promptSummary: String(prompt).trim().slice(0, 180),
        responsePreview: reply.slice(0, 400),
        teacherApproved: false,
      })
      .returning();

    res.json({
      reply,
      logId: log.id,
      requiresTeacherReview: aiRole === 'teacher',
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'خطا در ارتباط با سرویس هوش مصنوعی';
    console.error('Gemini AI assist failed:', error);
    res.status(503).json({ error: msg });
  }
});

apiRouter.patch(
  '/ai/logs/:id/approve',
  requireAuth,
  requireRoles('teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const logId = Number(req.params.id);
      const [updated] = await db
        .update(aiInteractionLogs)
        .set({ teacherApproved: true })
        .where(eq(aiInteractionLogs.id, logId))
        .returning();
      res.json(updated || { ok: true });
    } catch (error) {
      console.error('Approve AI log failed:', error);
      res.status(500).json({ error: 'خطا در تایید پیش‌نویس' });
    }
  }
);

// ======================== INDIVIDUAL STUDENT PERFORMANCE DASHBOARD (TEACHER) ========================
async function buildStudentMetricsBundle(studentId: number) {
  const [st] = await db.select().from(students).where(eq(students.id, studentId));
  if (!st) return null;

  const [cls] = await db.select().from(classes).where(eq(classes.id, st.classId));
  const [gradeRow] = cls
    ? await db.select().from(grades).where(eq(grades.id, cls.gradeId))
    : [null];

  const [att, classHws, stSubs, obs, rewards, quizzes, allQuestions] = await Promise.all([
    db
      .select()
      .from(attendanceRecords)
      .where(eq(attendanceRecords.studentId, st.id))
      .orderBy(desc(attendanceRecords.updatedAt)),
    db
      .select()
      .from(homeworkAssignments)
      .where(eq(homeworkAssignments.classId, st.classId))
      .orderBy(desc(homeworkAssignments.createdAt)),
    db
      .select()
      .from(homeworkSubmissions)
      .where(eq(homeworkSubmissions.studentId, st.id))
      .orderBy(desc(homeworkSubmissions.submittedAt)),
    db
      .select()
      .from(educationalObservations)
      .where(eq(educationalObservations.studentId, st.id))
      .orderBy(desc(educationalObservations.createdAt)),
    db
      .select()
      .from(rewardsAndBadges)
      .where(eq(rewardsAndBadges.studentId, st.id))
      .orderBy(desc(rewardsAndBadges.createdAt)),
    db
      .select()
      .from(studentQuizAttempts)
      .where(eq(studentQuizAttempts.studentId, st.id))
      .orderBy(desc(studentQuizAttempts.createdAt)),
    db.select().from(questionBank),
  ]);

  const present = att.filter((a) => a.status === 'present').length;
  const late = att.filter((a) => a.status === 'late').length;
  const absent = att.filter((a) => a.status === 'absent').length;
  const attendanceRate =
    att.length > 0 ? Math.round(((present + late) / att.length) * 100) : 100;

  const homeworkRate =
    classHws.length > 0
      ? Math.min(100, Math.round((stSubs.length / classHws.length) * 100))
      : 100;

  const correctCount = quizzes.filter((q) => q.isCorrect).length;
  const quizAveragePercent =
    quizzes.length > 0
      ? Math.round(quizzes.reduce((sum, q) => sum + q.scorePercent, 0) / quizzes.length)
      : 0;

  return {
    student: st,
    classInfo: cls || null,
    gradeInfo: gradeRow || null,
    attendanceSummary: {
      present,
      late,
      absent,
      total: att.length,
      rate: attendanceRate,
      recentRecords: att.slice(0, 12),
    },
    homeworkSummary: {
      submitted: stSubs.length,
      total: classHws.length,
      rate: homeworkRate,
      items: classHws.slice(0, 10).map((hw) => ({
        ...hw,
        submission: stSubs.find((s) => s.assignmentId === hw.id) || null,
      })),
    },
    observations: obs,
    rewards,
    quizSummary: {
      attemptsCount: quizzes.length,
      correctCount,
      averagePercent: quizAveragePercent,
      recentAttempts: quizzes.slice(0, 12).map((attempt) => {
        const q = allQuestions.find((item) => item.id === attempt.questionId);
        return {
          ...attempt,
          questionText: q?.questionText || 'سوال علوم',
          chapterTitle: q?.chapterTitle || '',
        };
      }),
    },
  };
}

apiRouter.get(
  '/teacher/students/:studentId/dashboard',
  requireAuth,
  requireRoles('teacher', 'admin', 'coordinator', 'counselor'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const studentId = Number(req.params.studentId);
      const bundle = await buildStudentMetricsBundle(studentId);
      if (!bundle) {
        return res.status(404).json({ error: 'پرونده دانش‌آموز یافت نشد.' });
      }

      if (req.dbUser?.role === 'teacher') {
        const { teacherRecord } = await resolvePersonaContext(req);
        const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord?.id);
        if (allowedClasses !== null && !allowedClasses.includes(bundle.student.classId)) {
          return res.status(403).json({ error: 'شما مجاز به مشاهده داشبورد این دانش‌آموز نیستید.' });
        }
      }

      res.json(bundle);
    } catch (error) {
      console.error('Student dashboard load failed:', error);
      res.status(500).json({ error: 'خطا در بارگذاری داشبورد عملکرد دانش‌آموز' });
    }
  }
);

// ======================== ADMIN STUDENT MANAGEMENT REPORT PLATFORM ========================
apiRouter.get(
  '/admin/management-report',
  requireAuth,
  requireRoles('admin', 'coordinator', 'counselor', 'secretary'),
  async (_req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const [
        allStudents,
        allClasses,
        allGrades,
        allTeachers,
        allUsers,
        allAssignments,
        allAttendance,
        allHomeworks,
        allSubmissions,
        allObservations,
        allQuizAttempts,
      ] = await Promise.all([
        db.select().from(students),
        db.select().from(classes),
        db.select().from(grades),
        db.select().from(teachers),
        db.select().from(users),
        db.select().from(teacherClassAssignments),
        db.select().from(attendanceRecords),
        db.select().from(homeworkAssignments),
        db.select().from(homeworkSubmissions),
        db
          .select()
          .from(educationalObservations)
          .orderBy(desc(educationalObservations.createdAt)),
        db.select().from(studentQuizAttempts),
      ]);

      const classTeacherMap = new Map<number, string>();
      for (const cls of allClasses) {
        const assigned = allAssignments.filter((a) => a.classId === cls.id);
        const names = Array.from(
          new Set(
            assigned
              .map((a) => {
                const t = allTeachers.find((tc) => tc.id === a.teacherId);
                const u = t ? allUsers.find((usr) => usr.id === t.userId) : null;
                return u?.fullName || '';
              })
              .filter(Boolean)
          )
        );
        classTeacherMap.set(cls.id, names.join('، ') || 'تخصیص‌نیافته');
      }

      const studentReports = allStudents.map((st) => {
        const cls = allClasses.find((c) => c.id === st.classId);
        const gr = cls ? allGrades.find((g) => g.id === cls.gradeId) : null;
        const att = allAttendance.filter((a) => a.studentId === st.id);
        const present = att.filter((a) => a.status === 'present').length;
        const late = att.filter((a) => a.status === 'late').length;
        const absent = att.filter((a) => a.status === 'absent').length;
        const attendanceRate =
          att.length > 0 ? Math.round(((present + late) / att.length) * 100) : 100;

        const clsHws = allHomeworks.filter((h) => h.classId === st.classId);
        const subs = allSubmissions.filter((s) => s.studentId === st.id);
        const homeworkRate =
          clsHws.length > 0 ? Math.min(100, Math.round((subs.length / clsHws.length) * 100)) : 100;

        const quizzes = allQuizAttempts.filter((q) => q.studentId === st.id);
        const quizAverage =
          quizzes.length > 0
            ? Math.round(quizzes.reduce((sum, q) => sum + q.scorePercent, 0) / quizzes.length)
            : 0;

        const latestObs = allObservations.find((o) => o.studentId === st.id);
        const latestIndicator = latestObs?.indicator || 'ثبت نشده';
        const supportNeeded =
          absent >= 2 ||
          latestIndicator === 'نیاز به تلاش بیشتر' ||
          (quizzes.length > 0 && quizAverage < 50);

        return {
          studentId: st.id,
          studentCode: st.studentCode,
          fullName: `${st.firstName} ${st.lastName}`,
          gradeNumber: gr?.number || 1,
          gradeTitle: gr?.title || '',
          classId: st.classId,
          classTitle: cls?.title || '',
          teacherName: classTeacherMap.get(st.classId) || 'تخصیص‌نیافته',
          attendancePresent: present,
          attendanceLate: late,
          attendanceAbsent: absent,
          attendanceRate,
          homeworkSubmitted: subs.length,
          homeworkTotal: clsHws.length,
          homeworkRate,
          quizAttempts: quizzes.length,
          quizAverage,
          starsCount: st.starsCount,
          latestIndicator,
          latestObservationText: latestObs?.observationText || '',
          supportNeeded,
        };
      });

      const classSummaries = allClasses
        .map((cls) => {
          const gr = allGrades.find((g) => g.id === cls.gradeId);
          const rows = studentReports.filter((r) => r.classId === cls.id);
          const countRows = rows.length;
          const avgAtt =
            countRows > 0
              ? Math.round(rows.reduce((s, r) => s + r.attendanceRate, 0) / countRows)
              : 0;
          const avgHw =
            countRows > 0
              ? Math.round(rows.reduce((s, r) => s + r.homeworkRate, 0) / countRows)
              : 0;
          const quizRows = rows.filter((r) => r.quizAttempts > 0);
          const avgQuiz =
            quizRows.length > 0
              ? Math.round(quizRows.reduce((s, r) => s + r.quizAverage, 0) / quizRows.length)
              : 0;

          return {
            classId: cls.id,
            classTitle: cls.title,
            gradeNumber: gr?.number || 1,
            gradeTitle: gr?.title || '',
            teacherName: classTeacherMap.get(cls.id) || 'تخصیص‌نیافته',
            studentCount: countRows,
            attendanceRate: avgAtt,
            homeworkRate: avgHw,
            quizAverage: avgQuiz,
            needsSupportCount: rows.filter((r) => r.supportNeeded).length,
          };
        })
        .sort((a, b) => a.gradeNumber - b.gradeNumber);

      const totalCount = studentReports.length;
      const quizParticipants = studentReports.filter((r) => r.quizAttempts > 0);

      res.json({
        totals: {
          totalStudents: totalCount,
          averageAttendanceRate:
            totalCount > 0
              ? Math.round(studentReports.reduce((s, r) => s + r.attendanceRate, 0) / totalCount)
              : 0,
          averageHomeworkRate:
            totalCount > 0
              ? Math.round(studentReports.reduce((s, r) => s + r.homeworkRate, 0) / totalCount)
              : 0,
          averageQuizScore:
            quizParticipants.length > 0
              ? Math.round(
                  quizParticipants.reduce((s, r) => s + r.quizAverage, 0) / quizParticipants.length
                )
              : 0,
          needsSupportStudents: studentReports.filter((r) => r.supportNeeded).length,
        },
        classSummaries,
        studentReports: studentReports.sort((a, b) =>
          a.gradeNumber !== b.gradeNumber
            ? a.gradeNumber - b.gradeNumber
            : a.studentCode.localeCompare(b.studentCode)
        ),
      });
    } catch (error) {
      console.error('Admin management report failed:', error);
      res.status(500).json({ error: 'خطا در تجمیع گزارش مدیریتی دانش‌آموزان' });
    }
  }
);

// ======================== ANIMATED SCIENCE LABS, QUESTION BANK & DIGITAL LIBRARY ========================
apiRouter.get('/science-labs', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSchoolBaseline();
    const gradeParam = req.query.grade ? Number(req.query.grade) : null;
    const rows = gradeParam
      ? await db.select().from(scienceLabs).where(eq(scienceLabs.gradeNumber, gradeParam))
      : await db.select().from(scienceLabs);
    res.json(rows.sort((a, b) => a.gradeNumber - b.gradeNumber));
  } catch (error) {
    console.error('Load science labs failed:', error);
    res.status(500).json({ error: 'خطا در بارگذاری آزمایشگاه‌های علوم' });
  }
});

apiRouter.get('/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSchoolBaseline();
    const gradeParam = req.query.grade ? Number(req.query.grade) : null;
    const allQuestions = gradeParam
      ? await db.select().from(questionBank).where(eq(questionBank.gradeNumber, gradeParam))
      : await db.select().from(questionBank);

    const { studentRecord } = await resolvePersonaContext(req);
    const myAttempts = studentRecord
      ? await db
          .select()
          .from(studentQuizAttempts)
          .where(eq(studentQuizAttempts.studentId, studentRecord.id))
      : [];

    res.json(
      allQuestions
        .sort((a, b) => b.id - a.id)
        .map((q) => {
          const latestAttempt = myAttempts.find((a) => a.questionId === q.id) || null;
          return {
            ...q,
            options: JSON.parse(q.optionsJson || '[]') as string[],
            myAttempt: latestAttempt,
          };
        })
    );
  } catch (error) {
    console.error('Load question bank failed:', error);
    res.status(500).json({ error: 'خطا در بارگذاری بانک سوالات' });
  }
});

apiRouter.post(
  '/questions',
  requireAuth,
  requireRoles('teacher', 'admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const {
        gradeNumber,
        subjectTitle,
        chapterTitle,
        questionType,
        difficulty,
        questionText,
        options,
        correctAnswer,
        explanation,
      } = req.body;

      if (!gradeNumber || !questionText || !correctAnswer) {
        return res.status(400).json({ error: 'پایه، متن سوال و پاسخ صحیح الزامی است.' });
      }

      const [created] = await db
        .insert(questionBank)
        .values({
          gradeNumber: Math.max(1, Math.min(6, Number(gradeNumber))),
          subjectTitle: String(subjectTitle || `علوم تجربی پایه ${gradeNumber}`).trim(),
          chapterTitle: String(chapterTitle || 'فصل عمومی').trim(),
          questionType: questionType === 'short_answer' ? 'short_answer' : 'mcq',
          difficulty: ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium',
          questionText: String(questionText).trim(),
          optionsJson: JSON.stringify(Array.isArray(options) ? options : []),
          correctAnswer: String(correctAnswer).trim(),
          explanation: String(explanation || '').trim(),
          aiProviderTag: 'manual',
          createdByUserId: req.dbUser!.id,
        })
        .returning();

      res.status(201).json({
        ...created,
        options: JSON.parse(created.optionsJson || '[]') as string[],
      });
    } catch (error) {
      console.error('Create question failed:', error);
      res.status(500).json({ error: 'خطا در ثبت سوال جدید' });
    }
  }
);

apiRouter.post(
  '/student/questions/:id/attempt',
  requireAuth,
  requireRoles('student', 'teacher', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const questionId = Number(req.params.id);
      const selectedAnswer = String(req.body.selectedAnswer || '').trim();
      if (!selectedAnswer) {
        return res.status(400).json({ error: 'لطفاً یک پاسخ را انتخاب یا وارد کنید.' });
      }

      const [q] = await db.select().from(questionBank).where(eq(questionBank.id, questionId));
      if (!q) {
        return res.status(404).json({ error: 'سوال یافت نشد.' });
      }

      const normalize = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
      const isCorrect =
        normalize(selectedAnswer) === normalize(q.correctAnswer) ||
        (q.questionType === 'short_answer' &&
          normalize(q.correctAnswer).length >= 3 &&
          normalize(selectedAnswer).includes(normalize(q.correctAnswer)));

      const { studentRecord } = await resolvePersonaContext(req);
      let starsEarned = 0;

      if (studentRecord) {
        const priorCorrect = await db
          .select()
          .from(studentQuizAttempts)
          .where(
            and(
              eq(studentQuizAttempts.studentId, studentRecord.id),
              eq(studentQuizAttempts.questionId, q.id),
              eq(studentQuizAttempts.isCorrect, true)
            )
          );

        await db.insert(studentQuizAttempts).values({
          studentId: studentRecord.id,
          questionId: q.id,
          gradeNumber: q.gradeNumber,
          selectedAnswer,
          isCorrect,
          scorePercent: isCorrect ? 100 : 0,
        });

        if (isCorrect && priorCorrect.length === 0) {
          starsEarned = 1;
          await db
            .update(students)
            .set({ starsCount: studentRecord.starsCount + 1 })
            .where(eq(students.id, studentRecord.id));
        }
      }

      res.json({
        isCorrect,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        starsEarned,
      });
    } catch (error) {
      console.error('Submit quiz attempt failed:', error);
      res.status(500).json({ error: 'خطا در ثبت پاسخ سوال' });
    }
  }
);

apiRouter.get('/library/books', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSchoolBaseline();
    const gradeParam = req.query.grade ? Number(req.query.grade) : null;
    const rows = gradeParam
      ? await db.select().from(digitalBooks).where(eq(digitalBooks.gradeNumber, gradeParam))
      : await db.select().from(digitalBooks);

    res.json(
      rows
        .sort((a, b) => a.gradeNumber - b.gradeNumber)
        .map((b) => ({
          ...b,
          chapters: JSON.parse(b.chaptersJson || '[]') as Array<{ title: string; content: string }>,
        }))
    );
  } catch (error) {
    console.error('Load digital library failed:', error);
    res.status(500).json({ error: 'خطا در بارگذاری کتابخانه دیجیتالی' });
  }
});

apiRouter.post(
  '/library/books',
  requireAuth,
  requireRoles('admin', 'teacher', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      const { gradeNumber, category, title, author, description, pagesCount, chapters, coverColor } =
        req.body;
      if (!gradeNumber || !title || !description) {
        return res.status(400).json({ error: 'پایه، عنوان و توضیح کتاب الزامی است.' });
      }
      const cleanChapters = Array.isArray(chapters)
        ? chapters
        : [{ title: 'بخش اول', content: String(description).trim() }];

      const [created] = await db
        .insert(digitalBooks)
        .values({
          gradeNumber: Math.max(1, Math.min(6, Number(gradeNumber))),
          category: String(category || 'کتاب درسی علوم').trim(),
          title: String(title).trim(),
          author: String(author || req.dbUser!.fullName).trim(),
          description: String(description).trim(),
          pagesCount: Number(pagesCount) || 12,
          chaptersJson: JSON.stringify(cleanChapters),
          coverColor: ['teal', 'amber', 'rose', 'indigo', 'emerald', 'violet'].includes(coverColor)
            ? coverColor
            : 'teal',
        })
        .returning();

      res.status(201).json({
        ...created,
        chapters: cleanChapters,
      });
    } catch (error) {
      console.error('Create digital book failed:', error);
      res.status(500).json({ error: 'خطا در افزودن کتاب به کتابخانه دیجیتالی' });
    }
  }
);

// ======================== FREE & PAID AI PROVIDERS, QUESTION DESIGN & PERFORMANCE EVALUATION ========================
apiRouter.get('/ai/providers', requireAuth, async (_req, res) => {
  try {
    await ensureSchoolBaseline();
    const providers = await getProviderStatuses();
    res.json(providers);
  } catch (error) {
    console.error('Load AI providers failed:', error);
    res.status(500).json({ error: 'خطا در بارگذاری وضعیت سرویس‌های هوش مصنوعی' });
  }
});

apiRouter.patch(
  '/admin/ai-providers/:providerKey',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res) => {
    try {
      const providerKey = String(req.params.providerKey || '');
      const { isActive, isDefault, modelName, baseUrl } = req.body;
      const updated = await updateAiProviderConfig(providerKey, {
        isActive,
        isDefault,
        modelName,
        baseUrl,
      });

      await db.insert(auditLogs).values({
        actorUserId: req.dbUser!.id,
        actorRole: 'admin',
        action: `تنظیم سرویس هوش مصنوعی (${updated.displayName})`,
        entityType: 'ai_provider',
        entityId: updated.providerKey,
        details: `مدل: ${updated.modelName} | فعال: ${updated.isActive ? 'بله' : 'خیر'}`,
      });

      const list = await getProviderStatuses();
      res.json(list);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'خطا در بروزرسانی تنظیمات API';
      res.status(400).json({ error: msg });
    }
  }
);

apiRouter.post(
  '/ai/design-questions',
  requireAuth,
  requireRoles('teacher', 'admin', 'coordinator'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const {
        providerKey,
        gradeNumber,
        subjectTitle,
        chapterTitle,
        questionType,
        difficulty,
        count: reqCount,
        saveToBank,
      } = req.body;

      const gradeNum = Math.max(1, Math.min(6, Number(gradeNumber || 4)));
      const subj = String(subjectTitle || `علوم تجربی پایه ${gradeNum}`).trim();
      const chap = String(chapterTitle || 'مرور مفاهیم فصل').trim();
      const qType = questionType === 'short_answer' ? 'short_answer' : 'mcq';
      const diff = ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium';

      const result = await designQuestionsWithAi({
        providerKey: providerKey ? String(providerKey) : undefined,
        gradeNumber: gradeNum,
        subjectTitle: subj,
        chapterTitle: chap,
        questionType: qType,
        difficulty: diff,
        count: Number(reqCount) || 3,
      });

      const savedQuestions = [];
      if (saveToBank !== false) {
        for (const item of result.questions) {
          const [inserted] = await db
            .insert(questionBank)
            .values({
              gradeNumber: gradeNum,
              subjectTitle: subj,
              chapterTitle: chap,
              questionType: qType,
              difficulty: diff,
              questionText: item.questionText,
              optionsJson: JSON.stringify(item.options || []),
              correctAnswer: item.correctAnswer,
              explanation: item.explanation || '',
              aiProviderTag: result.providerUsed,
              createdByUserId: req.dbUser!.id,
            })
            .returning();
          savedQuestions.push({
            ...inserted,
            options: item.options || [],
          });
        }
      }

      await db.insert(aiInteractionLogs).values({
        userId: req.dbUser!.id,
        userRole: req.effectiveRole!,
        feature: `question_design:${result.providerUsed}`,
        promptSummary: `طراحی ${result.questions.length} سوال ${subj} - پایه ${gradeNum}`,
        responsePreview: result.questions[0]?.questionText.slice(0, 200) || '',
        teacherApproved: false,
      });

      res.json({
        providerUsed: result.providerUsed,
        providerDisplayName: result.providerDisplayName,
        tier: result.tier,
        questions: result.questions,
        savedQuestions,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'خطا در طراحی سوال هوشمند';
      console.error('AI design questions failed:', error);
      res.status(400).json({ error: msg });
    }
  }
);

apiRouter.post(
  '/ai/evaluate-student',
  requireAuth,
  requireRoles('teacher', 'admin', 'coordinator', 'counselor'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const { studentId, providerKey, teacherFocusNote } = req.body;
      if (!studentId) {
        return res.status(400).json({ error: 'انتخاب دانش‌آموز الزامی است.' });
      }

      const bundle = await buildStudentMetricsBundle(Number(studentId));
      if (!bundle) {
        return res.status(404).json({ error: 'دانش‌آموز یافت نشد.' });
      }

      if (req.dbUser?.role === 'teacher') {
        const { teacherRecord } = await resolvePersonaContext(req);
        const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord?.id);
        if (allowedClasses !== null && !allowedClasses.includes(bundle.student.classId)) {
          return res.status(403).json({ error: 'شما مجاز به ارزیابی این دانش‌آموز نیستید.' });
        }
      }

      const anonymizedMetrics: AnonymizedStudentMetrics = {
        gradeNumber: bundle.gradeInfo?.number || 1,
        attendancePresent: bundle.attendanceSummary.present,
        attendanceLate: bundle.attendanceSummary.late,
        attendanceAbsent: bundle.attendanceSummary.absent,
        attendanceRate: bundle.attendanceSummary.rate,
        homeworkSubmitted: bundle.homeworkSummary.submitted,
        homeworkTotal: bundle.homeworkSummary.total,
        homeworkRate: bundle.homeworkSummary.rate,
        quizAttemptsCount: bundle.quizSummary.attemptsCount,
        quizAveragePercent: bundle.quizSummary.averagePercent,
        starsCount: bundle.student.starsCount,
        recentIndicators: bundle.observations.slice(0, 4).map((o) => o.indicator),
        teacherFocusNote: teacherFocusNote ? String(teacherFocusNote).trim() : undefined,
      };

      const evaluation = await evaluateStudentPerformanceWithAi({
        providerKey: providerKey ? String(providerKey) : undefined,
        metrics: anonymizedMetrics,
      });

      await db.insert(aiInteractionLogs).values({
        userId: req.dbUser!.id,
        userRole: req.effectiveRole!,
        feature: `student_evaluation:${evaluation.providerUsed}`,
        promptSummary: `ارزیابی عملکرد دانش‌آموز پایه ${anonymizedMetrics.gradeNumber}`,
        responsePreview: evaluation.evaluationText.slice(0, 350),
        teacherApproved: false,
      });

      res.json(evaluation);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'خطا در ارزیابی هوشمند عملکرد';
      console.error('AI evaluate student failed:', error);
      res.status(400).json({ error: msg });
    }
  }
);

// ======================== TELEGRAM BOT INTEGRATION (OUTBOUND REPORTS & INBOUND DATA) ========================
apiRouter.get('/telegram/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSchoolBaseline();
    const [settings] = await db.select().from(telegramSettings).limit(1);
    const readiness = getTelegramRuntimeReadiness();
    const allLinks = await db.select().from(telegramLinks).orderBy(desc(telegramLinks.createdAt));
    const allMessages = await db
      .select()
      .from(telegramMessages)
      .orderBy(desc(telegramMessages.createdAt))
      .limit(50);

    const role = req.effectiveRole!;
    let visibleLinks = allLinks;
    let visibleMessages = allMessages;

    if (role === 'parent') {
      visibleLinks = allLinks.filter((l) => l.userId === req.dbUser!.id);
      const myChats = new Set(visibleLinks.map((l) => l.chatId));
      visibleMessages = allMessages.filter((m) => myChats.has(m.chatId));
    } else if (role === 'teacher') {
      const { teacherRecord } = await resolvePersonaContext(req);
      const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord?.id);
      const allowedStudents =
        allowedClasses && allowedClasses.length > 0
          ? await db.select().from(students).where(inArray(students.classId, allowedClasses))
          : [];
      const allowedStudentIds = new Set(allowedStudents.map((s) => s.id));
      visibleLinks = allLinks.filter(
        (l) =>
          l.userId === req.dbUser!.id ||
          (l.studentId !== null && allowedStudentIds.has(l.studentId))
      );
      const allowedChats = new Set(visibleLinks.map((l) => l.chatId));
      visibleMessages = allMessages.filter(
        (m) =>
          allowedChats.has(m.chatId) ||
          (m.relatedStudentId !== null && allowedStudentIds.has(m.relatedStudentId))
      );
    }

    res.json({
      settings,
      readiness,
      links: visibleLinks,
      recentMessages: visibleMessages,
    });
  } catch (error) {
    console.error('Load Telegram status failed:', error);
    res.status(500).json({ error: 'خطا در بارگذاری وضعیت ربات تلگرام' });
  }
});

apiRouter.patch(
  '/admin/telegram/settings',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res) => {
    try {
      const [existing] = await db.select().from(telegramSettings).limit(1);
      if (!existing) {
        return res.status(404).json({ error: 'تنظیمات تلگرام یافت نشد.' });
      }
      const {
        botUsername,
        isEnabled,
        sendDailyAttendance,
        sendHomeworkAlerts,
        sendPerformanceReports,
        allowInboundMessages,
        defaultAdminChatId,
      } = req.body;

      const [updated] = await db
        .update(telegramSettings)
        .set({
          botUsername:
            typeof botUsername === 'string'
              ? botUsername.replace(/^@/, '').trim()
              : existing.botUsername,
          isEnabled: typeof isEnabled === 'boolean' ? isEnabled : existing.isEnabled,
          sendDailyAttendance:
            typeof sendDailyAttendance === 'boolean'
              ? sendDailyAttendance
              : existing.sendDailyAttendance,
          sendHomeworkAlerts:
            typeof sendHomeworkAlerts === 'boolean'
              ? sendHomeworkAlerts
              : existing.sendHomeworkAlerts,
          sendPerformanceReports:
            typeof sendPerformanceReports === 'boolean'
              ? sendPerformanceReports
              : existing.sendPerformanceReports,
          allowInboundMessages:
            typeof allowInboundMessages === 'boolean'
              ? allowInboundMessages
              : existing.allowInboundMessages,
          defaultAdminChatId:
            typeof defaultAdminChatId === 'string'
              ? defaultAdminChatId.trim()
              : existing.defaultAdminChatId,
          updatedAt: new Date(),
        })
        .where(eq(telegramSettings.id, existing.id))
        .returning();

      res.json(updated);
    } catch (error) {
      console.error('Update telegram settings failed:', error);
      res.status(500).json({ error: 'خطا در ذخیره تنظیمات ربات تلگرام' });
    }
  }
);

apiRouter.post(
  '/telegram/links',
  requireAuth,
  requireRoles('admin', 'teacher', 'parent', 'coordinator', 'secretary'),
  async (req: AuthRequest, res) => {
    try {
      const { chatId, displayLabel, role, studentId, userId } = req.body;
      const cleanChatId = String(chatId || '').trim();
      const cleanLabel = String(displayLabel || req.dbUser!.fullName).trim();
      if (!cleanChatId) {
        return res.status(400).json({ error: 'شناسه چت تلگرام (Chat ID) الزامی است.' });
      }

      const effectiveRole = req.effectiveRole!;
      const resolvedUserId =
        effectiveRole === 'admin' && userId ? Number(userId) : req.dbUser!.id;
      const resolvedRole =
        effectiveRole === 'admin' && role ? String(role) : effectiveRole;

      let resolvedStudentId: number | null = studentId ? Number(studentId) : null;
      if (effectiveRole === 'parent' && resolvedStudentId) {
        const { parentRecord } = await resolvePersonaContext(req);
        const rel = parentRecord
          ? await db
              .select()
              .from(studentParentRelationships)
              .where(
                and(
                  eq(studentParentRelationships.parentId, parentRecord.id),
                  eq(studentParentRelationships.studentId, resolvedStudentId)
                )
              )
          : [];
        if (rel.length === 0) {
          resolvedStudentId = null;
        }
      }

      const [created] = await db
        .insert(telegramLinks)
        .values({
          userId: resolvedUserId,
          studentId: resolvedStudentId,
          role: resolvedRole,
          chatId: cleanChatId,
          displayLabel: cleanLabel,
          isActive: true,
        })
        .returning();

      res.status(201).json(created);
    } catch (error) {
      console.error('Create telegram link failed:', error);
      res.status(500).json({ error: 'خطا در ثبت اتصال تلگرام' });
    }
  }
);

apiRouter.delete('/telegram/links/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [link] = await db.select().from(telegramLinks).where(eq(telegramLinks.id, id));
    if (!link) return res.status(404).json({ error: 'اتصال یافت نشد.' });
    if (req.dbUser?.role !== 'admin' && link.userId !== req.dbUser!.id) {
      return res.status(403).json({ error: 'مجاز به حذف این اتصال نیستید.' });
    }
    await db.delete(telegramLinks).where(eq(telegramLinks.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete telegram link failed:', error);
    res.status(500).json({ error: 'خطا در حذف اتصال تلگرام' });
  }
});

apiRouter.post(
  '/telegram/send-report',
  requireAuth,
  requireRoles('admin', 'teacher', 'coordinator', 'counselor'),
  async (req: AuthRequest, res) => {
    try {
      await ensureSchoolBaseline();
      const { studentId, targetChatIds, customMessage, recipientScope } = req.body;
      let reportText = String(customMessage || '').trim();
      let relatedStudentId: number | null = null;

      if (studentId) {
        const bundle = await buildStudentMetricsBundle(Number(studentId));
        if (!bundle) {
          return res.status(404).json({ error: 'دانش‌آموز یافت نشد.' });
        }
        if (req.dbUser?.role === 'teacher') {
          const { teacherRecord } = await resolvePersonaContext(req);
          const allowedClasses = await getTeacherAuthorizedClassIds(req, teacherRecord?.id);
          if (allowedClasses !== null && !allowedClasses.includes(bundle.student.classId)) {
            return res.status(403).json({ error: 'مجاز به ارسال گزارش این دانش‌آموز نیستید.' });
          }
        }
        relatedStudentId = bundle.student.id;
        const autoSummary = [
          `گزارش آموزشی دبستان دخترانه هوشمند شیده`,
          `دانش‌آموز: ${bundle.student.firstName} ${bundle.student.lastName} (${bundle.student.studentCode})`,
          `کلاس: ${bundle.classInfo?.title || '-'}`,
          `حضور و غیاب: ${bundle.attendanceSummary.rate}٪ (${bundle.attendanceSummary.present} حاضر / ${bundle.attendanceSummary.absent} غایب)`,
          `ارسال تکالیف: ${bundle.homeworkSummary.rate}٪ (${bundle.homeworkSummary.submitted} از ${bundle.homeworkSummary.total})`,
          `میانگین آزمونک‌های علوم: ${bundle.quizSummary.averagePercent}٪`,
          `ستاره‌های تشویقی: ${bundle.student.starsCount}`,
          `آخرین ارزیابی توصیفی: ${bundle.observations[0]?.indicator || 'ثبت نشده'}`,
        ].join('\n');
        reportText = reportText ? `${autoSummary}\n\nیادداشت ارسالی:\n${reportText}` : autoSummary;
      }

      if (!reportText) {
        return res.status(400).json({ error: 'متن گزارش یا دانش‌آموز هدف را مشخص کنید.' });
      }

      const resolvedChats = new Set<string>();
      if (Array.isArray(targetChatIds)) {
        for (const cid of targetChatIds) {
          if (String(cid).trim()) resolvedChats.add(String(cid).trim());
        }
      }

      if (resolvedChats.size === 0) {
        const allLinks = await db.select().from(telegramLinks).where(eq(telegramLinks.isActive, true));
        if (relatedStudentId) {
          for (const l of allLinks) {
            if (l.studentId === relatedStudentId) resolvedChats.add(l.chatId);
          }
        }
        if (recipientScope === 'admin' || recipientScope === 'all') {
          const [settings] = await db.select().from(telegramSettings).limit(1);
          if (settings?.defaultAdminChatId) resolvedChats.add(settings.defaultAdminChatId);
          for (const l of allLinks.filter((item) => item.role === 'admin')) {
            resolvedChats.add(l.chatId);
          }
        }
        if (recipientScope === 'teacher' || recipientScope === 'all') {
          for (const l of allLinks.filter((item) => item.role === 'teacher')) {
            resolvedChats.add(l.chatId);
          }
        }
        if (recipientScope === 'parent' || recipientScope === 'all') {
          for (const l of allLinks.filter((item) => item.role === 'parent')) {
            resolvedChats.add(l.chatId);
          }
        }
      }

      if (resolvedChats.size === 0) {
        return res.status(400).json({
          error:
            'هیچ شناسه چت تلگرامی (Chat ID) برای گیرنده ثبت نشده است. ابتدا شناسه چت را در بخش ربات تلگرام متصل کنید.',
        });
      }

      const results = [];
      for (const chatId of resolvedChats) {
        const sent = await sendTelegramMessage({
          chatId,
          text: reportText,
          senderName: req.dbUser!.fullName,
          senderRole: req.effectiveRole!,
          relatedStudentId,
          messageType: relatedStudentId ? 'student_report' : 'school_report',
        });
        results.push(sent);
      }

      res.json({
        sentCount: results.length,
        results,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'خطا در ارسال گزارش تلگرامی';
      console.error('Telegram send report failed:', error);
      res.status(400).json({ error: msg });
    }
  }
);

apiRouter.post('/telegram/webhook', async (req, res) => {
  try {
    const providedSecret = req.header('X-Telegram-Bot-Api-Secret-Token');
    if (!verifyWebhookSecret(providedSecret)) {
      return res.status(401).json({ error: 'توکن امنیتی وب‌هوک تلگرام نامعتبر است.' });
    }

    const msg = req.body?.message || req.body?.edited_message;
    if (!msg || !msg.chat?.id || !msg.text) {
      return res.json({ ok: true, ignored: true });
    }

    const senderName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') ||
      msg.from?.username ||
      'کاربر تلگرام';

    const processed = await processInboundTelegramPayload({
      chatId: String(msg.chat.id),
      senderName,
      text: String(msg.text),
    });

    res.json({ ok: true, processed });
  } catch (error) {
    console.error('Telegram webhook processing failed:', error);
    res.status(500).json({ error: 'خطا در پردازش وب‌هوک تلگرام' });
  }
});

apiRouter.post(
  '/telegram/ingest',
  requireAuth,
  requireRoles('admin', 'teacher', 'coordinator', 'secretary'),
  async (req: AuthRequest, res) => {
    try {
      const { chatId, senderName, text } = req.body;
      const result = await processInboundTelegramPayload({
        chatId: String(chatId || 'manual-bot-bridge'),
        senderName: String(senderName || req.dbUser!.fullName),
        text: String(text || ''),
        actorUserId: req.dbUser!.id,
      });
      res.status(201).json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'خطا در ثبت داده ورودی تلگرام';
      res.status(400).json({ error: msg });
    }
  }
);
