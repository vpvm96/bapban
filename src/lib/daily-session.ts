import { getSupabaseServerClient } from '@/lib/supabase-server';
import type { LunchRoom, OfficeSettings } from '@/types/bapban';

export const DEFAULT_TURN_SECONDS = 60;

export function getTodayKstDate(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date()); // YYYY-MM-DD
}

export function getTodayRoomCode(): string {
  return `DAILY-${getTodayKstDate()}`;
}

export function sanitizeName(raw: unknown, fallback = '익명'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 12);
  return cleaned || fallback;
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function getOfficeSettings(): Promise<OfficeSettings> {
  const supabase = getSupabaseServerClient();
  const { data } = await supabase
    .from('office_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (data) return data as OfficeSettings;

  return {
    id: 'default',
    office_name: '강남역',
    address: '서울 강남구 강남대로 396',
    x: 127.027621,
    y: 37.497942,
    radius: 800,
  };
}

export async function getOrCreateTodayRoom(): Promise<LunchRoom> {
  const supabase = getSupabaseServerClient();
  const code = getTodayRoomCode();

  const { data: existing } = await supabase
    .from('rooms')
    .select('*')
    .eq('code', code)
    .maybeSingle();

  if (existing) {
    const existingRoom = existing as LunchRoom;
    if (existingRoom.turn_seconds < DEFAULT_TURN_SECONDS) {
      const { data: upgraded } = await supabase
        .from('rooms')
        .update({
          turn_seconds: DEFAULT_TURN_SECONDS,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingRoom.id)
        .select('*')
        .single();
      if (upgraded) return upgraded as LunchRoom;
      return { ...existingRoom, turn_seconds: DEFAULT_TURN_SECONDS };
    }
    return existingRoom;
  }

  const office = await getOfficeSettings();

  const { data: created, error } = await supabase
    .from('rooms')
    .insert({
      code,
      host_id: 'shared',
      phase: 'DRAFT',
      max_picks_per_user: 3,
      turn_seconds: DEFAULT_TURN_SECONDS,
      shield_enabled: true,
      office_name: office.office_name,
      office_x: office.x,
      office_y: office.y,
      office_radius: office.radius,
      participants: [],
      nominations: [],
      turn_order: [],
      current_turn_index: 0,
      turn_started_at: null,
      ban_logs: [],
      winner: null,
    })
    .select('*')
    .single();

  if (error || !created) {
    // Handle concurrent creation race condition cleanly
    const { data: retry } = await supabase
      .from('rooms')
      .select('*')
      .eq('code', code)
      .single();
    if (!retry) {
      throw new Error('오늘의 점심 세션을 생성할 수 없습니다.');
    }
    return retry as LunchRoom;
  }

  return created as LunchRoom;
}
