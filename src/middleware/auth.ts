import { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { userSessions, users } from '../db/schema.ts';
import { hashSessionToken } from '../lib/authCrypto.ts';

export type SchoolRole =
  | 'admin'
  | 'teacher'
  | 'parent'
  | 'student'
  | 'counselor'
  | 'coordinator'
  | 'financial'
  | 'secretary';

export interface DbUserRecord {
  id: number;
  username: string;
  email: string;
  fullName: string;
  role: string;
  secondaryRoles: string;
  isActive: boolean;
  avatarUrl: string | null;
}

export interface AuthRequest extends Request {
  dbUser?: DbUserRecord;
  effectiveRole?: SchoolRole;
  sessionToken?: string;
}

export const VALID_SCHOOL_ROLES: SchoolRole[] = [
  'admin',
  'teacher',
  'parent',
  'student',
  'counselor',
  'coordinator',
  'financial',
  'secretary',
];

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }

  try {
    const tokenHash = hashSessionToken(token);
    const now = new Date();

    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        secondaryRoles: users.secondaryRoles,
        isActive: users.isActive,
        avatarUrl: users.avatarUrl,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(and(eq(userSessions.tokenHash, tokenHash), gt(userSessions.expiresAt, now)))
      .limit(1);

    if (rows.length === 0) {
      return res.status(401).json({ error: 'نشست کاربری نامعتبر یا منقضی شده است.' });
    }

    const dbUser = rows[0];
    if (!dbUser.isActive) {
      return res.status(403).json({ error: 'حساب کاربری شما غیرفعال شده است.' });
    }

    req.dbUser = dbUser;
    req.effectiveRole = dbUser.role as SchoolRole;
    req.sessionToken = token;
    next();
  } catch (error) {
    console.error('Error verifying user session:', error);
    return res.status(401).json({ error: 'خطا در بررسی نشست کاربری.' });
  }
};

export const requireRoles = (...allowed: SchoolRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = req.effectiveRole;
    if (!role) {
      return res.status(401).json({ error: 'احراز هویت انجام نشده است.' });
    }
    if (allowed.includes(role)) {
      return next();
    }
    try {
      const secondary: string[] = JSON.parse(req.dbUser?.secondaryRoles || '[]');
      if (secondary.some((r) => allowed.includes(r as SchoolRole))) {
        return next();
      }
    } catch {
      // ignore malformed JSON
    }
    return res.status(403).json({ error: 'شما مجوز دسترسی به این بخش را ندارید.' });
  };
};
