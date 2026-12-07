import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getSessionCookieOptions,
  hashPassword,
  loadAuthUserProfile,
  sanitizeUsername,
} from '@/lib/auth';
import { sanitizeName } from '@/lib/daily-session';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const username = sanitizeUsername(body.username);
    const password = typeof body.password === 'string' ? body.password : '';
    const rawNickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';

    if (username.length < 3) {
      return NextResponse.json(
        { error: '아이디는 영문/숫자 3자 이상 입력해 주세요.' },
        { status: 400 }
      );
    }
    if (password.length < 4) {
      return NextResponse.json(
        { error: '비밀번호는 4자 이상 입력해 주세요.' },
        { status: 400 }
      );
    }
    if (rawNickname.length < 1) {
      return NextResponse.json({ error: '닉네임을 입력해 주세요.' }, { status: 400 });
    }

    const nickname = sanitizeName(rawNickname);
    const supabase = getSupabaseServerClient();

    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: '이미 사용 중인 아이디입니다.' }, { status: 409 });
    }

    const passwordHash = hashPassword(password);
    const { data: created, error } = await supabase
      .from('users')
      .insert({
        username,
        password_hash: passwordHash,
        nickname,
        points: 0,
      })
      .select('id')
      .single();

    if (error || !created) {
      return NextResponse.json({ error: '회원가입에 실패했습니다.' }, { status: 500 });
    }

    const user = await loadAuthUserProfile(String(created.id), true);
    const token = createSessionToken(String(created.id));
    const response = NextResponse.json({ user });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: '회원가입 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
