import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId, loadAuthUserProfile } from '@/lib/auth';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { getOrCreateTodayRoom, sanitizeName } from '@/lib/daily-session';

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ user: null });
    }
    const user = await loadAuthUserProfile(userId, true);
    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ user: null });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const rawNickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    if (rawNickname.length < 1) {
      return NextResponse.json({ error: '닉네임을 입력해 주세요.' }, { status: 400 });
    }

    const nickname = sanitizeName(rawNickname);
    const supabase = getSupabaseServerClient();
    const now = new Date().toISOString();

    const { error } = await supabase
      .from('users')
      .update({ nickname, updated_at: now })
      .eq('id', userId);

    if (error) {
      return NextResponse.json({ error: '닉네임 변경에 실패했습니다.' }, { status: 500 });
    }

    // Sync updated nickname into today's active room participants immediately
    let updatedRoom = null;
    const room = await getOrCreateTodayRoom();
    if (room.participants.some((p) => p.id === userId)) {
      const nextParticipants = room.participants.map((p) =>
        p.id === userId ? { ...p, name: nickname } : p
      );
      const { data } = await supabase
        .from('rooms')
        .update({ participants: nextParticipants, updated_at: now })
        .eq('id', room.id)
        .select('*')
        .single();
      updatedRoom = data;
    }

    const user = await loadAuthUserProfile(userId, true);
    return NextResponse.json({ user, room: updatedRoom });
  } catch {
    return NextResponse.json({ error: '닉네임 변경 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
