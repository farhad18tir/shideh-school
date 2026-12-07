import { count, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academicYears,
  aiProviderConfigs,
  attendanceRecords,
  classes,
  digitalBooks,
  educationalObservations,
  grades,
  questionBank,
  rewardsAndBadges,
  schoolSettings,
  scienceLabs,
  studentQuizAttempts,
  students,
  subjects,
  teacherClassAssignments,
  teachers,
  telegramSettings,
} from './schema.ts';
import { formatJalaliFromDate, getTodayIso } from '../lib/jalali.ts';

let baselinePromise: Promise<void> | null = null;

const GRADE_TITLES: Record<number, string> = {
  1: 'پایه اول',
  2: 'پایه دوم',
  3: 'پایه سوم',
  4: 'پایه چهارم',
  5: 'پایه پنجم',
  6: 'پایه ششم',
};

const STUDENTS_BY_GRADE: Record<number, Array<{ firstName: string; lastName: string; birth: string }>> = {
  1: [
    { firstName: 'آوا', lastName: 'محمدی', birth: '۱۳۹۸/۰۳/۱۴' },
    { firstName: 'بهار', lastName: 'حسینی', birth: '۱۳۹۸/۰۵/۲۲' },
    { firstName: 'ترنم', lastName: 'کریمی', birth: '۱۳۹۸/۰۷/۰۹' },
    { firstName: 'حلما', lastName: 'صادقی', birth: '۱۳۹۸/۰۹/۱۸' },
    { firstName: 'دیانا', lastName: 'مرادی', birth: '۱۳۹۸/۱۱/۰۴' },
  ],
  2: [
    { firstName: 'رزا', lastName: 'احمدی', birth: '۱۳۹۷/۰۲/۱۰' },
    { firstName: 'سارا', lastName: 'اکبری', birth: '۱۳۹۷/۰۴/۲۵' },
    { firstName: 'سوگند', lastName: 'جعفری', birth: '۱۳۹۷/۰۶/۱۲' },
    { firstName: 'شیدا', lastName: 'طاهری', birth: '۱۳۹۷/۰۸/۱۹' },
    { firstName: 'طناز', lastName: 'رحیمی', birth: '۱۳۹۷/۱۰/۲۷' },
  ],
  3: [
    { firstName: 'عسل', lastName: 'قاسمی', birth: '۱۳۹۶/۰۱/۳۰' },
    { firstName: 'غزل', lastName: 'نوری', birth: '۱۳۹۶/۰۳/۱۱' },
    { firstName: 'فاطمه', lastName: 'باقری', birth: '۱۳۹۶/۰۵/۰۷' },
    { firstName: 'کیانا', lastName: 'زارعی', birth: '۱۳۹۶/۰۷/۲۳' },
    { firstName: 'گندم', lastName: 'فلاحی', birth: '۱۳۹۶/۰۹/۱۵' },
  ],
  4: [
    { firstName: 'لینا', lastName: 'رستمی', birth: '۱۳۹۵/۰۲/۰۸' },
    { firstName: 'مائده', lastName: 'شریفی', birth: '۱۳۹۵/۰۴/۱۶' },
    { firstName: 'مبینا', lastName: 'کاظمی', birth: '۱۳۹۵/۰۶/۲۸' },
    { firstName: 'نازنین', lastName: 'حیدری', birth: '۱۳۹۵/۰۸/۰۵' },
    { firstName: 'هستی', lastName: 'ابراهیمی', birth: '۱۳۹۵/۱۰/۱۹' },
  ],
  5: [
    { firstName: 'یاسمین', lastName: 'صفری', birth: '۱۳۹۴/۰۱/۲۴' },
    { firstName: 'پریسا', lastName: 'موسوی', birth: '۱۳۹۴/۰۳/۱۹' },
    { firstName: 'ثمین', lastName: 'سلیمانی', birth: '۱۳۹۴/۰۵/۱۴' },
    { firstName: 'زهرا', lastName: 'امینی', birth: '۱۳۹۴/۰۷/۰۲' },
    { firstName: 'مهسا', lastName: 'رضایی', birth: '۱۳۹۴/۰۹/۲۹' },
  ],
  6: [
    { firstName: 'نیلوفر', lastName: 'فرهادی', birth: '۱۳۹۳/۰۲/۱۷' },
    { firstName: 'نرگس', lastName: 'هاشمی', birth: '۱۳۹۳/۰۴/۰۶' },
    { firstName: 'سها', lastName: 'نادری', birth: '۱۳۹۳/۰۶/۲۱' },
    { firstName: 'پرنیان', lastName: 'ملکی', birth: '۱۳۹۳/۰۸/۱۱' },
    { firstName: 'آیلین', lastName: 'تهرانی', birth: '۱۳۹۳/۱۰/۰۳' },
  ],
};

const AVATARS = [
  '/src/assets/images/student_avatar_1_1796643092099.jpg',
  '/src/assets/images/student_avatar_2_1796643091037.jpg',
  '/src/assets/images/student_avatar_3_1796643091014.jpg',
];

export async function ensureSchoolBaseline(): Promise<void> {
  if (baselinePromise) return baselinePromise;
  baselinePromise = (async () => {
    try {
      // 1. School settings
      const existingSettings = await db.select().from(schoolSettings).limit(1);
      if (existingSettings.length === 0) {
        await db.insert(schoolSettings).values({
          schoolName: 'دبستان دخترانه هوشمند شیده',
          academicYearTitle: '۱۴۰۵-۱۴۰۶',
          notifyOnAbsence: true,
          aiAssistantEnabled: true,
          mediaConsentDefault: false,
        });
      } else if (existingSettings[0].schoolName === 'دبستان دخترانه هوشمند شکوفه‌ها') {
        await db
          .update(schoolSettings)
          .set({ schoolName: 'دبستان دخترانه هوشمند شیده', updatedAt: new Date() })
          .where(eq(schoolSettings.id, existingSettings[0].id));
      }

      // 2. Academic Year
      let existingYears = await db.select().from(academicYears);
      if (existingYears.length === 0) {
        existingYears = await db
          .insert(academicYears)
          .values({
            title: '۱۴۰۵-۱۴۰۶',
            isCurrent: true,
            startDateJalali: '۱۴۰۵/۰۷/۰۱',
            endDateJalali: '۱۴۰۶/۰۳/۳۱',
          })
          .returning();
      }
      const currentYear = existingYears.find((y) => y.isCurrent) || existingYears[0];

      // 3. Grades 1 to 6
      for (let num = 1; num <= 6; num++) {
        const found = await db.select().from(grades).where(eq(grades.number, num));
        if (found.length === 0) {
          await db.insert(grades).values({
            number: num,
            title: GRADE_TITLES[num],
          });
        }
      }
      const allGrades = await db.select().from(grades);

      // 4. Science Subject ("علوم تجربی") + Classes for Grades 1 to 6
      for (const gradeRow of allGrades) {
        const sciCode = `SCI-${gradeRow.number}`;
        const existingSub = await db.select().from(subjects).where(eq(subjects.code, sciCode));
        if (existingSub.length === 0) {
          await db.insert(subjects).values({
            title: `علوم تجربی ${GRADE_TITLES[gradeRow.number] || gradeRow.title}`,
            code: sciCode,
            gradeId: gradeRow.id,
          });
        }

        const existingClasses = await db
          .select()
          .from(classes)
          .where(eq(classes.gradeId, gradeRow.id));
        if (existingClasses.length === 0) {
          const label = (GRADE_TITLES[gradeRow.number] || gradeRow.title).replace('پایه ', '');
          await db.insert(classes).values({
            academicYearId: currentYear.id,
            gradeId: gradeRow.id,
            section: 'الف',
            title: `${label} الف`,
            roomNumber: `${gradeRow.number}۰۱`,
            capacity: 25,
          });
        }
      }

      const allClasses = await db.select().from(classes);
      const allSubjects = await db.select().from(subjects);

      // 5. Assign existing teachers to Science classes if they have zero assignments yet
      const allTeachers = await db.select().from(teachers);
      const [{ value: assignCount }] = await db
        .select({ value: count() })
        .from(teacherClassAssignments);
      if (allTeachers.length > 0 && Number(assignCount) === 0) {
        const leadTeacher = allTeachers[0];
        const seenGrades = new Set<number>();
        for (const gradeRow of allGrades) {
          if (seenGrades.has(gradeRow.id)) continue;
          seenGrades.add(gradeRow.id);
          const cls = allClasses.find((c) => c.gradeId === gradeRow.id);
          const sub = allSubjects.find(
            (s) => s.gradeId === gradeRow.id && s.code === `SCI-${gradeRow.number}`
          );
          if (cls && sub) {
            await db.insert(teacherClassAssignments).values({
              teacherId: leadTeacher.id,
              classId: cls.id,
              subjectId: sub.id,
              isHomeroom: true,
            });
          }
        }
      }

      // 6. Seed 5 students per grade (Grades 1..6 = 30 students) if missing
      const newlyInsertedStudents: Array<{
        id: number;
        classId: number;
        gradeNumber: number;
        firstName: string;
      }> = [];
      for (const gradeRow of allGrades) {
        const gradeClassIds = allClasses
          .filter((c) => c.gradeId === gradeRow.id)
          .map((c) => c.id);
        if (gradeClassIds.length === 0) continue;

        const existingGradeStudents = await db
          .select()
          .from(students)
          .where(inArray(students.classId, gradeClassIds));

        if (existingGradeStudents.length < 5) {
          const targetClassId = gradeClassIds[0];
          const roster = STUDENTS_BY_GRADE[gradeRow.number] || [];
          const needed = 5 - existingGradeStudents.length;

          for (let i = 0; i < needed && i < roster.length; i++) {
            const candidate = roster[existingGradeStudents.length + i] || roster[i];
            const code = `STD-${gradeRow.number}0${existingGradeStudents.length + i + 1}`;
            const dupCheck = await db
              .select({ id: students.id })
              .from(students)
              .where(eq(students.studentCode, code));
            if (dupCheck.length > 0) continue;

            const [inserted] = await db
              .insert(students)
              .values({
                userId: null,
                studentCode: code,
                firstName: candidate.firstName,
                lastName: candidate.lastName,
                classId: targetClassId,
                academicYearId: currentYear.id,
                birthDateJalali: candidate.birth,
                avatarUrl: AVATARS[(gradeRow.number + i) % AVATARS.length],
                starsCount: 8 + ((gradeRow.number + i) % 12),
                uiTier: gradeRow.number <= 3 ? 'lower' : 'upper',
                enrollmentStatus: 'active',
              })
              .returning();

            newlyInsertedStudents.push({
              id: inserted.id,
              classId: inserted.classId,
              gradeNumber: gradeRow.number,
              firstName: inserted.firstName,
            });
          }
        }
      }

      // 7. Interactive Animated Science Labs (Grades 1..6)
      const [{ value: labsCount }] = await db.select({ value: count() }).from(scienceLabs);
      if (Number(labsCount) === 0) {
        await db.insert(scienceLabs).values([
          {
            gradeNumber: 1,
            title: 'آزمایشگاه رشد دانه و گیاه سبز',
            chapterTitle: 'فصل دنیای گیاهان',
            summary:
              'در این آزمایش انیمیشنی ببینید که آب، نور خورشید و خاک مناسب چگونه باعث جوانه‌زدن دانه لوبیا و رشد گلبرگ‌ها می‌شود.',
            experimentType: 'seed_germination',
            objectivesJson: JSON.stringify([
              'شناخت نیازهای اساسی گیاهان برای رشد',
              'مشاهده مراحل جوانه‌زدن ریشه و ساقه',
              'درک اثر کمبود آب یا نور بر شادابی گیاه',
            ]),
            safetyTip: 'پس از دست‌زدن به خاک گلدان، دست‌های خود را با آب و صابون بشویید.',
          },
          {
            gradeNumber: 2,
            title: 'آزمایشگاه چرخه آب و تغییر حالت ماده',
            chapterTitle: 'فصل آب و هوا',
            summary:
              'دمای ظرف آزمایش را تغییر دهید تا ذوب یخ، تبخیر آب، تشکیل ابر (میعان) و بارش باران را به‌صورت زنده مشاهده کنید.',
            experimentType: 'water_cycle',
            objectivesJson: JSON.stringify([
              'تشخیص سه حالت جامد، مایع و بخار آب',
              'آشنایی با مفهوم تبخیر و میعان در طبیعت',
              'مشاهده اثر گرما و سرما بر حرکت ذرات آب',
            ]),
            safetyTip: 'در آزمایش واقعی با آب گرم حتماً با نظارت آموزگار یا اولیا کار کنید.',
          },
          {
            gradeNumber: 3,
            title: 'آزمایشگاه منشور و تجزیه نور رنگین‌کمان',
            chapterTitle: 'فصل نور و مشاهده',
            summary:
              'زاویه تابش پرتو نور سفید را تنظیم کنید و ببینید چگونه منشور شیشه‌ای نور سفید را به هفت رنگ رنگین‌کمان می‌شکند.',
            experimentType: 'light_prism',
            objectivesJson: JSON.stringify([
              'درک اینکه نور سفید ترکیبی از هفت رنگ است',
              'شناخت پدیده شکست نور هنگام عبور از منشور',
              'مشاهده ترتیب رنگ‌های رنگین‌کمان',
            ]),
            safetyTip: 'هرگز مستقیماً به خورشید یا نور لیزر نگاه نکنید.',
          },
          {
            gradeNumber: 4,
            title: 'آزمایشگاه مدار الکتریکی و مواد رسانا',
            chapterTitle: 'فصل الکتریسیته',
            summary:
              'کلید مدار را ببندید، ولتاژ باتری را تغییر دهید و اجسام مختلف مثل مس، آهن، چوب و پلاستیک را در مسیر جریان آزمایش کنید.',
            experimentType: 'simple_circuit',
            objectivesJson: JSON.stringify([
              'تشخیص اجزای مدار ساده (باتری، سیم، کلید، لامپ)',
              'تمایز میان مواد رسانای برق و عایق',
              'مشاهده اثر افزایش ولتاژ بر درخشش لامپ',
            ]),
            safetyTip: 'در مدرسه فقط از باتری‌های قلمی ایمن استفاده کنید و به پریز برق دست نزنید.',
          },
          {
            gradeNumber: 5,
            title: 'آزمایشگاه آهنربا و قطب‌های مغناطیسی',
            chapterTitle: 'فصل حرکت و نیرو (مغناطیس)',
            summary:
              'قطب‌های همنام و ناهمنام دو آهنربا را جابه‌جا کنید و خطوط میدان مغناطیسی و نیروی ربایش و رانش را ببینید.',
            experimentType: 'magnet_forces',
            objectivesJson: JSON.stringify([
              'یادگیری قانون جذب قطب‌های ناهمنام و دفع قطب‌های همنام',
              'مشاهده شدت میدان مغناطیسی با تغییر فاصله',
              'آشنایی با کاربرد آهنربا در قطب‌نما',
            ]),
            safetyTip: 'آهنرباهای قوی را نزدیک کارت‌های بانکی و نمایشگرها قرار ندهید.',
          },
          {
            gradeNumber: 6,
            title: 'آزمایشگاه منظومه شمسی و حرکت زمین',
            chapterTitle: 'فصل زمین در فضا',
            summary:
              'سرعت حرکت سیاره‌ها را کنترل کنید، مدار گردش به دور خورشید را ببینید و با ویژگی‌های هر سیاره آشنا شوید.',
            experimentType: 'solar_system',
            objectivesJson: JSON.stringify([
              'شناخت ترتیب سیاره‌های منظومه شمسی',
              'درک تفاوت سیاره‌های سنگی و گازی',
              'آشنایی با چرخش وضعی و انتقالی زمین',
            ]),
            safetyTip: 'برای رصد آسمان شب از دوربین دوچشمی یا تلسکوپ در محیط امن استفاده کنید.',
          },
        ]);
      }

      // 8. Sample Question Bank (Grades 1..6 Science)
      const [{ value: qCount }] = await db.select({ value: count() }).from(questionBank);
      if (Number(qCount) === 0) {
        await db.insert(questionBank).values([
          // Grade 1
          {
            gradeNumber: 1,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'دنیای گیاهان',
            questionType: 'mcq',
            difficulty: 'easy',
            questionText: 'گیاه برای ساختن غذا و سبز ماندن، علاوه بر آب و خاک به چه چیزی نیاز دارد؟',
            optionsJson: JSON.stringify(['نور خورشید', 'صدای بلند', 'ظرف پلاستیکی', 'یخ']),
            correctAnswer: 'نور خورشید',
            explanation: 'گیاهان با کمک نور خورشید، آب و هوا غذاسازی می‌کنند و رشد می‌کنند.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 1,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'سلامت و حواس پنج‌گانه',
            questionType: 'mcq',
            difficulty: 'easy',
            questionText: 'کدام عضو بدن به ما کمک می‌کند بوی گل‌ها را حس کنیم؟',
            optionsJson: JSON.stringify(['بینی', 'گوش', 'چشم', 'پوست']),
            correctAnswer: 'بینی',
            explanation: 'حس بویایی از طریق بینی انجام می‌شود.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 1,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'دنیای جانوران',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'کدام یک از جانوران زیر با بال‌هایش پرواز می‌کند و پر دارد؟',
            optionsJson: JSON.stringify(['گنجشک', 'ماهی قرمز', 'لاک‌پشت', 'مورچه']),
            correctAnswer: 'گنجشک',
            explanation: 'پرندگان بدن پوشیده از پر دارند و بسیاری از آن‌ها با بال پرواز می‌کنند.',
            aiProviderTag: 'curriculum',
          },
          // Grade 2
          {
            gradeNumber: 2,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'آب و تغییر حالت‌ها',
            questionType: 'mcq',
            difficulty: 'easy',
            questionText: 'وقتی آب مایع در فریزر سرد شود، به چه حالتی تبدیل می‌شود؟',
            optionsJson: JSON.stringify(['جامد (یخ)', 'بخار', 'دود', 'خاک']),
            correctAnswer: 'جامد (یخ)',
            explanation: 'سرد شدن آب باعث انجماد و تبدیل آن به یخ (حالت جامد) می‌شود.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 2,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'چرخه آب',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'تبدیل بخار آبِ سردشده در آسمان به قطرات ریز ابر چه نام دارد؟',
            optionsJson: JSON.stringify(['میعان', 'ذوب', 'انجماد', 'سایش']),
            correctAnswer: 'میعان',
            explanation: 'وقتی بخار آب در ارتفاعات سرد می‌شود، به مایع تبدیل شده و ابر می‌سازد که به آن میعان می‌گویند.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 2,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'صدای اطراف ما',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'صدا چگونه ایجاد می‌شود؟',
            optionsJson: JSON.stringify(['با لرزش اجسام', 'با خاموش کردن چراغ', 'با ثابت ماندن اجسام', 'با سرد شدن هوا']),
            correctAnswer: 'با لرزش اجسام',
            explanation: 'هر صدا از لرزش (ارتعاش) یک جسم به وجود می‌آید.',
            aiProviderTag: 'curriculum',
          },
          // Grade 3
          {
            gradeNumber: 3,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'نور و سایه',
            questionType: 'mcq',
            difficulty: 'easy',
            questionText: 'از عبور نور سفید خورشید از منشور چه چیزی دیده می‌شود؟',
            optionsJson: JSON.stringify(['هفت رنگ رنگین‌کمان', 'فقط رنگ سیاه', 'دو رنگ آبی و قرمز', 'سایه تاریک']),
            correctAnswer: 'هفت رنگ رنگین‌کمان',
            explanation: 'منشور نور سفید را تجزیه کرده و هفت رنگ طیف نور را آشکار می‌کند.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 3,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'مواد اطراف ما',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'کدام جسم اجازه عبور کامل نور را می‌دهد و پشت آن واضح دیده می‌شود؟',
            optionsJson: JSON.stringify(['شیشه شفاف', 'ورق مقوا', 'تخته چوب', 'ورقه آهن']),
            correctAnswer: 'شیشه شفاف',
            explanation: 'اجسام شفاف نور را از خود عبور می‌دهند، اما اجسام کدر مانع عبور نور می‌شوند.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 3,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'نیروها',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'کدام نیرو سبب می‌شود توپ رهاشده به سمت زمین بیفتد؟',
            optionsJson: JSON.stringify(['نیروی گرانش زمین', 'نیروی مغناطیسی', 'نیروی باد', 'نیروی اصطکاک']),
            correctAnswer: 'نیروی گرانش زمین',
            explanation: 'زمین همه اجسام را با نیروی گرانش (جاذبه) به سمت خود می‌کشد.',
            aiProviderTag: 'curriculum',
          },
          // Grade 4
          {
            gradeNumber: 4,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'الکتریسیته',
            questionType: 'mcq',
            difficulty: 'easy',
            questionText: 'کدام ماده رسانای بسیار خوب جریان الکتریکی است و در سیم‌کشی استفاده می‌شود؟',
            optionsJson: JSON.stringify(['مس', 'پلاستیک', 'چوب خشک', 'شیشه']),
            correctAnswer: 'مس',
            explanation: 'فلز مس رسانای الکتریسیته است؛ به همین دلیل مغزی سیم‌ها مسی و روکش آن‌ها عایق پلاستیکی است.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 4,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'آهنربا در زندگی',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'برای روشن شدن لامپ در یک مدار ساده، وضعیت کلید مدار باید چگونه باشد؟',
            optionsJson: JSON.stringify(['بسته باشد تا مدار کامل شود', 'باز باشد', 'باتری نداشته باشد', 'سیم جدا باشد']),
            correctAnswer: 'بسته باشد تا مدار کامل شود',
            explanation: 'جریان برق تنها در یک مدار بسته حرکت می‌کند.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 4,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'سنگ‌ها',
            questionType: 'mcq',
            difficulty: 'challenge',
            questionText: 'کدام گروه از سنگ‌ها از سرد شدن مواد مذاب آتشفشانی تشکیل می‌شوند؟',
            optionsJson: JSON.stringify(['سنگ‌های آذرین', 'سنگ‌های رسوبی', 'سنگ‌های گچی', 'ماسه بادی']),
            correctAnswer: 'سنگ‌های آذرین',
            explanation: 'سنگ‌های آذرین از سرد و سخت شدن ماگما یا گدازه‌های آتشفشانی پدید می‌آیند.',
            aiProviderTag: 'curriculum',
          },
          // Grade 5
          {
            gradeNumber: 5,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'مغناطیس و نیرو',
            questionType: 'mcq',
            difficulty: 'easy',
            questionText: 'اگر قطب شمال (N) یک آهنربا را به قطب شمال (N) آهنربای دیگر نزدیک کنیم چه می‌شود؟',
            optionsJson: JSON.stringify(['یکدیگر را دفع می‌کنند', 'به هم می‌چسبند', 'ذوب می‌شوند', 'نور تولید می‌کنند']),
            correctAnswer: 'یکدیگر را دفع می‌کنند',
            explanation: 'قطب‌های همنام آهنربا یکدیگر را دفع و قطب‌های ناهمنام یکدیگر را جذب می‌کنند.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 5,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'تغییرات ماده',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'کدام تغییر زیر یک تغییر شیمیایی است که ماده جدید می‌سازد؟',
            optionsJson: JSON.stringify(['پختن نان در تنور', 'خرد کردن کاغذ', 'ذوب شدن یخ', 'حل شدن شکر در آب']),
            correctAnswer: 'پختن نان در تنور',
            explanation: 'در تغییر شیمیایی (مثل پختن نان یا زنگ‌زدن آهن) ماده‌ای جدید با خواص تازه پدید می‌آید.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 5,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'بدن انسان',
            questionType: 'mcq',
            difficulty: 'challenge',
            questionText: 'کار اصلی گلبول‌های قرمز خون در بدن انسان چیست؟',
            optionsJson: JSON.stringify(['حمل اکسیژن به سلول‌ها', 'هضم غذا در معده', 'تولید استخوان', 'دفع عرق']),
            correctAnswer: 'حمل اکسیژن به سلول‌ها',
            explanation: 'گلبول‌های قرمز اکسیژن را از شش‌ها به همه بافت‌های بدن می‌رسانند.',
            aiProviderTag: 'curriculum',
          },
          // Grade 6
          {
            gradeNumber: 6,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'زمین در فضا',
            questionType: 'mcq',
            difficulty: 'easy',
            questionText: 'علت پیدایش شب و روز روی کره زمین چیست؟',
            optionsJson: JSON.stringify(['چرخش زمین به دور محور خودش', 'چرخش ماه به دور خورشید', 'وزش بادهای فصلی', 'کشند دریاها']),
            correctAnswer: 'چرخش زمین به دور محور خودش',
            explanation: 'زمین هر ۲۴ ساعت یک بار به دور محور خود می‌چرخد و سبب ایجاد شب و روز می‌شود.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 6,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'انرژی و تبدیل‌های آن',
            questionType: 'mcq',
            difficulty: 'medium',
            questionText: 'در پنل خورشیدی، انرژی نورانی خورشید مستقیماً به چه نوع انرژی تبدیل می‌شود؟',
            optionsJson: JSON.stringify(['انرژی الکتریکی', 'انرژی شیمیایی', 'انرژی هسته‌ای', 'انرژی صوتی']),
            correctAnswer: 'انرژی الکتریکی',
            explanation: 'سلول‌های خورشیدی نور خورشید را به انرژی الکتریکی پاک تبدیل می‌کنند.',
            aiProviderTag: 'curriculum',
          },
          {
            gradeNumber: 6,
            subjectTitle: 'علوم تجربی',
            chapterTitle: 'جنگل برای فردا',
            questionType: 'mcq',
            difficulty: 'challenge',
            questionText: 'کدام اقدام بیشترین نقش را در حفظ چرخه بازیافت کاغذ و درختان دارد؟',
            optionsJson: JSON.stringify(['تفکیک کاغذهای باطله و بازیافت آن‌ها', 'سوزاندن کاغذها', 'دور ریختن دفترهای نیمه‌کاره', 'استفاده از کیسه‌های پلاستیکی']),
            correctAnswer: 'تفکیک کاغذهای باطله و بازیافت آن‌ها',
            explanation: 'بازیافت هر تن کاغذ از قطع شدن درختان متعدد و مصرف آب زیاد جلوگیری می‌کند.',
            aiProviderTag: 'curriculum',
          },
        ]);
      }

      // 9. Digital Library Books (Grades 1..6)
      const [{ value: booksCount }] = await db.select({ value: count() }).from(digitalBooks);
      if (Number(booksCount) === 0) {
        await db.insert(digitalBooks).values([
          {
            gradeNumber: 1,
            category: 'کتاب درسی علوم',
            title: 'علوم اول دبستان — درسنامه تعاملی',
            author: 'دفتر تالیف کتب درسی',
            description: 'آشنایی با حواس پنج‌گانه، دنیای گیاهان، جانوران و مراقبت از بدن.',
            pagesCount: 16,
            coverColor: 'teal',
            chaptersJson: JSON.stringify([
              {
                title: 'فصل ۱: زنگ علوم و مشاهده',
                content: 'ما با چشم، گوش، بینی، زبان و پوست دنیای زیبای اطراف خود را می‌شناسیم. مشاهده دقیق اولین قدم یک دانشمند کوچک است.',
              },
              {
                title: 'فصل ۲: دنیای گیاهان و دانه‌ها',
                content: 'گیاهان موجودات زنده‌ای هستند که به آب، نور خورشید، هوا و خاک نیاز دارند. دانه لوبیا ابتدا ریشه و سپس ساقه می‌زند.',
              },
            ]),
          },
          {
            gradeNumber: 1,
            category: 'داستان علمی',
            title: 'ماجرای دانه کوچولوی کنجکاو',
            author: 'گروه تالیف شیده',
            description: 'داستان مصور درباره سفر یک دانه لوبیا از گلدان پنجره تا تبدیل شدن به گیاه سبز.',
            pagesCount: 10,
            coverColor: 'amber',
            chaptersJson: JSON.stringify([
              {
                title: 'بخش ۱: بیدار شدن در خاک گرم',
                content: 'دانه لوبیا وقتی چند قطره آب خنک نوشید، پوسته قهوه‌ای‌اش نرم شد و جوانه سفیدش سر از خاک بیرون آورد.',
              },
              {
                title: 'بخش ۲: سلام به آفتاب',
                content: 'برگ‌های سبز دانه به سمت نور خورشید چرخیدند و شروع به ساختن غذا برای رشد ساقه کردند.',
              },
            ]),
          },
          {
            gradeNumber: 2,
            category: 'کتاب درسی علوم',
            title: 'علوم دوم دبستان — زنگ طبیعت و آب',
            author: 'دفتر تالیف کتب درسی',
            description: 'شناخت تغییر حالت‌های ماده، چرخه آب، صدا و زیستگاه جانوران.',
            pagesCount: 18,
            coverColor: 'teal',
            chaptersJson: JSON.stringify([
              {
                title: 'فصل ۱: آب و هوا',
                content: 'گرمای خورشید آب دریاها را تبخیر می‌کند. بخار آب در آسمان سرد شده و با میعان ابر و باران می‌سازد.',
              },
              {
                title: 'فصل ۲: صدا و ارتعاش',
                content: 'وقتی تارهای گیتار یا طبل می‌لرزند، هوا را به لرزه درمی‌آورند و صدا به گوش ما می‌رسد.',
              },
            ]),
          },
          {
            gradeNumber: 2,
            category: 'داستان علمی',
            title: 'سفر ابر نقره‌ای',
            author: 'گروه تالیف شیده',
            description: 'قصه قطره آبی که از دریا به آسمان پرواز کرد و به باغچه مدرسه برگشت.',
            pagesCount: 12,
            coverColor: 'violet',
            chaptersJson: JSON.stringify([
              {
                title: 'بخش ۱: پرواز به سوی آسمان',
                content: 'قطره کوچک زیر تابش خورشید سبک شد و همراه دوستانش به شکل بخار نامرئی بالا رفت.',
              },
              {
                title: 'بخش ۲: بازگشت به شکل باران',
                content: 'در آسمان سرد، قطره‌ها دست به دست هم دادند و به شکل باران مهربان روی برگ گل‌ها باریدند.',
              },
            ]),
          },
          {
            gradeNumber: 3,
            category: 'کتاب درسی علوم',
            title: 'علوم سوم دبستان — نور، مواد و نیرو',
            author: 'دفتر تالیف کتب درسی',
            description: 'کاوش در خواص مواد، شکست نور با منشور، نیروها و خوراکی‌ها.',
            pagesCount: 20,
            coverColor: 'teal',
            chaptersJson: JSON.stringify([
              {
                title: 'فصل ۱: نور و مشاهده اجسام',
                content: 'نور سفید خورشید از ترکیب هفت رنگ ساخته شده است. منشور این رنگ‌ها را از هم جدا می‌کند.',
              },
              {
                title: 'فصل ۲: شفاف، نیمه‌شفاف و کدر',
                content: 'شیشه شفاف نور را عبور می‌دهد، اما اجسام کدر پشت خود سایه می‌سازند.',
              },
            ]),
          },
          {
            gradeNumber: 3,
            category: 'آزمایش‌نامه',
            title: 'کارگاه رنگین‌کمان در کلاس',
            author: 'گروه علمی دبستان',
            description: 'راهنمای آزمایش‌های ساده با آینه، آب و منشور برای دانش‌آموزان پایه سوم.',
            pagesCount: 14,
            coverColor: 'amber',
            chaptersJson: JSON.stringify([
              {
                title: 'آزمایش ۱: رنگین‌کمان با کاسه آب',
                content: 'یک آینه کوچک را به‌صورت مایل در کاسه آب قرار دهید و نور خورشید را به دیوار بتابانید تا هفت رنگ ظاهر شود.',
              },
            ]),
          },
          {
            gradeNumber: 4,
            category: 'کتاب درسی علوم',
            title: 'علوم چهارم دبستان — الکتریسیته و سنگ‌ها',
            author: 'دفتر تالیف کتب درسی',
            description: 'ساخت مدار الکتریکی ساده، آشنایی با رساناها، گرما و انواع سنگ‌ها.',
            pagesCount: 22,
            coverColor: 'teal',
            chaptersJson: JSON.stringify([
              {
                title: 'فصل ۱: مدارهای الکتریکی',
                content: 'برای روشن شدن لامپ، باید مسیر بسته‌ای از باتری تا لامپ با سیم رسانا وجود داشته باشد.',
              },
              {
                title: 'فصل ۲: سنگ‌های آذرین و رسوبی',
                content: 'سنگ‌ها تاریخ زمین را در خود نگه داشته‌اند و به سه دسته آذرین، رسوبی و دگرگونی تقسیم می‌شوند.',
              },
            ]),
          },
          {
            gradeNumber: 4,
            category: 'آزمایش‌نامه',
            title: 'طراحی مدار چراغ‌قوه ایمن',
            author: 'باشگاه پژوهشگران پایه چهارم',
            description: 'گام‌به‌گام ساخت مدار ساده و آزمایش رسانایی مس، گرافیت مداد و چوب.',
            pagesCount: 11,
            coverColor: 'violet',
            chaptersJson: JSON.stringify([
              {
                title: 'مرحله ۱: آزمون مغزی مداد',
                content: 'مغزی مداد از گرافیت ساخته شده است و جریان الکتریسیته را عبور می‌دهد، بنابراین لامپ روشن می‌شود.',
              },
            ]),
          },
          {
            gradeNumber: 5,
            category: 'کتاب درسی علوم',
            title: 'علوم پنجم دبستان — مغناطیس و تغییرات ماده',
            author: 'دفتر تالیف کتب درسی',
            description: 'آشنایی با قطب‌های آهنربا، تغییرات فیزیکی و شیمیایی و دستگاه‌های بدن.',
            pagesCount: 24,
            coverColor: 'teal',
            chaptersJson: JSON.stringify([
              {
                title: 'فصل ۱: مغناطیس در اطراف ما',
                content: 'هر آهنربا دو قطب شمال و جنوب دارد. قطب‌های ناهمنام همدیگر را جذب و قطب‌های همنام همدیگر را دفع می‌کنند.',
              },
              {
                title: 'فصل ۲: تغییر شیمیایی و فیزیکی',
                content: 'ذوب بستنی تغییر فیزیکی است، اما پختن کیک و زنگ زدن آهن تغییر شیمیایی محسوب می‌شود.',
              },
            ]),
          },
          {
            gradeNumber: 5,
            category: 'داستان علمی',
            title: 'قطب‌نمای گمشده در کوهستان',
            author: 'گروه علمی شیده',
            description: 'ماجرای گروه کوهنوردی که با قانون مغناطیس و یک سوزن آهنربایی مسیر را پیدا کردند.',
            pagesCount: 15,
            coverColor: 'amber',
            chaptersJson: JSON.stringify([
              {
                title: 'بخش ۱: سوزن روی برگ',
                content: 'وقتی سوزن را با آهنربا مالش دادند و روی آب شناور کردند، نوک آن دقیقاً رو به شمال ایستاد.',
              },
            ]),
          },
          {
            gradeNumber: 6,
            category: 'کتاب درسی علوم',
            title: 'علوم ششم دبستان — زمین در فضا و انرژی پاک',
            author: 'دفتر تالیف کتب درسی',
            description: 'مطالعه منظومه شمسی، تبدیل‌های انرژی، بازیافت کاغذ و کارخانه کاغذسازی.',
            pagesCount: 26,
            coverColor: 'teal',
            chaptersJson: JSON.stringify([
              {
                title: 'فصل ۱: سفر در منظومه شمسی',
                content: 'خورشید در مرکز منظومه شمسی قرار دارد و هشت سیاره در مدارهای بیضی شکل به دور آن می‌گردند.',
              },
              {
                title: 'فصل ۲: انرژی‌های تجدیدپذیر',
                content: 'انرژی خورشیدی و بادی بدون آلودگی هوا برق تولید می‌کنند و پایان‌ناپذیر هستند.',
              },
            ]),
          },
          {
            gradeNumber: 6,
            category: 'کاربرگ',
            title: 'مجموعه تمرین و پژوهش علوم ششم',
            author: 'گروه علمی دبستان',
            description: 'سوالات تحلیلی و پروژه‌های پژوهشی ویژه آمادگی دوره اول متوسطه.',
            pagesCount: 16,
            coverColor: 'violet',
            chaptersJson: JSON.stringify([
              {
                title: 'پروژه ۱: محاسبه صرفه‌جویی کاغذ کلاس',
                content: 'اگر هر دانش‌آموز در هفته ۵ برگ کاغذ باطله را بازیافت کند، در یک سال تحصیلی چند درخت نجات پیدا می‌کنند؟',
              },
            ]),
          },
        ]);
      } else {
        await db
          .update(digitalBooks)
          .set({ author: 'گروه تالیف شیده' })
          .where(eq(digitalBooks.author, 'گروه تالیف شکوفه‌ها'));
        await db
          .update(digitalBooks)
          .set({ author: 'گروه علمی شیده' })
          .where(eq(digitalBooks.author, 'گروه علمی شکوفه‌ها'));
      }

      // 10. Seed baseline teacher records (attendance, observations, quiz attempts) for newly created students
      if (newlyInsertedStudents.length > 0) {
        const allQuestions = await db.select().from(questionBank);
        const leadTeacher = allTeachers[0] || null;
        const todayIso = getTodayIso();
        const todayJalali = formatJalaliFromDate(new Date());

        for (let idx = 0; idx < newlyInsertedStudents.length; idx++) {
          const st = newlyInsertedStudents[idx];
          const status = idx % 7 === 0 ? 'late' : 'present';
          await db.insert(attendanceRecords).values({
            studentId: st.id,
            classId: st.classId,
            recordedByTeacherId: leadTeacher?.id || null,
            dateJalali: todayJalali,
            dateIso: todayIso,
            status,
            note: status === 'late' ? 'ورود با ۱۰ دقیقه تاخیر' : '',
            parentNotified: false,
          });

          const gradeQuestion = allQuestions.find((q) => q.gradeNumber === st.gradeNumber);
          if (gradeQuestion) {
            const isCorrect = idx % 4 !== 0;
            await db.insert(studentQuizAttempts).values({
              studentId: st.id,
              questionId: gradeQuestion.id,
              gradeNumber: st.gradeNumber,
              selectedAnswer: isCorrect ? gradeQuestion.correctAnswer : 'پاسخ تمرینی',
              isCorrect,
              scorePercent: isCorrect ? 100 : 40,
            });
          }

          if (leadTeacher) {
            const indicator =
              idx % 5 === 0 ? 'نیاز به تلاش بیشتر' : idx % 2 === 0 ? 'بسیار خوب' : 'خوب';
            await db.insert(educationalObservations).values({
              studentId: st.id,
              teacherId: leadTeacher.id,
              domain: 'تفکر علمی',
              indicator,
              observationText:
                indicator === 'نیاز به تلاش بیشتر'
                  ? 'در آزمایش‌های عملی علوم مشارکت خوبی دارد، برای تسلط بیشتر روی مفاهیم فصل به تمرین تکمیلی نیاز دارد.'
                  : 'با کنجکاوی و دقت در فعالیت‌های آزمایشگاهی علوم شرکت می‌کند و پرسش‌های خلاقانه می‌پرسد.',
              dateJalali: todayJalali,
              sharedWithParent: true,
            });

            await db.insert(rewardsAndBadges).values({
              studentId: st.id,
              awardedByTeacherId: leadTeacher.id,
              category: 'تفکر علمی',
              badgeTitle: 'پژوهشگر کوچک علوم',
              points: 3,
              note: 'مشارکت فعال در آزمایشگاه علوم',
              approved: true,
            });
          }
        }
      }

      // 11. AI Provider Configs (Free & Paid)
      const defaultProviders = [
        {
          providerKey: 'gemini_free',
          displayName: 'Gemini استاندارد (سرویس رایگان)',
          tier: 'free',
          modelName: 'gemini-4-hydrogen',
          baseUrl: '',
          isActive: true,
          isDefault: true,
          notes: 'متصل به GEMINI_API_KEY در تنظیمات سرور — مناسب طراحی سوالات پایه و بازخورد سریع',
        },
        {
          providerKey: 'openrouter_free',
          displayName: 'OpenRouter مدل‌های رایگان',
          tier: 'free',
          modelName: 'meta-llama/llama-3.3-70b-instruct:free',
          baseUrl: 'https://openrouter.ai/api/v1',
          isActive: true,
          isDefault: false,
          notes: 'متصل به OPENROUTER_API_KEY در تنظیمات سرور — پشتیبانی از مدل‌های متن‌باز رایگان',
        },
        {
          providerKey: 'local_offline',
          displayName: 'موتور هوشمند داخلی مدرسه (آفلاین / رایگان)',
          tier: 'free',
          modelName: 'school-offline-engine',
          baseUrl: '',
          isActive: true,
          isDefault: false,
          notes: 'قابل استفاده بدون کلید خارجی و بدون اینترنت بر پایه بانک سوالات علوم پایه‌های ۱ تا ۶',
        },
        {
          providerKey: 'gemini_paid',
          displayName: 'Gemini پیشرفته Pro (سرویس پولی)',
          tier: 'paid',
          modelName: 'gemini-4-neon',
          baseUrl: '',
          isActive: true,
          isDefault: false,
          notes: 'متصل به GEMINI_PAID_API_KEY یا کلید Billing جمینای — تحلیل عمیق عملکرد و سوالات ترکیبی',
        },
        {
          providerKey: 'openai_paid',
          displayName: 'OpenAI GPT (سرویس پولی)',
          tier: 'paid',
          modelName: 'gpt-4o-mini',
          baseUrl: 'https://api.openai.com/v1',
          isActive: true,
          isDefault: false,
          notes: 'متصل به OPENAI_API_KEY در تنظیمات سرور — تولید آزمون استاندارد و تحلیل توصیفی',
        },
        {
          providerKey: 'custom_paid',
          displayName: 'درگاه اختصاصی سازمانی (سرویس پولی)',
          tier: 'paid',
          modelName: 'custom-model',
          baseUrl: '',
          isActive: true,
          isDefault: false,
          notes: 'متصل به CUSTOM_AI_BASE_URL و CUSTOM_AI_API_KEY در تنظیمات سرور',
        },
      ];

      for (const prov of defaultProviders) {
        const exists = await db
          .select({ id: aiProviderConfigs.id })
          .from(aiProviderConfigs)
          .where(eq(aiProviderConfigs.providerKey, prov.providerKey));
        if (exists.length === 0) {
          await db.insert(aiProviderConfigs).values(prov);
        }
      }

      // 12. Telegram baseline settings
      const [{ value: tgCount }] = await db.select({ value: count() }).from(telegramSettings);
      if (Number(tgCount) === 0) {
        await db.insert(telegramSettings).values({
          botUsername: '',
          isEnabled: true,
          sendDailyAttendance: true,
          sendHomeworkAlerts: true,
          sendPerformanceReports: true,
          allowInboundMessages: true,
          defaultAdminChatId: '',
        });
      }
    } catch (err) {
      baselinePromise = null;
      throw err;
    }
  })();
  return baselinePromise;
}
