import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import type { AuthUser, ItemKey, PointTransaction } from '@/types/bapban';

export const SESSION_COOKIE_NAME = 'bapban_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error('Server signing secret is not configured.');
  }
  return secret;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return timingSafeEqual(derived, storedBuf);
}

export function createSessionToken(userId: string): string {
  const payload = JSON.stringify({
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 20);
}

export async function loadAuthUserProfile(
  userId: string,
  includeTransactions = false
): Promise<AuthUser | null> {
  const supabase = getSupabaseServerClient();

  const [userRes, itemsRes, txRes] = await Promise.all([
    supabase
      .from('users')
      .select('id, username, nickname, points')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('user_items')
      .select('item_key, quantity')
      .eq('user_id', userId),
    includeTransactions
      ? supabase
          .from('point_transactions')
          .select('id, amount, type, description, played_at, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(15)
      : Promise.resolve({ data: null }),
  ]);

  if (!userRes.data) return null;

  const items: Record<ItemKey, number> = {
    ban_shield: 0,
    revive_ga: 0,
    control_ward: 0,
  };

  for (const row of itemsRes.data ?? []) {
    const key = row.item_key as ItemKey;
    if (key in items) {
      items[key] = Number(row.quantity) || 0;
    }
  }

  return {
    id: String(userRes.data.id),
    username: String(userRes.data.username),
    nickname: String(userRes.data.nickname),
    points: Number(userRes.data.points) || 0,
    items,
    transactions: includeTransactions
      ? ((txRes.data ?? []) as PointTransaction[])
      : undefined,
  };
}
