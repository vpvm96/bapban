'use client';

import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { ExternalLink, RotateCcw, Trophy, MapPin } from 'lucide-react';
import type { LunchRoom } from '@/types/bapban';
import { playWinnerFanfare } from '@/lib/sound';
import { isSafeHttpUrl } from '@/lib/game-engine';
import { getCategoryVisual } from '@/lib/category-theme';

interface ResultViewProps {
  room: LunchRoom;
  muted: boolean;
  isUpdating: boolean;
  onReset: () => Promise<void>;
}

export function ResultView({ room, muted, isUpdating, onReset }: ResultViewProps) {
  const winner = room.winner;

  useEffect(() => {
    playWinnerFanfare(muted);
    void confetti({
      particleCount: 110,
      spread: 75,
      origin: { y: 0.5 },
      colors: ['#C89B3C', '#F0E6D2', '#0AC8B9', '#E84057'],
    });
  }, [muted]);

  if (!winner) return null;

  const safeMapUrl = isSafeHttpUrl(winner.restaurant.mapUrl)
    ? winner.restaurant.mapUrl
    : 'https://map.kakao.com';
  const visual = getCategoryVisual(winner.restaurant.category);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* LoL VICTORY Emblem Winner Showcase */}
      <motion.section
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="relative overflow-hidden rounded-lg border border-[#C89B3C] bg-[#091428] p-7 text-center shadow-[0_0_50px_rgba(200,155,60,0.22)] sm:p-10"
      >
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b ${visual.gradient} opacity-60`}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F0E6D2] to-transparent" />

        <div className="relative z-10">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 320, damping: 20 }}
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#C89B3C] bg-[#010A13] shadow-[0_0_28px_rgba(200,155,60,0.5)]"
          >
            <Trophy className="h-8 w-8 text-[#C89B3C]" />
          </motion.div>

          <p className="mt-4 font-mono text-xs font-black uppercase tracking-[0.3em] text-[#C89B3C]">
            VICTORY · FINAL LOCKED IN
          </p>

          <h2 className="mt-2 text-3xl font-black tracking-tight text-[#F0E6D2] sm:text-5xl">
            {winner.restaurant.name}
          </h2>

          <p className="mt-3 text-sm font-medium text-[#A9B5C7]">
            {winner.restaurant.category} · {winner.restaurant.subCategory} · 도보 약{' '}
            <span className="font-mono font-bold text-[#0AC8B9]">
              {winner.restaurant.walkMinutes}분
            </span>{' '}
            ({winner.restaurant.distance}m)
          </p>

          {winner.restaurant.address && (
            <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-[#7F8D9F]">
              <MapPin className="h-3.5 w-3.5 text-[#C89B3C]" />
              {winner.restaurant.address}
            </p>
          )}

          {/* Nominator Reveal */}
          <div className="mt-7 border-t border-[#C89B3C]/25 pt-5">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#8A95A5]">
              NOMINATED BY
            </p>
            <div className="mt-2.5 flex flex-wrap justify-center gap-2">
              {winner.nominatedBy.map((name) => (
                <span
                  key={name}
                  className="rounded border border-[#0AC8B9]/60 bg-[#0AC8B9]/15 px-3.5 py-1 text-xs font-bold text-[#B5FAF3]"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href={safeMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded border border-[#F0E6D2]/60 bg-gradient-to-b from-[#C89B3C] to-[#946E22] px-5 py-3.5 font-mono text-sm font-black uppercase tracking-wider text-[#010A13] shadow-[0_0_20px_rgba(200,155,60,0.35)] transition hover:brightness-110"
            >
              카카오맵에서 보기
              <ExternalLink className="h-4 w-4" />
            </a>

            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void onReset()}
              className="inline-flex items-center justify-center gap-2 rounded border border-[#2B3E58] bg-[#040D1A] px-5 py-3.5 text-sm font-bold text-[#D4CCB8] transition hover:border-[#C89B3C] hover:text-white disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              다시 뽑기
            </button>
          </div>
        </div>
      </motion.section>

      {/* Banned Graveyard */}
      {room.nominations.some((n) => n.isBanned) && (
        <section className="rounded-lg border border-[#24344D] bg-[#091428]/90 p-6">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#E84057]">
            BANNED GRAVEYARD
          </p>
          <div className="mt-3 divide-y divide-[#182538]">
            {room.nominations
              .filter((n) => n.isBanned)
              .sort((a, b) => (a.banOrder ?? 0) - (b.banOrder ?? 0))
              .map((item) => (
                <div
                  key={item.restaurant.id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-[#6B7A8F]">
                      #{String(item.banOrder ?? 0).padStart(2, '0')}
                    </span>
                    <span className="text-[#8A95A5] line-through">{item.restaurant.name}</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#FF4655]">
                    BANNED · {item.bannedBy}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
