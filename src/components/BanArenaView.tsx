'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield } from 'lucide-react';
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

  const survivors = useMemo(
    () => room.nominations.filter((n) => !n.isBanned),
    [room.nominations]
  );

  const [remainingSec, setRemainingSec] = useState<number>(room.turn_seconds);
  const autoTriggeredTurnRef = useRef<string>('');

  useEffect(() => {
    if (!room.turn_started_at || room.phase !== 'BAN') return;

    const updateTimer = () => {
      const elapsed = Math.floor((Date.now() - new Date(room.turn_started_at!).getTime()) / 1000);
      const left = Math.max(0, room.turn_seconds - elapsed);
      setRemainingSec(left);

      const turnKey = `${room.current_turn_index}-${room.turn_started_at}`;
      if (left === 0 && autoTriggeredTurnRef.current !== turnKey) {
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
    survivors,
    onBanRestaurant,
  ]);

  const timerProgress = Math.max(0, Math.min(100, (remainingSec / room.turn_seconds) * 100));

  return (
    <div className="space-y-6">
      {/* Turn Status Header */}
      <section
        className={`rounded-2xl border p-6 transition-colors ${
          isMyTurn
            ? 'border-[#D93829] bg-white ring-1 ring-[#D93829]'
            : 'border-[#E4E2DA] bg-white'
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6E6D68]">
              STEP 02 · SURVIVAL BAN · 남은 식당 {survivors.length}/{room.nominations.length}
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
              {isMyTurn ? (
                <span className="text-[#D93829]">내 차례입니다 — 제외할 식당 1곳을 고르세요</span>
              ) : (
                <>
                  <span className="underline decoration-[#D93829] decoration-2 underline-offset-4">
                    {currentTurnParticipant?.name ?? '팀원'}
                  </span>
                  님이 BAN을 선택하고 있습니다
                </>
              )}
            </h2>
          </div>

          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
            <span className="text-xs uppercase tracking-wider text-[#6E6D68]">TIME</span>
            <span
              className={`text-4xl font-bold ${
                remainingSec <= 5 ? 'text-[#D93829]' : 'text-[#141413]'
              }`}
            >
              {String(remainingSec).padStart(2, '0')}
            </span>
            <span className="text-sm text-[#6E6D68]">s</span>
          </div>
        </div>

        {/* Thin Editorial Progress Bar */}
        <div className="mt-5 h-[3px] w-full overflow-hidden rounded-full bg-[#ECEAE2]">
          <div
            className="h-full bg-[#D93829] transition-all duration-500"
            style={{ width: `${timerProgress}%` }}
          />
        </div>

        {/* Turn Order Queue */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {room.turn_order.map((uid, idx) => {
            const p = room.participants.find((item) => item.id === uid);
            const isCurrent = idx === room.current_turn_index;
            return (
              <span
                key={`${uid}-${idx}`}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  isCurrent
                    ? 'bg-[#D93829] text-white'
                    : 'bg-[#F6F5F0] text-[#6E6D68]'
                }`}
              >
                {idx + 1}. {p?.name ?? '참가자'}
              </span>
            );
          })}
        </div>
      </section>

      {/* Main Arena + Timeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="lg:col-span-3">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {room.nominations.map((item) => {
              const canBan = isMyTurn && !item.isBanned && !isUpdating;

              return (
                <motion.div
                  key={item.restaurant.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: item.isBanned ? 0.55 : 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => {
                    if (canBan) void onBanRestaurant(item.restaurant.id, false);
                  }}
                  className={`group relative overflow-hidden rounded-xl border p-5 transition-all ${
                    item.isBanned
                      ? 'border-[#E8E6DF] bg-[#F1F0EA]'
                      : canBan
                        ? 'cursor-pointer border-[#D4D1C7] bg-white hover:-translate-y-0.5 hover:border-[#D93829]'
                        : 'border-[#E4E2DA] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3
                        className={`truncate text-base font-bold tracking-tight ${
                          item.isBanned ? 'text-[#8C8B85] line-through' : 'text-[#141413]'
                        }`}
                      >
                        {item.restaurant.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#6E6D68]">
                        {item.restaurant.category} · {item.restaurant.subCategory}
                      </p>
                    </div>

                    {!item.isBanned && item.shield > 0 && (
                      <span
                        title="2명 이상 중복 추천된 식당으로 BAN을 1회 버팁니다"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#141413] px-2 py-0.5 font-mono text-[10px] font-bold text-[#141413]"
                      >
                        <Shield className="h-3 w-3" />
                        {item.shield}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs text-[#6E6D68]">
                    <span className="font-mono text-[11px] tabular-nums">
                      도보 {item.restaurant.walkMinutes}분
                    </span>
                    {canBan && (
                      <span className="font-semibold text-[#D93829] opacity-0 transition group-hover:opacity-100">
                        {item.shield > 0 ? '쉴드 깨기 →' : 'BAN →'}
                      </span>
                    )}
                  </div>

                  {/* Ink Stamp Overlay */}
                  <AnimatePresence>
                    {item.isBanned && (
                      <motion.div
                        initial={{ scale: 1.8, opacity: 0, rotate: -14 }}
                        animate={{ scale: 1, opacity: 1, rotate: -8 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
                      >
                        <div className="rounded border-2 border-[#D93829] bg-[#F6F5F0]/90 px-3.5 py-0.5 font-mono text-sm font-black tracking-[0.2em] text-[#D93829]">
                          BANNED
                        </div>
                        <span className="mt-1 text-[11px] font-medium text-[#6E6D68]">
                          by {item.bannedBy}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Minimal Ban Timeline */}
        <aside className="rounded-2xl border border-[#E4E2DA] bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6E6D68]">
            BAN LOG
          </p>
          <div className="mt-3 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
            {room.ban_logs.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#9B9A94]">
                아직 BAN된 식당이 없습니다.
              </p>
            ) : (
              room.ban_logs.map((log) => (
                <div
                  key={log.id}
                  className="border-b border-[#F0EFE9] pb-2.5 text-xs leading-relaxed last:border-none"
                >
                  <span className="font-semibold text-[#141413]">{log.actorName}</span>
                  <span className="text-[#6E6D68]"> → </span>
                  <span className="font-semibold text-[#D93829]">{log.restaurantName}</span>
                  <p className="mt-0.5 text-[11px] text-[#8C8B85]">
                    {log.type === 'SHIELD_BREAK'
                      ? '중복 추천 쉴드 파괴'
                      : log.type === 'AUTO_BAN'
                        ? '시간 초과 자동 제외'
                        : '제외됨'}
                  </p>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
