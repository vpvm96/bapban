'use client';

import { Copy, Check, Crown, Users, Play, Shield, Clock, Utensils } from 'lucide-react';
import { useState } from 'react';
import type { LunchRoom } from '@/types/bapban';

interface LobbyViewProps {
  room: LunchRoom;
  currentUserId: string;
  onStartDraft: () => void;
  isUpdating: boolean;
}

export function LobbyView({ room, currentUserId, onStartDraft, isUpdating }: LobbyViewProps) {
  const [copied, setCopied] = useState(false);
  const isHost = room.host_id === currentUserId;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
              <Utensils className="h-3.5 w-3.5" />
              LOBBY · 대기실
            </span>
            <h2 className="mt-2 text-2xl font-bold text-white">
              팀원들이 모이면 점심 밴픽을 시작하세요
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              기준 위치: <span className="font-medium text-slate-200">{room.office_name}</span> (반경{' '}
              {room.office_radius}m)
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-400/50 hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                초대 링크 복사됨
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-amber-400" />
                초대 링크 복사 ({room.code})
              </>
            )}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs text-slate-400">
              <Utensils className="h-3.5 w-3.5 text-amber-400" />
              인당 최대 추천
            </div>
            <div className="mt-1 text-lg font-bold text-white">{room.max_picks_per_user}곳</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs text-slate-400">
              <Clock className="h-3.5 w-3.5 text-rose-400" />
              턴 제한시간
            </div>
            <div className="mt-1 text-lg font-bold text-white">{room.turn_seconds}초</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-xs text-slate-400">
              <Shield className="h-3.5 w-3.5 text-sky-400" />
              중복 추천 쉴드
            </div>
            <div className="mt-1 text-lg font-bold text-white">
              {room.shield_enabled ? 'ON' : 'OFF'}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-4 w-4 text-emerald-400" />
            참가자 ({room.participants.length}명)
          </h3>
          <span className="text-xs text-slate-400">1명으로도 혼자 테스트 가능합니다</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {room.participants.map((p) => (
            <div
              key={p.id}
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                p.id === currentUserId
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-slate-800 bg-slate-950/60'
              }`}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-amber-300">
                {p.name.slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-white">{p.name}</span>
                  {p.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                </div>
                <span className="text-xs text-slate-400">
                  {p.id === currentUserId ? '나' : '입장 완료'}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6">
          {isHost ? (
            <button
              type="button"
              disabled={isUpdating || room.participants.length === 0}
              onClick={onStartDraft}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 px-6 py-4 text-base font-bold text-slate-950 shadow-lg shadow-rose-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-5 w-5 fill-current" />
              후보 식당 고르기 시작 (DRAFT)
            </button>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 py-4 text-center text-sm text-slate-400">
              방장이 게임을 시작할 때까지 잠시 기다려 주세요...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
