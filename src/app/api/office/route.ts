import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { getOrCreateTodayRoom, sanitizeName } from '@/lib/daily-session';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const officeName = sanitizeName(body.office_name, '강남역');
    const address =
      typeof body.address === 'string' ? body.address.trim().slice(0, 120) : '';
    const x = Number(body.x);
    const y = Number(body.y);
    const radius = Math.min(2000, Math.max(200, Number(body.radius ?? 1000)));

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return NextResponse.json({ error: '유효하지 않은 좌표입니다.' }, { status: 400 });
    }

    const supabase = getSupabaseServerClient();
    const now = new Date().toISOString();

    await supabase.from('office_settings').upsert({
      id: 'default',
      office_name: officeName,
      address,
      x,
      y,
      radius,
      updated_at: now,
    });

    const todayRoom = await getOrCreateTodayRoom();
    const { data: updatedRoom } = await supabase
      .from('rooms')
      .update({
        office_name: officeName,
        office_x: x,
        office_y: y,
        office_radius: radius,
        updated_at: now,
      })
      .eq('id', todayRoom.id)
      .select('*')
      .single();

    return NextResponse.json({
      office: { id: 'default', office_name: officeName, address, x, y, radius },
      room: updatedRoom,
    });
  } catch {
    return NextResponse.json({ error: '위치 저장에 실패했습니다.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    const supabase = getSupabaseServerClient();

    if (action === 'hide') {
      const kakaoId = typeof body.kakaoId === 'string' ? body.kakaoId.slice(0, 64) : '';
      const name = sanitizeName(body.name, '식당');
      const hiddenBy = sanitizeName(body.hiddenBy, '팀원');
      if (!kakaoId) {
        return NextResponse.json({ error: '유효하지 않은 식당입니다.' }, { status: 400 });
      }

      await supabase.from('hidden_restaurants').upsert({
        kakao_id: kakaoId,
        name,
        hidden_by: hiddenBy,
      });

      return NextResponse.json({ ok: true });
    }

    if (action === 'unhide_all') {
      await supabase.from('hidden_restaurants').delete().neq('kakao_id', '');
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: '처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
