import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendanceRecords,
  educationalObservations,
  messagesAndRequests,
  students,
  studentQuizAttempts,
  teachers,
  telegramLinks,
  telegramMessages,
  telegramSettings,
  users,
} from '../db/schema.ts';
import { formatJalaliFromDate } from './jalali.ts';

function getBotToken(): string | undefined {
  const tok = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!tok || tok.startsWith('MY_')) return undefined;
  return tok;
}

export function getTelegramRuntimeReadiness() {
  const tokenConfigured = Boolean(getBotToken());
  const webhookSecretConfigured = Boolean(process.env.TELEGRAM_WEBHOOK_SECRET?.trim());
  return { tokenConfigured, webhookSecretConfigured };
}

export function verifyWebhookSecret(providedHeader: string | undefined): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expected) {
    // Reject external webhook calls when secret is not configured to prevent spoofing
    return false;
  }
  if (!providedHeader) return false;
  const a = Buffer.from(providedHeader, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function sendTelegramMessage(params: {
  chatId: string;
  text: string;
  senderName: string;
  senderRole: string;
  relatedStudentId?: number | null;
  messageType?: string;
}) {
  const cleanChatId = String(params.chatId || '').trim();
  if (!cleanChatId) {
    throw new Error('شناسه چت تلگرام (Chat ID) الزامی است.');
  }

  const [settings] = await db.select().from(telegramSettings).limit(1);
  if (settings && !settings.isEnabled) {
    throw new Error('سرویس ربات تلگرام در تنظیمات مدیر غیرفعال شده است.');
  }

  const token = getBotToken();
  let status = 'queued_no_token';
  let deliveryNote = 'توکن ربات تلگرام (TELEGRAM_BOT_TOKEN) در تنظیمات سرور ثبت نشده؛ پیام در صندوق مدرسه ذخیره شد.';

  if (token) {
    try {
      const apiUrl = `https://api.telegram.org/bot${token}/sendMessage`;
      const resp = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: cleanChatId,
          text: params.text,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        status = 'sent';
        deliveryNote = 'پیام با موفقیت از طریق ربات تلگرام ارسال شد.';
      } else {
        const errBody = await resp.text().catch(() => '');
        status = 'failed';
        deliveryNote = `خطای تلگرام (${resp.status}): ${errBody.slice(0, 120)}`;
      }
    } catch (err) {
      status = 'failed';
      deliveryNote = err instanceof Error ? err.message : 'خطا در اتصال به API تلگرام';
    }
  }

  const [logged] = await db
    .insert(telegramMessages)
    .values({
      direction: 'outbound',
      chatId: cleanChatId,
      senderName: params.senderName,
      senderRole: params.senderRole,
      relatedStudentId: params.relatedStudentId || null,
      messageType: params.messageType || 'performance_report',
      messageText: params.text,
      parsedDataJson: JSON.stringify({ deliveryNote }),
      status,
    })
    .returning();

  return { record: logged, status, deliveryNote };
}

async function resolveFallbackInboxUserId(preferredUserId?: number | null): Promise<number | null> {
  if (preferredUserId) return preferredUserId;
  const admins = await db.select().from(users).where(eq(users.role, 'admin')).limit(1);
  if (admins.length > 0) return admins[0].id;
  const anyUsers = await db.select().from(users).limit(1);
  return anyUsers[0]?.id || null;
}

export async function processInboundTelegramPayload(params: {
  chatId: string;
  senderName: string;
  text: string;
  actorUserId?: number | null;
}) {
  const cleanChatId = String(params.chatId || '').trim();
  const cleanText = String(params.text || '').trim();
  const cleanSender = String(params.senderName || 'کاربر تلگرام').trim();

  if (!cleanChatId || !cleanText) {
    throw new Error('شناسه چت و متن پیام ورودی تلگرام الزامی است.');
  }

  const [settings] = await db.select().from(telegramSettings).limit(1);
  if (settings && !settings.allowInboundMessages) {
    throw new Error('دریافت پیام و داده از تلگرام در تنظیمات مدرسه غیرفعال است.');
  }

  const links = await db
    .select()
    .from(telegramLinks)
    .where(eq(telegramLinks.chatId, cleanChatId));
  const matchedLink = links.find((l) => l.isActive) || links[0] || null;
  const senderRole = matchedLink?.role || 'external';
  const senderUserId = await resolveFallbackInboxUserId(
    params.actorUserId || matchedLink?.userId || null
  );

  // Command 1: /absent <studentCode> <reason> or /غیبت <studentCode> <reason>
  const absentMatch = cleanText.match(/^\/(?:absent|غیبت)\s+(\S+)\s+(.+)$/i);
  if (absentMatch) {
    const [, studentCode, reason] = absentMatch;
    const [st] = await db
      .select()
      .from(students)
      .where(eq(students.studentCode, studentCode.trim()));

    if (senderUserId) {
      await db.insert(messagesAndRequests).values({
        senderUserId,
        recipientRole: 'teacher',
        studentId: st?.id || matchedLink?.studentId || null,
        requestType: 'absence',
        subject: `[تلگرام] اعلام غیبت ${st ? `${st.firstName} ${st.lastName}` : studentCode}`,
        body: `${reason.trim()} (ارسال توسط ${cleanSender} از چت ${cleanChatId})`,
        preferredDateJalali: formatJalaliFromDate(new Date()),
        status: 'open',
      });
    }

    const [logged] = await db
      .insert(telegramMessages)
      .values({
        direction: 'inbound',
        chatId: cleanChatId,
        senderName: cleanSender,
        senderRole,
        relatedStudentId: st?.id || null,
        messageType: 'absence_report',
        messageText: cleanText,
        parsedDataJson: JSON.stringify({
          command: 'absent',
          studentCode: studentCode.trim(),
          studentFound: Boolean(st),
          reason: reason.trim(),
        }),
        status: 'processed',
      })
      .returning();

    return {
      action: 'absence_recorded',
      summary: st
        ? `اطلاعیه غیبت برای ${st.firstName} ${st.lastName} از طریق تلگرام ثبت و به آموزگار ارجاع شد.`
        : `پیام غیبت برای کد ${studentCode} ثبت شد.`,
      record: logged,
    };
  }

  // Command 2: /note <studentCode> <observation> or /مشاهده <studentCode> <observation>
  const noteMatch = cleanText.match(/^\/(?:note|مشاهده)\s+(\S+)\s+(.+)$/i);
  if (noteMatch) {
    const [, studentCode, noteBody] = noteMatch;
    const [st] = await db
      .select()
      .from(students)
      .where(eq(students.studentCode, studentCode.trim()));

    if (st && (senderRole === 'teacher' || senderRole === 'admin' || params.actorUserId)) {
      const uid = matchedLink?.userId || params.actorUserId;
      let targetTeacher = uid
        ? (await db.select().from(teachers).where(eq(teachers.userId, uid)).limit(1))[0]
        : undefined;
      if (!targetTeacher) {
        const fallbackTeachers = await db.select().from(teachers).limit(1);
        targetTeacher = fallbackTeachers[0];
      }

      if (targetTeacher) {
        await db.insert(educationalObservations).values({
          studentId: st.id,
          teacherId: targetTeacher.id,
          domain: 'گزارش تلگرامی',
          indicator: 'خوب',
          observationText: noteBody.trim(),
          dateJalali: formatJalaliFromDate(new Date()),
          sharedWithParent: true,
        });
      }
    }

    const [logged] = await db
      .insert(telegramMessages)
      .values({
        direction: 'inbound',
        chatId: cleanChatId,
        senderName: cleanSender,
        senderRole,
        relatedStudentId: st?.id || null,
        messageType: 'teacher_note',
        messageText: cleanText,
        parsedDataJson: JSON.stringify({
          command: 'note',
          studentCode: studentCode.trim(),
          studentFound: Boolean(st),
          note: noteBody.trim(),
        }),
        status: 'processed',
      })
      .returning();

    return {
      action: 'note_imported',
      summary: st
        ? `داده و یادداشت آموزشی برای ${st.firstName} ${st.lastName} وارد سامانه شد.`
        : `داده ورودی برای کد ${studentCode} در تاریخچه تلگرام ثبت شد.`,
      record: logged,
    };
  }

  // Command 3: /report <studentCode> or /گزارش <studentCode>
  const reportMatch = cleanText.match(/^\/(?:report|گزارش)\s+(\S+)$/i);
  if (reportMatch) {
    const [, studentCode] = reportMatch;
    const [st] = await db
      .select()
      .from(students)
      .where(eq(students.studentCode, studentCode.trim()));

    const isAuthorizedChat =
      Boolean(params.actorUserId) ||
      (matchedLink &&
        (matchedLink.role === 'admin' ||
          matchedLink.role === 'teacher' ||
          (st && matchedLink.studentId === st.id)));

    let reportReply = `دانش‌آموزی با کد ${studentCode.trim()} یافت نشد.`;
    if (st && !isAuthorizedChat) {
      reportReply =
        'برای دریافت گزارش عملکرد دانش‌آموز، ابتدا شناسه تلگرام خود را در پنل مدرسه به پرونده دانش‌آموز متصل کنید.';
    } else if (st && isAuthorizedChat) {
      const [att, quizzes, obs] = await Promise.all([
        db.select().from(attendanceRecords).where(eq(attendanceRecords.studentId, st.id)),
        db.select().from(studentQuizAttempts).where(eq(studentQuizAttempts.studentId, st.id)),
        db
          .select()
          .from(educationalObservations)
          .where(eq(educationalObservations.studentId, st.id))
          .orderBy(desc(educationalObservations.createdAt))
          .limit(1),
      ]);
      const presentCount = att.filter((a) => a.status === 'present').length;
      const quizAvg =
        quizzes.length > 0
          ? Math.round(quizzes.reduce((sum, q) => sum + q.scorePercent, 0) / quizzes.length)
          : 0;
      reportReply = [
        `گزارش خلاصه عملکرد: ${st.firstName} ${st.lastName} (${st.studentCode})`,
        `حضور ثبت‌شده: ${presentCount} از ${att.length}`,
        `میانگین آزمونک‌های علوم: ${quizAvg}٪`,
        `ستاره‌های تشویقی: ${st.starsCount}`,
        `آخرین شاخص توصیفی: ${obs[0]?.indicator || 'ثبت نشده'}`,
      ].join('\n');
    }

    const [logged] = await db
      .insert(telegramMessages)
      .values({
        direction: 'inbound',
        chatId: cleanChatId,
        senderName: cleanSender,
        senderRole,
        relatedStudentId: st?.id || null,
        messageType: 'report_request',
        messageText: cleanText,
        parsedDataJson: JSON.stringify({ command: 'report', studentCode: studentCode.trim() }),
        status: 'processed',
      })
      .returning();

    if (st && isAuthorizedChat) {
      await sendTelegramMessage({
        chatId: cleanChatId,
        text: reportReply,
        senderName: 'ربات مدرسه شیده',
        senderRole: 'system',
        relatedStudentId: st.id,
        messageType: 'auto_report_reply',
      });
    }

    return {
      action: 'report_dispatched',
      summary: reportReply,
      record: logged,
    };
  }

  // General inbound message -> import into messagesAndRequests + telegramMessages
  if (senderUserId) {
    await db.insert(messagesAndRequests).values({
      senderUserId,
      recipientRole: 'admin',
      studentId: matchedLink?.studentId || null,
      requestType: 'telegram_inbound',
      subject: `[ورودی تلگرام] پیام از ${cleanSender}`,
      body: `${cleanText} (شناسه چت: ${cleanChatId})`,
      preferredDateJalali: '',
      status: 'open',
    });
  }

  const [logged] = await db
    .insert(telegramMessages)
    .values({
      direction: 'inbound',
      chatId: cleanChatId,
      senderName: cleanSender,
      senderRole,
      relatedStudentId: matchedLink?.studentId || null,
      messageType: 'general',
      messageText: cleanText,
      parsedDataJson: JSON.stringify({ command: 'message', importedToInbox: Boolean(senderUserId) }),
      status: 'processed',
    })
    .returning();

  return {
    action: 'message_imported',
    summary: 'پیام تلگرامی وارد صندوق پیام‌های مدیریت و تاریخچه داده‌های ربات شد.',
    record: logged,
  };
}
