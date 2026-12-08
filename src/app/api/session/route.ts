import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import {
  getOfficeSettings,
  getOrCreateTodayRoom,
  getTodayKstDate,
  sanitizeName,
} from '@/lib/daily-session';
import {
  applyBanToRoom,
  buildNominations,
  generateUserId,
  shuffleArray,
  skipTurnOnTimeout,
} from '@/lib/game-engine';
import { getSessionUserId, loadAuthUserProfile } from '@/lib/auth';
import { WIN_REWARD_POINTS, isValidItemKey } from '@/lib/items';
import type {
  BanLog,
  LunchHistoryItem,
  LunchRoom,
  NominationItem,
  Restaurant,
} from '@/types/bapban';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Grants +100P to every registered user who nominated the winning restaurant.
 * Anti-abuse: requires at least 2 participants and grants at most once per user per KST day.
 */
async function grantWinnerPointsIfEligible(
  room: LunchRoom,
  winner: NominationItem
): Promise<string[]> {
  if (room.participants.length < 2) return [];

  const candidateIds = Array.from(new Set(winner.nominatedByIds)).filter((id) =>
    UUID_REGEX.test(id)
  );
  if (candidateIds.length === 0) return [];

  const supabase = getSupabaseServerClient();
  const today = getTodayKstDate();

  const [usersRes, todayRewardsRes] = await Promise.all([
    supabase.from('users').select('id, points').in('id', candidateIds),
    supabase
      .from('point_transactions')
      .select('user_id')
      .in('user_id', candidateIds)
      .eq('type', 'WIN_REWARD')
      .eq('played_at', today),
  ]);

  const alreadyRewarded = new Set(
    (todayRewardsRes.data ?? []).map((row) => String(row.user_id))
  );

  const rewardedIds: string[] = [];
  const now = new Date().toISOString();

  for (const userRow of usersRes.data ?? []) {
    const uid = String(userRow.id);
    if (alreadyRewarded.has(uid)) continue;

    const currentPoints = Number(userRow.points) || 0;
    const { error: updErr } = await supabase
      .from('users')
      .update({ points: currentPoints + WIN_REWARD_POINTS, updated_at: now })
      .eq('id', uid);

    if (!updErr) {
      await supabase.from('point_transactions').insert({
        user_id: uid,
        amount: WIN_REWARD_POINTS,
        type: 'WIN_REWARD',
        description: `우승 식당 선정 보상 (${winner.restaurant.name})`,
        room_code: room.code,
        played_at: today,
      });
      rewardedIds.push(uid);
    }
  }

  return rewardedIds;
}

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
      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId.slice(0, 64) : '');
      const name = sanitizeName(body.name);
      if (!userId) {
        return NextResponse.json({ error: '유효하지 않은 사용자입니다.' }, { status: 400 });
      }

      // Filter out legacy guest/ghost participant IDs that do not exist in public.users
      const existingIds = room.participants.map((p) => p.id).filter((id) => UUID_REGEX.test(id));
      let validUserIds = new Set<string>([userId]);
      if (existingIds.length > 0) {
        const { data: validRows } = await supabase
          .from('users')
          .select('id')
          .in('id', existingIds);
        validUserIds = new Set<string>([
          userId,
          ...(validRows ?? []).map((row) => String(row.id)),
        ]);
      }

      const cleanedParticipants = room.participants.filter((p) => validUserIds.has(p.id));
      const exists = cleanedParticipants.some((p) => p.id === userId);
      const nextParticipants = exists
        ? cleanedParticipants.map((p) => (p.id === userId ? { ...p, name } : p))
        : [
            ...cleanedParticipants,
            {
              id: userId,
              name,
              isHost: cleanedParticipants.length === 0,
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

    if (action === 'leave') {
      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId.slice(0, 64) : '');
      if (!userId) {
        return NextResponse.json({ room });
      }

      const nextParticipants = room.participants.filter((p) => p.id !== userId);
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

      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId : '');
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

      // Auto duplicate-pick shields are disabled; shields are granted exclusively via items
      const nominations = buildNominations(room.participants, restaurantMap, false);

      if (nominations.length === 0) {
        return NextResponse.json(
          { error: '최소 1곳 이상의 식당이 선택되어야 합니다.' },
          { status: 400 }
        );
      }

      if (nominations.length === 1) {
        const baseWinner = nominations[0];
        const rewardedUserIds = await grantWinnerPointsIfEligible(room, baseWinner);
        const winner: NominationItem = { ...baseWinner, rewardedUserIds };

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

      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId : '');
      const restaurantId = typeof body.restaurantId === 'string' ? body.restaurantId : '';
      const isAuto = Boolean(body.isAuto);

      const expectedTurnUserId = room.turn_order[room.current_turn_index];
      const elapsedSec = room.turn_started_at
        ? Math.floor((Date.now() - new Date(room.turn_started_at).getTime()) / 1000)
        : 0;

      if (!isAuto && userId !== expectedTurnUserId) {
        return NextResponse.json({ error: '지금은 내 BAN 차례가 아닙니다.' }, { status: 403 });
      }
      if (isAuto && elapsedSec < room.turn_seconds - 1) {
        return NextResponse.json({ error: '아직 제한시간이 남아있습니다.' }, { status: 409 });
      }

      const activeParticipant = room.participants.find((p) => p.id === expectedTurnUserId);
      const actorName = activeParticipant?.name ?? '팀원';

      // On timeout (isAuto), skip turn without banning any restaurant
      if (isAuto) {
        const skipped = skipTurnOnTimeout(room, actorName);
        let query = supabase
          .from('rooms')
          .update({
            ban_logs: skipped.ban_logs,
            current_turn_index: skipped.current_turn_index,
            turn_started_at: skipped.turn_started_at,
            updated_at: skipped.turn_started_at,
          })
          .eq('id', room.id)
          .eq('current_turn_index', room.current_turn_index);

        if (room.turn_started_at) {
          query = query.eq('turn_started_at', room.turn_started_at);
        }

        const { data: updated, error } = await query.select('*').maybeSingle();
        if (error) throw error;

        // If another client already advanced this turn simultaneously, return the latest room state
        if (!updated) {
          const latestRoom = await getOrCreateTodayRoom();
          return NextResponse.json({ room: latestRoom });
        }

        return NextResponse.json({ room: updated });
      }

      const nextState = applyBanToRoom(room, actorName, restaurantId, false);

      let finalWinner = nextState.winner;
      if (nextState.phase === 'RESULT' && nextState.winner) {
        const rewardedUserIds = await grantWinnerPointsIfEligible(room, nextState.winner);
        finalWinner = { ...nextState.winner, rewardedUserIds };
      }

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          nominations: nextState.nominations,
          ban_logs: nextState.ban_logs,
          phase: nextState.phase,
          current_turn_index: nextState.current_turn_index,
          turn_started_at: nextState.turn_started_at,
          winner: finalWinner,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;

      if (nextState.phase === 'RESULT' && finalWinner) {
        await supabase.from('lunch_history').insert({
          room_code: room.code,
          restaurant_id: finalWinner.restaurant.id,
          restaurant_name: finalWinner.restaurant.name,
          category: finalWinner.restaurant.category,
          nominated_by: finalWinner.nominatedBy,
          played_at: getTodayKstDate(),
        });
      }

      return NextResponse.json({ room: updated });
    }

    if (action === 'use_item') {
      if (room.phase !== 'BAN') {
        return NextResponse.json(
          { error: '아이템은 BAN 단계에서만 사용할 수 있습니다.' },
          { status: 409 }
        );
      }

      const userId = await getSessionUserId();
      if (!userId) {
        return NextResponse.json({ error: '로그인한 계정만 아이템을 사용할 수 있습니다.' }, { status: 401 });
      }

      if (!isValidItemKey(body.itemKey)) {
        return NextResponse.json({ error: '유효하지 않은 아이템입니다.' }, { status: 400 });
      }
      const itemKey = body.itemKey;
      const restaurantId = typeof body.restaurantId === 'string' ? body.restaurantId : '';
      const target = room.nominations.find((n) => n.restaurant.id === restaurantId);
      if (!target) {
        return NextResponse.json({ error: '대상 식당을 찾을 수 없습니다.' }, { status: 404 });
      }

      // Check item inventory
      const { data: invRow } = await supabase
        .from('user_items')
        .select('quantity')
        .eq('user_id', userId)
        .eq('item_key', itemKey)
        .maybeSingle();

      const currentQty = Number(invRow?.quantity) || 0;
      if (currentQty < 1) {
        return NextResponse.json({ error: '보유한 아이템 수량이 부족합니다.' }, { status: 400 });
      }

      const userProfile = await loadAuthUserProfile(userId, false);
      const actorName = userProfile?.nickname ?? '팀원';

      // Validate target state before deducting item
      if (itemKey === 'ban_shield') {
        if (target.isBanned) {
          return NextResponse.json({ error: '이미 BAN된 식당에는 방어권을 쓸 수 없습니다.' }, { status: 400 });
        }
        if (target.shield >= 2) {
          return NextResponse.json({ error: '해당 식당은 이미 최대 쉴드(2) 상태입니다.' }, { status: 400 });
        }
      } else if (itemKey === 'revive_ga') {
        if (!target.isBanned) {
          return NextResponse.json({ error: '이미 살아있는 식당에는 부활권을 쓸 수 없습니다.' }, { status: 400 });
        }
      }

      // Deduct 1 item atomically
      const now = new Date().toISOString();
      const { data: deducted, error: deductErr } = await supabase
        .from('user_items')
        .update({ quantity: currentQty - 1, updated_at: now })
        .eq('user_id', userId)
        .eq('item_key', itemKey)
        .eq('quantity', currentQty)
        .select('quantity')
        .maybeSingle();

      if (deductErr || !deducted) {
        return NextResponse.json(
          { error: '아이템 사용 처리 중 충돌이 발생했습니다. 다시 시도해 주세요.' },
          { status: 409 }
        );
      }

      // Control Ward: private scan visible only to the user who used it
      if (itemKey === 'control_ward') {
        const refreshedUser = await loadAuthUserProfile(userId, true);
        return NextResponse.json({
          room,
          user: refreshedUser,
          revealed: {
            restaurantId: target.restaurant.id,
            restaurantName: target.restaurant.name,
            nominatedBy: target.nominatedBy,
            nominatedByIds: target.nominatedByIds,
          },
        });
      }

      const updatedNominations: NominationItem[] = room.nominations.map((item) => {
        if (item.restaurant.id !== restaurantId) return item;
        if (itemKey === 'ban_shield') {
          return {
            ...item,
            shield: item.shield + 1,
            maxShield: item.maxShield + 1,
          };
        }
        // revive_ga
        return {
          ...item,
          isBanned: false,
          bannedBy: undefined,
          banOrder: undefined,
        };
      });

      const newLog: BanLog = {
        id: generateUserId(),
        actorName,
        restaurantId: target.restaurant.id,
        restaurantName: target.restaurant.name,
        type: itemKey === 'ban_shield' ? 'ITEM_SHIELD' : 'ITEM_REVIVE',
        createdAt: now,
      };

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          nominations: updatedNominations,
          ban_logs: [newLog, ...room.ban_logs].slice(0, 50),
          updated_at: now,
        })
        .eq('id', room.id)
        .select('*')
        .single();

      if (error) throw error;
      const refreshedUser = await loadAuthUserProfile(userId, true);
      return NextResponse.json({ room: updated, user: refreshedUser });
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
      const turnSeconds = [15, 20, 30, 60].includes(Number(body.turnSeconds))
        ? Number(body.turnSeconds)
        : room.turn_seconds;

      const { data: updated, error } = await supabase
        .from('rooms')
        .update({
          max_picks_per_user: maxPicks,
          turn_seconds: turnSeconds,
          shield_enabled: false,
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
