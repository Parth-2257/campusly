import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type DigitalIdStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';

export interface DigitalIdCardResponse {
  id: string;
  cardNumber: string;
  status: DigitalIdStatus;
  issuedAt: string;
  validFrom: string;
  validUntil: string;
  revokedAt?: string | null;
  revocationReason?: string | null;
  qrToken: string;
  verifyUrl: string;
  qrDataUrl: string;
  holder: {
    id: string;
    name: string;
    role: string;
    avatarUrl?: string | null;
    department?: { id: string; code: string; name: string } | null;
    identifierLabel: string;
    identifierValue: string;
    year?: number | null;
    semester?: number | null;
    bloodGroup?: string | null;
    designation?: string | null;
  };
}

export interface PublicVerifyResponse {
  valid: boolean;
  status: 'VALID' | 'REVOKED' | 'EXPIRED' | 'INVALID';
  reason: string;
  cardNumber?: string;
  validUntil?: string;
  holder: {
    name: string;
    avatarUrl?: string | null;
    role: string;
    department?: { code: string; name: string } | null;
  } | null;
}

export interface AdminIdCardRecord {
  id: string;
  userId: string;
  cardNumber: string;
  status: DigitalIdStatus;
  validFrom: string;
  validUntil: string;
  revokedAt?: string | null;
  revocationReason?: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    department?: { code: string; name: string } | null;
  };
}

const OFFLINE_CACHE_KEY_PREFIX = 'campusly_digital_id_cache_';

export function saveOfflineIdCard(userId: string, card: DigitalIdCardResponse) {
  try {
    localStorage.setItem(
      `${OFFLINE_CACHE_KEY_PREFIX}${userId}`,
      JSON.stringify({ cachedAt: new Date().toISOString(), card }),
    );
  } catch {
    // Ignore quota errors
  }
}

export function loadOfflineIdCard(
  userId: string,
): { cachedAt: string; card: DigitalIdCardResponse } | null {
  try {
    const raw = localStorage.getItem(`${OFFLINE_CACHE_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    return JSON.parse(raw) as { cachedAt: string; card: DigitalIdCardResponse };
  } catch {
    return null;
  }
}

export async function fetchMyIdCard(userId?: string): Promise<{
  card: DigitalIdCardResponse;
  fromOfflineCache: boolean;
  cachedAt?: string;
}> {
  try {
    const res = await api.get<ApiResponse<DigitalIdCardResponse>>('/idcard/me');
    if (userId) {
      saveOfflineIdCard(userId, res.data.data);
    }
    return { card: res.data.data, fromOfflineCache: false };
  } catch (err) {
    if (userId) {
      const cached = loadOfflineIdCard(userId);
      if (cached) {
        return { card: cached.card, fromOfflineCache: true, cachedAt: cached.cachedAt };
      }
    }
    throw err;
  }
}

export async function downloadMyIdCardPdf(cardNumber?: string) {
  await downloadProtectedFile('/idcard/me/pdf', `campusly-id-${cardNumber || 'card'}.pdf`);
}

export function getHolderInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ID';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function verifyIdCardToken(token: string) {
  const res = await api.get<ApiResponse<PublicVerifyResponse>>('/idcard/verify', {
    params: { token },
  });
  return res.data.data;
}

export async function fetchAdminIdCards(params?: { status?: DigitalIdStatus; search?: string }) {
  const res = await api.get<ApiResponse<AdminIdCardRecord[]>>('/idcard/admin/cards', { params });
  return res.data.data;
}

export async function revokeIdCard(id: string, reason: string) {
  const res = await api.post<ApiResponse<AdminIdCardRecord>>(`/idcard/admin/revoke/${id}`, {
    reason,
  });
  return res.data.data;
}

export async function regenerateIdCard(
  userId: string,
  payload?: { validFrom?: string; validUntil?: string },
) {
  const res = await api.post<ApiResponse<DigitalIdCardResponse>>(
    `/idcard/admin/regenerate/${userId}`,
    payload ?? {},
  );
  return res.data.data;
}

export async function updateIdCardValidity(
  id: string,
  payload: { validFrom?: string; validUntil: string },
) {
  const res = await api.patch<ApiResponse<AdminIdCardRecord>>(
    `/idcard/admin/${id}/validity`,
    payload,
  );
  return res.data.data;
}
