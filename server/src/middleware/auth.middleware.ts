import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { AppError } from '../utils/AppError.js';
import type { AuthUser } from '../types/express.js';

interface AccessTokenPayload extends jwt.JwtPayload {
  sub?: string;
  userId?: string;
  email?: string;
  role?: Role;
  departmentId?: string | null;
  semester?: number | null;
  section?: string | null;
  tokenVersion?: number;
}

function verifyAccessTokenInternal(token: string): { user: AuthUser; tokenVersion?: number } {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new AppError(
      'JWT_ACCESS_SECRET is not configured on the server',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }

  let decoded: AccessTokenPayload;
  try {
    decoded = jwt.verify(token, secret) as AccessTokenPayload;
  } catch {
    throw new AppError('Invalid or expired access token', 401, 'UNAUTHORIZED');
  }

  const id = decoded.sub ?? decoded.userId;
  if (!id || !decoded.role) {
    throw new AppError('Malformed access token payload', 401, 'UNAUTHORIZED');
  }

  return {
    user: {
      id,
      email: decoded.email ?? '',
      role: decoded.role,
      departmentId: decoded.departmentId ?? null,
      semester: decoded.semester ?? null,
      section: decoded.section ?? null,
    },
    tokenVersion: typeof decoded.tokenVersion === 'number' ? decoded.tokenVersion : undefined,
  };
}

export function verifyAccessToken(token: string): AuthUser {
  return verifyAccessTokenInternal(token).user;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    next(new AppError('Authentication token missing', 401, 'UNAUTHORIZED'));
    return;
  }

  try {
    const { user, tokenVersion } = verifyAccessTokenInternal(token);

    const { prisma } = await import('../config/db.js');
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        isActive: true,
        tokenVersion: true,
        role: true,
        email: true,
        departmentId: true,
        semester: true,
        section: true,
      },
    });

    if (!dbUser || !dbUser.isActive) {
      next(new AppError('Account is inactive or no longer exists', 401, 'UNAUTHORIZED'));
      return;
    }

    if (tokenVersion !== undefined && dbUser.tokenVersion !== tokenVersion) {
      next(new AppError('Session has been revoked. Please sign in again.', 401, 'SESSION_REVOKED'));
      return;
    }

    req.user = {
      id: user.id,
      email: dbUser.email,
      role: dbUser.role,
      departmentId: dbUser.departmentId,
      semester: dbUser.semester,
      section: dbUser.section,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          `Access denied. Required role: ${allowedRoles.join(' or ')}`,
          403,
          'FORBIDDEN',
        ),
      );
      return;
    }

    next();
  };
}
