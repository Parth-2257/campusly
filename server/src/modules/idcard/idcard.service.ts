import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { DigitalIdStatus, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { generateSimplePdf } from '../../utils/pdf.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  ListCardsQuery,
  RegenerateCardInput,
  RevokeCardInput,
  UpdateValidityInput,
} from './idcard.validation.js';

export interface IdTokenPayload {
  cid: string; // card id
  uid: string; // user id
  n: string; // nonce
  exp: number; // unix seconds
}

function getSigningSecret(secretOverride?: string): string {
  const configured =
    secretOverride?.trim() ||
    process.env.ID_CARD_TOKEN_SECRET?.trim() ||
    process.env.JWT_ACCESS_SECRET?.trim();
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new AppError(
      'ID_CARD_TOKEN_SECRET or JWT_ACCESS_SECRET must be configured in production',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }
  return 'campusly_digital_id_dev_secret_change_in_prod';
}

/**
 * Signs a compact HMAC-SHA256 token containing ONLY cardId, userId, nonce, and expiry.
 * Never embeds raw personal data (name, email, phone, blood group, etc.).
 */
export function signIdCardToken(payload: IdTokenPayload, secretOverride?: string): string {
  const secret = getSigningSecret(secretOverride);
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySignedIdCardToken(
  token: string,
  secretOverride?: string,
  nowMs: number = Date.now(),
):
  | { ok: true; payload: IdTokenPayload }
  | { ok: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' | 'EXPIRED' } {
  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: 'MALFORMED' };
  }
  const [encodedPayload, providedSig] = parts;
  const secret = getSigningSecret(secretOverride);
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const bufProvided = Buffer.from(providedSig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (
    bufProvided.length !== bufExpected.length ||
    !crypto.timingSafeEqual(bufProvided, bufExpected)
  ) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }

  let payload: IdTokenPayload;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as IdTokenPayload;
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }

  if (!payload.cid || !payload.uid || !payload.n || typeof payload.exp !== 'number') {
    return { ok: false, reason: 'MALFORMED' };
  }

  if (payload.exp * 1000 < nowMs) {
    return { ok: false, reason: 'EXPIRED' };
  }

  return { ok: true, payload };
}

export function generateCardNumber(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CMP-ID-${year}-${suffix}`;
}

function getDefaultValidityRange(): { validFrom: Date; validUntil: Date } {
  const validFrom = new Date();
  const validUntil = new Date(validFrom.getTime());
  validUntil.setFullYear(validUntil.getFullYear() + 1);
  return { validFrom, validUntil };
}

async function buildCardResponse(card: {
  id: string;
  userId: string;
  cardNumber: string;
  tokenNonce: string;
  status: DigitalIdStatus;
  issuedAt: Date;
  validFrom: Date;
  validUntil: Date;
  revokedAt: Date | null;
  revocationReason: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    avatarUrl: string | null;
    enrollmentNumber: string | null;
    rollNumber: string | null;
    employeeId: string | null;
    year: number | null;
    semester: number | null;
    bloodGroup: string | null;
    designation: string | null;
    department: { id: string; code: string; name: string } | null;
  };
}) {
  const qrToken = signIdCardToken({
    cid: card.id,
    uid: card.userId,
    n: card.tokenNonce,
    exp: Math.floor(card.validUntil.getTime() / 1000),
  });

  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
  const verifyUrl = `${clientUrl}/id-verify?token=${encodeURIComponent(qrToken)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
  });

  const now = new Date();
  const isExpired = card.validUntil < now;
  const effectiveStatus: DigitalIdStatus =
    card.status === DigitalIdStatus.REVOKED
      ? DigitalIdStatus.REVOKED
      : isExpired
        ? DigitalIdStatus.EXPIRED
        : DigitalIdStatus.ACTIVE;

  return {
    id: card.id,
    cardNumber: card.cardNumber,
    status: effectiveStatus,
    issuedAt: card.issuedAt,
    validFrom: card.validFrom,
    validUntil: card.validUntil,
    revokedAt: card.revokedAt,
    revocationReason: card.revocationReason,
    qrToken,
    verifyUrl,
    qrDataUrl,
    holder: {
      id: card.user.id,
      name: card.user.name,
      role: card.user.role,
      avatarUrl: card.user.avatarUrl,
      department: card.user.department,
      identifierLabel: card.user.role === Role.STUDENT ? 'Enrollment / Roll No' : 'Employee ID',
      identifierValue:
        card.user.role === Role.STUDENT
          ? card.user.enrollmentNumber || card.user.rollNumber || card.user.id.slice(0, 10)
          : card.user.employeeId || card.user.id.slice(0, 10),
      year: card.user.year,
      semester: card.user.semester,
      bloodGroup: card.user.bloodGroup,
      designation: card.user.designation,
    },
  };
}

const cardUserInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      avatarUrl: true,
      enrollmentNumber: true,
      rollNumber: true,
      employeeId: true,
      year: true,
      semester: true,
      bloodGroup: true,
      designation: true,
      department: { select: { id: true, code: true, name: true } },
    },
  },
} as const;

export async function getMyDigitalIdCard(authUser: AuthUser) {
  let card = await prisma.digitalIdCard.findFirst({
    where: { userId: authUser.id, status: DigitalIdStatus.ACTIVE },
    orderBy: { createdAt: 'desc' },
    include: cardUserInclude,
  });

  if (!card) {
    // Check if the user has a revoked card — if so, return the latest revoked card instead of silently re-issuing!
    const latestAny = await prisma.digitalIdCard.findFirst({
      where: { userId: authUser.id },
      orderBy: { createdAt: 'desc' },
      include: cardUserInclude,
    });

    if (latestAny && latestAny.status === DigitalIdStatus.REVOKED) {
      return buildCardResponse(latestAny);
    }

    // Auto-issue initial digital ID card for active user
    const { validFrom, validUntil } = getDefaultValidityRange();
    card = await prisma.digitalIdCard.create({
      data: {
        userId: authUser.id,
        cardNumber: generateCardNumber(),
        tokenNonce: crypto.randomBytes(12).toString('hex'),
        status: DigitalIdStatus.ACTIVE,
        validFrom,
        validUntil,
      },
      include: cardUserInclude,
    });
  }

  return buildCardResponse(card);
}

export async function generateMyIdCardPdf(authUser: AuthUser) {
  const card = await getMyDigitalIdCard(authUser);

  const buffer = generateSimplePdf({
    title: 'CAMPUSLY DIGITAL IDENTITY CARD',
    subtitle: `Card Number: ${card.cardNumber}`,
    badge: card.status,
    metadata: [
      { label: 'Full Name', value: card.holder.name },
      { label: 'Role', value: card.holder.role.replace(/_/g, ' ') },
      {
        label: 'Department',
        value: card.holder.department
          ? `${card.holder.department.code} - ${card.holder.department.name}`
          : 'Campus Operations',
      },
      { label: card.holder.identifierLabel, value: card.holder.identifierValue },
      ...(card.holder.year ? [{ label: 'Year', value: `Year ${card.holder.year}` }] : []),
      ...(card.holder.bloodGroup ? [{ label: 'Blood Group', value: card.holder.bloodGroup }] : []),
      { label: 'Valid From', value: card.validFrom.toISOString().slice(0, 10) },
      { label: 'Valid Until', value: card.validUntil.toISOString().slice(0, 10) },
    ],
    summaryLines: [
      { label: 'Card Status', value: card.status, highlight: true },
      { label: 'Verification', value: 'Signed QR / Campusly Verify' },
    ],
    footerNote: `Verify authenticity at ${card.verifyUrl.slice(0, 85)}...`,
  });

  return {
    buffer,
    filename: `campusly-id-${card.cardNumber}.pdf`,
  };
}

export async function verifyPublicIdToken(rawToken: string) {
  // Support passing either a raw token or a full verification URL
  let token = rawToken.trim();
  if (token.includes('token=')) {
    try {
      const parsed = new URL(token);
      const q = parsed.searchParams.get('token');
      if (q) token = q;
    } catch {
      const match = token.match(/[?&]token=([^&]+)/);
      if (match?.[1]) token = decodeURIComponent(match[1]);
    }
  }

  const verified = verifySignedIdCardToken(token);
  if (!verified.ok) {
    return {
      valid: false,
      status: verified.reason === 'EXPIRED' ? 'EXPIRED' : 'INVALID',
      reason:
        verified.reason === 'EXPIRED'
          ? 'This digital ID card has expired.'
          : 'Invalid or tampered ID verification token.',
      holder: null,
    };
  }

  const card = await prisma.digitalIdCard.findUnique({
    where: { id: verified.payload.cid },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          avatarUrl: true,
          isActive: true,
          department: { select: { code: true, name: true } },
        },
      },
    },
  });

  if (!card || card.userId !== verified.payload.uid || card.tokenNonce !== verified.payload.n) {
    return {
      valid: false,
      status: 'INVALID',
      reason: 'This ID card token is no longer active or has been superseded.',
      holder: null,
    };
  }

  if (card.status === DigitalIdStatus.REVOKED) {
    return {
      valid: false,
      status: 'REVOKED',
      reason: card.revocationReason || 'This digital ID card has been revoked by administration.',
      holder: null,
    };
  }

  const now = new Date();
  if (card.validUntil < now || card.validFrom > now) {
    return {
      valid: false,
      status: 'EXPIRED',
      reason: 'This digital ID card is outside its validity period.',
      holder: null,
    };
  }

  if (!card.user.isActive) {
    return {
      valid: false,
      status: 'REVOKED',
      reason: 'The associated campus account is inactive.',
      holder: null,
    };
  }

  return {
    valid: true,
    status: 'VALID',
    reason: 'Verified active Campusly ID card.',
    cardNumber: card.cardNumber,
    validUntil: card.validUntil,
    holder: {
      name: card.user.name,
      avatarUrl: card.user.avatarUrl,
      role: card.user.role,
      department: card.user.department,
    },
  };
}

function assertAdmin(authUser: AuthUser) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can manage digital ID cards', 403, 'FORBIDDEN');
  }
}

export async function listAllIdCards(authUser: AuthUser, query: ListCardsQuery) {
  assertAdmin(authUser);

  return prisma.digitalIdCard.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { cardNumber: { contains: query.search, mode: 'insensitive' } },
              { user: { name: { contains: query.search, mode: 'insensitive' } } },
              { user: { email: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: cardUserInclude,
  });
}

export async function revokeIdCard(authUser: AuthUser, cardId: string, input: RevokeCardInput) {
  assertAdmin(authUser);

  const card = await prisma.digitalIdCard.findUnique({ where: { id: cardId } });
  if (!card) {
    throw new AppError('Digital ID card not found', 404, 'ID_CARD_NOT_FOUND');
  }

  const updated = await prisma.digitalIdCard.update({
    where: { id: cardId },
    data: {
      status: DigitalIdStatus.REVOKED,
      revokedAt: new Date(),
      revokedById: authUser.id,
      revocationReason: input.reason,
    },
    include: cardUserInclude,
  });

  await prisma.adminAuditLog.create({
    data: {
      actorId: authUser.id,
      action: 'DIGITAL_ID_REVOKED',
      entityType: 'DigitalIdCard',
      entityId: card.id,
      summary: `Revoked ID card ${card.cardNumber}: ${input.reason}`,
    },
  });

  void notify([card.userId], {
    type: 'SYSTEM',
    title: 'Digital ID Card Revoked',
    body: `Your digital ID (${card.cardNumber}) was revoked. Reason: ${input.reason}`,
    link: '/id-card',
  }).catch(() => {});

  return updated;
}

export async function regenerateIdCard(
  authUser: AuthUser,
  userId: string,
  input: RegenerateCardInput,
) {
  assertAdmin(authUser);

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const defaults = getDefaultValidityRange();
  const validFrom = input.validFrom ? new Date(input.validFrom) : defaults.validFrom;
  const validUntil = input.validUntil ? new Date(input.validUntil) : defaults.validUntil;

  if (validUntil <= validFrom) {
    throw new AppError('validUntil must be after validFrom', 400, 'VALIDATION_ERROR');
  }

  const newCard = await prisma.$transaction(async (tx) => {
    await tx.digitalIdCard.updateMany({
      where: { userId, status: DigitalIdStatus.ACTIVE },
      data: {
        status: DigitalIdStatus.REVOKED,
        revokedAt: new Date(),
        revokedById: authUser.id,
        revocationReason: 'Superseded by regenerated ID card',
      },
    });

    return tx.digitalIdCard.create({
      data: {
        userId,
        cardNumber: generateCardNumber(),
        tokenNonce: crypto.randomBytes(12).toString('hex'),
        status: DigitalIdStatus.ACTIVE,
        validFrom,
        validUntil,
        issuedById: authUser.id,
      },
      include: cardUserInclude,
    });
  });

  void notify([userId], {
    type: 'SYSTEM',
    title: 'New Digital ID Card Issued',
    body: `Your new Digital ID (${newCard.cardNumber}) is now active and valid until ${validUntil.toISOString().slice(0, 10)}.`,
    link: '/id-card',
  }).catch(() => {});

  return buildCardResponse(newCard);
}

export async function updateIdCardValidity(
  authUser: AuthUser,
  cardId: string,
  input: UpdateValidityInput,
) {
  assertAdmin(authUser);

  const card = await prisma.digitalIdCard.findUnique({ where: { id: cardId } });
  if (!card) {
    throw new AppError('Digital ID card not found', 404, 'ID_CARD_NOT_FOUND');
  }

  const nextFrom = input.validFrom ? new Date(input.validFrom) : card.validFrom;
  const nextUntil = new Date(input.validUntil);
  if (nextUntil <= nextFrom) {
    throw new AppError('validUntil must be after validFrom', 400, 'VALIDATION_ERROR');
  }

  return prisma.digitalIdCard.update({
    where: { id: cardId },
    data: {
      validFrom: nextFrom,
      validUntil: nextUntil,
    },
    include: cardUserInclude,
  });
}
