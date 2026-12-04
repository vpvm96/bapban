'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, Skull, Timer, MapPin, Flame, Crosshair } from 'lucide-react';
import type { LunchRoom } from '@/types/bapban';

interface BanArenaViewProps {
  room: LunchRoom;
  currentUserId: string;
  isUpdating: boolean;
  onBanRestaurant: (restaurantId: string, isAuto?: boolean) => Promise<void>;
}

export function BanArenaView({
  room,
  currentUserId,
  isUpdating,
  onBanRestaurant,
}: BanArenaViewProps) {
  const currentTurnUserId = room.turn_order[room.current_turn_index] ?? '';
  const currentTurnParticipant = room.participants.find((p) => p.id === currentTurnUserId);
  const isMyTurn = currentTurnUserId === currentUserId;
  const isHost = room.host_id === currentUserId;

  const survivors = useMemo(
    () => room.nominations.filter((n) => !n.isBanned),
    [room.nominations]
  );

  const [remainingSec, setRemainingSec] = useState<number>(room.turn_seconds);
  const autoTriggeredTurnRef = useRef<string>('');

  // Turn countdown timer
  useEffect(() => {
    if (!room.turn_started_at || room.phase !== 'BAN') return;

    const updateTimer = () => {
      const elapsed = Math.floor((Date.now() - new Date(room.turn_started_at!).getTime()) / 1000);
      const left = Math.max(0, room.turn_seconds - elapsed);
      setRemainingSec(left);

      // Auto-ban on timeout (triggered by active turn user or host as fallback)
      const turnKey = `${room.current_turn_index}-${room.turn_started_at}`;
      if (left === 0 && (isMyTurn || isHost) && autoTriggeredTurnRef.current !== turnKey) {
        if (survivors.length > 1) {
          autoTriggeredTurnRef.current = turnKey;
          const randomTarget = survivors[Math.floor(Math.random() * survivors.length)];
          if (randomTarget) {
            void onBanRestaurant(randomTarget.restaurant.id, true);
          }
        }
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 500);
    return () => clearInterval(timer);
  }, [
    room.turn_started_at,
    room.turn_seconds,
    room.phase,
    room.current_turn_index,
    isMyTurn,
    isHost,
    survivors,
    onBanRestaurant,
  ]);

  const timerProgress = Math.max(0, Math.min(100, (remainingSec / room.turn_seconds) * 100));

  return (
    <div className="space-y-6">
      {/* Esports Turn Banner */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-5 transition-all ${
          isMyTurn
            ? 'border-rose-500 bg-gradient-to-r from-rose-950/90 via-slate-900 to-rose-950/90 shadow-2xl shadow-rose-500/20'
            : 'border-slate-800 bg-slate-900/80'
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
                <Skull className="h-3.5 w-3.5" />
                SURVIVAL BAN · 생존 {survivors.length} / {room.nominations.length}
              </span>
              {isMyTurn && (
                <span className="animate-pulse rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  YOUR TURN
                </span>
              )}
            </div>

            <h2 className="mt-2 text-2xl font-extrabold text-white">
              {isMyTurn ? (
                <span className="text-rose-400">당신의 차례! 제외할 식당 1곳을 BAN하세요</span>
              ) : (
                <>
                  <span className="text-amber-400">{currentTurnParticipant?.name ?? '팀원'}</span>
                  님이 BAN할 식당을 고르는 중...
                </>
              )}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-2xl font-black ${
                remainingSec <= 5
                  ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                  : 'border-slate-700 bg-slate-950 text-white'
              }`}
            >
              <Timer className="h-5 w-5 text-rose-400" />
              {String(remainingSec).padStart(2, '0')}s
            </div>
          </div>
        </div>

        {/* Countdown Progress Bar */}
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-500 ${
              remainingSec <= 5 ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-400 to-rose-500'
            }`}
            style={{ width: `${timerProgress}%` }}
          />
        </div>

        {/* Turn Order Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">BAN 순서:</span>
          {room.turn_order.map((uid, idx) => {
            const p = room.participants.find((item) => item.id === uid);
            const isCurrent = idx === room.current_turn_index;
            return (
              <span
                key={`${uid}-${idx}`}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  isCurrent
                    ? 'bg-rose-500 text-white shadow shadow-rose-500/40'
                    : 'border border-slate-800 bg-slate-950/70 text-slate-400'
                }`}
              >
                {idx + 1}. {p?.name ?? '참가자'}
              </span>
            );
          })}
        </div>
      </div>

      {/* Main Layout: Cards + Live Ban Feed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="lg:col-span-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {room.nominations.map((item) => {
              const canBan = isMyTurn && !item.isBanned && !isUpdating;

              return (
                <motion.div
                  key={item.restaurant.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{
                    opacity: item.isBanned ? 0.55 : 1,
                    scale: item.isBanned ? 0.97 : 1,
                  }}
                  transition={{ duration: 0.25 }}
                  onClick={() => {
                    if (canBan) void onBanRestaurant(item.restaurant.id, false);
                  }}
                  className={`group relative overflow-hidden rounded-2xl border p-4 transition-all ${
                    item.isBanned
                      ? 'border-slate-800 bg-slate-950/80 grayscale'
                      : canBan
                        ? 'cursor-pointer border-slate-700 bg-slate-900/90 hover:-translate-y-1 hover:border-rose-500 hover:shadow-xl hover:shadow-rose-500/20'
                        : 'border-slate-800 bg-slate-900/80'
                  }`}
                >
                  {/* Shield Badge */}
                  {!item.isBanned && item.shield > 0 && (
                    <div className="mb-2 inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                      <Shield className="h-3 w-3" />
                      SHIELD x{item.shield} (중복 추천)
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-white">{item.restaurant.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {item.restaurant.category} · {item.restaurant.subCategory}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.restaurant.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] text-slate-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-amber-400" />
                      도보 {item.restaurant.walkMinutes}분
                    </span>
                    {!item.isBanned && canBan && (
                      <span className="inline-flex items-center gap-1 font-bold text-rose-400 opacity-0 transition group-hover:opacity-100">
                        <Crosshair className="h-3.5 w-3.5" />
                        {item.shield > 0 ? '쉴드 깨기' : 'BAN 하기'}
                      </span>
                    )}
                  </div>

                  {/* BANNED Stamp Overlay */}
                  <AnimatePresence>
                    {item.isBanned && (
                      <motion.div
                        initial={{ scale: 2.2, opacity: 0, rotate: -18 }}
                        animate={{ scale: 1, opacity: 1, rotate: -12 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-slate-950/60"
                      >
                        <div className="rounded-lg border-4 border-rose-500 bg-rose-950/90 px-4 py-1 text-xl font-black tracking-widest text-rose-400 shadow-lg">
                          BANNED
                        </div>
                        <span className="mt-1.5 rounded bg-slate-950/90 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                          by {item.bannedBy} (#{item.banOrder})
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Live Ban Log Feed */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Flame className="h-4 w-4 text-rose-400" />
            실시간 밴픽 중계
          </h3>
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {room.ban_logs.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                첫 번째 BAN을 기다리는 중...
              </p>
            ) : (
              room.ban_logs.map((log) => (
                <div
                  key={log.id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    log.type === 'SHIELD_BREAK'
                      ? 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                      : 'border-rose-500/20 bg-rose-500/10 text-rose-100'
                  }`}
                >
                  <span className="font-bold text-white">{log.actorName}</span>님이{' '}
                  <span className="font-bold text-amber-300">{log.restaurantName}</span>
                  {log.type === 'SHIELD_BREAK'
                    ? '의 쉴드를 깨뜨렸습니다!'
                    : log.type === 'AUTO_BAN'
                      ? '을(를) 시간 초과로 자동 BAN 했습니다.'
                      : '을(를) BAN 했습니다!'}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
