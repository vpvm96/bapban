'use client';

import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import {
  ExternalLink,
  RotateCcw,
  Trophy,
  MapPin,
  Copy,
  Check,
  Shield,
  Footprints,
  Sparkles,
  Flame,
  Swords,
  Crown,
  Zap,
  Flower2,
  Coffee,
  Utensils,
  Ban,
  Coins,
} from 'lucide-react';
import type { LunchRoom } from '@/types/bapban';
import { playWinnerFanfare } from '@/lib/sound';
import { isSafeHttpUrl } from '@/lib/game-engine';
import { getCategoryVisual, type CategoryVisual } from '@/lib/category-theme';

interface ResultViewProps {
  room: LunchRoom;
  currentUserId: string;
  muted: boolean;
  isUpdating: boolean;
  onReset: () => Promise<void>;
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

export function ResultView({
  room,
  currentUserId,
  muted,
  isUpdating,
  onReset,
}: ResultViewProps) {
  const winner = room.winner;
  const [copiedAddress, setCopiedAddress] = useState(false);

  // Dual side-cannon celebration burst (LCK Victory stage style)
  useEffect(() => {
    playWinnerFanfare(muted);

    const colors = ['#C89B3C', '#F0E6D2', '#0AC8B9', '#FFE8A3'];
    const fireSideCannons = (particleCount: number, spread: number) => {
      void confetti({
        particleCount,
        angle: 60,
        spread,
        origin: { x: 0.05, y: 0.68 },
        colors,
      });
      void confetti({
        particleCount,
        angle: 120,
        spread,
        origin: { x: 0.95, y: 0.68 },
        colors,
      });
    };

    fireSideCannons(45, 58);
    const secondWave = setTimeout(() => fireSideCannons(35, 72), 340);

    return () => clearTimeout(secondWave);
  }, [muted]);

  if (!winner) return null;

  const safeMapUrl = isSafeHttpUrl(winner.restaurant.mapUrl)
    ? winner.restaurant.mapUrl
    : 'https://map.kakao.com';
  const visual = getCategoryVisual(winner.restaurant.category);

  const bannedNominations = room.nominations
    .filter((n) => n.isBanned)
    .sort((a, b) => (a.banOrder ?? 0) - (b.banOrder ?? 0));

  const distanceLabel =
    winner.restaurant.distance >= 1000
      ? `${(winner.restaurant.distance / 1000).toFixed(2)}km`
      : `${winner.restaurant.distance}m`;

  const handleCopyAddress = async () => {
    if (!winner.restaurant.address) return;
    try {
      await navigator.clipboard.writeText(winner.restaurant.address);
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      {/* LoL VICTORY / MVP Spotlight Hero Showcase */}
      <motion.section
        initial={{ opacity: 0, y: 26, scale: 0.94, rotateX: 10 }}
        animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        style={{ perspective: 1000 }}
        className="relative overflow-hidden rounded-xl border border-[#C89B3C] bg-[#091428] shadow-[0_0_70px_rgba(200,155,60,0.24)]"
      >
        {/* Layered Background Spotlight & Dual Rotating Hextech Rings */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b ${visual.gradient} opacity-65`}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFF4D2] to-transparent" />
        <div className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 -translate-y-1/2">
          <div className="animate-spin-slow h-64 w-64 rounded-full border border-dashed border-[#C89B3C]/25" />
        </div>
        <div className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 -translate-y-1/2">
          <div className="animate-spin-reverse-slow h-44 w-44 rounded-full border border-[#0AC8B9]/20" />
        </div>

        <div className="relative z-10 px-6 py-8 text-center sm:px-10 sm:py-11">
          {/* Victory Crest Emblem */}
          <motion.div
            initial={{ scale: 0.3, rotate: -25, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ delay: 0.12, type: 'spring', stiffness: 280, damping: 18 }}
            className="relative mx-auto flex h-20 w-20 items-center justify-center"
          >
            <div className="absolute inset-0 rotate-45 rounded-xl border-2 border-[#C89B3C] bg-[#010A13] shadow-[0_0_32px_rgba(200,155,60,0.55)]" />
            <div className="absolute inset-1.5 rotate-45 rounded-lg border border-[#F0E6D2]/35" />
            <Trophy className="relative z-10 h-9 w-9 text-[#F0E6D2] drop-shadow-[0_0_12px_rgba(200,155,60,0.85)]" />
          </motion.div>

          {/* Cinematic Letter-Spacing Reveal Subtitle */}
          <motion.p
            initial={{ opacity: 0, letterSpacing: '0.5em' }}
            animate={{ opacity: 1, letterSpacing: '0.28em' }}
            transition={{ delay: 0.22, duration: 0.55, ease: 'easeOut' }}
            className="mt-6 font-mono text-xs font-black uppercase text-[#C89B3C]"
          >
            VICTORY · TODAY&apos;S LUNCH LOCKED IN
          </motion.p>

          {/* Winner Restaurant Name with Gold Shimmer */}
          <motion.h2
            initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="text-gold-shimmer mt-2 text-3xl font-black tracking-tight sm:text-5xl"
          >
            {winner.restaurant.name}
          </motion.h2>

          {/* Address + Copy Pill */}
          {winner.restaurant.address && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="mt-3 flex flex-wrap items-center justify-center gap-2"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#24344D] bg-[#040D1A]/85 px-3.5 py-1 text-xs text-[#A9B5C7]">
                <MapPin className="h-3.5 w-3.5 text-[#C89B3C]" />
                {winner.restaurant.address}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyAddress()}
                className="inline-flex items-center gap-1 rounded-full border border-[#2B3E58] bg-[#091428] px-3 py-1 font-mono text-[11px] font-bold text-[#D4CCB8] transition hover:border-[#0AC8B9] hover:text-[#0AC8B9]"
              >
                {copiedAddress ? (
                  <>
                    <Check className="h-3 w-3 text-[#0AC8B9]" />
                    복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    주소 복사
                  </>
                )}
              </button>
            </motion.div>
          )}

          {/* 3-Column Match Stat Cards */}
          <div className="mt-7 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
            {[
              {
                label: 'CATEGORY',
                value: winner.restaurant.category,
                sub: winner.restaurant.subCategory,
                icon: <SigilIcon sigil={visual.sigil} className="h-5 w-5" />,
                accent: visual.accentHex,
              },
              {
                label: 'WALK DISTANCE',
                value: `도보 약 ${winner.restaurant.walkMinutes}분`,
                sub: `사무실 기준 ${distanceLabel}`,
                icon: <Footprints className="h-5 w-5" />,
                accent: '#0AC8B9',
              },
              {
                label: 'SURVIVAL RECORD',
                value: `${room.nominations.length}곳 중 최후의 1곳`,
                sub:
                  winner.maxShield > 0
                    ? `중복 쉴드 보유 (잔여 ${winner.shield}/${winner.maxShield})`
                    : `${bannedNominations.length}번의 BAN 생존`,
                icon: <Shield className="h-5 w-5" />,
                accent: '#C89B3C',
              },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.42 + idx * 0.08, duration: 0.4 }}
                className="rounded-lg border border-[#1E2E47] bg-[#050E1D]/90 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#6B7A8F]">
                    {stat.label}
                  </span>
                  <span style={{ color: stat.accent }}>{stat.icon}</span>
                </div>
                <div className="mt-2 truncate text-base font-black text-[#F0E6D2]">
                  {stat.value}
                </div>
                <div className="mt-0.5 truncate text-xs text-[#8A95A5]">{stat.sub}</div>
              </motion.div>
            ))}
          </div>

          {/* Tags & MVP Nominator Reveal */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65 }}
            className="mt-6 flex flex-col items-center justify-between gap-4 rounded-lg border border-[#C89B3C]/25 bg-[#040C19]/80 px-5 py-4 sm:flex-row"
          >
            <div className="text-center sm:text-left">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#C89B3C]">
                MVP NOMINATED BY
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
                {winner.nominatedBy.map((name, i) => (
                  <motion.span
                    key={name}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.72 + i * 0.07 }}
                    className="inline-flex items-center gap-1.5 rounded border border-[#0AC8B9]/60 bg-[#0AC8B9]/15 px-3 py-1 text-xs font-black text-[#B5FAF3]"
                  >
                    <Crown className="h-3 w-3 text-[#C89B3C]" />
                    {name}
                  </motion.span>
                ))}
              </div>
            </div>

            {winner.restaurant.tags.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 sm:justify-end">
                {winner.restaurant.tags.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-[#24344D] bg-[#091428] px-2.5 py-1 font-mono text-[11px] text-[#8A95A5]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </motion.div>

          {/* Point Reward Status Banner */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className={`mt-4 flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-bold ${
              winner.rewardedUserIds?.includes(currentUserId)
                ? 'border-[#C89B3C] bg-[#1D1606] text-[#F0E6D2]'
                : 'border-[#1E2E47] bg-[#040C19]/70 text-[#8A95A5]'
            }`}
          >
            <Coins className="h-4 w-4 text-[#C89B3C]" />
            {winner.rewardedUserIds?.includes(currentUserId) ? (
              <span>축하합니다! 내가 고른 식당이 선정되어 +100P를 획득했습니다!</span>
            ) : room.participants.length < 2 ? (
              <span>2명 이상 참여한 판에서 우승 시 추천인 전원에게 1일 1회 +100P가 지급됩니다.</span>
            ) : winner.nominatedByIds.includes(currentUserId) ? (
              <span>오늘의 승리 보상(+100P)은 이미 수령하셨습니다. (1일 1회 지급)</span>
            ) : (
              <span>우승 식당 추천인 전원에게 +100P가 지급되었습니다!</span>
            )}
          </motion.div>

          {/* Primary & Secondary Action Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.75 }}
            className="mt-7 flex flex-col gap-3 sm:flex-row"
          >
            <a
              href={safeMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hex-sheen inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#F0E6D2]/60 bg-gradient-to-b from-[#D7AC4B] to-[#946E22] px-6 py-3.5 font-mono text-sm font-black uppercase tracking-wider text-[#010A13] shadow-[0_0_26px_rgba(200,155,60,0.4)] transition hover:brightness-110"
            >
              카카오맵에서 길찾기 · 상세 보기
              <ExternalLink className="h-4 w-4" />
            </a>

            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void onReset()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2B3E58] bg-[#040D1A] px-6 py-3.5 text-sm font-bold text-[#D4CCB8] transition hover:border-[#C89B3C] hover:text-white disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              다시 뽑기
            </button>
          </motion.div>
        </div>
      </motion.section>

      {/* 2-Column Match Recap: Banned Graveyard + Ban Timeline */}
      {(bannedNominations.length > 0 || room.ban_logs.length > 0) && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Left: Banned Graveyard */}
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45 }}
            className="rounded-xl border border-[#24344D] bg-[#091428]/90 p-5"
          >
            <div className="flex items-center justify-between border-b border-[#182538] pb-3">
              <p className="font-mono text-[11px] font-black uppercase tracking-[0.2em] text-[#E84057]">
                BANNED GRAVEYARD
              </p>
              <span className="font-mono text-[10px] text-[#6B7A8F]">
                {bannedNominations.length} ELIMINATED
              </span>
            </div>

            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {bannedNominations.map((item, idx) => (
                <motion.div
                  key={item.restaurant.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.55 + idx * 0.04 }}
                  className="flex items-center justify-between gap-2 rounded border border-[#2A141C] bg-[#0B0D14] px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono text-[10px] font-bold text-[#6B7A8F]">
                      #{String(item.banOrder ?? idx + 1).padStart(2, '0')}
                    </span>
                    <Ban className="h-3.5 w-3.5 shrink-0 text-[#E84057]" />
                    <span className="truncate font-semibold text-[#8A95A5] line-through">
                      {item.restaurant.name}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] font-bold text-[#FF4655]">
                    by {item.bannedBy}
                  </span>
                </motion.div>
              ))}
            </div>
          </motion.section>

          {/* Right: Ban Timeline */}
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.52 }}
            className="rounded-xl border border-[#24344D] bg-[#091428]/90 p-5"
          >
            <div className="flex items-center justify-between border-b border-[#182538] pb-3">
              <p className="font-mono text-[11px] font-black uppercase tracking-[0.2em] text-[#C89B3C]">
                MATCH TIMELINE
              </p>
              <span className="font-mono text-[10px] text-[#6B7A8F]">
                {room.ban_logs.length} ACTIONS
              </span>
            </div>

            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {[...room.ban_logs].reverse().map((log, idx) => (
                <div
                  key={log.id}
                  className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                    log.type === 'SHIELD_BREAK'
                      ? 'border-[#0AC8B9]/35 bg-[#051B28]/80'
                      : 'border-[#1E2E47] bg-[#050E1D]'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] text-[#6B7A8F]">
                      T{String(idx + 1).padStart(2, '0')} ·{' '}
                    </span>
                    <span className="font-bold text-[#F0E6D2]">{log.actorName}</span>
                    <span className="mx-1.5 text-[#5B687A]">→</span>
                    <span className="font-bold text-[#C89B3C]">{log.restaurantName}</span>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[9px] font-black uppercase ${
                      log.type === 'ITEM_REVIVE'
                        ? 'text-[#C89B3C]'
                        : log.type === 'SHIELD_BREAK' || log.type === 'ITEM_SHIELD'
                          ? 'text-[#0AC8B9]'
                          : 'text-[#FF4655]'
                    }`}
                  >
                    {log.type === 'ITEM_REVIVE'
                      ? 'REVIVE'
                      : log.type === 'ITEM_SHIELD'
                        ? 'SHIELD+1'
                        : log.type === 'SHIELD_BREAK'
                          ? 'BREAK'
                          : log.type === 'AUTO_BAN'
                            ? 'AUTO'
                            : 'BAN'}
                  </span>
                </div>
              ))}
            </div>
          </motion.section>
        </div>
      )}
    </div>
  );
}
