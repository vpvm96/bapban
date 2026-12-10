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
  Eye,
  EyeOff,
  ShoppingBag,
  Loader2,
} from 'lucide-react';
import type {
  AuthUser,
  BanLog,
  ItemKey,
  LunchRoom,
  NominationItem,
  Participant,
} from '@/types/bapban';
import { getCategoryVisual, type CategoryVisual } from '@/lib/category-theme';
import { SHOP_ITEMS } from '@/lib/items';
import { playCountdownTickSound, playPickSound } from '@/lib/sound';

export interface UseItemResult {
  ok: boolean;
  error?: string;
  revealed?: {
    restaurantId: string;
    restaurantName: string;
    nominatedBy: string[];
  };
}

interface BanArenaViewProps {
  room: LunchRoom;
  currentUserId: string;
  authUser: AuthUser | null;
  muted: boolean;
  isUpdating: boolean;
  pendingAction: 'pick' | 'start_ban' | 'ban' | 'reset' | null;
  onBanRestaurant: (restaurantId: string, isAuto?: boolean) => Promise<boolean | void>;
  onUseItem: (itemKey: ItemKey, restaurantId: string) => Promise<UseItemResult>;
  onOpenShop: () => void;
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

function ItemBadgeIcon({ itemKey, className }: { itemKey: ItemKey; className?: string }) {
  if (itemKey === 'ban_shield') return <Shield className={className} />;
  if (itemKey === 'revive_ga') return <Sparkles className={className} />;
  return <Eye className={className} />;
}

interface PlayerSideSlotProps {
  side: 'blue' | 'red';
  turnIndex: number;
  participant?: Participant;
  isCurrentTurn: boolean;
  isMe: boolean;
  picks: NominationItem[];
  bannedByUser: BanLog[];
  revealedMap: Record<string, string[]>;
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
  revealedMap,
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
      className={`relative rounded-lg border bg-[#091428]/95 p-3 transition-colors ${accentBorder}`}
    >
      <div
        className={`pointer-events-none absolute inset-y-0 w-1 ${sideBarColor} ${
          isBlue ? 'left-0 rounded-l-[7px]' : 'right-0 rounded-r-[7px]'
        }`}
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

      {/* User's Drafted Picks (Fog of War for opponents unless banned or scanned by Control Ward) */}
      <div className="mt-2.5 space-y-1.5 border-t border-[#18263C] pt-2.5">
        <div className={`flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-widest text-[#7F8D9F] ${isBlue ? '' : 'flex-row-reverse'}`}>
          <span>{isMe ? 'MY PICKS' : 'PICKS'}</span>
          <span>{picks.length}</span>
        </div>

        {picks.length === 0 ? (
          <div className="rounded border border-dashed border-[#1E2E47] py-1.5 text-center font-mono text-[10px] text-[#475569]">
            NO PICKS
          </div>
        ) : (
          <div className="space-y-1">
            {picks.map((pick, pIdx) => {
              const isRevealed = isMe || pick.isBanned || Boolean(revealedMap[pick.restaurant.id]);
              const visual = getCategoryVisual(pick.restaurant.category);

              if (!isRevealed) {
                return (
                  <div
                    key={pick.restaurant.id}
                    className="flex items-center gap-2 rounded border border-[#1B2B42] bg-[#040B16] px-2 py-1.5 text-xs"
                  >
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#24344D] bg-[#091428] text-[#5B687A]">
                      <EyeOff className="h-3 w-3" />
                    </div>
                    <span className="flex-1 truncate font-mono text-[10px] font-semibold text-[#5B687A]">
                      HIDDEN PICK 0{pIdx + 1}
                    </span>
                    {pick.shield > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-mono text-[9px] font-black text-[#0AC8B9]">
                        <Shield className="h-2.5 w-2.5" />
                        {pick.shield}
                      </span>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={pick.restaurant.id}
                  className={`flex items-center gap-2 rounded border px-2 py-1.5 text-xs transition ${
                    pick.isBanned
                      ? 'border-[#3A1620] bg-[#0B0609] opacity-55 grayscale'
                      : revealedMap[pick.restaurant.id] && !isMe
                        ? 'border-[#C084FC]/60 bg-[#160B24]'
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
                  ) : revealedMap[pick.restaurant.id] && !isMe ? (
                    <Eye className="h-3 w-3 shrink-0 text-[#C084FC]" />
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
  authUser,
  muted,
  isUpdating,
  pendingAction,
  onBanRestaurant,
  onUseItem,
  onOpenShop,
}: BanArenaViewProps) {
  const turnOrder = useMemo(
    () => (Array.isArray(room.turn_order) ? room.turn_order : []),
    [room.turn_order]
  );
  const nominations = useMemo(
    () => (Array.isArray(room.nominations) ? room.nominations : []),
    [room.nominations]
  );
  const banLogs = useMemo(
    () => (Array.isArray(room.ban_logs) ? room.ban_logs : []),
    [room.ban_logs]
  );
  const participants = useMemo(
    () => (Array.isArray(room.participants) ? room.participants : []),
    [room.participants]
  );

  const safeTurnSeconds = Math.max(1, Number(room.turn_seconds) || 60);
  const currentTurnUserId = turnOrder[room.current_turn_index] ?? '';
  const currentTurnParticipant = participants.find((p) => p.id === currentTurnUserId);
  const isMyTurn = Boolean(currentUserId && currentTurnUserId === currentUserId);
  const isSpectator = Boolean(currentUserId && !turnOrder.includes(currentUserId));

  const survivors = useMemo(
    () => nominations.filter((n) => !n.isBanned),
    [nominations]
  );

  const bannedList = useMemo(
    () =>
      nominations
        .filter((n) => n.isBanned)
        .sort((a, b) => (a.banOrder ?? 0) - (b.banOrder ?? 0)),
    [nominations]
  );

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [activeItemMode, setActiveItemMode] = useState<ItemKey | null>(null);
  const [revealedMap, setRevealedMap] = useState<Record<string, string[]>>({});
  const [itemNotice, setItemNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(safeTurnSeconds);
  const [isShaking, setIsShaking] = useState(false);
  const [centerBanEvent, setCenterBanEvent] = useState<CenterBanEvent | null>(null);
  const [shieldHitId, setShieldHitId] = useState<string | null>(null);

  const autoTriggeredTurnRef = useRef<string>('');
  const lastTickKeyRef = useRef<string>('');
  const lastProcessedLogIdRef = useRef<string>(banLogs[0]?.id ?? '');

  const { leftLane, rightLane } = useMemo(() => {
    const left: Array<{ uid: string; idx: number }> = [];
    const right: Array<{ uid: string; idx: number }> = [];
    turnOrder.forEach((uid, idx) => {
      if (idx % 2 === 0) left.push({ uid, idx });
      else right.push({ uid, idx });
    });
    return { leftLane: left, rightLane: right };
  }, [turnOrder]);

  const activeSelectedNomination = useMemo(() => {
    if (!isMyTurn || !selectedTargetId) return null;
    return survivors.find((n) => n.restaurant.id === selectedTargetId) ?? null;
  }, [isMyTurn, selectedTargetId, survivors]);

  // Center-Stage Cinematic Effect whenever a new ban / shield / revive log arrives
  const latestLog = banLogs[0];
  useEffect(() => {
    if (!latestLog || latestLog.id === lastProcessedLogIdRef.current) return;
    lastProcessedLogIdRef.current = latestLog.id;

    // Timeout turn skip does not ban any restaurant, so skip the full-screen ban overlay
    if (latestLog.type === 'TURN_SKIP') return;

    const matchedNom = nominations.find(
      (n) => n.restaurant.id === latestLog.restaurantId || n.restaurant.name === latestLog.restaurantName
    );

    const triggerTimer = setTimeout(() => {
      setIsShaking(true);
      setCenterBanEvent({ log: latestLog, nomination: matchedNom });
      if (latestLog.type === 'SHIELD_BREAK' && matchedNom) {
        setShieldHitId(matchedNom.restaurant.id);
      }
    }, 0);

    return () => {
      clearTimeout(triggerTimer);
    };
  }, [latestLog, nominations]);

  // Auto-dismiss Center-Stage Overlay (decoupled from room updates so Realtime refreshes never cancel it)
  useEffect(() => {
    if (!centerBanEvent) return;
    const hideTimer = setTimeout(() => {
      setCenterBanEvent(null);
      setShieldHitId(null);
    }, 1850);
    return () => clearTimeout(hideTimer);
  }, [centerBanEvent]);

  // Clear shake class after animation completes so no lingering transform traps fixed layers
  useEffect(() => {
    if (!isShaking) return;
    const shakeTimer = setTimeout(() => {
      setIsShaking(false);
    }, 420);
    return () => clearTimeout(shakeTimer);
  }, [isShaking]);

  // Countdown timer: pass turn to next participant without banning on timeout
  useEffect(() => {
    if (!room.turn_started_at || room.phase !== 'BAN') return;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const updateTimer = () => {
      const startedMs = new Date(room.turn_started_at!).getTime();
      if (Number.isNaN(startedMs)) return;
      const elapsed = Math.floor((Date.now() - startedMs) / 1000);
      const left = Math.max(0, safeTurnSeconds - elapsed);
      setRemainingSec(left);

      const turnKey = `${room.current_turn_index}-${room.turn_started_at}`;

      // Play LoL-style countdown tick every second during the final 10 seconds
      if (left >= 1 && left <= 10) {
        const tickKey = `${turnKey}-${left}`;
        if (lastTickKeyRef.current !== tickKey) {
          lastTickKeyRef.current = tickKey;
          playCountdownTickSound(left, muted);
        }
      }

      if (left === 0 && autoTriggeredTurnRef.current !== turnKey) {
        if (survivors.length > 1) {
          autoTriggeredTurnRef.current = turnKey;
          void onBanRestaurant('', true).then((ok) => {
            if (ok === false) {
              // Clock skew (e.g., client clock ahead of server) -> retry once after 1.2s
              retryTimer = setTimeout(() => {
                if (autoTriggeredTurnRef.current === turnKey) {
                  autoTriggeredTurnRef.current = '';
                }
              }, 1200);
            }
          });
        }
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 400);
    return () => {
      clearInterval(timer);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [
    room.turn_started_at,
    safeTurnSeconds,
    room.phase,
    room.current_turn_index,
    survivors.length,
    muted,
    onBanRestaurant,
  ]);

  const handleCardClick = async (item: NominationItem) => {
    if (isUpdating) return;

    // 1. Item Targeting Mode takes priority
    if (activeItemMode) {
      if (activeItemMode === 'ban_shield' && item.isBanned) return;
      if (activeItemMode === 'revive_ga' && !item.isBanned) return;

      playPickSound(muted);
      const modeUsed = activeItemMode;
      setActiveItemMode(null);
      setItemNotice(null);

      const res = await onUseItem(modeUsed, item.restaurant.id);
      if (!res.ok) {
        setItemNotice({ type: 'err', text: res.error ?? '아이템 사용에 실패했습니다.' });
        return;
      }

      if (modeUsed === 'control_ward' && res.revealed) {
        setRevealedMap((prev) => ({
          ...prev,
          [res.revealed!.restaurantId]: res.revealed!.nominatedBy,
        }));
        setItemNotice({
          type: 'ok',
          text: `제어 와드 스캔 완료 — [${res.revealed.restaurantName}] 추천인: ${res.revealed.nominatedBy.join(', ')}`,
        });
      } else if (modeUsed === 'ban_shield') {
        setItemNotice({
          type: 'ok',
          text: `[${item.restaurant.name}]에 밴 방어권(SHIELD +1)을 적용했습니다!`,
        });
      } else if (modeUsed === 'revive_ga') {
        setItemNotice({
          type: 'ok',
          text: `수호천사 발동! [${item.restaurant.name}]이(가) 전장으로 부활했습니다!`,
        });
      }
      return;
    }

    // 2. Normal BAN Target Selection (My Turn Only)
    if (!isMyTurn || item.isBanned) return;
    playPickSound(muted);
    setSelectedTargetId((prev) => (prev === item.restaurant.id ? null : item.restaurant.id));
  };

  const handleConfirmBan = async () => {
    if (!activeSelectedNomination || isUpdating) return;
    const targetId = activeSelectedNomination.restaurant.id;
    setSelectedTargetId(null);
    await onBanRestaurant(targetId, false);
  };

  const timerProgress = Math.max(0, Math.min(100, (remainingSec / safeTurnSeconds) * 100));
  const isUrgent = remainingSec <= 10;

  const renderPlayerSlot = (uid: string, idx: number, side: 'blue' | 'red') => {
    const participant = participants.find((p) => p.id === uid);
    const isCurrent = idx === room.current_turn_index;
    const picks = nominations.filter((n) => (n.nominatedByIds ?? []).includes(uid));
    const bannedByUser = banLogs.filter(
      (log) =>
        log.actorName === participant?.name &&
        (log.type === 'BAN' || log.type === 'AUTO_BAN')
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
        revealedMap={revealedMap}
        targetingName={
          isCurrent && uid === currentUserId ? activeSelectedNomination?.restaurant.name : undefined
        }
      />
    );
  };

  const centerVisual = centerBanEvent?.nomination
    ? getCategoryVisual(centerBanEvent.nomination.restaurant.category)
    : getCategoryVisual('기타');
  const eventType = centerBanEvent?.log.type;
  const isCenterShieldEvent = eventType === 'SHIELD_BREAK' || eventType === 'ITEM_SHIELD';
  const isCenterReviveEvent = eventType === 'ITEM_REVIVE';
  const isCenterBanEvent = eventType === 'BAN' || eventType === 'AUTO_BAN';

  return (
    <>
      {/* LoL Center-Stage BAN / SHIELD / REVIVE Cinematic Overlay (outside shake container so fixed covers full viewport) */}
      <AnimatePresence>
        {centerBanEvent && (
          <motion.div
            key={centerBanEvent.log.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={() => {
              setCenterBanEvent(null);
              setShieldHitId(null);
            }}
            className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-[#010A13]/80 px-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.35, opacity: 0.9 }}
              animate={{ scale: 2.2, opacity: 0 }}
              transition={{ duration: 0.75, ease: 'easeOut' }}
              className={`absolute h-72 w-72 rounded-full border-4 ${
                isCenterReviveEvent
                  ? 'border-[#C89B3C]'
                  : isCenterShieldEvent
                    ? 'border-[#0AC8B9]'
                    : 'border-[#FF4655]'
              }`}
            />

            <motion.div
              initial={{ scale: 0.72, y: 24, opacity: 0 }}
              animate={{ scale: [0.72, 1.05, 1], y: 0, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0, y: -12 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className={`relative w-full max-w-sm overflow-hidden rounded-xl border-2 bg-[#091428] shadow-[0_24px_80px_rgba(0,0,0,0.9)] ${
                isCenterReviveEvent
                  ? 'border-[#C89B3C] shadow-[0_0_60px_rgba(200,155,60,0.5)]'
                  : isCenterShieldEvent
                    ? 'border-[#0AC8B9] shadow-[0_0_60px_rgba(10,200,185,0.45)]'
                    : 'border-[#FF4655] shadow-[0_0_60px_rgba(232,64,87,0.5)]'
              }`}
            >
              <motion.div
                initial={{ filter: 'grayscale(0%) brightness(1.15)' }}
                animate={{
                  filter: isCenterBanEvent
                    ? 'grayscale(100%) brightness(0.45) contrast(1.25)'
                    : 'grayscale(0%) brightness(1.1)',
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

              <div className="border-t border-[#1E2E47] bg-[#061020] px-6 py-5 text-center">
                <p
                  className={`font-mono text-[11px] font-black uppercase tracking-[0.28em] ${
                    isCenterReviveEvent
                      ? 'text-[#C89B3C]'
                      : isCenterShieldEvent
                        ? 'text-[#0AC8B9]'
                        : 'text-[#FF4655]'
                  }`}
                >
                  {eventType === 'ITEM_REVIVE'
                    ? 'GUARDIAN ANGEL · REVIVED'
                    : eventType === 'ITEM_SHIELD'
                      ? 'ZHONYA SHIELD ACTIVATED'
                      : eventType === 'SHIELD_BREAK'
                        ? 'SHIELD SHATTERED'
                        : eventType === 'AUTO_BAN'
                          ? 'TIMEOUT AUTO-BAN'
                          : 'CHAMPION BANNED'}
                </p>
                <h3
                  className={`mt-1.5 text-2xl font-black tracking-tight ${
                    isCenterBanEvent ? 'text-[#A9B5C7] line-through' : 'text-[#F0E6D2]'
                  }`}
                >
                  {centerBanEvent.log.restaurantName}
                </h3>
                <p className="mt-2 text-xs font-semibold text-[#8A95A5]">
                  <span className="text-[#C89B3C]">{centerBanEvent.log.actorName}</span>
                  {eventType === 'ITEM_REVIVE'
                    ? ' 님이 수호천사로 부활시켰습니다!'
                    : eventType === 'ITEM_SHIELD'
                      ? ' 님이 밴 방어권(SHIELD +1)을 장착했습니다!'
                      : eventType === 'SHIELD_BREAK'
                        ? ' 님이 방어 쉴드를 파괴했습니다!'
                        : ' 님이 오늘의 후보에서 영구 제외했습니다.'}
                </p>
                <p className="mt-3 font-mono text-[10px] tracking-wider text-[#5B687A]">
                  화면을 클릭하면 즉시 닫힙니다
                </p>
              </div>

              {isCenterBanEvent ? (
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
                  <div
                    className={`inline-flex items-center gap-2 rounded-md border-2 px-5 py-2 font-mono text-base font-black tracking-[0.22em] ${
                      isCenterReviveEvent
                        ? 'border-[#C89B3C] bg-[#1B1506]/95 text-[#F0E6D2] shadow-[0_0_28px_rgba(200,155,60,0.75)]'
                        : 'border-[#0AC8B9] bg-[#041826]/95 text-[#0AC8B9] shadow-[0_0_28px_rgba(10,200,185,0.75)]'
                    }`}
                  >
                    {isCenterReviveEvent ? (
                      <>
                        <Sparkles className="h-5 w-5 text-[#C89B3C]" />
                        REVIVED
                      </>
                    ) : eventType === 'ITEM_SHIELD' ? (
                      <>
                        <Shield className="h-5 w-5" />
                        SHIELD +1
                      </>
                    ) : (
                      <>
                        <Shield className="h-5 w-5" />
                        SHIELD BROKEN
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Arena Wrapper (shake animation applies only here, never trapping fixed overlays) */}
      <div className={`space-y-5 ${isShaking ? 'animate-arena-shake' : ''}`}>
      {/* Top LCK Broadcast Turn & Timer Bar */}
      <section
        className={`relative rounded-lg border bg-[#091428]/95 px-5 py-4 transition-all sm:px-6 ${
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
                PHASE 02 · SURVIVAL BAN · SURVIVORS {survivors.length}/{nominations.length}
                {isSpectator ? ' · SPECTATING' : ''}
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

      {/* LoL 3-Column Ban-Pick Client Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[235px_1fr_235px] lg:items-start">
        {/* LEFT LANE */}
        <aside className="order-2 space-y-3 lg:order-1">
          <div className="flex items-center justify-between border-b border-[#0AC8B9]/30 pb-1.5">
            <span className="font-mono text-[10px] font-black uppercase tracking-[0.22em] text-[#0AC8B9]">
              BLUE SIDE
            </span>
            <span className="font-mono text-[10px] text-[#6B7A8F]">{leftLane.length} PLAYERS</span>
          </div>
          {leftLane.map(({ uid, idx }) => renderPlayerSlot(uid, idx, 'blue'))}
        </aside>

        {/* CENTER STAGE */}
        <div className="order-1 space-y-4 lg:order-2">
          {/* Active Item Targeting Banner */}
          {activeItemMode && (
            <div className="flex items-center justify-between rounded-lg border border-[#C89B3C] bg-[#1A1508] px-4 py-2.5 text-xs">
              <span className="font-bold text-[#F0E6D2]">
                {activeItemMode === 'ban_shield'
                  ? '🛡️ 밴 방어권 활성화: 쉴드를 부여할 생존 식당 카드를 클릭하세요.'
                  : activeItemMode === 'revive_ga'
                    ? '👼 수호천사 활성화: 부활시킬 BANNED 식당 카드를 클릭하세요.'
                    : '👁️ 제어 와드 활성화: 추천인을 확인할 식당 카드를 클릭하세요.'}
              </span>
              <button
                type="button"
                onClick={() => setActiveItemMode(null)}
                className="ml-2 shrink-0 rounded border border-[#785A28] px-2 py-0.5 font-mono text-[10px] text-[#C89B3C] hover:bg-[#C89B3C] hover:text-[#010A13]"
              >
                취소
              </button>
            </div>
          )}

          {itemNotice && (
            <div
              className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs font-semibold ${
                itemNotice.type === 'ok'
                  ? 'border-[#0AC8B9]/60 bg-[#051B28] text-[#B5FAF3]'
                  : 'border-[#E84057]/60 bg-[#1B0910] text-[#FF7A85]'
              }`}
            >
              <span>{itemNotice.text}</span>
              <button
                type="button"
                onClick={() => setItemNotice(null)}
                className="ml-2 text-[#8A95A5] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Champion Cards Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {nominations.map((item) => {
              const isItemTargetable =
                (activeItemMode === 'ban_shield' && !item.isBanned && item.shield < 2) ||
                (activeItemMode === 'revive_ga' && item.isBanned) ||
                activeItemMode === 'control_ward';

              const canSelectForBan = !activeItemMode && isMyTurn && !item.isBanned && !isUpdating;
              const isInteractive = isItemTargetable || canSelectForBan;
              const isSelected =
                !activeItemMode && activeSelectedNomination?.restaurant.id === item.restaurant.id;
              const visual = getCategoryVisual(item.restaurant.category);
              const isShieldBreaking = shieldHitId === item.restaurant.id;
              const revealedOwners = revealedMap[item.restaurant.id];

              return (
                <motion.div
                  key={item.restaurant.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: item.isBanned && !isItemTargetable ? 0.96 : isSelected ? 1.03 : 1,
                  }}
                  whileHover={isInteractive ? { y: -4, scale: 1.02 } : undefined}
                  whileTap={isInteractive ? { scale: 0.97 } : undefined}
                  transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                  onClick={() => {
                    if (isInteractive) void handleCardClick(item);
                  }}
                  className={`group relative flex flex-col rounded-lg border transition-all ${
                    isItemTargetable
                      ? activeItemMode === 'revive_ga'
                        ? 'cursor-pointer border-[#C89B3C] bg-[#171206] ring-2 ring-[#C89B3C]/70 shadow-[0_0_26px_rgba(200,155,60,0.45)]'
                        : activeItemMode === 'ban_shield'
                          ? 'cursor-pointer border-[#0AC8B9] bg-[#051B28] ring-2 ring-[#0AC8B9]/70 shadow-[0_0_26px_rgba(10,200,185,0.4)]'
                          : 'cursor-pointer border-[#C084FC] bg-[#140A24] ring-2 ring-[#C084FC]/70 shadow-[0_0_26px_rgba(192,132,252,0.4)]'
                      : item.isBanned
                        ? 'border-[#3A1620] bg-[#060B12]'
                        : isSelected
                          ? 'border-[#FF4655] bg-[#160A14] ring-2 ring-[#FF4655]/70 shadow-[0_0_32px_rgba(255,70,85,0.5)]'
                          : canSelectForBan
                            ? 'cursor-pointer border-[#C89B3C]/65 bg-[#091428] hover:border-[#FF4655] hover:shadow-[0_0_22px_rgba(232,64,87,0.35)]'
                            : 'border-[#2B3E58] bg-[#091428]'
                  }`}
                >
                  {/* Card Artwork */}
                  <div
                    className={`relative flex h-24 flex-col justify-between overflow-hidden rounded-t-[7px] bg-gradient-to-br ${visual.gradient} p-3 transition-all duration-500 ${
                      canSelectForBan && !isSelected ? 'hex-sheen' : ''
                    } ${item.isBanned ? 'brightness-40 grayscale contrast-125' : ''}`}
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
                          title="밴 방어권 쉴드 활성화"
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
                      {revealedOwners && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#2B124C]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#E9D5FF]">
                          <Eye className="h-2.5 w-2.5" />
                          {revealedOwners.join(', ')}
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
                        {(item.restaurant.tags ?? []).slice(0, 2).map((t) => `#${t}`).join(' ')}
                      </span>
                      {isItemTargetable ? (
                        <span className="shrink-0 font-mono font-black tracking-wider text-[#C89B3C]">
                          USE ITEM
                        </span>
                      ) : canSelectForBan ? (
                        <span className="shrink-0 font-mono font-black tracking-wider text-[#FF4655]">
                          {isSelected ? 'SELECTED' : 'AIM'}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Targeting Reticle */}
                  {canSelectForBan && (
                    <div
                      className={`pointer-events-none absolute inset-0 flex items-center justify-center rounded-[7px] transition-all duration-200 ${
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

                  {isShieldBreaking && (
                    <div className="animate-shield-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[7px] border-2 border-[#0AC8B9] bg-[#0AC8B9]/25">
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
                        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden rounded-[7px] bg-[#160408]/50"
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
                            {activeItemMode === 'revive_ga' ? 'CLICK TO REVIVE' : 'BANNED'}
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

          {/* Item Quick-Use Loadout Bar */}
          {authUser && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#24344D] bg-[#06101F]/95 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C89B3C]">
                  ITEMS
                </span>
                {SHOP_ITEMS.map((item) => {
                  const qty = authUser.items[item.key] ?? 0;
                  const isActive = activeItemMode === item.key;
                  const canUseRevive = item.key !== 'revive_ga' || bannedList.length > 0;
                  const disabled = qty < 1 || isUpdating || !canUseRevive;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setItemNotice(null);
                        setActiveItemMode((prev) => (prev === item.key ? null : item.key));
                      }}
                      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-bold transition ${
                        isActive
                          ? 'border-[#C89B3C] bg-[#C89B3C] text-[#010A13] shadow-[0_0_14px_rgba(200,155,60,0.45)]'
                          : disabled
                            ? 'cursor-not-allowed border-[#1B283C] bg-[#040B16] text-[#475569]'
                            : 'border-[#2B3E58] bg-[#091428] text-[#D4CCB8] hover:border-[#C89B3C] hover:text-white'
                      }`}
                    >
                      <ItemBadgeIcon itemKey={item.key} className="h-3.5 w-3.5" />
                      <span>{item.name}</span>
                      <span
                        className={`rounded px-1 font-mono text-[10px] ${
                          isActive
                            ? 'bg-[#010A13]/20 text-[#010A13]'
                            : qty > 0
                              ? 'bg-[#0AC8B9]/20 text-[#0AC8B9]'
                              : 'bg-[#111B2B] text-[#475569]'
                        }`}
                      >
                        x{qty}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onOpenShop}
                className="inline-flex items-center gap-1 rounded border border-[#785A28]/60 bg-[#091428] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#C89B3C] hover:border-[#C89B3C]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                상점
              </button>
            </div>
          )}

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
                    pendingAction === 'ban'
                      ? 'cursor-wait border-[#FF7A85] bg-gradient-to-b from-[#FF4655]/85 to-[#B51D2B]/85 text-white shadow-[0_0_20px_rgba(255,70,85,0.4)]'
                      : activeSelectedNomination
                        ? 'border-[#FF7A85] bg-gradient-to-b from-[#FF4655] to-[#B51D2B] text-white shadow-[0_0_24px_rgba(255,70,85,0.55)] hover:brightness-110 active:scale-95'
                        : 'cursor-not-allowed border-[#24344D] bg-[#0B1626] text-[#475569]'
                  }`}
                >
                  {pendingAction === 'ban' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      BAN 처리 중...
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      {activeSelectedNomination && activeSelectedNomination.shield > 0
                        ? '쉴드 파괴 확정'
                        : 'BAN 확정'}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT LANE */}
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
            {banLogs.length} EVENTS
          </span>
        </div>

        {banLogs.length === 0 ? (
          <p className="mt-2 font-mono text-xs text-[#5B687A]">
            아직 BAN 기록이 없습니다. 첫 번째 BAN을 확정해 주세요.
          </p>
        ) : (
          <div className="mt-3 flex gap-2.5 overflow-x-auto px-0.5 py-1">
            {banLogs.map((log) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`min-w-[180px] shrink-0 rounded border px-3 py-2 text-xs ${
                  log.type === 'ITEM_REVIVE'
                    ? 'border-[#C89B3C]/50 bg-[#1B1506]'
                    : log.type === 'SHIELD_BREAK' || log.type === 'ITEM_SHIELD'
                      ? 'border-[#0AC8B9]/40 bg-[#051B28]'
                      : log.type === 'TURN_SKIP'
                        ? 'border-[#334155]/70 bg-[#0B1424]'
                        : 'border-[#E84057]/35 bg-[#170910]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#F0E6D2]">{log.actorName}</span>
                  <span
                    className={`font-mono text-[9px] font-black uppercase tracking-wider ${
                      log.type === 'ITEM_REVIVE'
                        ? 'text-[#C89B3C]'
                        : log.type === 'SHIELD_BREAK' || log.type === 'ITEM_SHIELD'
                          ? 'text-[#0AC8B9]'
                          : log.type === 'TURN_SKIP'
                            ? 'text-[#94A3B8]'
                            : 'text-[#FF4655]'
                    }`}
                  >
                    {log.type === 'ITEM_REVIVE'
                      ? 'REVIVE'
                      : log.type === 'ITEM_SHIELD'
                        ? 'SHIELD+1'
                        : log.type === 'SHIELD_BREAK'
                          ? 'BREAK'
                          : log.type === 'TURN_SKIP'
                            ? 'SKIP'
                            : log.type === 'AUTO_BAN'
                              ? 'AUTO'
                              : 'BAN'}
                  </span>
                </div>
                <div
                  className={`mt-0.5 truncate font-bold ${
                    log.type === 'TURN_SKIP' ? 'text-[#8A95A5]' : 'text-[#C89B3C]'
                  }`}
                >
                  {log.restaurantName}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>
      </div>
    </>
  );
}
