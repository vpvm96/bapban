'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Crosshair,
  Flame,
  Swords,
  Crown,
  Sparkles,
  Zap,
  Flower2,
  Coffee,
  Utensils,
  Ban,
} from 'lucide-react';
import type { BanLog, LunchRoom } from '@/types/bapban';
import { getCategoryVisual, type CategoryVisual } from '@/lib/category-theme';

interface BanArenaViewProps {
  room: LunchRoom;
  currentUserId: string;
  isUpdating: boolean;
  onBanRestaurant: (restaurantId: string, isAuto?: boolean) => Promise<void>;
}

function SigilIcon({ sigil, className }: { sigil: CategoryVisual['sigil']; className?: string }) {
  switch (sigil) {
    case 'flame':
      return <Flame className={className} />;
    case 'blade':
      return <Swords className={className} />;
    case 'dragon':
      return <Utensils className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'bolt':
      return <Zap className={className} />;
    case 'lotus':
      return <Flower2 className={className} />;
    case 'cup':
      return <Coffee className={className} />;
    default:
      return <Sparkles className={className} />;
  }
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

  const bannedList = useMemo(
    () =>
      room.nominations
        .filter((n) => n.isBanned)
        .sort((a, b) => (a.banOrder ?? 0) - (b.banOrder ?? 0)),
    [room.nominations]
  );

  const [remainingSec, setRemainingSec] = useState<number>(room.turn_seconds);
  const [shakeKey, setShakeKey] = useState(0);
  const [activeBanner, setActiveBanner] = useState<BanLog | null>(null);
  const [shieldHitId, setShieldHitId] = useState<string | null>(null);

  const autoTriggeredTurnRef = useRef<string>('');
  const lastProcessedLogIdRef = useRef<string>(room.ban_logs[0]?.id ?? '');

  // Trigger dramatic LoL BAN impact effects whenever a new ban log arrives
  const latestLog = room.ban_logs[0];
  useEffect(() => {
    if (!latestLog || latestLog.id === lastProcessedLogIdRef.current) return;
    lastProcessedLogIdRef.current = latestLog.id;

    const showTimer = setTimeout(() => {
      setShakeKey((k) => k + 1);
      setActiveBanner(latestLog);
      if (latestLog.type === 'SHIELD_BREAK') {
        const hitNom = room.nominations.find(
          (n) => n.restaurant.name === latestLog.restaurantName
        );
        if (hitNom) setShieldHitId(hitNom.restaurant.id);
      }
    }, 0);

    const hideTimer = setTimeout(() => {
      setActiveBanner((curr) => (curr?.id === latestLog.id ? null : curr));
      setShieldHitId(null);
    }, 1600);

    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [latestLog, room.nominations]);

  // Countdown timer with auto-ban on timeout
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
    const timer = setInterval(updateTimer, 400);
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
  const isUrgent = remainingSec <= 5;

  return (
    <div key={shakeKey} className={`space-y-5 ${shakeKey > 0 ? 'animate-arena-shake' : ''}`}>
      {/* LoL-style Floating BAN Slash Announcement Overlay */}
      <AnimatePresence>
        {activeBanner && (
          <motion.div
            key={activeBanner.id}
            initial={{ opacity: 0, scale: 1.18, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4"
          >
            <div
              className={`relative overflow-hidden rounded border px-7 py-3 text-center shadow-[0_12px_40px_rgba(0,0,0,0.8)] backdrop-blur-md ${
                activeBanner.type === 'SHIELD_BREAK'
                  ? 'border-[#0AC8B9] bg-[#041826]/95'
                  : 'border-[#E84057] bg-[#1A070D]/95'
              }`}
            >
              <div
                className={`font-mono text-[10px] font-black uppercase tracking-[0.28em] ${
                  activeBanner.type === 'SHIELD_BREAK' ? 'text-[#0AC8B9]' : 'text-[#E84057]'
                }`}
              >
                {activeBanner.type === 'SHIELD_BREAK'
                  ? 'SHIELD SHATTERED'
                  : activeBanner.type === 'AUTO_BAN'
                    ? 'TIMEOUT AUTO-BAN'
                    : 'RESTAURANT BANNED'}
              </div>
              <div className="mt-0.5 text-lg font-black tracking-tight text-[#F0E6D2] sm:text-xl">
                <span className="text-[#C89B3C]">{activeBanner.actorName}</span>
                <span className="mx-2 text-sm text-[#8A95A5]">✕</span>
                <span>{activeBanner.restaurantName}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LCK Broadcast Style Turn & Timer Header */}
      <section
        className={`relative overflow-hidden rounded-lg border bg-[#091428]/95 p-5 transition-all sm:p-6 ${
          isMyTurn
            ? 'animate-turn-glow border-[#E84057]'
            : 'border-[#C89B3C]/40 shadow-[0_0_24px_rgba(0,0,0,0.5)]'
        }`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rotate-45 ${
                  isMyTurn ? 'bg-[#E84057]' : 'bg-[#C89B3C]'
                }`}
              />
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C89B3C]">
                PHASE 02 · SURVIVAL BAN · SURVIVORS {survivors.length}/{room.nominations.length}
              </p>
            </div>

            <h2 className="mt-2 text-2xl font-black tracking-tight text-[#F0E6D2] sm:text-3xl">
              {isMyTurn ? (
                <span className="text-[#FF5568]">
                  YOUR TURN — 제외할 식당 카드를 BAN 하세요!
                </span>
              ) : (
                <>
                  <span className="text-[#C89B3C]">
                    {currentTurnParticipant?.name ?? '팀원'}
                  </span>
                  님이 BAN 대상을 조준 중입니다...
                </>
              )}
            </h2>
          </div>

          {/* Dramatic Digital Timer */}
          <div className="flex items-center gap-3 self-end sm:self-center">
            <div className="text-right">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#8A95A5]">
                BAN TIMER
              </div>
              <div
                className={`font-mono text-4xl font-black leading-none tabular-nums sm:text-5xl ${
                  isUrgent ? 'animate-pulse text-[#FF4655]' : 'text-[#F0E6D2]'
                }`}
              >
                {String(remainingSec).padStart(2, '0')}
                <span className="ml-0.5 text-base font-bold text-[#8A95A5]">s</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center-Out Shrinking LCK Countdown Bar */}
        <div className="mt-5 flex h-2 w-full justify-center overflow-hidden rounded-full bg-[#010A13] p-[1px] ring-1 ring-[#24344D]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isUrgent
                ? 'bg-gradient-to-r from-[#FF4655] via-[#FF7A85] to-[#FF4655] shadow-[0_0_12px_#FF4655]'
                : isMyTurn
                  ? 'bg-gradient-to-r from-[#C83232] via-[#FF5568] to-[#C83232]'
                  : 'bg-gradient-to-r from-[#785A28] via-[#C89B3C] to-[#785A28]'
            }`}
            style={{ width: `${timerProgress}%` }}
          />
        </div>

        {/* Turn Order + LoL Ban Tray */}
        <div className="mt-4 flex flex-col gap-3 border-t border-[#1E2E47] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {room.turn_order.map((uid, idx) => {
              const p = room.participants.find((item) => item.id === uid);
              const isCurrent = idx === room.current_turn_index;
              return (
                <span
                  key={`${uid}-${idx}`}
                  className={`rounded border px-2.5 py-1 font-mono text-xs font-bold transition ${
                    isCurrent
                      ? 'border-[#E84057] bg-[#E84057] text-white shadow-[0_0_14px_rgba(232,64,87,0.5)]'
                      : 'border-[#24344D] bg-[#040D1A] text-[#7F8D9F]'
                  }`}
                >
                  {idx + 1}. {p?.name ?? '참가자'}
                </span>
              );
            })}
          </div>

          {/* Mini LoL Ban Tray */}
          {bannedList.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E84057]">
                BANNED
              </span>
              {bannedList.map((b) => (
                <span
                  key={b.restaurant.id}
                  title={`${b.restaurant.name} (by ${b.bannedBy})`}
                  className="inline-flex max-w-[96px] items-center gap-1 truncate rounded border border-[#E84057]/40 bg-[#1B0A10] px-2 py-0.5 text-[10px] font-semibold text-[#C97B84] line-through"
                >
                  <Ban className="h-2.5 w-2.5 shrink-0 text-[#E84057]" />
                  <span className="truncate">{b.restaurant.name}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Arena Champion Cards + Live Log */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="lg:col-span-3">
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
            {room.nominations.map((item) => {
              const canBan = isMyTurn && !item.isBanned && !isUpdating;
              const visual = getCategoryVisual(item.restaurant.category);
              const isShieldBreaking = shieldHitId === item.restaurant.id;

              return (
                <motion.div
                  key={item.restaurant.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: item.isBanned ? 0.97 : 1,
                  }}
                  whileHover={canBan ? { y: -6, scale: 1.02 } : undefined}
                  whileTap={canBan ? { scale: 0.96 } : undefined}
                  transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                  onClick={() => {
                    if (canBan) void onBanRestaurant(item.restaurant.id, false);
                  }}
                  className={`group relative flex flex-col overflow-hidden rounded-lg border transition-all ${
                    item.isBanned
                      ? 'border-[#3A1620] bg-[#060B12]'
                      : canBan
                        ? 'hex-sheen cursor-pointer border-[#C89B3C]/65 bg-[#091428] hover:border-[#FF4655] hover:shadow-[0_0_28px_rgba(232,64,87,0.4)]'
                        : 'border-[#2B3E58] bg-[#091428]'
                  }`}
                >
                  {/* Card Artwork Section (desaturates when banned) */}
                  <div
                    className={`relative flex h-28 flex-col justify-between overflow-hidden bg-gradient-to-br ${visual.gradient} p-3.5 transition-all duration-500 ${
                      item.isBanned ? 'brightness-40 grayscale contrast-125' : ''
                    }`}
                  >
                    <div
                      className="pointer-events-none absolute -right-4 -top-4 h-28 w-28 rounded-full border opacity-20"
                      style={{ borderColor: visual.accentHex }}
                    />

                    {/* Top Row: Sigil + Shield */}
                    <div className="relative z-10 flex items-start justify-between">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded border ${visual.ringClass} bg-[#010A13]/70`}
                        style={{ color: visual.accentHex }}
                      >
                        <SigilIcon sigil={visual.sigil} className="h-4.5 w-4.5" />
                      </div>

                      {!item.isBanned && item.shield > 0 ? (
                        <span
                          title="2명 이상 중복 추천! BAN 1회 방어 쉴드"
                          className="inline-flex items-center gap-1 rounded border border-[#0AC8B9] bg-[#0AC8B9]/20 px-2 py-0.5 font-mono text-[10px] font-black text-[#0AC8B9] shadow-[0_0_12px_rgba(10,200,185,0.4)]"
                        >
                          <Shield className="h-3 w-3" />
                          SHIELD {item.shield}
                        </span>
                      ) : (
                        <span className="rounded bg-[#010A13]/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#D4CCB8]">
                          도보 {item.restaurant.walkMinutes}분
                        </span>
                      )}
                    </div>

                    {/* Category Code */}
                    <div className="relative z-10 flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#C89B3C]">
                        {visual.code}
                      </span>
                      {!item.isBanned && item.shield > 0 && (
                        <span className="font-mono text-[10px] text-[#9AA6B8]">
                          {item.restaurant.walkMinutes}m
                        </span>
                      )}
                    </div>

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#091428] to-transparent" />
                  </div>

                  {/* Card Nameplate */}
                  <div
                    className={`relative flex flex-1 flex-col justify-between p-3.5 transition-all duration-500 ${
                      item.isBanned ? 'opacity-45 grayscale' : ''
                    }`}
                  >
                    <div>
                      <h3
                        className={`truncate text-base font-black tracking-tight ${
                          item.isBanned ? 'text-[#7F8D9F] line-through' : 'text-[#F0E6D2]'
                        }`}
                      >
                        {item.restaurant.name}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-[#8A95A5]">
                        {item.restaurant.category} · {item.restaurant.subCategory}
                      </p>
                    </div>

                    {/* Bottom Action Prompt on Hover when My Turn */}
                    <div className="mt-3 flex items-center justify-between border-t border-[#1D2D44] pt-2.5 text-[11px]">
                      <span className="truncate text-[#6B7A8F]">
                        {item.restaurant.tags.slice(0, 2).map((t) => `#${t}`).join(' ')}
                      </span>
                      {canBan && (
                        <span className="shrink-0 font-mono font-black tracking-wider text-[#FF4655] opacity-80 transition group-hover:opacity-100">
                          {item.shield > 0 ? 'BREAK' : 'BAN'} →
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Hover Targeting Reticle (My Turn Only) */}
                  {canBan && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#E84057]/0 opacity-0 transition-all duration-200 group-hover:bg-[#E84057]/12 group-hover:opacity-100">
                      <div className="relative flex items-center justify-center">
                        <div className="animate-spin-slow h-16 w-16 rounded-full border border-dashed border-[#FF4655]/85" />
                        <Crosshair className="absolute h-7 w-7 text-[#FF4655] drop-shadow-[0_0_10px_rgba(255,70,85,0.9)]" />
                      </div>
                    </div>
                  )}

                  {/* Shield Shatter Cyan Flash Overlay */}
                  {isShieldBreaking && (
                    <div className="animate-shield-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center border-2 border-[#0AC8B9] bg-[#0AC8B9]/25">
                      <span className="rounded border border-[#0AC8B9] bg-[#010A13]/90 px-3 py-1 font-mono text-xs font-black tracking-widest text-[#0AC8B9]">
                        SHIELD BROKEN
                      </span>
                    </div>
                  )}

                  {/* LoL-Style BAN Slash + Shockwave + Metallic Stamp Overlay */}
                  <AnimatePresence>
                    {item.isBanned && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden bg-[#160408]/45"
                      >
                        {/* Crimson Shockwave Ring */}
                        <motion.div
                          initial={{ scale: 0.2, opacity: 0.95 }}
                          animate={{ scale: 2.3, opacity: 0 }}
                          transition={{ duration: 0.55, ease: 'easeOut' }}
                          className="absolute h-24 w-24 rounded-full border-2 border-[#FF4655]"
                        />

                        {/* Diagonal Crimson Slash SVG */}
                        <svg
                          viewBox="0 0 200 240"
                          preserveAspectRatio="none"
                          className="absolute inset-0 h-full w-full"
                        >
                          <motion.line
                            x1="16"
                            y1="224"
                            x2="184"
                            y2="16"
                            stroke="#FF4655"
                            strokeWidth="4.5"
                            strokeLinecap="round"
                            initial={{ pathLength: 0, opacity: 0.95 }}
                            animate={{ pathLength: 1, opacity: 0.85 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                          />
                          <motion.line
                            x1="16"
                            y1="16"
                            x2="184"
                            y2="224"
                            stroke="#FF4655"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            initial={{ pathLength: 0, opacity: 0.7 }}
                            animate={{ pathLength: 1, opacity: 0.45 }}
                            transition={{ duration: 0.22, delay: 0.08, ease: 'easeOut' }}
                          />
                        </svg>

                        {/* Metallic BANNED Stamp */}
                        <motion.div
                          initial={{ scale: 2.4, opacity: 0, rotate: -18 }}
                          animate={{ scale: 1, opacity: 1, rotate: -8 }}
                          transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                          className="relative z-10 flex flex-col items-center"
                        >
                          <div className="rounded border-2 border-[#FF4655] bg-[#140508]/95 px-4 py-1 font-mono text-sm font-black tracking-[0.26em] text-[#FF4655] shadow-[0_0_24px_rgba(255,70,85,0.65)]">
                            BANNED
                          </div>
                          <span className="mt-1.5 rounded bg-[#010A13]/90 px-2 py-0.5 font-mono text-[10px] font-bold text-[#D4CCB8]">
                            by {item.bannedBy}
                          </span>
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Combat / Ban Feed Sidebar */}
        <aside className="rounded-lg border border-[#C89B3C]/30 bg-[#091428]/90 p-5">
          <div className="flex items-center justify-between border-b border-[#1E2E47] pb-3">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C89B3C]">
              BAN FEED
            </p>
            <span className="font-mono text-[10px] text-[#7F8D9F]">
              {room.ban_logs.length} EVENTS
            </span>
          </div>

          <div className="mt-3 max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
            {room.ban_logs.length === 0 ? (
              <p className="py-12 text-center font-mono text-xs text-[#5B687A]">
                WAITING FOR FIRST BAN...
              </p>
            ) : (
              room.ban_logs.map((log) => (
                <motion.div
                  key={log.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={`rounded border px-3 py-2.5 text-xs ${
                    log.type === 'SHIELD_BREAK'
                      ? 'border-[#0AC8B9]/35 bg-[#051B28]'
                      : 'border-[#E84057]/30 bg-[#170910]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#F0E6D2]">{log.actorName}</span>
                    <span
                      className={`font-mono text-[9px] font-black uppercase tracking-wider ${
                        log.type === 'SHIELD_BREAK' ? 'text-[#0AC8B9]' : 'text-[#FF4655]'
                      }`}
                    >
                      {log.type === 'SHIELD_BREAK'
                        ? 'SHIELD'
                        : log.type === 'AUTO_BAN'
                          ? 'AUTO'
                          : 'BAN'}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-bold text-[#C89B3C]">
                    {log.restaurantName}
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
