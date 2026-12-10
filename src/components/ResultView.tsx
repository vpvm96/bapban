'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ExternalLink,
  RotateCcw,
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
  Lock,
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

  // Game-style Lock-In confirmation audio cue (no confetti)
  useEffect(() => {
    playWinnerFanfare(muted);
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
      {/* Game-Style CHAMPION LOCKED IN Showcase */}
      <motion.section
        initial={{ opacity: 0, scale: 1.03, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        className="relative rounded-xl border border-[#C89B3C] bg-[#091428] shadow-[0_0_70px_rgba(200,155,60,0.22)]"
      >
        {/* Clipped Background Effects Layer (keeps outer border/glow unclipped) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
          <div
            className={`absolute inset-x-0 top-0 h-72 bg-gradient-to-b ${visual.gradient} opacity-65`}
          />
          <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#FFF4D2] to-transparent" />

          {/* One-Shot Tactical Hextech Scanline Sweep */}
          <motion.div
            initial={{ y: '-20%', opacity: 0.75 }}
            animate={{ y: '480%', opacity: 0 }}
            transition={{ duration: 0.9, delay: 0.14, ease: 'easeOut' }}
            className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent via-[#0AC8B9]/18 to-transparent"
          />

          {/* Horizontal Lock-In Energy Flare Beam */}
          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: [0, 1.05, 1], opacity: [0, 1, 0] }}
            transition={{ duration: 0.7, delay: 0.16, times: [0, 0.35, 1], ease: 'easeOut' }}
            className="absolute inset-x-6 top-[92px] h-[2px] origin-center bg-gradient-to-r from-transparent via-[#F0E6D2] to-transparent shadow-[0_0_24px_#C89B3C]"
          />

          {/* Dual Rotating Background Telemetry Rings */}
          <div className="absolute left-1/2 top-[92px] -translate-x-1/2 -translate-y-1/2">
            <div className="animate-spin-slow h-64 w-64 rounded-full border border-dashed border-[#C89B3C]/25" />
          </div>
          <div className="absolute left-1/2 top-[92px] -translate-x-1/2 -translate-y-1/2">
            <div className="animate-spin-reverse-slow h-44 w-44 rounded-full border border-[#0AC8B9]/20" />
          </div>
        </div>

        <div className="relative z-10 px-6 py-8 text-center sm:px-10 sm:py-11">
          {/* Custom Hextech Octagon Lock-In Crest (replaces Trophy icon) */}
          <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
            {/* Dual Lock-In Shockwave Rings on Impact */}
            <motion.div
              initial={{ scale: 0.55, opacity: 0.9 }}
              animate={{ scale: 2.15, opacity: 0 }}
              transition={{ delay: 0.16, duration: 0.65, ease: 'easeOut' }}
              className="pointer-events-none absolute h-24 w-24 rounded-full border-2 border-[#C89B3C]"
            />
            <motion.div
              initial={{ scale: 0.5, opacity: 0.8 }}
              animate={{ scale: 1.75, opacity: 0 }}
              transition={{ delay: 0.22, duration: 0.55, ease: 'easeOut' }}
              className="pointer-events-none absolute h-24 w-24 rounded-full border border-[#0AC8B9]"
            />

            {/* 4-Corner Tactical Lock-On Brackets Clamping Inward */}
            <motion.div
              initial={{ scale: 1.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-0"
            >
              <span className="absolute left-0 top-0 h-3.5 w-3.5 border-l-2 border-t-2 border-[#0AC8B9]" />
              <span className="absolute right-0 top-0 h-3.5 w-3.5 border-r-2 border-t-2 border-[#0AC8B9]" />
              <span className="absolute bottom-0 left-0 h-3.5 w-3.5 border-b-2 border-l-2 border-[#0AC8B9]" />
              <span className="absolute bottom-0 right-0 h-3.5 w-3.5 border-b-2 border-r-2 border-[#0AC8B9]" />
            </motion.div>

            {/* Hexagonal / Octagonal Hextech Core Crest Slamming In */}
            <motion.div
              initial={{ scale: 2.1, opacity: 0, filter: 'brightness(2)' }}
              animate={{ scale: [2.1, 0.94, 1], opacity: 1, filter: 'brightness(1)' }}
              transition={{ duration: 0.38, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex h-24 w-24 items-center justify-center"
            >
              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 h-full w-full drop-shadow-[0_0_24px_rgba(200,155,60,0.55)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="hexCrestGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFF4D2" />
                    <stop offset="50%" stopColor="#C89B3C" />
                    <stop offset="100%" stopColor="#785A28" />
                  </linearGradient>
                </defs>
                {/* Outer Octagon Frame */}
                <polygon
                  points="30,4 70,4 96,30 96,70 70,96 30,96 4,70 4,30"
                  fill="#030C18"
                  stroke="url(#hexCrestGrad)"
                  strokeWidth="2.5"
                />
                {/* Inner Tactical Rim */}
                <polygon
                  points="33,11 67,11 89,33 89,67 67,89 33,89 11,67 11,33"
                  fill="none"
                  stroke="#0AC8B9"
                  strokeOpacity="0.45"
                  strokeWidth="1"
                  strokeDasharray="4 3"
                />
                {/* Top & Bottom Apex Diamonds */}
                <polygon points="50,0 54,5 50,10 46,5" fill="#F0E6D2" />
                <polygon points="50,90 54,95 50,100 46,95" fill="#C89B3C" />
              </svg>

              {/* Category-Specific Champion Sigil Icon */}
              <div
                className="relative z-10 flex h-12 w-12 items-center justify-center rounded-lg border border-[#C89B3C]/40 bg-[#071326]/90 shadow-[inset_0_0_16px_rgba(200,155,60,0.22)]"
                style={{ color: visual.accentHex }}
              >
                <SigilIcon
                  sigil={visual.sigil}
                  className="h-6 w-6 drop-shadow-[0_0_10px_rgba(240,230,210,0.6)]"
                />
              </div>
            </motion.div>

            {/* Micro LOCKED IN Stamp Badge */}
            <motion.div
              initial={{ scale: 1.6, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ delay: 0.24, type: 'spring', stiffness: 460, damping: 22 }}
              className="absolute -bottom-2.5 z-20 inline-flex items-center gap-1 rounded border border-[#0AC8B9] bg-[#041724] px-2 py-0.5 font-mono text-[9px] font-black uppercase tracking-[0.2em] text-[#0AC8B9] shadow-[0_0_14px_rgba(10,200,185,0.45)]"
            >
              <Lock className="h-2.5 w-2.5" />
              LOCKED
            </motion.div>
          </div>

          {/* Cinematic Game Confirmation Subtitle */}
          <motion.p
            initial={{ opacity: 0, letterSpacing: '0.45em' }}
            animate={{ opacity: 1, letterSpacing: '0.26em' }}
            transition={{ delay: 0.24, duration: 0.45, ease: 'easeOut' }}
            className="mt-6 font-mono text-xs font-black uppercase text-[#C89B3C]"
          >
            MATCH CONFIRMED · TODAY&apos;S PICK LOCKED IN
          </motion.p>

          {/* Winner Restaurant Name with Slam-Reveal */}
          <motion.h2
            initial={{ opacity: 0, scale: 1.16, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: 0.28, duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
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
                    key={`${winner.nominatedByIds[i] ?? name}-${i}`}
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
              ))}
            </div>
          </motion.section>
        </div>
      )}
    </div>
  );
}
