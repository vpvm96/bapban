'use client';

import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { Trophy, ExternalLink, MapPin, RotateCcw, Users, Sparkles } from 'lucide-react';
import type { LunchRoom } from '@/types/bapban';
import { playWinnerFanfare } from '@/lib/sound';

interface ResultViewProps {
  room: LunchRoom;
  currentUserId: string;
  muted: boolean;
  isUpdating: boolean;
  onRematch: () => Promise<void>;
}

export function ResultView({
  room,
  currentUserId,
  muted,
  isUpdating,
  onRematch,
}: ResultViewProps) {
  const winner = room.winner;
  const isHost = room.host_id === currentUserId;

  useEffect(() => {
    playWinnerFanfare(muted);
    void confetti({
      particleCount: 110,
      spread: 80,
      origin: { y: 0.55 },
      colors: ['#f59e0b', '#f43f5e', '#10b981', '#38bdf8'],
    });
  }, [muted]);

  if (!winner) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-slate-300">
        우승 식당 정보를 불러오는 중입니다.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        className="relative overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-amber-500/15 via-slate-900 to-slate-950 p-8 text-center shadow-2xl shadow-amber-500/20"
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
          <Trophy className="h-9 w-9" />
        </div>

        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-extrabold tracking-wider text-amber-300">
          <Sparkles className="h-3.5 w-3.5" />
          TODAY&apos;S LUNCH LOCKED!
        </span>

        <h2 className="mt-3 text-3xl font-black text-white sm:text-4xl">
          {winner.restaurant.name}
        </h2>
        <p className="mt-1.5 text-sm font-medium text-amber-200/90">
          {winner.restaurant.category} · {winner.restaurant.subCategory}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {winner.restaurant.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-slate-200"
            >
              #{tag}
            </span>
          ))}
        </div>

        <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/80 p-4 text-sm text-slate-300">
          <div className="flex items-center justify-center gap-1.5 text-slate-200">
            <MapPin className="h-4 w-4 text-amber-400" />
            도보 약 {winner.restaurant.walkMinutes}분 ({winner.restaurant.distance}m)
          </div>
          {winner.restaurant.address && (
            <p className="mt-1 text-xs text-slate-400">{winner.restaurant.address}</p>
          )}

          <div className="mt-3 border-t border-slate-800 pt-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Users className="h-3.5 w-3.5 text-emerald-400" />이 식당을 후보로 올린 사람:
            </span>
            <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
              {winner.nominatedBy.map((name) => (
                <span
                  key={name}
                  className="rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-bold text-emerald-300"
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <a
            href={winner.restaurant.mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-extrabold text-slate-950 transition hover:bg-amber-300"
          >
            <ExternalLink className="h-4 w-4" />
            카카오맵으로 위치 보기
          </a>

          {isHost && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void onRematch()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              같은 팀원으로 한 판 더
            </button>
          )}
        </div>
      </motion.div>

      {/* Fallen Candidates Summary */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-300">아쉽게 탈락한 후보들</h3>
        <div className="flex flex-wrap gap-2">
          {room.nominations
            .filter((n) => n.isBanned)
            .sort((a, b) => (a.banOrder ?? 0) - (b.banOrder ?? 0))
            .map((item) => (
              <span
                key={item.restaurant.id}
                className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-400"
              >
                <span className="line-through">{item.restaurant.name}</span>{' '}
                <span className="text-rose-400/80">(BAN: {item.bannedBy})</span>
              </span>
            ))}
        </div>
      </div>
    </div>
  );
}
