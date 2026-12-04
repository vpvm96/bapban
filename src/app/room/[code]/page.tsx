'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Volume2, VolumeX, Swords } from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { applyBanToRoom, buildNominations, generateUserId, shuffleArray } from '@/lib/game-engine';
import { playBanSound, playShieldBreakSound } from '@/lib/sound';
import { LobbyView } from '@/components/LobbyView';
import { DraftView } from '@/components/DraftView';
import { BanArenaView } from '@/components/BanArenaView';
import { ResultView } from '@/components/ResultView';
import type { LunchRoom, Restaurant } from '@/types/bapban';

function RoomPageContent() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = (params?.code ?? '').toUpperCase();

  const [room, setRoom] = useState<LunchRoom | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [userId, setUserId] = useState('');
  const [nickname, setNickname] = useState('');
  const [needsNickname, setNeedsNickname] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [apiMode, setApiMode] = useState<'kakao' | 'demo'>('demo');
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());

  const [muted, setMuted] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const prevLogCountRef = useRef<number>(0);
  const historySavedRef = useRef<string>('');

  // Load or initialize user identity
  useEffect(() => {
    const initIdentity = async () => {
      let storedId = localStorage.getItem('bapban_user_id');
      if (!storedId) {
        storedId = generateUserId();
        localStorage.setItem('bapban_user_id', storedId);
      }
      setUserId(storedId);

      const storedName = localStorage.getItem('bapban_nickname');
      if (storedName) {
        setNickname(storedName);
      } else {
        setNeedsNickname(true);
      }
    };
    void initIdentity();
  }, []);

  // Fetch room + subscribe to realtime updates
  useEffect(() => {
    if (!roomCode || !isSupabaseConfigured) return;

    const supabase = getSupabaseClient();

    const fetchRoom = async () => {
      const { data, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', roomCode)
        .maybeSingle();

      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      const loadedRoom = data as LunchRoom;
      setRoom(loadedRoom);
      prevLogCountRef.current = loadedRoom.ban_logs?.length ?? 0;
      setLoading(false);
    };

    void fetchRoom();

    const channel = supabase
      .channel(`bapban-room-${roomCode}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rooms',
          filter: `code=eq.${roomCode}`,
        },
        (payload) => {
          const updated = payload.new as LunchRoom;
          const nextLogCount = updated.ban_logs?.length ?? 0;
          if (nextLogCount > prevLogCountRef.current && updated.ban_logs?.[0]) {
            const latest = updated.ban_logs[0];
            if (latest.type === 'SHIELD_BREAK') {
              playShieldBreakSound(muted);
            } else {
              playBanSound(muted);
            }
          }
          prevLogCountRef.current = nextLogCount;
          setRoom(updated);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomCode, muted]);

  // Auto-join room when identity & room are ready
  useEffect(() => {
    if (!room || !userId || !nickname || !isSupabaseConfigured) return;
    const alreadyJoined = room.participants.some((p) => p.id === userId);
    if (alreadyJoined) return;

    const joinRoom = async () => {
      const supabase = getSupabaseClient();
      const nextParticipants = [
        ...room.participants,
        {
          id: userId,
          name: nickname,
          isHost: false,
          ready: false,
          pickedIds: [],
        },
      ];
      await supabase
        .from('rooms')
        .update({
          participants: nextParticipants,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id);
    };

    void joinRoom();
  }, [room, userId, nickname]);

  const roomId = room?.id;
  const officeX = room?.office_x;
  const officeY = room?.office_y;
  const officeRadius = room?.office_radius;

  // Load nearby restaurants + hidden blacklist when room is available
  useEffect(() => {
    if (!roomId || officeX === undefined || officeY === undefined || officeRadius === undefined) {
      return;
    }

    const loadRestaurantsAndHidden = async () => {
      try {
        const res = await fetch(
          `/api/restaurants/nearby?x=${officeX}&y=${officeY}&radius=${officeRadius}`
        );
        const data = (await res.json()) as {
          mode: 'kakao' | 'demo';
          restaurants: Restaurant[];
        };
        setApiMode(data.mode);
        setRestaurants(data.restaurants ?? []);
      } catch {
        // Keep empty on failure
      }

      if (isSupabaseConfigured) {
        try {
          const supabase = getSupabaseClient();
          const { data } = await supabase.from('hidden_restaurants').select('kakao_id');
          if (data) {
            setHiddenIds(new Set(data.map((row) => String(row.kakao_id))));
          }
        } catch {
          // Ignore
        }
      }
    };

    void loadRestaurantsAndHidden();
  }, [roomId, officeX, officeY, officeRadius]);

  // Save winner to lunch_history once (host only)
  useEffect(() => {
    if (!room || room.phase !== 'RESULT' || !room.winner || room.host_id !== userId) return;
    const saveKey = `${room.id}-${room.winner.restaurant.id}-${room.ban_logs.length}`;
    if (historySavedRef.current === saveKey) return;
    historySavedRef.current = saveKey;

    const recordHistory = async () => {
      try {
        const supabase = getSupabaseClient();
        await supabase.from('lunch_history').insert({
          room_code: room.code,
          restaurant_id: room.winner!.restaurant.id,
          restaurant_name: room.winner!.restaurant.name,
          category: room.winner!.restaurant.category,
          nominated_by: room.winner!.nominatedBy,
        });
      } catch {
        // Ignore history logging error
      }
    };

    void recordHistory();
  }, [room, userId]);

  const restaurantMap = useMemo(() => {
    const map = new Map<string, Restaurant>();
    restaurants.forEach((r) => map.set(r.id, r));
    return map;
  }, [restaurants]);

  const handleConfirmNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nicknameInput.trim();
    if (!clean) return;
    localStorage.setItem('bapban_nickname', clean);
    setNickname(clean);
    setNeedsNickname(false);
  };

  const handleStartDraft = async () => {
    if (!room) return;
    setIsUpdating(true);
    try {
      const supabase = getSupabaseClient();
      await supabase
        .from('rooms')
        .update({
          phase: 'DRAFT',
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSavePicks = async (pickedIds: string[], ready: boolean) => {
    if (!room || !userId) return;
    setIsUpdating(true);
    try {
      const supabase = getSupabaseClient();
      const { data: latest } = await supabase
        .from('rooms')
        .select('participants')
        .eq('id', room.id)
        .single();

      const currentParticipants = (latest?.participants ?? room.participants) as LunchRoom['participants'];
      const nextParticipants = currentParticipants.map((p) =>
        p.id === userId ? { ...p, pickedIds, ready } : p
      );

      await supabase
        .from('rooms')
        .update({
          participants: nextParticipants,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleHideRestaurant = async (restaurant: Restaurant) => {
    setHiddenIds((prev) => new Set(prev).add(restaurant.id));
    if (!isSupabaseConfigured) return;
    try {
      const supabase = getSupabaseClient();
      await supabase.from('hidden_restaurants').upsert({
        kakao_id: restaurant.id,
        name: restaurant.name,
        hidden_by: nickname || '팀원',
      });
    } catch {
      // Ignore
    }
  };

  const handleUnhideAll = async () => {
    setHiddenIds(new Set());
    if (!isSupabaseConfigured) return;
    try {
      const supabase = getSupabaseClient();
      await supabase.from('hidden_restaurants').delete().neq('kakao_id', '');
    } catch {
      // Ignore
    }
  };

  const handleStartBanPhase = async () => {
    if (!room) return;
    setIsUpdating(true);
    try {
      const supabase = getSupabaseClient();
      const nominations = buildNominations(room.participants, restaurantMap, room.shield_enabled);

      if (nominations.length === 0) return;

      if (nominations.length === 1) {
        await supabase
          .from('rooms')
          .update({
            nominations,
            phase: 'RESULT',
            winner: nominations[0],
            updated_at: new Date().toISOString(),
          })
          .eq('id', room.id);
        return;
      }

      const turnOrder = shuffleArray(room.participants.map((p) => p.id));

      await supabase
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
        .eq('id', room.id);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleBanRestaurant = useCallback(
    async (restaurantId: string, isAuto = false) => {
      if (!room) return;
      setIsUpdating(true);
      try {
        const supabase = getSupabaseClient();
        const activeUserId = room.turn_order[room.current_turn_index];
        const activeUser = room.participants.find((p) => p.id === activeUserId);
        const actorName = activeUser?.name ?? nickname ?? '팀원';

        const nextState = applyBanToRoom(room, actorName, restaurantId, isAuto);

        await supabase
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
          .eq('id', room.id);
      } finally {
        setIsUpdating(false);
      }
    },
    [room, nickname]
  );

  const handleRematch = async () => {
    if (!room) return;
    setIsUpdating(true);
    try {
      const supabase = getSupabaseClient();
      const resetParticipants = room.participants.map((p) => ({
        ...p,
        ready: false,
        pickedIds: [],
      }));

      await supabase
        .from('rooms')
        .update({
          phase: 'DRAFT',
          participants: resetParticipants,
          nominations: [],
          turn_order: [],
          current_turn_index: 0,
          turn_started_at: null,
          ban_logs: [],
          winner: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', room.id);
    } finally {
      setIsUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
        밴픽 아레나에 입장하는 중...
      </div>
    );
  }

  if (notFound || !room) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h2 className="text-2xl font-bold text-white">방을 찾을 수 없습니다 ({roomCode})</h2>
        <p className="text-sm text-slate-400">방 코드를 다시 확인하거나 새 방을 만들어 주세요.</p>
        <button
          type="button"
          onClick={() => router.push('/')}
          className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          홈으로 돌아가기
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-14">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-400 transition hover:text-white"
              aria-label="홈으로"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2">
              <Swords className="h-5 w-5 text-rose-400" />
              <span className="text-lg font-black tracking-tight text-white">BapBan</span>
              <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                #{room.code}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {nickname && (
              <span className="hidden rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 sm:inline-block">
                {nickname}
              </span>
            )}
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 transition hover:border-slate-700 hover:text-white"
              aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
              title={muted ? '효과음 켜기' : '효과음 끄기'}
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Arena Content */}
      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {room.phase === 'LOBBY' && (
          <LobbyView
            room={room}
            currentUserId={userId}
            onStartDraft={() => void handleStartDraft()}
            isUpdating={isUpdating}
          />
        )}

        {room.phase === 'DRAFT' && (
          <DraftView
            room={room}
            currentUserId={userId}
            restaurants={restaurants}
            hiddenIds={hiddenIds}
            apiMode={apiMode}
            muted={muted}
            isUpdating={isUpdating}
            onSavePicks={handleSavePicks}
            onHideRestaurant={handleHideRestaurant}
            onUnhideAll={handleUnhideAll}
            onStartBanPhase={handleStartBanPhase}
          />
        )}

        {room.phase === 'BAN' && (
          <BanArenaView
            room={room}
            currentUserId={userId}
            isUpdating={isUpdating}
            onBanRestaurant={handleBanRestaurant}
          />
        )}

        {room.phase === 'RESULT' && (
          <ResultView
            room={room}
            currentUserId={userId}
            muted={muted}
            isUpdating={isUpdating}
            onRematch={handleRematch}
          />
        )}
      </main>

      {/* Nickname Prompt Modal for Direct Link Visitors */}
      {needsNickname && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmNickname}
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <h3 className="text-lg font-bold text-white">점심 밴픽에 참여하세요!</h3>
            <p className="mt-1 text-xs text-slate-400">
              방 <span className="font-mono font-bold text-amber-300">#{room.code}</span>에서 사용할 닉네임을 입력해 주세요.
            </p>
            <input
              type="text"
              autoFocus
              maxLength={12}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="예: 레오, 민수"
              className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm font-semibold text-white outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 py-3 text-sm font-extrabold text-slate-950"
            >
              입장하기
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          밴픽 아레나에 입장하는 중...
        </div>
      }
    >
      <RoomPageContent />
    </Suspense>
  );
}
