'use client';

import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { ExternalLink, RotateCcw } from 'lucide-react';
import type { LunchRoom } from '@/types/bapban';
import { playWinnerFanfare } from '@/lib/sound';
import { isSafeHttpUrl } from '@/lib/game-engine';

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
      particleCount: 80,
      spread: 65,
      origin: { y: 0.55 },
      colors: ['#141413', '#D93829', '#E5E3DC', '#8C8B85'],
    });
  }, [muted]);

  if (!winner) return null;

  const safeMapUrl = isSafeHttpUrl(winner.restaurant.mapUrl)
    ? winner.restaurant.mapUrl
    : 'https://map.kakao.com';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="rounded-2xl bg-[#141413] p-8 text-[#F6F5F0] sm:p-10"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#A8A69E]">
          STEP 03 · TODAY&apos;S LUNCH WINNER
        </p>

        <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-5xl">
          {winner.restaurant.name}
        </h2>

        <p className="mt-2 text-sm text-[#B8B6AE]">
          {winner.restaurant.category} · {winner.restaurant.subCategory} · 도보 약{' '}
          {winner.restaurant.walkMinutes}분 ({winner.restaurant.distance}m)
        </p>

        {winner.restaurant.address && (
          <p className="mt-1 text-xs text-[#8C8B85]">{winner.restaurant.address}</p>
        )}

        <div className="mt-7 border-t border-white/15 pt-5">
          <p className="text-xs text-[#A8A69E]">이 식당을 후보로 올린 팀원</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {winner.nominatedBy.map((name) => (
              <span
                key={name}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white"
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
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-[#141413] transition hover:bg-[#E4E2DA]"
          >
            카카오맵에서 보기
            <ExternalLink className="h-4 w-4" />
          </a>

          <button
            type="button"
            disabled={isUpdating}
            onClick={() => void onReset()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" />
            다시 뽑기
          </button>
        </div>
      </motion.section>

      {/* Fallen candidates */}
      {room.nominations.some((n) => n.isBanned) && (
        <section className="rounded-2xl border border-[#E4E2DA] bg-white p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6E6D68]">
            ELIMINATED CANDIDATES
          </p>
          <div className="mt-3 divide-y divide-[#F0EFE9]">
            {room.nominations
              .filter((n) => n.isBanned)
              .sort((a, b) => (a.banOrder ?? 0) - (b.banOrder ?? 0))
              .map((item) => (
                <div
                  key={item.restaurant.id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-[#9B9A94]">
                      #{String(item.banOrder ?? 0).padStart(2, '0')}
                    </span>
                    <span className="text-[#6E6D68] line-through">{item.restaurant.name}</span>
                  </div>
                  <span className="text-xs text-[#D93829]">BAN · {item.bannedBy}</span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
