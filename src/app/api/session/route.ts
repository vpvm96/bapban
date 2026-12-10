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
 * Optimistic-locking helper for concurrent updates on the shared daily room row.
 * Prevents simultaneous join / pick (LOCK IN) / start_ban requests from overwriting each other.
 */
async function updateRoomAtomically<T = undefined>(
  mutator: (
    room: LunchRoom
  ) => Promise<
    | { ok: false; response: NextResponse }
    | { ok: true; patch: Record<string, unknown>; extra?: T }
  >,
  maxRetries = 6
): Promise<{ ok: false; response: NextResponse } | { ok: true; room: LunchRoom; extra?: T }> {
  const supabase = getSupabaseServerClient();

  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    const latestRoom = await getOrCreateTodayRoom();
    const result = await mutator(latestRoom);
    if (!result.ok) {
      return result;
    }

    const now = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from('rooms')
      .update({
        ...result.patch,
        updated_at: now,
      })
      .eq('id', latestRoom.id)
      .eq('updated_at', latestRoom.updated_at)
      .select('*')
      .maybeSingle();

    if (error) throw error;
    if (updated) {
      return { ok: true, room: updated as LunchRoom, extra: result.extra };
    }
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: '동시 요청이 몰려 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' },
      { status: 409 }
    ),
  };
}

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

      const atomic = await updateRoomAtomically(async (latestRoom) => {
        // Filter out legacy guest/ghost participant IDs that do not exist in public.users
        // Only prune when the users lookup succeeds to avoid accidentally dropping valid participants
        const existingIds = latestRoom.participants
          .map((p) => p.id)
          .filter((id) => UUID_REGEX.test(id));
        let cleanedParticipants = latestRoom.participants;
        if (existingIds.length > 0) {
          const { data: validRows, error: validErr } = await supabase
            .from('users')
            .select('id')
            .in('id', existingIds);
          if (!validErr && validRows) {
            const validUserIds = new Set<string>([
              userId,
              ...validRows.map((row) => String(row.id)),
            ]);
            cleanedParticipants = latestRoom.participants.filter((p) => validUserIds.has(p.id));
          }
        }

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

        return { ok: true, patch: { participants: nextParticipants } };
      });

      if (!atomic.ok) return atomic.response;
      return NextResponse.json({ room: atomic.room });
    }

    if (action === 'leave') {
      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId.slice(0, 64) : '');
      if (!userId) {
        return NextResponse.json({ room });
      }

      const atomic = await updateRoomAtomically(async (latestRoom) => {
        const nextParticipants = latestRoom.participants
          .filter((p) => p.id !== userId)
          .map((p) => (p.banAccepted ? { ...p, banAccepted: false } : p));

        const patch: Record<string, unknown> = { participants: nextParticipants };

        // BAN 진행 중 참여자가 로그아웃하면 turn_order에서도 제거해 유령 턴(60초 대기) 방지
        if (latestRoom.phase === 'BAN' && latestRoom.turn_order.includes(userId)) {
          const nextTurnOrder = latestRoom.turn_order.filter((id) => id !== userId);
          if (nextTurnOrder.length > 0) {
            const removedIdx = latestRoom.turn_order.indexOf(userId);
            let nextIndex = latestRoom.current_turn_index;
            if (removedIdx < nextIndex) {
              nextIndex = Math.max(0, nextIndex - 1);
            }
            nextIndex = nextIndex % nextTurnOrder.length;
            patch.turn_order = nextTurnOrder;
            patch.current_turn_index = nextIndex;
            if (removedIdx === latestRoom.current_turn_index) {
              patch.turn_started_at = new Date().toISOString();
            }
          }
        }

        return { ok: true, patch };
      });

      if (!atomic.ok) return atomic.response;
      return NextResponse.json({ room: atomic.room });
    }

    if (action === 'pick') {
      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId : '');
      if (!userId) {
        return NextResponse.json({ error: '유효하지 않은 사용자입니다.' }, { status: 400 });
      }

      const rawPicks = Array.isArray(body.pickedIds) ? body.pickedIds : [];
      const rawPickedRestaurants = Array.isArray(body.pickedRestaurants)
        ? (body.pickedRestaurants as Restaurant[])
        : [];
      const fallbackProfile = sessionUserId ? await loadAuthUserProfile(sessionUserId, false) : null;
      const fallbackName = sanitizeName(body.name ?? fallbackProfile?.nickname);

      const atomic = await updateRoomAtomically(async (latestRoom) => {
        if (latestRoom.phase !== 'DRAFT') {
          return {
            ok: false,
            response: NextResponse.json(
              { error: '현재 후보 선택 단계가 아닙니다.' },
              { status: 409 }
            ),
          };
        }

        const pickedIds = Array.from(
          new Set(rawPicks.filter((id): id is string => typeof id === 'string'))
        ).slice(0, latestRoom.max_picks_per_user);
        const pickedIdSet = new Set(pickedIds);
        const pickedRestaurants = rawPickedRestaurants.filter(
          (r): r is Restaurant =>
            Boolean(r && typeof r.id === 'string' && typeof r.name === 'string' && pickedIdSet.has(r.id))
        );
        const ready = Boolean(body.ready) && pickedIds.length > 0;

        const exists = latestRoom.participants.some((p) => p.id === userId);
        // 락인 상태나 후보가 변경되면 진행 중이던 밴 시작 수락 대기를 초기화
        // 만약 participants 목록에 아직 없는 유저가 LOCK IN하면 자동으로 추가(upsert)하여 유실 방지
        const resetOthers = latestRoom.participants.map((p) =>
          p.banAccepted ? { ...p, banAccepted: false } : p
        );
        const nextParticipants = exists
          ? resetOthers.map((p) =>
              p.id === userId
                ? { ...p, pickedIds, pickedRestaurants, ready, banAccepted: false }
                : p
            )
          : [
              ...resetOthers,
              {
                id: userId,
                name: fallbackName,
                isHost: resetOthers.length === 0,
                ready,
                pickedIds,
                pickedRestaurants,
                banAccepted: false,
              },
            ];

        return { ok: true, patch: { participants: nextParticipants } };
      });

      if (!atomic.ok) return atomic.response;
      return NextResponse.json({ room: atomic.room });
    }

    if (action === 'decline_ban_start') {
      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId : '');

      const atomic = await updateRoomAtomically(async (latestRoom) => {
        if (latestRoom.phase !== 'DRAFT') {
          return {
            ok: false,
            response: NextResponse.json(
              { error: '현재 후보 선택 단계가 아닙니다.' },
              { status: 409 }
            ),
          };
        }

        const actor = latestRoom.participants.find((p) => p.id === userId);
        if (!actor || !actor.ready) {
          return {
            ok: false,
            response: NextResponse.json(
              { error: 'LOCK IN을 완료한 참여자만 밴 페이즈 시작을 취소할 수 있습니다.' },
              { status: 403 }
            ),
          };
        }

        const nextParticipants = latestRoom.participants.map((p) => ({
          ...p,
          banAccepted: false,
        }));

        return { ok: true, patch: { participants: nextParticipants } };
      });

      if (!atomic.ok) return atomic.response;
      return NextResponse.json({ room: atomic.room });
    }

    if (action === 'start_ban') {
      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId : '');
      const restaurants = Array.isArray(body.restaurants)
        ? (body.restaurants as Restaurant[])
        : [];

      const atomic = await updateRoomAtomically<{ historyWinner?: NominationItem }>(
        async (latestRoom) => {
          if (latestRoom.phase !== 'DRAFT') {
            return {
              ok: false,
              response: NextResponse.json(
                { error: '이미 밴픽이 진행 중입니다.' },
                { status: 409 }
              ),
            };
          }

          const actor = latestRoom.participants.find((p) => p.id === userId);
          if (!actor || !actor.ready || actor.pickedIds.length === 0) {
            return {
              ok: false,
              response: NextResponse.json(
                {
                  error:
                    'LOCK IN을 완료한 참여자만 밴 페이즈 시작을 요청하거나 수락할 수 있습니다.',
                },
                { status: 403 }
              ),
            };
          }

          const nextParticipants = latestRoom.participants.map((p) =>
            p.id === userId ? { ...p, banAccepted: true } : p
          );
          const lockedInParticipants = nextParticipants.filter(
            (p) => p.ready && p.pickedIds.length > 0
          );

          if (lockedInParticipants.length === 0) {
            return {
              ok: false,
              response: NextResponse.json(
                { error: '최소 1명 이상 LOCK IN을 완료해야 합니다.' },
                { status: 400 }
              ),
            };
          }

          const allLockedInAccepted = lockedInParticipants.every((p) => Boolean(p.banAccepted));
          if (!allLockedInAccepted) {
            return { ok: true, patch: { participants: nextParticipants } };
          }

          const restaurantMap = new Map<string, Restaurant>();
          for (const participant of lockedInParticipants) {
            for (const r of participant.pickedRestaurants ?? []) {
              if (r && typeof r.id === 'string' && typeof r.name === 'string') {
                restaurantMap.set(r.id, r);
              }
            }
          }
          for (const r of restaurants) {
            if (r && typeof r.id === 'string' && typeof r.name === 'string') {
              restaurantMap.set(r.id, r);
            }
          }

          // Auto duplicate-pick shields are disabled; shields are granted exclusively via items
          const nominations = buildNominations(lockedInParticipants, restaurantMap, false);

          if (nominations.length === 0) {
            return {
              ok: false,
              response: NextResponse.json(
                { error: '최소 1곳 이상의 식당이 선택되어야 합니다.' },
                { status: 400 }
              ),
            };
          }

          const clearedParticipants = nextParticipants.map((p) => ({
            ...p,
            banAccepted: false,
          }));

          if (nominations.length === 1) {
            const baseWinner = nominations[0];
            const rewardedUserIds = await grantWinnerPointsIfEligible(latestRoom, baseWinner);
            const winner: NominationItem = { ...baseWinner, rewardedUserIds };

            return {
              ok: true,
              patch: {
                participants: clearedParticipants,
                nominations,
                phase: 'RESULT',
                winner,
              },
              extra: { historyWinner: winner },
            };
          }

          const turnOrder = shuffleArray(lockedInParticipants.map((p) => p.id));

          return {
            ok: true,
            patch: {
              phase: 'BAN',
              participants: clearedParticipants,
              nominations,
              turn_order: turnOrder,
              current_turn_index: 0,
              turn_started_at: new Date().toISOString(),
              ban_logs: [],
              winner: null,
            },
          };
        }
      );

      if (!atomic.ok) return atomic.response;

      if (atomic.extra?.historyWinner) {
        const winner = atomic.extra.historyWinner;
        await supabase.from('lunch_history').insert({
          room_code: atomic.room.code,
          restaurant_id: winner.restaurant.id,
          restaurant_name: winner.restaurant.name,
          category: winner.restaurant.category,
          nominated_by: winner.nominatedBy,
          played_at: getTodayKstDate(),
        });
      }

      return NextResponse.json({ room: atomic.room });
    }

    if (action === 'ban') {
      const sessionUserId = await getSessionUserId();
      const userId = sessionUserId ?? (typeof body.userId === 'string' ? body.userId : '');
      const restaurantId = typeof body.restaurantId === 'string' ? body.restaurantId : '';
      const isAuto = Boolean(body.isAuto);

      if (isAuto) {
        if (room.phase !== 'BAN') {
          return NextResponse.json({ error: '현재 BAN 단계가 아닙니다.' }, { status: 409 });
        }

        const expectedTurnUserId = room.turn_order[room.current_turn_index];
        const elapsedSec = room.turn_started_at
          ? Math.floor((Date.now() - new Date(room.turn_started_at).getTime()) / 1000)
          : 0;

        if (elapsedSec < room.turn_seconds - 1) {
          return NextResponse.json({ error: '아직 제한시간이 남아있습니다.' }, { status: 409 });
        }

        const activeParticipant = room.participants.find((p) => p.id === expectedTurnUserId);
        const actorName = activeParticipant?.name ?? '팀원';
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

        if (!updated) {
          const latestRoom = await getOrCreateTodayRoom();
          return NextResponse.json({ room: latestRoom });
        }

        return NextResponse.json({ room: updated });
      }

      const atomic = await updateRoomAtomically<{ historyWinner?: NominationItem }>(
        async (latestRoom) => {
          if (latestRoom.phase !== 'BAN') {
            return {
              ok: false,
              response: NextResponse.json({ error: '현재 BAN 단계가 아닙니다.' }, { status: 409 }),
            };
          }

          const expectedTurnUserId = latestRoom.turn_order[latestRoom.current_turn_index];
          if (userId !== expectedTurnUserId) {
            return {
              ok: false,
              response: NextResponse.json({ error: '지금은 내 BAN 차례가 아닙니다.' }, { status: 403 }),
            };
          }

          const target = latestRoom.nominations.find(
            (n) => n.restaurant.id === restaurantId && !n.isBanned
          );
          if (!target) {
            return {
              ok: false,
              response: NextResponse.json(
                { error: '이미 BAN되었거나 존재하지 않는 식당입니다.' },
                { status: 409 }
              ),
            };
          }

          const activeParticipant = latestRoom.participants.find((p) => p.id === expectedTurnUserId);
          const actorName = activeParticipant?.name ?? '팀원';
          const nextState = applyBanToRoom(latestRoom, actorName, restaurantId, false);

          let finalWinner = nextState.winner;
          if (nextState.phase === 'RESULT' && nextState.winner) {
            const rewardedUserIds = await grantWinnerPointsIfEligible(latestRoom, nextState.winner);
            finalWinner = { ...nextState.winner, rewardedUserIds };
          }

          return {
            ok: true,
            patch: {
              nominations: nextState.nominations,
              ban_logs: nextState.ban_logs,
              phase: nextState.phase,
              current_turn_index: nextState.current_turn_index,
              turn_started_at: nextState.turn_started_at,
              winner: finalWinner,
            },
            extra:
              nextState.phase === 'RESULT' && finalWinner
                ? { historyWinner: finalWinner }
                : undefined,
          };
        }
      );

      if (!atomic.ok) return atomic.response;

      if (atomic.extra?.historyWinner) {
        const finalWinner = atomic.extra.historyWinner;
        await supabase.from('lunch_history').insert({
          room_code: atomic.room.code,
          restaurant_id: finalWinner.restaurant.id,
          restaurant_name: finalWinner.restaurant.name,
          category: finalWinner.restaurant.category,
          nominated_by: finalWinner.nominatedBy,
          played_at: getTodayKstDate(),
        });
      }

      return NextResponse.json({ room: atomic.room });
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

      const atomic = await updateRoomAtomically(async (latestRoom) => {
        if (latestRoom.phase !== 'BAN') {
          return {
            ok: false,
            response: NextResponse.json(
              { error: '아이템은 BAN 단계에서만 사용할 수 있습니다.' },
              { status: 409 }
            ),
          };
        }

        const latestTarget = latestRoom.nominations.find((n) => n.restaurant.id === restaurantId);
        if (!latestTarget) {
          return {
            ok: false,
            response: NextResponse.json({ error: '대상 식당을 찾을 수 없습니다.' }, { status: 404 }),
          };
        }
        if (itemKey === 'ban_shield' && (latestTarget.isBanned || latestTarget.shield >= 2)) {
          return {
            ok: false,
            response: NextResponse.json(
              { error: '대상 식당 상태가 변경되어 방어권을 적용할 수 없습니다.' },
              { status: 409 }
            ),
          };
        }
        if (itemKey === 'revive_ga' && !latestTarget.isBanned) {
          return {
            ok: false,
            response: NextResponse.json(
              { error: '이미 부활했거나 생존 중인 식당입니다.' },
              { status: 409 }
            ),
          };
        }

        const updatedNominations: NominationItem[] = latestRoom.nominations.map((item) => {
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
          restaurantId: latestTarget.restaurant.id,
          restaurantName: latestTarget.restaurant.name,
          type: itemKey === 'ban_shield' ? 'ITEM_SHIELD' : 'ITEM_REVIVE',
          createdAt: new Date().toISOString(),
        };

        return {
          ok: true,
          patch: {
            nominations: updatedNominations,
            ban_logs: [newLog, ...latestRoom.ban_logs].slice(0, 50),
          },
        };
      });

      if (!atomic.ok) {
        // Refund item if concurrent ban invalidated the target before room update succeeded
        const { data: refundRow } = await supabase
          .from('user_items')
          .select('quantity')
          .eq('user_id', userId)
          .eq('item_key', itemKey)
          .maybeSingle();
        const refundQty = (Number(refundRow?.quantity) || 0) + 1;
        await supabase
          .from('user_items')
          .update({ quantity: refundQty, updated_at: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('item_key', itemKey);
        return atomic.response;
      }

      const refreshedUser = await loadAuthUserProfile(userId, true);
      return NextResponse.json({ room: atomic.room, user: refreshedUser });
    }

    if (action === 'reset') {
      const keepParticipants = body.keepParticipants !== false;
      const nextParticipants = keepParticipants
        ? room.participants.map((p) => ({
            ...p,
            ready: false,
            pickedIds: [],
            pickedRestaurants: [],
            banAccepted: false,
          }))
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
      const atomic = await updateRoomAtomically(async (latestRoom) => {
        const maxPicks = Math.min(
          3,
          Math.max(1, Number(body.maxPicks ?? latestRoom.max_picks_per_user))
        );
        const turnSeconds = [15, 20, 30, 60].includes(Number(body.turnSeconds))
          ? Number(body.turnSeconds)
          : latestRoom.turn_seconds;

        // maxPicks가 줄어들면 초과 선택된 참여자 픽을 정리하고 진행 중이던 수락 대기를 초기화
        const nextParticipants = latestRoom.participants.map((p) => {
          const trimmedIds = (p.pickedIds ?? []).slice(0, maxPicks);
          const trimmedSet = new Set(trimmedIds);
          const trimmedRestaurants = (p.pickedRestaurants ?? []).filter((r) =>
            trimmedSet.has(r.id)
          );
          const changed = trimmedIds.length !== (p.pickedIds ?? []).length;
          return {
            ...p,
            pickedIds: trimmedIds,
            pickedRestaurants: trimmedRestaurants,
            ready: changed ? false : p.ready,
            banAccepted: false,
          };
        });

        return {
          ok: true,
          patch: {
            max_picks_per_user: maxPicks,
            turn_seconds: turnSeconds,
            shield_enabled: false,
            participants: nextParticipants,
          },
        };
      });

      if (!atomic.ok) return atomic.response;
      return NextResponse.json({ room: atomic.room });
    }

    return NextResponse.json({ error: '지원하지 않는 요청입니다.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: '요청 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
