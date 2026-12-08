import type { BanLog, LunchRoom, NominationItem, Participant, Restaurant } from '@/types/bapban';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateRoomCode(length = 4): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[idx];
  }
  return code;
}

export function generateUserId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildNominations(
  participants: Participant[],
  restaurantMap: Map<string, Restaurant>,
  _shieldEnabled = false
): NominationItem[] {
  void _shieldEnabled;
  const grouped = new Map<
    string,
    { restaurant: Restaurant; nominatedBy: string[]; nominatedByIds: string[] }
  >();

  for (const participant of participants) {
    const uniquePicks = Array.from(new Set(participant.pickedIds));
    for (const restaurantId of uniquePicks) {
      const restaurant = restaurantMap.get(restaurantId);
      if (!restaurant) continue;

      const existing = grouped.get(restaurantId);
      if (existing) {
        if (!existing.nominatedByIds.includes(participant.id)) {
          existing.nominatedBy.push(participant.name);
          existing.nominatedByIds.push(participant.id);
        }
      } else {
        grouped.set(restaurantId, {
          restaurant,
          nominatedBy: [participant.name],
          nominatedByIds: [participant.id],
        });
      }
    }
  }

  return shuffleArray(Array.from(grouped.values())).map((entry) => ({
    restaurant: entry.restaurant,
    nominatedBy: entry.nominatedBy,
    nominatedByIds: entry.nominatedByIds,
    shield: 0,
    maxShield: 0,
    isBanned: false,
  }));
}

export function applyBanToRoom(
  room: LunchRoom,
  actorName: string,
  restaurantId: string,
  isAuto = false
): {
  nominations: NominationItem[];
  ban_logs: BanLog[];
  phase: LunchRoom['phase'];
  current_turn_index: number;
  turn_started_at: string | null;
  winner: NominationItem | null;
  actionType: 'BAN' | 'SHIELD_BREAK' | 'AUTO_BAN';
} {
  const target = room.nominations.find((n) => n.restaurant.id === restaurantId && !n.isBanned);
  if (!target) {
    return {
      nominations: room.nominations,
      ban_logs: room.ban_logs,
      phase: room.phase,
      current_turn_index: room.current_turn_index,
      turn_started_at: room.turn_started_at,
      winner: room.winner,
      actionType: 'BAN',
    };
  }

  const currentBannedCount = room.nominations.filter((n) => n.isBanned).length;
  const isShieldBreak = target.shield > 0;
  const actionType: 'BAN' | 'SHIELD_BREAK' | 'AUTO_BAN' = isShieldBreak
    ? 'SHIELD_BREAK'
    : isAuto
      ? 'AUTO_BAN'
      : 'BAN';

  const updatedNominations: NominationItem[] = room.nominations.map((item) => {
    if (item.restaurant.id !== restaurantId) return item;
    if (isShieldBreak) {
      return {
        ...item,
        shield: item.shield - 1,
      };
    }
    return {
      ...item,
      isBanned: true,
      bannedBy: actorName,
      banOrder: currentBannedCount + 1,
    };
  });

  const newLog: BanLog = {
    id: generateUserId(),
    actorName,
    restaurantId: target.restaurant.id,
    restaurantName: target.restaurant.name,
    type: actionType,
    createdAt: new Date().toISOString(),
  };

  const survivors = updatedNominations.filter((n) => !n.isBanned);
  const nextLogs = [newLog, ...room.ban_logs].slice(0, 50);

  if (survivors.length <= 1) {
    const winner = survivors[0] ?? updatedNominations[0] ?? null;
    return {
      nominations: updatedNominations,
      ban_logs: nextLogs,
      phase: 'RESULT',
      current_turn_index: room.current_turn_index,
      turn_started_at: null,
      winner,
      actionType,
    };
  }

  const turnCount = Math.max(1, room.turn_order.length);
  return {
    nominations: updatedNominations,
    ban_logs: nextLogs,
    phase: 'BAN',
    current_turn_index: (room.current_turn_index + 1) % turnCount,
    turn_started_at: new Date().toISOString(),
    winner: null,
    actionType,
  };
}

/** Pass the turn to the next participant without banning any restaurant when the timer expires */
export function skipTurnOnTimeout(
  room: LunchRoom,
  actorName: string
): {
  ban_logs: BanLog[];
  current_turn_index: number;
  turn_started_at: string;
} {
  const now = new Date().toISOString();
  const skipLog: BanLog = {
    id: generateUserId(),
    actorName,
    restaurantId: '',
    restaurantName: '시간 초과 (턴 패스)',
    type: 'TURN_SKIP',
    createdAt: now,
  };

  const turnCount = Math.max(1, room.turn_order.length);
  return {
    ban_logs: [skipLog, ...room.ban_logs].slice(0, 50),
    current_turn_index: (room.current_turn_index + 1) % turnCount,
    turn_started_at: now,
  };
}
