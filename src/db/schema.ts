import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid'),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  email: text('email').notNull().default(''),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('parent'),
  secondaryRoles: text('secondary_roles').notNull().default('[]'),
  isActive: boolean('is_active').notNull().default(true),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const academicYears = pgTable('academic_years', {
  id: serial('id').primaryKey(),
  title: text('title').notNull().unique(),
  isCurrent: boolean('is_current').notNull().default(false),
  startDateJalali: text('start_date_jalali').notNull(),
  endDateJalali: text('end_date_jalali').notNull(),
});

export const grades = pgTable('grades', {
  id: serial('id').primaryKey(),
  number: integer('number').notNull().unique(),
  title: text('title').notNull(),
});

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  academicYearId: integer('academic_year_id')
    .references(() => academicYears.id)
    .notNull(),
  gradeId: integer('grade_id')
    .references(() => grades.id)
    .notNull(),
  section: text('section').notNull(),
  title: text('title').notNull(),
  roomNumber: text('room_number').notNull(),
  capacity: integer('capacity').notNull().default(24),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  code: text('code').notNull().unique(),
  gradeId: integer('grade_id')
    .references(() => grades.id)
    .notNull(),
});

export const teachers = pgTable('teachers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  personnelCode: text('personnel_code').notNull().unique(),
  specialty: text('specialty').notNull(),
  bio: text('bio').notNull().default(''),
});

export const teacherClassAssignments = pgTable('teacher_class_assignments', {
  id: serial('id').primaryKey(),
  teacherId: integer('teacher_id')
    .references(() => teachers.id)
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id)
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id)
    .notNull(),
  isHomeroom: boolean('is_homeroom').notNull().default(false),
});

export const parents = pgTable('parents', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  relationTitle: text('relation_title').notNull().default('ولی دانش‌آموز'),
  preferredContactMode: text('preferred_contact_mode').notNull().default('in_app'),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .unique(),
  studentCode: text('student_code').notNull().unique(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  classId: integer('class_id')
    .references(() => classes.id)
    .notNull(),
  academicYearId: integer('academic_year_id')
    .references(() => academicYears.id)
    .notNull(),
  birthDateJalali: text('birth_date_jalali').notNull(),
  avatarUrl: text('avatar_url').notNull(),
  starsCount: integer('stars_count').notNull().default(0),
  uiTier: text('ui_tier').notNull().default('upper'),
  enrollmentStatus: text('enrollment_status').notNull().default('active'),
});

export const studentParentRelationships = pgTable('student_parent_relationships', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  parentId: integer('parent_id')
    .references(() => parents.id)
    .notNull(),
  relationshipType: text('relationship_type').notNull(),
  isPrimary: boolean('is_primary').notNull().default(true),
});

export const attendanceRecords = pgTable('attendance_records', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  classId: integer('class_id')
    .references(() => classes.id)
    .notNull(),
  recordedByTeacherId: integer('recorded_by_teacher_id')
    .references(() => teachers.id),
  dateJalali: text('date_jalali').notNull(),
  dateIso: text('date_iso').notNull(),
  status: text('status').notNull(),
  note: text('note').notNull().default(''),
  parentNotified: boolean('parent_notified').notNull().default(false),
  auditNote: text('audit_note').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const homeworkAssignments = pgTable('homework_assignments', {
  id: serial('id').primaryKey(),
  classId: integer('class_id')
    .references(() => classes.id)
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id)
    .notNull(),
  teacherId: integer('teacher_id')
    .references(() => teachers.id)
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  dueDateJalali: text('due_date_jalali').notNull(),
  submissionType: text('submission_type').notNull().default('text'),
  attachmentLabel: text('attachment_label').notNull().default(''),
  targetStudentId: integer('target_student_id').references(() => students.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const homeworkSubmissions = pgTable('homework_submissions', {
  id: serial('id').primaryKey(),
  assignmentId: integer('assignment_id')
    .references(() => homeworkAssignments.id)
    .notNull(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  contentText: text('content_text').notNull(),
  attachmentName: text('attachment_name').notNull().default(''),
  status: text('status').notNull().default('submitted'),
  teacherFeedback: text('teacher_feedback').notNull().default(''),
  descriptiveLevel: text('descriptive_level').notNull().default(''),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

export const educationalObservations = pgTable('educational_observations', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  teacherId: integer('teacher_id')
    .references(() => teachers.id)
    .notNull(),
  domain: text('domain').notNull(),
  indicator: text('indicator').notNull(),
  observationText: text('observation_text').notNull(),
  dateJalali: text('date_jalali').notNull(),
  sharedWithParent: boolean('shared_with_parent').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rewardsAndBadges = pgTable('rewards_and_badges', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  awardedByTeacherId: integer('awarded_by_teacher_id').references(() => teachers.id),
  category: text('category').notNull(),
  badgeTitle: text('badge_title').notNull(),
  points: integer('points').notNull().default(5),
  note: text('note').notNull().default(''),
  approved: boolean('approved').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const creativeWorks = pgTable('creative_works', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  moderationStatus: text('moderation_status').notNull().default('pending'),
  teacherComment: text('teacher_comment').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  authorUserId: integer('author_user_id')
    .references(() => users.id)
    .notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  scopeType: text('scope_type').notNull().default('school'),
  targetGradeId: integer('target_grade_id'),
  targetClassId: integer('target_class_id'),
  requiresAck: boolean('requires_ack').notNull().default(false),
  dateJalali: text('date_jalali').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const announcementAcks = pgTable('announcement_acks', {
  id: serial('id').primaryKey(),
  announcementId: integer('announcement_id')
    .references(() => announcements.id)
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  status: text('status').notNull().default('acknowledged'),
  note: text('note').notNull().default(''),
  respondedAt: timestamp('responded_at').defaultNow().notNull(),
});

export const messagesAndRequests = pgTable('messages_and_requests', {
  id: serial('id').primaryKey(),
  senderUserId: integer('sender_user_id')
    .references(() => users.id)
    .notNull(),
  recipientRole: text('recipient_role').notNull(),
  recipientUserId: integer('recipient_user_id'),
  studentId: integer('student_id').references(() => students.id),
  requestType: text('request_type').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  preferredDateJalali: text('preferred_date_jalali').notNull().default(''),
  status: text('status').notNull().default('open'),
  replyText: text('reply_text').notNull().default(''),
  escalatedToSafeguarding: boolean('escalated_to_safeguarding').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const schoolEvents = pgTable('school_events', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').notNull(),
  dateJalali: text('date_jalali').notNull(),
  dateIso: text('date_iso').notNull(),
  timeRange: text('time_range').notNull(),
  scope: text('scope').notNull().default('school'),
  requiresConsent: boolean('requires_consent').notNull().default(false),
  requiredMaterials: text('required_materials').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const financialRecords = pgTable('financial_records', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull(),
  parentId: integer('parent_id')
    .references(() => parents.id)
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  amountToman: integer('amount_toman').notNull(),
  paidToman: integer('paid_toman').notNull().default(0),
  status: text('status').notNull().default('pending'),
  dueDateJalali: text('due_date_jalali').notNull(),
  receiptCode: text('receipt_code').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  category: text('category').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiInteractionLogs = pgTable('ai_interaction_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  userRole: text('user_role').notNull(),
  feature: text('feature').notNull(),
  promptSummary: text('prompt_summary').notNull(),
  responsePreview: text('response_preview').notNull(),
  teacherApproved: boolean('teacher_approved').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id'),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const schoolSettings = pgTable('school_settings', {
  id: serial('id').primaryKey(),
  schoolName: text('school_name').notNull(),
  academicYearTitle: text('academic_year_title').notNull(),
  notifyOnAbsence: boolean('notify_on_absence').notNull().default(true),
  aiAssistantEnabled: boolean('ai_assistant_enabled').notNull().default(true),
  mediaConsentDefault: boolean('media_consent_default').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one }) => ({
  teacherProfile: one(teachers, {
    fields: [users.id],
    references: [teachers.userId],
  }),
  parentProfile: one(parents, {
    fields: [users.id],
    references: [parents.userId],
  }),
  studentProfile: one(students, {
    fields: [users.id],
    references: [students.userId],
  }),
}));

export const classesRelations = relations(classes, ({ one, many }) => ({
  academicYear: one(academicYears, {
    fields: [classes.academicYearId],
    references: [academicYears.id],
  }),
  grade: one(grades, {
    fields: [classes.gradeId],
    references: [grades.id],
  }),
  students: many(students),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  classRoom: one(classes, {
    fields: [students.classId],
    references: [classes.id],
  }),
  attendanceRecords: many(attendanceRecords),
  observations: many(educationalObservations),
  rewards: many(rewardsAndBadges),
}));

export const scienceLabs = pgTable('science_labs', {
  id: serial('id').primaryKey(),
  gradeNumber: integer('grade_number').notNull(),
  title: text('title').notNull(),
  chapterTitle: text('chapter_title').notNull(),
  summary: text('summary').notNull(),
  experimentType: text('experiment_type').notNull(),
  objectivesJson: text('objectives_json').notNull().default('[]'),
  safetyTip: text('safety_tip').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questionBank = pgTable('question_bank', {
  id: serial('id').primaryKey(),
  gradeNumber: integer('grade_number').notNull(),
  subjectTitle: text('subject_title').notNull(),
  chapterTitle: text('chapter_title').notNull(),
  questionType: text('question_type').notNull().default('mcq'),
  difficulty: text('difficulty').notNull().default('medium'),
  questionText: text('question_text').notNull(),
  optionsJson: text('options_json').notNull().default('[]'),
  correctAnswer: text('correct_answer').notNull(),
  explanation: text('explanation').notNull().default(''),
  aiProviderTag: text('ai_provider_tag').notNull().default('manual'),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studentQuizAttempts = pgTable('student_quiz_attempts', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull(),
  questionId: integer('question_id')
    .references(() => questionBank.id, { onDelete: 'cascade' })
    .notNull(),
  gradeNumber: integer('grade_number').notNull(),
  selectedAnswer: text('selected_answer').notNull(),
  isCorrect: boolean('is_correct').notNull().default(false),
  scorePercent: integer('score_percent').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const digitalBooks = pgTable('digital_books', {
  id: serial('id').primaryKey(),
  gradeNumber: integer('grade_number').notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  author: text('author').notNull(),
  description: text('description').notNull(),
  pagesCount: integer('pages_count').notNull().default(12),
  chaptersJson: text('chapters_json').notNull().default('[]'),
  coverColor: text('cover_color').notNull().default('teal'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiProviderConfigs = pgTable('ai_provider_configs', {
  id: serial('id').primaryKey(),
  providerKey: text('provider_key').notNull().unique(),
  displayName: text('display_name').notNull(),
  tier: text('tier').notNull().default('free'),
  modelName: text('model_name').notNull(),
  baseUrl: text('base_url').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  notes: text('notes').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const telegramSettings = pgTable('telegram_settings', {
  id: serial('id').primaryKey(),
  botUsername: text('bot_username').notNull().default(''),
  isEnabled: boolean('is_enabled').notNull().default(true),
  sendDailyAttendance: boolean('send_daily_attendance').notNull().default(true),
  sendHomeworkAlerts: boolean('send_homework_alerts').notNull().default(true),
  sendPerformanceReports: boolean('send_performance_reports').notNull().default(true),
  allowInboundMessages: boolean('allow_inbound_messages').notNull().default(true),
  defaultAdminChatId: text('default_admin_chat_id').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const telegramLinks = pgTable('telegram_links', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  studentId: integer('student_id').references(() => students.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  chatId: text('chat_id').notNull(),
  displayLabel: text('display_label').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const telegramMessages = pgTable('telegram_messages', {
  id: serial('id').primaryKey(),
  direction: text('direction').notNull(),
  chatId: text('chat_id').notNull(),
  senderName: text('sender_name').notNull().default(''),
  senderRole: text('sender_role').notNull().default('system'),
  relatedStudentId: integer('related_student_id').references(() => students.id, {
    onDelete: 'set null',
  }),
  messageType: text('message_type').notNull().default('general'),
  messageText: text('message_text').notNull(),
  parsedDataJson: text('parsed_data_json').notNull().default('{}'),
  status: text('status').notNull().default('sent'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

