import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import {
  getOfficeSettings,
  getOrCreateTodayRoom,
  getTodayKstDate,
  sanitizeName,
} from '@/lib/daily-session';
import { applyBanToRoom, buildNominations, shuffleArray } from '@/lib/game-engine';
import type { LunchHistoryItem, Restaurant } from '@/types/bapban';

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    const [room, office, hiddenRes, historyRes] = await Promise.all([
      getOrCreateTodayRoom(),
      getOfficeSettings(),
      supabase.from('hidden_restaurants').select('kakao_id'),
      supabase
        .from('lunch_history')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(8),
    ]);

    return NextResponse.json({
      date: getTodayKstDate(),
      room,
      office,
      hiddenIds: (hiddenRes.data ?? []).map((row) => String(row.kakao_id)),
      history: (historyRes.data ?? []) as LunchHistoryItem[],
    });
  } catch {
    return NextResponse.json(
      { error: '세션 정보를 불러오지 못했습니다.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    const supabase = getSupabaseServerClient();
    const room = await getOrCreateTodayRoom();

    if (action === 'join') {
      const userId = typeof body.userId === 'string' ? body.userId.slice(0, 64) : '';
      const name = sanitizeName(body.name);
      if (!userId) {
        return NextResponse.json({ error: '유효하지 않은 사용자입니다.' }, { status: 400 });
      }

      const exists = room.participants.some((p) => p.id === userId);
      const nextParticipants = exists
        ? room.participants.map((p) => (p.id === userId ? { ...p, name } : p))
        : [
            ...room.participants,
            {
              id: userId,
              name,
              isHost: room.participants.length === 0,
              ready: false,
              pickedIds: [],
            },
          ];

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          participants: nextParticipants,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      return NextResponse.json({ room: updated });
    }

    if (action === 'pick') {
      if (room.phase !== 'DRAFT') {
        return NextResponse.json({ error: '현재 후보 선택 단계가 아닙니다.' }, { status: 409 });
      }

      const userId = typeof body.userId === 'string' ? body.userId : '';
      const rawPicks = Array.isArray(body.pickedIds) ? body.pickedIds : [];
      const pickedIds = Array.from(
        new Set(rawPicks.filter((id): id is string => typeof id === 'string'))
      ).slice(0, room.max_picks_per_user);
      const ready = Boolean(body.ready) && pickedIds.length > 0;

      const nextParticipants = room.participants.map((p) =>
        p.id === userId ? { ...p, pickedIds, ready } : p
      );

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          participants: nextParticipants,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      return NextResponse.json({ room: updated });
    }

    if (action === 'start_ban') {
      if (room.phase !== 'DRAFT') {
        return NextResponse.json({ error: '이미 밴픽이 진행 중입니다.' }, { status: 409 });
      }

      const restaurants = Array.isArray(body.restaurants)
        ? (body.restaurants as Restaurant[])
        : [];
      const restaurantMap = new Map<string, Restaurant>();
      for (const r of restaurants) {
        if (r && typeof r.id === 'string' && typeof r.name === 'string') {
          restaurantMap.set(r.id, r);
        }
      }

      const nominations = buildNominations(
        room.participants,
        restaurantMap,
        room.shield_enabled
      );

      if (nominations.length === 0) {
        return NextResponse.json(
          { error: '최소 1곳 이상의 식당이 선택되어야 합니다.' },
          { status: 400 }
        );
      }

      if (nominations.length === 1) {
        const winner = nominations[0];
        const { data: updated, error } = await supabase
          .from('rooms')
          .update({
            nominations,
            phase: 'RESULT',
            winner,
            updated_at: new Date().toISOString(),
          })
          .eq('id', room.id)
          .select('*')
          .single();

        if (error) throw error;

        await supabase.from('lunch_history').insert({
          room_code: room.code,
          restaurant_id: winner.restaurant.id,
          restaurant_name: winner.restaurant.name,
          category: winner.restaurant.category,
          nominated_by: winner.nominatedBy,
          played_at: getTodayKstDate(),
        });

        return NextResponse.json({ room: updated });
      }

      const activeParticipants = room.participants.filter((p) => p.pickedIds.length > 0);
      const turnPool =
        activeParticipants.length > 0 ? activeParticipants : room.participants;
      const turnOrder = shuffleArray(turnPool.map((p) => p.id));

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          phase: 'BAN',
          nominations,
          turn_order: turnOrder,
          current_turn_index: 0,
          turn_started_at: new Date().toISOString(),
          ban_logs: [],
          winner: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      return NextResponse.json({ room: updated });
    }

    if (action === 'ban') {
      if (room.phase !== 'BAN') {
        return NextResponse.json({ error: '현재 BAN 단계가 아닙니다.' }, { status: 409 });
      }

      const userId = typeof body.userId === 'string' ? body.userId : '';
      const restaurantId = typeof body.restaurantId === 'string' ? body.restaurantId : '';
      const isAuto = Boolean(body.isAuto);

      const expectedTurnUserId = room.turn_order[room.current_turn_index];
      const elapsedSec = room.turn_started_at
        ? Math.floor((Date.now() - new Date(room.turn_started_at).getTime()) / 1000)
        : 0;

      // Server-side turn validation: only active user, or anyone after timeout for auto-ban
      if (!isAuto && userId !== expectedTurnUserId) {
        return NextResponse.json({ error: '지금은 내 BAN 차례가 아닙니다.' }, { status: 403 });
      }
      if (isAuto && elapsedSec < room.turn_seconds - 1) {
        return NextResponse.json({ error: '아직 제한시간이 남아있습니다.' }, { status: 409 });
      }

      const activeParticipant = room.participants.find((p) => p.id === expectedTurnUserId);
      const actorName = activeParticipant?.name ?? '팀원';

      const nextState = applyBanToRoom(room, actorName, restaurantId, isAuto);

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          nominations: nextState.nominations,
          ban_logs: nextState.ban_logs,
          phase: nextState.phase,
          current_turn_index: nextState.current_turn_index,
          turn_started_at: nextState.turn_started_at,
          winner: nextState.winner,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;

      if (nextState.phase === 'RESULT' && nextState.winner) {
        await supabase.from('lunch_history').insert({
          room_code: room.code,
          restaurant_id: nextState.winner.restaurant.id,
          restaurant_name: nextState.winner.restaurant.name,
          category: nextState.winner.restaurant.category,
          nominated_by: nextState.winner.nominatedBy,
          played_at: getTodayKstDate(),
        });
      }

      return NextResponse.json({ room: updated });
    }

    if (action === 'reset') {
      const keepParticipants = body.keepParticipants !== false;
      const nextParticipants = keepParticipants
        ? room.participants.map((p) => ({ ...p, ready: false, pickedIds: [] }))
        : [];

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          phase: 'DRAFT',
          participants: nextParticipants,
          nominations: [],
          turn_order: [],
          current_turn_index: 0,
          turn_started_at: null,
          ban_logs: [],
          winner: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      return NextResponse.json({ room: updated });
    }

    if (action === 'update_rules') {
      const maxPicks = Math.min(3, Math.max(1, Number(body.maxPicks ?? room.max_picks_per_user)));
      const turnSeconds = [15, 20, 30].includes(Number(body.turnSeconds))
        ? Number(body.turnSeconds)
        : room.turn_seconds;
      const shieldEnabled =
        typeof body.shieldEnabled === 'boolean' ? body.shieldEnabled : room.shield_enabled;

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          max_picks_per_user: maxPicks,
          turn_seconds: turnSeconds,
          shield_enabled: shieldEnabled,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      return NextResponse.json({ room: updated });
    }

    return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: '요청 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
