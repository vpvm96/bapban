'use client';

import { useMemo, useState } from 'react';
import {
  Search,
  CheckCircle2,
  EyeOff,
  MapPin,
  Swords,
  Sparkles,
  X,
  RotateCcw,
} from 'lucide-react';
import type { LunchRoom, Restaurant } from '@/types/bapban';
import { playPickSound } from '@/lib/sound';

interface DraftViewProps {
  room: LunchRoom;
  currentUserId: string;
  restaurants: Restaurant[];
  hiddenIds: Set<string>;
  apiMode: 'kakao' | 'demo';
  muted: boolean;
  isUpdating: boolean;
  onSavePicks: (pickedIds: string[], ready: boolean) => Promise<void>;
  onHideRestaurant: (restaurant: Restaurant) => Promise<void>;
  onUnhideAll: () => Promise<void>;
  onStartBanPhase: () => Promise<void>;
}

export function DraftView({
  room,
  currentUserId,
  restaurants,
  hiddenIds,
  apiMode,
  muted,
  isUpdating,
  onSavePicks,
  onHideRestaurant,
  onUnhideAll,
  onStartBanPhase,
}: DraftViewProps) {
  const me = room.participants.find((p) => p.id === currentUserId);
  const isHost = room.host_id === currentUserId;

  const [selectedIds, setSelectedIds] = useState<string[]>(me?.pickedIds ?? []);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');

  const visibleRestaurants = useMemo(
    () => restaurants.filter((r) => !hiddenIds.has(r.id)),
    [restaurants, hiddenIds]
  );

  const categories = useMemo(() => {
    const cats = new Set<string>(['전체']);
    visibleRestaurants.forEach((r) => cats.add(r.category));
    return Array.from(cats);
  }, [visibleRestaurants]);

  const filteredRestaurants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleRestaurants.filter((r) => {
      if (selectedCategory !== '전체' && r.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.subCategory.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [visibleRestaurants, selectedCategory, search]);

  const selectedRestaurants = useMemo(
    () =>
      selectedIds
        .map((id) => restaurants.find((r) => r.id === id))
        .filter((r): r is Restaurant => Boolean(r)),
    [selectedIds, restaurants]
  );

  const readyCount = room.participants.filter((p) => p.ready).length;
  const totalPickedCount = room.participants.reduce((acc, p) => acc + p.pickedIds.length, 0);

  const togglePick = (id: string) => {
    if (me?.ready) return;
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= room.max_picks_per_user) {
        return prev;
      }
      playPickSound(muted);
      return [...prev, id];
    });
  };

  const handleToggleReady = async () => {
    if (me?.ready) {
      await onSavePicks(selectedIds, false);
    } else {
      if (selectedIds.length === 0) return;
      await onSavePicks(selectedIds, true);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Draft Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 backdrop-blur">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                PHASE 1 · 후보 식당 고르기 (최대 {room.max_picks_per_user}곳)
              </span>
              {apiMode === 'demo' && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300">
                  데모 식당 리스트 (KAKAO_REST_API_KEY 설정 시 실데이터 자동 로드)
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">
              오늘 먹고 싶은 식당을 몰래 골라 후보에 올리세요
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              누가 어떤 식당을 올렸는지는 최종 결과까지 비공개입니다.
              {room.shield_enabled && ' 2명 이상이 겹치면 BAN을 1번 버티는 쉴드가 부여됩니다!'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2 text-sm">
              <span className="text-slate-400">준비 완료 </span>
              <span className="font-bold text-emerald-400">
                {readyCount} / {room.participants.length}
              </span>
            </div>

            {isHost && (
              <button
                type="button"
                disabled={isUpdating || totalPickedCount < 2}
                onClick={() => void onStartBanPhase()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-rose-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Swords className="h-4 w-4" />
                서바이벌 BAN 시작
              </button>
            )}
          </div>
        </div>

        {/* Selected Slots */}
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400">
              내 선택 ({selectedIds.length}/{room.max_picks_per_user}):
            </span>
            {selectedRestaurants.length === 0 ? (
              <span className="text-xs text-slate-500">아래 목록에서 식당을 클릭해 주세요</span>
            ) : (
              selectedRestaurants.map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200"
                >
                  {r.name}
                  {!me?.ready && (
                    <button
                      type="button"
                      onClick={() => togglePick(r.id)}
                      className="text-emerald-300/80 hover:text-white"
                      aria-label={`${r.name} 선택 해제`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              ))
            )}
          </div>

          <button
            type="button"
            disabled={isUpdating || (!me?.ready && selectedIds.length === 0)}
            onClick={() => void handleToggleReady()}
            className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              me?.ready
                ? 'border border-emerald-500/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {me?.ready ? '선택 완료됨 (수정하기)' : '선택 완료'}
          </button>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="식당 이름, 메뉴, 태그 검색 (예: 돈까스, 국물, 면)"
            className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-500/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
          {hiddenIds.size > 0 && (
            <button
              type="button"
              onClick={() => void onUnhideAll()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-400 hover:text-white"
              title="숨긴 식당 모두 복구"
            >
              <RotateCcw className="h-3 w-3" />
              숨김 복구 ({hiddenIds.size})
            </button>
          )}
        </div>
      </div>

      {/* Restaurant Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filteredRestaurants.map((restaurant) => {
          const isSelected = selectedIds.includes(restaurant.id);
          const isMaxReached = !isSelected && selectedIds.length >= room.max_picks_per_user;

          return (
            <div
              key={restaurant.id}
              onClick={() => togglePick(restaurant.id)}
              className={`group relative cursor-pointer rounded-xl border p-4 transition ${
                isSelected
                  ? 'border-emerald-400 bg-emerald-500/15 shadow-lg shadow-emerald-500/10'
                  : isMaxReached || me?.ready
                    ? 'border-slate-800/70 bg-slate-900/40 opacity-60'
                    : 'border-slate-800 bg-slate-900/70 hover:border-amber-500/50 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-base font-bold text-white">
                      {restaurant.name}
                    </span>
                    {isSelected && (
                      <span className="shrink-0 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                        PICK
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {restaurant.category} · {restaurant.subCategory}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onHideRestaurant(restaurant);
                  }}
                  title="이 식당 영구 숨기기 (술집/지뢰 제거)"
                  className="rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-rose-500/20 hover:text-rose-400 group-hover:opacity-100"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {restaurant.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-slate-950/70 px-2 py-0.5 text-[11px] text-slate-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  도보 약 {restaurant.walkMinutes}분 ({restaurant.distance}m)
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {filteredRestaurants.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 py-12 text-center text-sm text-slate-400">
          검색 조건에 맞는 식당이 없습니다.
        </div>
      )}
    </div>
  );
}
