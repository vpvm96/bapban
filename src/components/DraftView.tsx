'use client';

import { useMemo, useState } from 'react';
import { Search, EyeOff, RotateCcw, X, Check } from 'lucide-react';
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
  onUpdateRules: (rules: {
    maxPicks?: number;
    turnSeconds?: number;
    shieldEnabled?: boolean;
  }) => Promise<void>;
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
  onUpdateRules,
}: DraftViewProps) {
  const me = room.participants.find((p) => p.id === currentUserId);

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
  const uniqueNominatedCount = useMemo(() => {
    const set = new Set<string>();
    room.participants.forEach((p) => p.pickedIds.forEach((id) => set.add(id)));
    return set.size;
  }, [room.participants]);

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
    <div className="space-y-6 pb-28">
      {/* Editorial Intro + Participants Strip */}
      <section className="rounded-2xl border border-[#E4E2DA] bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6E6D68]">
              STEP 01 · DRAFT NOMINATIONS
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
              오늘 가고 싶은 식당을 최대 {room.max_picks_per_user}곳 고르세요
            </h1>
            <p className="mt-1.5 text-sm text-[#6E6D68]">
              누가 올렸는지는 최종 우승 식당이 결정될 때까지 비공개입니다.
              {room.shield_enabled && ' 2명 이상 겹친 식당은 BAN을 1회 버팁니다.'}
            </p>
          </div>

          {/* Inline compact rule controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center rounded-lg border border-[#E4E2DA] bg-[#F6F5F0] p-0.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => void onUpdateRules({ maxPicks: n })}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    room.max_picks_per_user === n
                      ? 'bg-[#141413] text-white'
                      : 'text-[#6E6D68] hover:text-[#141413]'
                  }`}
                >
                  최대 {n}개
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void onUpdateRules({ shieldEnabled: !room.shield_enabled })}
              className={`rounded-lg border px-3 py-1.5 font-medium transition ${
                room.shield_enabled
                  ? 'border-[#141413] bg-[#141413] text-white'
                  : 'border-[#E4E2DA] bg-white text-[#6E6D68] hover:text-[#141413]'
              }`}
            >
              중복 쉴드 {room.shield_enabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Participant status list */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE2] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#6E6D68]">
              참여자 {room.participants.length}명
            </span>
            {room.participants.map((p) => (
              <span
                key={p.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  p.ready
                    ? 'border-[#141413] bg-[#141413] text-white'
                    : 'border-[#E4E2DA] bg-[#F6F5F0] text-[#4A4945]'
                }`}
              >
                {p.ready && <Check className="h-3 w-3" />}
                {p.name}
                {p.pickedIds.length > 0 && (
                  <span className="font-mono text-[10px] opacity-70">{p.pickedIds.length}</span>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-[#6E6D68]">
            <span>
              준비 <strong className="font-mono text-[#141413]">{readyCount}</strong>/
              {room.participants.length}
            </span>
            <span>·</span>
            <span>
              모인 후보 <strong className="font-mono text-[#141413]">{uniqueNominatedCount}</strong>곳
            </span>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8B85]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="식당명, 메뉴, 태그 검색"
            className="w-full rounded-xl border border-[#E4E2DA] bg-white py-2.5 pl-10 pr-4 text-sm text-[#141413] placeholder-[#9B9A94] outline-none transition focus:border-[#141413]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                selectedCategory === cat
                  ? 'bg-[#141413] text-white'
                  : 'border border-[#E4E2DA] bg-white text-[#575651] hover:border-[#141413]'
              }`}
            >
              {cat}
            </button>
          ))}
          {hiddenIds.size > 0 && (
            <button
              type="button"
              onClick={() => void onUnhideAll()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-white px-2.5 py-1.5 text-xs text-[#6E6D68] hover:border-[#141413] hover:text-[#141413]"
            >
              <RotateCcw className="h-3 w-3" />
              숨김 복구 ({hiddenIds.size})
            </button>
          )}
        </div>
      </div>

      {apiMode === 'demo' && (
        <div className="rounded-xl border border-[#E4E2DA] bg-[#EFECE4] px-4 py-2.5 text-xs text-[#575651]">
          현재 기본 데모 식당 목록을 표시 중입니다. Vercel 환경 변수에{' '}
          <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#141413]">
            KAKAO_REST_API_KEY
          </code>
          를 추가하면 설정한 사무실 반경 내 실제 식당이 자동으로 로드됩니다.
        </div>
      )}

      {/* Restaurant Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filteredRestaurants.map((restaurant) => {
          const pickIndex = selectedIds.indexOf(restaurant.id);
          const isSelected = pickIndex !== -1;
          const isMaxReached = !isSelected && selectedIds.length >= room.max_picks_per_user;

          return (
            <div
              key={restaurant.id}
              onClick={() => togglePick(restaurant.id)}
              className={`group relative cursor-pointer rounded-xl border p-4 transition-all ${
                isSelected
                  ? 'border-[#141413] bg-white ring-1 ring-[#141413]'
                  : isMaxReached || me?.ready
                    ? 'border-[#EAE8E1] bg-white/50 opacity-50'
                    : 'border-[#E4E2DA] bg-white hover:border-[#141413]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-[15px] font-bold tracking-tight text-[#141413]">
                      {restaurant.name}
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6E6D68]">
                    {restaurant.category} · {restaurant.subCategory}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isSelected ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#141413] font-mono text-[11px] font-bold text-white">
                      {pickIndex + 1}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onHideRestaurant(restaurant);
                      }}
                      title="목록에서 영구 숨기기"
                      className="rounded-md p-1 text-[#A1A09A] opacity-0 transition hover:bg-[#F6F5F0] hover:text-[#D93829] group-hover:opacity-100"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#6E6D68]">
                <div className="flex flex-wrap gap-1">
                  {restaurant.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="rounded bg-[#F6F5F0] px-2 py-0.5 text-[11px] text-[#575651]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#6E6D68]">
                  도보 {restaurant.walkMinutes}분
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {filteredRestaurants.length === 0 && (
        <div className="rounded-2xl border border-[#E4E2DA] bg-white py-12 text-center text-sm text-[#6E6D68]">
          조건에 맞는 식당이 없습니다.
        </div>
      )}

      {/* Sticky Bottom Action Dock */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E4E2DA] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#6E6D68]">
              MY PICKS {selectedIds.length}/{room.max_picks_per_user}
            </span>
            {selectedRestaurants.map((r) => (
              <span
                key={r.id}
                className="inline-flex items-center gap-1 rounded-full border border-[#141413] bg-[#F6F5F0] px-2.5 py-0.5 text-xs font-medium text-[#141413]"
              >
                {r.name}
                {!me?.ready && (
                  <button
                    type="button"
                    onClick={() => togglePick(r.id)}
                    className="text-[#6E6D68] hover:text-[#D93829]"
                    aria-label={`${r.name} 제거`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUpdating || (!me?.ready && selectedIds.length === 0)}
              onClick={() => void handleToggleReady()}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                me?.ready
                  ? 'border border-[#141413] bg-white text-[#141413] hover:bg-[#F6F5F0]'
                  : 'bg-[#141413] text-white hover:bg-[#2B2B29]'
              }`}
            >
              {me?.ready ? '선택 수정' : '선택 완료'}
            </button>

            <button
              type="button"
              disabled={isUpdating || uniqueNominatedCount < 2}
              onClick={() => void onStartBanPhase()}
              className="rounded-xl bg-[#D93829] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#B92B1E] disabled:cursor-not-allowed disabled:opacity-35"
            >
              BAN 시작 ({uniqueNominatedCount}곳)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
