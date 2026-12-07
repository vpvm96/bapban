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
  Lock,
  X,
} from 'lucide-react';
import type { BanLog, LunchRoom, NominationItem, Participant } from '@/types/bapban';
import { getCategoryVisual, type CategoryVisual } from '@/lib/category-theme';
import { playPickSound } from '@/lib/sound';

interface BanArenaViewProps {
  room: LunchRoom;
  currentUserId: string;
  muted: boolean;
  isUpdating: boolean;
  onBanRestaurant: (restaurantId: string, isAuto?: boolean) => Promise<void>;
}

interface CenterBanEvent {
  log: BanLog;
  nomination?: NominationItem;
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

interface PlayerSideSlotProps {
  side: 'blue' | 'red';
  turnIndex: number;
  participant?: Participant;
  isCurrentTurn: boolean;
  isMe: boolean;
  picks: NominationItem[];
  bannedByUser: BanLog[];
  targetingName?: string;
}

function PlayerSideSlot({
  side,
  turnIndex,
  participant,
  isCurrentTurn,
  isMe,
  picks,
  bannedByUser,
  targetingName,
}: PlayerSideSlotProps) {
  const isBlue = side === 'blue';
  const accentBorder = isCurrentTurn
    ? 'border-[#E84057] shadow-[0_0_24px_rgba(232,64,87,0.35)]'
    : isBlue
      ? 'border-[#0AC8B9]/35'
      : 'border-[#C89B3C]/35';

  const sideBarColor = isCurrentTurn
    ? 'bg-[#E84057]'
    : isBlue
      ? 'bg-[#0AC8B9]'
      : 'bg-[#C89B3C]';

  const name = participant?.name ?? '참가자';
  const initial = name.slice(0, 1).toUpperCase();

  return (
    <motion.div
      layout
      animate={{ scale: isCurrentTurn ? 1.02 : 1 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className={`relative overflow-hidden rounded-lg border bg-[#091428]/95 p-3 transition-colors ${accentBorder}`}
    >
      {/* Left or Right Team Accent Edge */}
      <div
        className={`absolute inset-y-0 w-1 ${sideBarColor} ${isBlue ? 'left-0' : 'right-0'}`}
      />

      {/* Player Header */}
      <div className={`flex items-center gap-2.5 ${isBlue ? 'pl-1.5' : 'flex-row-reverse pr-1.5 text-right'}`}>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-mono text-sm font-black ${
            isCurrentTurn
              ? 'border-[#FF4655] bg-[#2A0B14] text-[#FF4655]'
              : isBlue
                ? 'border-[#0AC8B9]/60 bg-[#051B28] text-[#0AC8B9]'
                : 'border-[#C89B3C]/60 bg-[#1B1609] text-[#C89B3C]'
          }`}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <div className={`flex items-center gap-1.5 ${isBlue ? '' : 'justify-end'}`}>
            <span className="font-mono text-[10px] font-bold text-[#6B7A8F]">
              #{String(turnIndex + 1).padStart(2, '0')}
            </span>
            <span className="truncate text-sm font-black text-[#F0E6D2]">{name}</span>
            {isMe && (
              <span className="rounded bg-[#0AC8B9]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#0AC8B9]">
                YOU
              </span>
            )}
          </div>
          <div className="mt-0.5 font-mono text-[10px] font-bold uppercase tracking-wider">
            {isCurrentTurn ? (
              <span className="animate-pulse text-[#FF4655]">
                {targetingName ? `LOCKING: ${targetingName}` : 'BANNING NOW'}
              </span>
            ) : (
              <span className="text-[#5B687A]">
                PICKS {picks.filter((p) => !p.isBanned).length}/{picks.length}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* User's Drafted Picks (What this player brought to the arena) */}
      <div className="mt-2.5 space-y-1.5 border-t border-[#18263C] pt-2.5">
        <div className={`flex items-center justify-between text-[9px] font-mono font-bold uppercase tracking-widest text-[#7F8D9F] ${isBlue ? '' : 'flex-row-reverse'}`}>
          <span>MY PICKS</span>
          <span>{picks.length}</span>
        </div>

        {picks.length === 0 ? (
          <div className="rounded border border-dashed border-[#1E2E47] py-1.5 text-center font-mono text-[10px] text-[#475569]">
            NO PICKS
          </div>
        ) : (
          <div className="space-y-1">
            {picks.map((pick) => {
              const visual = getCategoryVisual(pick.restaurant.category);
              return (
                <div
                  key={pick.restaurant.id}
                  className={`flex items-center gap-2 rounded border px-2 py-1.5 text-xs transition ${
                    pick.isBanned
                      ? 'border-[#3A1620] bg-[#0B0609] opacity-55 grayscale'
                      : 'border-[#24344D] bg-[#050E1D]'
                  }`}
                >
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border ${visual.ringClass} bg-[#010A13]/80`}
                    style={{ color: pick.isBanned ? '#6B7A8F' : visual.accentHex }}
                  >
                    <SigilIcon sigil={visual.sigil} className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-[11px] font-bold ${
                        pick.isBanned ? 'text-[#7F8D9F] line-through' : 'text-[#F0E6D2]'
                      }`}
                    >
                      {pick.restaurant.name}
                    </div>
                  </div>
                  {pick.isBanned ? (
                    <X className="h-3.5 w-3.5 shrink-0 text-[#E84057]" />
                  ) : pick.shield > 0 ? (
                    <span className="inline-flex items-center gap-0.5 font-mono text-[9px] font-black text-[#0AC8B9]">
                      <Shield className="h-2.5 w-2.5" />
                      {pick.shield}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bans Executed by This Player */}
      {bannedByUser.length > 0 && (
        <div className="mt-2 border-t border-[#18263C] pt-2">
          <div className={`mb-1 flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-widest text-[#E84057] ${isBlue ? '' : 'flex-row-reverse'}`}>
            <span>BANNED</span>
            <span>{bannedByUser.length}</span>
          </div>
          <div className={`flex flex-wrap gap-1 ${isBlue ? '' : 'justify-end'}`}>
            {bannedByUser.map((log) => (
              <span
                key={log.id}
                className="inline-flex max-w-[110px] items-center gap-1 truncate rounded border border-[#E84057]/40 bg-[#1B0910] px-1.5 py-0.5 text-[10px] font-semibold text-[#E2909A] line-through"
              >
                <Ban className="h-2.5 w-2.5 shrink-0 text-[#E84057]" />
                <span className="truncate">{log.restaurantName}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

export function BanArenaView({
  room,
  currentUserId,
  muted,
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

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(room.turn_seconds);
  const [shakeKey, setShakeKey] = useState(0);
  const [centerBanEvent, setCenterBanEvent] = useState<CenterBanEvent | null>(null);
  const [shieldHitId, setShieldHitId] = useState<string | null>(null);

  const autoTriggeredTurnRef = useRef<string>('');
  const lastProcessedLogIdRef = useRef<string>(room.ban_logs[0]?.id ?? '');

  // Split turn order into LoL-style Blue Side (left) & Red Side (right)
  const { leftLane, rightLane } = useMemo(() => {
    const left: Array<{ uid: string; idx: number }> = [];
    const right: Array<{ uid: string; idx: number }> = [];
    room.turn_order.forEach((uid, idx) => {
      if (idx % 2 === 0) left.push({ uid, idx });
      else right.push({ uid, idx });
    });
    return { leftLane: left, rightLane: right };
  }, [room.turn_order]);

  // Clear pre-selected target if it gets banned or turn changes
  const activeSelectedNomination = useMemo(() => {
    if (!isMyTurn || !selectedTargetId) return null;
    return survivors.find((n) => n.restaurant.id === selectedTargetId) ?? null;
  }, [isMyTurn, selectedTargetId, survivors]);

  // Trigger dramatic Center-Stage LoL BAN impact whenever a new ban log arrives
  const latestLog = room.ban_logs[0];
  useEffect(() => {
    if (!latestLog || latestLog.id === lastProcessedLogIdRef.current) return;
    lastProcessedLogIdRef.current = latestLog.id;

    const matchedNom = room.nominations.find(
      (n) => n.restaurant.id === latestLog.restaurantId || n.restaurant.name === latestLog.restaurantName
    );

    const showTimer = setTimeout(() => {
      setShakeKey((k) => k + 1);
      setCenterBanEvent({ log: latestLog, nomination: matchedNom });
      if (latestLog.type === 'SHIELD_BREAK' && matchedNom) {
        setShieldHitId(matchedNom.restaurant.id);
      }
    }, 0);

    const hideTimer = setTimeout(() => {
      setCenterBanEvent((curr) => (curr?.log.id === latestLog.id ? null : curr));
      setShieldHitId(null);
    }, 1850);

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

  const handleSelectCard = (restaurantId: string) => {
    if (!isMyTurn || isUpdating) return;
    playPickSound(muted);
    setSelectedTargetId((prev) => (prev === restaurantId ? null : restaurantId));
  };

  const handleConfirmBan = async () => {
    if (!activeSelectedNomination || isUpdating) return;
    const targetId = activeSelectedNomination.restaurant.id;
    setSelectedTargetId(null);
    await onBanRestaurant(targetId, false);
  };

  const timerProgress = Math.max(0, Math.min(100, (remainingSec / room.turn_seconds) * 100));
  const isUrgent = remainingSec <= 5;

  const renderPlayerSlot = (uid: string, idx: number, side: 'blue' | 'red') => {
    const participant = room.participants.find((p) => p.id === uid);
    const isCurrent = idx === room.current_turn_index;
    const picks = room.nominations.filter((n) => n.nominatedByIds.includes(uid));
    const bannedByUser = room.ban_logs.filter(
      (log) => log.actorName === participant?.name && log.type !== 'SHIELD_BREAK'
    );

    return (
      <PlayerSideSlot
        key={`${uid}-${idx}`}
        side={side}
        turnIndex={idx}
        participant={participant}
        isCurrentTurn={isCurrent}
        isMe={uid === currentUserId}
        picks={picks}
        bannedByUser={bannedByUser}
        targetingName={
          isCurrent && uid === currentUserId ? activeSelectedNomination?.restaurant.name : undefined
        }
      />
    );
  };

  const centerVisual = centerBanEvent?.nomination
    ? getCategoryVisual(centerBanEvent.nomination.restaurant.category)
    : getCategoryVisual('기타');
  const isCenterShieldBreak = centerBanEvent?.log.type === 'SHIELD_BREAK';

  return (
    <div key={shakeKey} className={`space-y-5 ${shakeKey > 0 ? 'animate-arena-shake' : ''}`}>
      {/* LoL Center-Stage BAN Impact Cinematic Overlay */}
      <AnimatePresence>
        {centerBanEvent && (
          <motion.div
            key={centerBanEvent.log.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/75 px-4 backdrop-blur-sm"
          >
            {/* Radial Impact Aura */}
            <motion.div
              initial={{ scale: 0.35, opacity: 0.9 }}
              animate={{ scale: 2.2, opacity: 0 }}
              transition={{ duration: 0.75, ease: 'easeOut' }}
              className={`absolute h-72 w-72 rounded-full border-4 ${
                isCenterShieldBreak ? 'border-[#0AC8B9]' : 'border-[#FF4655]'
              }`}
            />
            <motion.div
              initial={{ scale: 0.5, opacity: 0.65 }}
              animate={{ scale: 1.65, opacity: 0 }}
              transition={{ duration: 0.6, delay: 0.08, ease: 'easeOut' }}
              className={`absolute h-64 w-64 rounded-full border-2 ${
                isCenterShieldBreak ? 'border-[#B5FAF3]' : 'border-[#C89B3C]'
              }`}
            />

            {/* Center Spotlight Champion Card */}
            <motion.div
              initial={{ scale: 0.72, y: 24, opacity: 0 }}
              animate={{ scale: [0.72, 1.05, 1], y: 0, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0, y: -12 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className={`relative w-full max-w-sm overflow-hidden rounded-xl border-2 bg-[#091428] shadow-[0_24px_80px_rgba(0,0,0,0.9)] ${
                isCenterShieldBreak
                  ? 'border-[#0AC8B9] shadow-[0_0_60px_rgba(10,200,185,0.45)]'
                  : 'border-[#FF4655] shadow-[0_0_60px_rgba(232,64,87,0.5)]'
              }`}
            >
              {/* Artwork */}
              <motion.div
                initial={{ filter: 'grayscale(0%) brightness(1.15)' }}
                animate={{
                  filter: isCenterShieldBreak
                    ? 'grayscale(0%) brightness(1.05)'
                    : 'grayscale(100%) brightness(0.45) contrast(1.25)',
                }}
                transition={{ delay: 0.22, duration: 0.3 }}
                className={`relative flex h-44 flex-col items-center justify-center bg-gradient-to-br ${centerVisual.gradient} p-6`}
              >
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-lg border-2 ${centerVisual.ringClass} bg-[#010A13]/80`}
                  style={{ color: centerVisual.accentHex }}
                >
                  <SigilIcon sigil={centerVisual.sigil} className="h-8 w-8" />
                </div>
                <div className="mt-3 font-mono text-[11px] font-bold tracking-[0.25em] text-[#C89B3C]">
                  {centerVisual.code}
                </div>
              </motion.div>

              {/* Nameplate */}
              <div className="border-t border-[#1E2E47] bg-[#061020] px-6 py-5 text-center">
                <p
                  className={`font-mono text-[11px] font-black uppercase tracking-[0.28em] ${
                    isCenterShieldBreak ? 'text-[#0AC8B9]' : 'text-[#FF4655]'
                  }`}
                >
                  {isCenterShieldBreak
                    ? 'SHIELD SHATTERED'
                    : centerBanEvent.log.type === 'AUTO_BAN'
                      ? 'TIMEOUT AUTO-BAN'
                      : 'CHAMPION BANNED'}
                </p>
                <h3
                  className={`mt-1.5 text-2xl font-black tracking-tight ${
                    isCenterShieldBreak ? 'text-[#F0E6D2]' : 'text-[#A9B5C7] line-through'
                  }`}
                >
                  {centerBanEvent.log.restaurantName}
                </h3>
                <p className="mt-2 text-xs font-semibold text-[#8A95A5]">
                  <span className="text-[#C89B3C]">{centerBanEvent.log.actorName}</span>
                  {isCenterShieldBreak
                    ? ' 님이 중복 방어 쉴드를 파괴했습니다!'
                    : ' 님이 오늘의 후보에서 영구 제외했습니다.'}
                </p>
              </div>

              {/* Giant Diagonal Slash & Metallic Stamp Overlay */}
              {!isCenterShieldBreak ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <svg
                    viewBox="0 0 320 300"
                    preserveAspectRatio="none"
                    className="absolute inset-0 h-full w-full"
                  >
                    <motion.line
                      x1="28"
                      y1="272"
                      x2="292"
                      y2="28"
                      stroke="#FF4655"
                      strokeWidth="7"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 1 }}
                      animate={{ pathLength: 1, opacity: 0.9 }}
                      transition={{ delay: 0.16, duration: 0.2, ease: 'easeOut' }}
                    />
                    <motion.line
                      x1="28"
                      y1="28"
                      x2="292"
                      y2="272"
                      stroke="#FF4655"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.85 }}
                      animate={{ pathLength: 1, opacity: 0.6 }}
                      transition={{ delay: 0.24, duration: 0.2, ease: 'easeOut' }}
                    />
                  </svg>

                  <motion.div
                    initial={{ scale: 2.6, opacity: 0, rotate: -20 }}
                    animate={{ scale: 1, opacity: 1, rotate: -9 }}
                    transition={{ delay: 0.22, type: 'spring', stiffness: 460, damping: 20 }}
                    className="relative z-10 -mt-16 rounded-md border-[3px] border-[#FF4655] bg-[#160409]/95 px-6 py-2 font-mono text-2xl font-black tracking-[0.3em] text-[#FF4655] shadow-[0_0_32px_rgba(255,70,85,0.8)]"
                  >
                    BANNED
                  </motion.div>
                </div>
              ) : (
                <motion.div
                  initial={{ scale: 1.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.16, type: 'spring', stiffness: 420, damping: 22 }}
                  className="pointer-events-none absolute inset-x-0 top-14 flex justify-center"
                >
                  <div className="inline-flex items-center gap-2 rounded-md border-2 border-[#0AC8B9] bg-[#041826]/95 px-5 py-2 font-mono text-base font-black tracking-[0.22em] text-[#0AC8B9] shadow-[0_0_28px_rgba(10,200,185,0.75)]">
                    <Shield className="h-5 w-5" />
                    SHIELD BROKEN
                  </div>
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top LCK Broadcast Turn & Timer Bar */}
      <section
        className={`relative overflow-hidden rounded-lg border bg-[#091428]/95 px-5 py-4 transition-all sm:px-6 ${
          isMyTurn
            ? 'animate-turn-glow border-[#E84057]'
            : 'border-[#C89B3C]/40 shadow-[0_0_24px_rgba(0,0,0,0.5)]'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
            <h2 className="mt-1 text-xl font-black tracking-tight text-[#F0E6D2] sm:text-2xl">
              {isMyTurn ? (
                <span className="text-[#FF5568]">
                  YOUR TURN — 식당을 선택한 뒤 BAN 확정을 누르세요!
                </span>
              ) : (
                <>
                  <span className="text-[#C89B3C]">
                    {currentTurnParticipant?.name ?? '팀원'}
                  </span>
                  님이 BAN 대상을 고르는 중입니다...
                </>
              )}
            </h2>
          </div>

          <div className="flex items-center gap-4 self-end sm:self-center">
            {bannedList.length > 0 && (
              <div className="hidden items-center gap-1.5 lg:flex">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E84057]">
                  BANS ({bannedList.length})
                </span>
                <div className="flex max-w-[260px] items-center gap-1 overflow-x-auto">
                  {bannedList.slice(-4).map((b) => (
                    <span
                      key={b.restaurant.id}
                      className="inline-flex max-w-[84px] items-center gap-1 truncate rounded border border-[#E84057]/40 bg-[#1B0A10] px-1.5 py-0.5 text-[10px] font-semibold text-[#C97B84] line-through"
                    >
                      <span className="truncate">{b.restaurant.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="text-right">
              <div className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[#8A95A5]">
                TIMER
              </div>
              <div
                className={`font-mono text-3xl font-black leading-none tabular-nums sm:text-4xl ${
                  isUrgent ? 'animate-pulse text-[#FF4655]' : 'text-[#F0E6D2]'
                }`}
              >
                {String(remainingSec).padStart(2, '0')}
                <span className="ml-0.5 text-sm font-bold text-[#8A95A5]">s</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center-Out Shrinking LCK Countdown Bar */}
        <div className="mt-3.5 flex h-2 w-full justify-center overflow-hidden rounded-full bg-[#010A13] p-[1px] ring-1 ring-[#24344D]">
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
      </section>

      {/* LoL 3-Column Ban-Pick Client Layout: Left Team | Center Arena | Right Team */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[235px_1fr_235px] lg:items-start">
        {/* LEFT LANE (BLUE SIDE PLAYERS & THEIR PICKS) */}
        <aside className="order-2 space-y-3 lg:order-1">
          <div className="flex items-center justify-between border-b border-[#0AC8B9]/30 pb-1.5">
            <span className="font-mono text-[10px] font-black uppercase tracking-[0.22em] text-[#0AC8B9]">
              BLUE SIDE
            </span>
            <span className="font-mono text-[10px] text-[#6B7A8F]">{leftLane.length} PLAYERS</span>
          </div>
          {leftLane.map(({ uid, idx }) => renderPlayerSlot(uid, idx, 'blue'))}
        </aside>

        {/* CENTER STAGE (CHAMPION POOL + LOCK-IN BAN BAR) */}
        <div className="order-1 space-y-4 lg:order-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {room.nominations.map((item) => {
              const canSelect = isMyTurn && !item.isBanned && !isUpdating;
              const isSelected = activeSelectedNomination?.restaurant.id === item.restaurant.id;
              const visual = getCategoryVisual(item.restaurant.category);
              const isShieldBreaking = shieldHitId === item.restaurant.id;

              return (
                <motion.div
                  key={item.restaurant.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: item.isBanned ? 0.96 : isSelected ? 1.03 : 1,
                  }}
                  whileHover={canSelect ? { y: -4, scale: 1.02 } : undefined}
                  whileTap={canSelect ? { scale: 0.97 } : undefined}
                  transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                  onClick={() => {
                    if (canSelect) handleSelectCard(item.restaurant.id);
                  }}
                  className={`group relative flex flex-col overflow-hidden rounded-lg border transition-all ${
                    item.isBanned
                      ? 'border-[#3A1620] bg-[#060B12]'
                      : isSelected
                        ? 'border-[#FF4655] bg-[#160A14] ring-2 ring-[#FF4655]/70 shadow-[0_0_32px_rgba(255,70,85,0.5)]'
                        : canSelect
                          ? 'hex-sheen cursor-pointer border-[#C89B3C]/65 bg-[#091428] hover:border-[#FF4655] hover:shadow-[0_0_22px_rgba(232,64,87,0.35)]'
                          : 'border-[#2B3E58] bg-[#091428]'
                  }`}
                >
                  {/* Card Artwork */}
                  <div
                    className={`relative flex h-24 flex-col justify-between overflow-hidden bg-gradient-to-br ${visual.gradient} p-3 transition-all duration-500 ${
                      item.isBanned ? 'brightness-40 grayscale contrast-125' : ''
                    }`}
                  >
                    <div
                      className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full border opacity-20"
                      style={{ borderColor: visual.accentHex }}
                    />

                    <div className="relative z-10 flex items-start justify-between">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded border ${visual.ringClass} bg-[#010A13]/75`}
                        style={{ color: visual.accentHex }}
                      >
                        <SigilIcon sigil={visual.sigil} className="h-4 w-4" />
                      </div>

                      {isSelected ? (
                        <span className="rounded border border-[#FF4655] bg-[#FF4655] px-1.5 py-0.5 font-mono text-[9px] font-black tracking-wider text-white shadow-[0_0_10px_#FF4655]">
                          TARGET
                        </span>
                      ) : !item.isBanned && item.shield > 0 ? (
                        <span
                          title="2명 이상 중복 추천! BAN 1회 방어 쉴드"
                          className="inline-flex items-center gap-1 rounded border border-[#0AC8B9] bg-[#0AC8B9]/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-[#0AC8B9]"
                        >
                          <Shield className="h-2.5 w-2.5" />
                          SHIELD {item.shield}
                        </span>
                      ) : (
                        <span className="rounded bg-[#010A13]/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#D4CCB8]">
                          도보 {item.restaurant.walkMinutes}분
                        </span>
                      )}
                    </div>

                    <div className="relative z-10 flex items-center justify-between">
                      <span className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#C89B3C]">
                        {visual.code}
                      </span>
                      {!item.isBanned && item.shield > 0 && !isSelected && (
                        <span className="font-mono text-[9px] text-[#9AA6B8]">
                          {item.restaurant.walkMinutes}m
                        </span>
                      )}
                    </div>

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-[#091428] to-transparent" />
                  </div>

                  {/* Card Nameplate */}
                  <div
                    className={`relative flex flex-1 flex-col justify-between p-3 transition-all duration-500 ${
                      item.isBanned ? 'opacity-45 grayscale' : ''
                    }`}
                  >
                    <div>
                      <h3
                        className={`truncate text-sm font-black tracking-tight sm:text-base ${
                          item.isBanned ? 'text-[#7F8D9F] line-through' : 'text-[#F0E6D2]'
                        }`}
                      >
                        {item.restaurant.name}
                      </h3>
                      <p className="mt-0.5 truncate text-[11px] text-[#8A95A5]">
                        {item.restaurant.category} · {item.restaurant.subCategory}
                      </p>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-[#1D2D44] pt-2 text-[10px]">
                      <span className="truncate text-[#6B7A8F]">
                        {item.restaurant.tags.slice(0, 2).map((t) => `#${t}`).join(' ')}
                      </span>
                      {canSelect && (
                        <span className="shrink-0 font-mono font-black tracking-wider text-[#FF4655]">
                          {isSelected ? 'SELECTED' : 'AIM'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Targeting Reticle (Visible on hover OR locked when selected) */}
                  {canSelect && (
                    <div
                      className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-200 ${
                        isSelected
                          ? 'bg-[#E84057]/16 opacity-100'
                          : 'bg-[#E84057]/0 opacity-0 group-hover:bg-[#E84057]/10 group-hover:opacity-100'
                      }`}
                    >
                      <div className="relative flex items-center justify-center">
                        <div className="animate-spin-slow h-14 w-14 rounded-full border border-dashed border-[#FF4655]/90" />
                        <Crosshair className="absolute h-6 w-6 text-[#FF4655] drop-shadow-[0_0_10px_rgba(255,70,85,0.95)]" />
                      </div>
                    </div>
                  )}

                  {/* Shield Shatter Flash */}
                  {isShieldBreaking && (
                    <div className="animate-shield-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center border-2 border-[#0AC8B9] bg-[#0AC8B9]/25">
                      <span className="rounded border border-[#0AC8B9] bg-[#010A13]/90 px-2.5 py-1 font-mono text-[10px] font-black tracking-widest text-[#0AC8B9]">
                        SHIELD BROKEN
                      </span>
                    </div>
                  )}

                  {/* Banned Stamp Overlay */}
                  <AnimatePresence>
                    {item.isBanned && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden bg-[#160408]/50"
                      >
                        <svg
                          viewBox="0 0 200 240"
                          preserveAspectRatio="none"
                          className="absolute inset-0 h-full w-full"
                        >
                          <line
                            x1="16"
                            y1="224"
                            x2="184"
                            y2="16"
                            stroke="#FF4655"
                            strokeWidth="4"
                            strokeLinecap="round"
                            opacity="0.8"
                          />
                          <line
                            x1="16"
                            y1="16"
                            x2="184"
                            y2="224"
                            stroke="#FF4655"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            opacity="0.45"
                          />
                        </svg>
                        <div className="relative z-10 flex -rotate-6 flex-col items-center">
                          <div className="rounded border-2 border-[#FF4655] bg-[#140508]/95 px-3 py-0.5 font-mono text-xs font-black tracking-[0.24em] text-[#FF4655] shadow-[0_0_18px_rgba(255,70,85,0.6)]">
                            BANNED
                          </div>
                          <span className="mt-1 rounded bg-[#010A13]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#D4CCB8]">
                            by {item.bannedBy}
                          </span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>

          {/* LoL Lock-In BAN Confirmation Dock */}
          <div
            className={`rounded-lg border p-4 transition-all ${
              isMyTurn
                ? activeSelectedNomination
                  ? 'border-[#FF4655] bg-gradient-to-r from-[#1A0810] via-[#0F1526] to-[#1A0810] shadow-[0_0_28px_rgba(232,64,87,0.3)]'
                  : 'border-[#C89B3C]/50 bg-[#091428]'
                : 'border-[#1E2E47] bg-[#06101F]/90'
            }`}
          >
            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <div className="text-center sm:text-left">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#8A95A5]">
                  {isMyTurn ? 'LOCK-IN BAN CONSOLE' : 'WAITING FOR TURN'}
                </p>
                {isMyTurn ? (
                  activeSelectedNomination ? (
                    <div className="mt-0.5 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                      <span className="text-base font-black text-[#F0E6D2]">
                        {activeSelectedNomination.restaurant.name}
                      </span>
                      <span className="font-mono text-xs text-[#C89B3C]">
                        ({activeSelectedNomination.restaurant.category})
                      </span>
                      {activeSelectedNomination.shield > 0 && (
                        <span className="inline-flex items-center gap-1 rounded border border-[#0AC8B9]/60 bg-[#0AC8B9]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#0AC8B9]">
                          <Shield className="h-3 w-3" />
                          쉴드 1회 차감
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-0.5 text-sm font-semibold text-[#9AA6B8]">
                      위 카드에서 제외할 식당을 클릭한 뒤 <strong className="text-[#FF4655]">BAN 확정</strong> 버튼을 누르세요.
                    </p>
                  )
                ) : (
                  <p className="mt-0.5 text-sm font-semibold text-[#8A95A5]">
                    <span className="text-[#C89B3C]">{currentTurnParticipant?.name ?? '팀원'}</span>
                    님의 BAN 확정을 기다리고 있습니다.
                  </p>
                )}
              </div>

              {isMyTurn && (
                <button
                  type="button"
                  disabled={!activeSelectedNomination || isUpdating}
                  onClick={() => void handleConfirmBan()}
                  className={`inline-flex min-w-[164px] items-center justify-center gap-2 rounded border px-6 py-3 font-mono text-sm font-black uppercase tracking-[0.16em] transition ${
                    activeSelectedNomination
                      ? 'border-[#FF7A85] bg-gradient-to-b from-[#FF4655] to-[#B51D2B] text-white shadow-[0_0_24px_rgba(255,70,85,0.55)] hover:brightness-110 active:scale-95'
                      : 'cursor-not-allowed border-[#24344D] bg-[#0B1626] text-[#475569]'
                  }`}
                >
                  <Lock className="h-4 w-4" />
                  {activeSelectedNomination && activeSelectedNomination.shield > 0
                    ? '쉴드 파괴 확정'
                    : 'BAN 확정'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT LANE (RED SIDE PLAYERS & THEIR PICKS) */}
        <aside className="order-3 space-y-3">
          <div className="flex items-center justify-between border-b border-[#C89B3C]/30 pb-1.5">
            <span className="font-mono text-[10px] text-[#6B7A8F]">{rightLane.length} PLAYERS</span>
            <span className="font-mono text-[10px] font-black uppercase tracking-[0.22em] text-[#C89B3C]">
              RED SIDE
            </span>
          </div>
          {rightLane.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#1E2E47] bg-[#07101E]/60 p-6 text-center font-mono text-[11px] text-[#475569]">
              SOLO ARENA MODE
            </div>
          ) : (
            rightLane.map(({ uid, idx }) => renderPlayerSlot(uid, idx, 'red'))
          )}
        </aside>
      </div>

      {/* Compact Bottom Combat / Ban Feed */}
      <section className="rounded-lg border border-[#C89B3C]/25 bg-[#091428]/85 px-5 py-4">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C89B3C]">
            LIVE BAN FEED
          </p>
          <span className="font-mono text-[10px] text-[#7F8D9F]">
            {room.ban_logs.length} EVENTS
          </span>
        </div>

        {room.ban_logs.length === 0 ? (
          <p className="mt-2 font-mono text-xs text-[#5B687A]">
            아직 BAN 기록이 없습니다. 첫 번째 BAN을 확정해 주세요.
          </p>
        ) : (
          <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
            {room.ban_logs.map((log) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`min-w-[180px] shrink-0 rounded border px-3 py-2 text-xs ${
                  log.type === 'SHIELD_BREAK'
                    ? 'border-[#0AC8B9]/40 bg-[#051B28]'
                    : 'border-[#E84057]/35 bg-[#170910]'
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
                <div className="mt-0.5 truncate font-bold text-[#C89B3C]">
                  {log.restaurantName}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
