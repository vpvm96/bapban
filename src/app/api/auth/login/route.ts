import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getSessionCookieOptions,
  loadAuthUserProfile,
  sanitizeUsername,
  verifyPassword,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const username = sanitizeUsername(body.username);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json(
        { error: '아이디와 비밀번호를 모두 입력해 주세요.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();
    const { data: row } = await supabase
      .from('users')
      .select('id, password_hash')
      .eq('username', username)
      .maybeSingle();

    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return NextResponse.json(
        { error: '아이디 또는 비밀번호가 올바르지 않습니다.' },
        { status: 401 }
      );
    }

    const user = await loadAuthUserProfile(String(row.id), true);
    const token = createSessionToken(String(row.id));
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: '로그인 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
