'use client';

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  EyeOff,
  RotateCcw,
  X,
  Check,
  Flame,
  Swords,
  Crown,
  Sparkles,
  Zap,
  Flower2,
  Coffee,
  Utensils,
  Loader2,
} from 'lucide-react';
import type { LunchRoom, Restaurant } from '@/types/bapban';
import { playPickSound } from '@/lib/sound';
import { getCategoryVisual, type CategoryVisual } from '@/lib/category-theme';

interface DraftViewProps {
  room: LunchRoom;
  currentUserId: string;
  restaurants: Restaurant[];
  hiddenIds: Set<string>;
  apiMode: 'kakao' | 'demo';
  muted: boolean;
  isUpdating: boolean;
  pendingAction: 'pick' | 'start_ban' | 'ban' | 'reset' | null;
  onSavePicks: (pickedIds: string[], ready: boolean) => Promise<void>;
  onHideRestaurant: (restaurant: Restaurant) => Promise<void>;
  onUnhideAll: () => Promise<void>;
  onStartBanPhase: () => Promise<void>;
  onUpdateRules: (rules: {
    maxPicks?: number;
    turnSeconds?: number;
    shieldEnabled?: boolean;
  }) => Promise<void>;
  onSearchRestaurants: (query: string) => Promise<Restaurant[]>;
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

export function DraftView({
  room,
  currentUserId,
  restaurants,
  hiddenIds,
  apiMode,
  muted,
  isUpdating,
  pendingAction,
  onSavePicks,
  onHideRestaurant,
  onUnhideAll,
  onStartBanPhase,
  onUpdateRules,
  onSearchRestaurants,
}: DraftViewProps) {
  const me = room.participants.find((p) => p.id === currentUserId);

  const [selectedIds, setSelectedIds] = useState<string[]>(me?.pickedIds ?? []);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');
  const [remoteResults, setRemoteResults] = useState<Restaurant[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);

  // Debounced Kakao 1km live keyword search so restaurants beyond the initial grid are always findable
  useEffect(() => {
    const q = search.trim();
    if (q.length < 1) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      const found = await onSearchRestaurants(q);
      if (!cancelled) {
        setRemoteResults(found);
        setIsSearchingRemote(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, onSearchRestaurants]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (value.trim().length < 1) {
      setRemoteResults([]);
      setIsSearchingRemote(false);
    } else {
      setIsSearchingRemote(true);
    }
  };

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
    const localMatches = visibleRestaurants.filter((r) => {
      if (selectedCategory !== '전체' && r.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.subCategory.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    if (!q || remoteResults.length === 0) return localMatches;

    const seen = new Set(localMatches.map((r) => r.id));
    const merged = [...localMatches];
    for (const r of remoteResults) {
      if (seen.has(r.id) || hiddenIds.has(r.id)) continue;
      if (selectedCategory !== '전체' && r.category !== selectedCategory) continue;
      seen.add(r.id);
      merged.push(r);
    }
    return merged;
  }, [visibleRestaurants, selectedCategory, search, remoteResults, hiddenIds]);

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

  const slots = Array.from({ length: room.max_picks_per_user }, (_, i) => selectedRestaurants[i] ?? null);
  const isLockingIn = pendingAction === 'pick';
  const isStartingBan = pendingAction === 'start_ban';

  return (
    <div className="space-y-6 pb-32">
      {/* Hextech Transition Overlay when entering BAN Phase */}
      <AnimatePresence>
        {isStartingBan && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/85 px-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex w-full max-w-sm flex-col items-center overflow-hidden rounded-xl border border-[#E84057]/60 bg-[#091428]/95 px-8 py-10 text-center shadow-[0_0_60px_rgba(232,64,87,0.3)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#FF4655] to-transparent" />
              <div className="relative flex h-20 w-20 items-center justify-center">
                <div className="animate-spin-slow absolute inset-0 rounded-full border border-dashed border-[#FF4655]/75" />
                <div className="animate-spin-reverse-slow absolute inset-2.5 rounded-full border border-[#C89B3C]/55" />
                <div className="relative flex h-11 w-11 rotate-45 items-center justify-center rounded-lg border-2 border-[#FF4655] bg-[#16050A] shadow-[0_0_24px_rgba(255,70,85,0.5)]">
                  <Swords className="h-5 w-5 -rotate-45 text-[#F0E6D2]" />
                </div>
              </div>

              <p className="mt-5 font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#FF4655]">
                ENTERING SURVIVAL BAN
              </p>
              <h3 className="mt-1.5 text-lg font-black tracking-tight text-[#F0E6D2]">
                밴 페이즈 아레나 진입 중...
              </h3>
              <p className="mt-1.5 text-xs text-[#8A95A5]">
                후보 식당 {uniqueNominatedCount}곳과 턴 순서를 세팅하고 있습니다.
              </p>

              <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-[#010A13] p-[1px] ring-1 ring-[#2B1D28]">
                <div className="animate-hex-scan h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#FF4655] to-[#C89B3C] shadow-[0_0_12px_rgba(255,70,85,0.6)]" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Hextech Champion Select Header Panel */}
      <section className="relative overflow-hidden rounded-lg border border-[#C89B3C]/40 bg-[#091428]/90 p-5 shadow-[0_0_30px_rgba(0,0,0,0.45)] sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C89B3C] to-transparent" />

        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rotate-45 bg-[#0AC8B9]" />
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#0AC8B9]">
                PHASE 01 · CHAMPION DRAFT
              </p>
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-[#F0E6D2] sm:text-3xl">
              오늘의 후보 식당을 최대{' '}
              <span className="text-[#C89B3C]">{room.max_picks_per_user}곳</span> 선택하세요
            </h1>
            <p className="mt-1.5 text-xs text-[#9AA6B8] sm:text-sm">
              누가 골랐는지는 최종 승리 식당이 확정될 때까지 비공개입니다.{' '}
              <span className="text-[#C89B3C]">
                우승 시 추천인 전원 +100P 지급 · 방어/부활은 상점 아이템으로 사용!
              </span>
            </p>
          </div>

          {/* Inline Hextech rule controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center rounded border border-[#785A28]/60 bg-[#010A13]/80 p-0.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => void onUpdateRules({ maxPicks: n })}
                  className={`rounded px-2.5 py-1 font-mono font-bold transition ${
                    room.max_picks_per_user === n
                      ? 'bg-[#C89B3C] text-[#010A13]'
                      : 'text-[#8A95A5] hover:text-[#F0E6D2]'
                  }`}
                >
                  {n} PICK
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Summoner Roster */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#C89B3C]/20 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#8A95A5]">
              SUMMONERS ({room.participants.length})
            </span>
            {room.participants.map((p) => (
              <span
                key={p.id}
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition ${
                  p.ready
                    ? 'border-[#0AC8B9]/70 bg-[#0AC8B9]/15 text-[#B5FAF3] shadow-[0_0_12px_rgba(10,200,185,0.18)]'
                    : 'border-[#24344D] bg-[#040D1A] text-[#9AA6B8]'
                }`}
              >
                {p.ready ? (
                  <Check className="h-3 w-3 text-[#0AC8B9]" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#785A28]" />
                )}
                {p.name}
                {p.pickedIds.length > 0 && (
                  <span className="font-mono text-[10px] text-[#C89B3C]">
                    [{p.pickedIds.length}]
                  </span>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-3 font-mono text-xs text-[#8A95A5]">
            <span>
              LOCKED{' '}
              <strong className="text-[#0AC8B9]">{readyCount}</strong>/{room.participants.length}
            </span>
            <span className="text-[#2B3A4F]">|</span>
            <span>
              POOL <strong className="text-[#C89B3C]">{uniqueNominatedCount}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Search & Category Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#785A28]" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="식당명, 메뉴 검색 (반경 내 카카오 실시간 검색 지원)..."
            className="w-full rounded border border-[#785A28]/50 bg-[#06101E] py-2.5 pl-10 pr-10 text-sm text-[#F0E6D2] placeholder-[#5B687A] outline-none transition focus:border-[#C89B3C] focus:shadow-[0_0_12px_rgba(200,155,60,0.2)]"
          />
          {isSearchingRemote ? (
            <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#C89B3C]" />
          ) : search ? (
            <button
              type="button"
              onClick={() => handleSearchChange('')}
              aria-label="검색어 지우기"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A95A5] hover:text-[#F0E6D2]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded border px-3 py-1.5 text-xs font-bold transition ${
                selectedCategory === cat
                  ? 'border-[#C89B3C] bg-[#C89B3C] text-[#010A13]'
                  : 'border-[#24344D] bg-[#091428]/80 text-[#9AA6B8] hover:border-[#C89B3C]/60 hover:text-[#F0E6D2]'
              }`}
            >
              {cat}
            </button>
          ))}
          {hiddenIds.size > 0 && (
            <button
              type="button"
              onClick={() => void onUnhideAll()}
              className="inline-flex items-center gap-1 rounded border border-[#24344D] bg-[#091428] px-2.5 py-1.5 text-xs text-[#8A95A5] hover:border-[#C89B3C] hover:text-[#F0E6D2]"
            >
              <RotateCcw className="h-3 w-3" />
              숨김 복구 ({hiddenIds.size})
            </button>
          )}
        </div>
      </div>

      {apiMode === 'demo' && (
        <div className="rounded border border-[#785A28]/40 bg-[#091428]/70 px-4 py-2.5 text-xs text-[#9AA6B8]">
          현재 기본 데모 식당 목록을 표시 중입니다.
        </div>
      )}

      {/* LoL Champion Portrait Card Grid */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
        {filteredRestaurants.map((restaurant) => {
          const pickIndex = selectedIds.indexOf(restaurant.id);
          const isSelected = pickIndex !== -1;
          const isMaxReached = !isSelected && selectedIds.length >= room.max_picks_per_user;
          const visual = getCategoryVisual(restaurant.category);

          return (
            <motion.div
              key={restaurant.id}
              whileHover={!isMaxReached && !me?.ready ? { y: -4 } : undefined}
              whileTap={!isMaxReached && !me?.ready ? { scale: 0.98 } : undefined}
              onClick={() => togglePick(restaurant.id)}
              className={`group relative flex flex-col rounded-lg border transition-all ${
                isSelected
                  ? 'cursor-pointer border-[#0AC8B9] bg-[#0B1B30] shadow-[0_0_24px_rgba(10,200,185,0.28)] ring-1 ring-[#0AC8B9]'
                  : isMaxReached || me?.ready
                    ? 'cursor-not-allowed border-[#1B283C] bg-[#07101E]/60 opacity-45'
                    : 'cursor-pointer border-[#785A28]/45 bg-[#091428] hover:border-[#C89B3C] hover:shadow-[0_8px_24px_rgba(200,155,60,0.18)]'
              }`}
            >
              {/* Top Portrait Artwork Banner */}
              <div
                className={`hex-sheen relative flex h-24 items-center justify-between overflow-hidden rounded-t-[7px] bg-gradient-to-br ${visual.gradient} px-3.5 pt-3`}
              >
                {/* Geometric background crest */}
                <div
                  className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full border opacity-20"
                  style={{ borderColor: visual.accentHex }}
                />
                <div
                  className="pointer-events-none absolute -right-1 top-3 h-16 w-16 rotate-45 border opacity-15"
                  style={{ borderColor: visual.accentHex }}
                />

                {/* Category Sigil Emblem */}
                <div className="relative z-10 flex flex-col items-start gap-1.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded border ${visual.ringClass} bg-[#010A13]/65`}
                    style={{ color: visual.accentHex }}
                  >
                    <SigilIcon sigil={visual.sigil} className="h-4.5 w-4.5" />
                  </div>
                  <span className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#C89B3C]/90">
                    {visual.code}
                  </span>
                </div>

                {/* Top Right: Pick Badge or Walk Time + Hide */}
                <div className="relative z-10 flex flex-col items-end gap-1.5 self-start">
                  {isSelected ? (
                    <motion.span
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="inline-flex items-center gap-1 rounded border border-[#0AC8B9] bg-[#0AC8B9] px-2 py-0.5 font-mono text-[10px] font-black tracking-wider text-[#010A13]"
                    >
                      PICK 0{pickIndex + 1}
                    </motion.span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onHideRestaurant(restaurant);
                      }}
                      title="목록에서 영구 숨기기"
                      className="rounded border border-transparent p-1 text-[#8A95A5] opacity-0 transition hover:border-[#E84057]/50 hover:bg-[#010A13]/70 hover:text-[#E84057] group-hover:opacity-100"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <span className="rounded bg-[#010A13]/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#D4CCB8]">
                    {restaurant.walkMinutes}m
                  </span>
                </div>

                {/* Bottom fade divider */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#091428] to-transparent" />
              </div>

              {/* Card Body (Champion Nameplate) */}
              <div className="flex flex-1 flex-col justify-between px-3.5 pb-3.5 pt-2">
                <div>
                  <h3 className="truncate text-[15px] font-extrabold tracking-tight text-[#F0E6D2] group-hover:text-white">
                    {restaurant.name}
                  </h3>
                  <p className="mt-0.5 truncate text-[11px] text-[#8A95A5]">
                    {restaurant.category} · {restaurant.subCategory}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-1 border-t border-[#1D2D44] pt-2.5">
                  {restaurant.tags.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-[#24344D] bg-[#040D1A] px-1.5 py-0.5 text-[10px] font-medium text-[#9AA6B8]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {filteredRestaurants.length === 0 && (
        <div className="rounded-lg border border-[#24344D] bg-[#091428]/80 py-14 text-center text-sm text-[#8A95A5]">
          조건에 맞는 식당이 없습니다.
        </div>
      )}

      {/* LoL Client Bottom Lock-In Dock */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#C89B3C]/40 bg-[#010A13]/95 shadow-[0_-10px_30px_rgba(0,0,0,0.7)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {/* Champion Pick Slots */}
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="shrink-0 font-mono text-[11px] font-bold tracking-wider text-[#C89B3C]">
              MY SLOTS
            </span>
            {slots.map((slot, i) => (
              <div
                key={i}
                className={`flex h-9 min-w-[110px] max-w-[160px] items-center justify-between gap-1.5 rounded border px-2.5 text-xs transition ${
                  slot
                    ? 'border-[#0AC8B9]/70 bg-[#0A1D33] text-[#F0E6D2]'
                    : 'border-dashed border-[#2B3A4F] bg-[#050E1B] text-[#4E5C70]'
                }`}
              >
                {slot ? (
                  <>
                    <span className="truncate font-bold">{slot.name}</span>
                    {!me?.ready && (
                      <button
                        type="button"
                        onClick={() => togglePick(slot.id)}
                        className="shrink-0 text-[#8A95A5] hover:text-[#E84057]"
                        aria-label={`${slot.name} 제거`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </>
                ) : (
                  <span className="font-mono text-[10px]">EMPTY 0{i + 1}</span>
                )}
              </div>
            ))}
          </div>

          {/* Lock-In & Start Ban Actions */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isUpdating || (!me?.ready && selectedIds.length === 0)}
              onClick={() => void handleToggleReady()}
              className={`inline-flex items-center justify-center gap-1.5 rounded border px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wider transition disabled:cursor-not-allowed ${
                isLockingIn
                  ? 'border-[#C89B3C] bg-[#C89B3C]/25 text-[#F0E6D2] opacity-90'
                  : me?.ready
                    ? 'border-[#0AC8B9] bg-[#0AC8B9]/15 text-[#0AC8B9] hover:bg-[#0AC8B9]/25 disabled:opacity-35'
                    : 'border-[#C89B3C] bg-gradient-to-b from-[#C89B3C] to-[#9A7426] text-[#010A13] shadow-[0_0_16px_rgba(200,155,60,0.3)] hover:brightness-110 disabled:opacity-35'
              }`}
            >
              {isLockingIn && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isLockingIn
                ? me?.ready
                  ? '잠금 해제 중...'
                  : 'LOCKING IN...'
                : me?.ready
                  ? '선택 수정'
                  : 'LOCK IN (선택 완료)'}
            </button>

            <button
              type="button"
              disabled={isUpdating || uniqueNominatedCount < 2}
              onClick={() => void onStartBanPhase()}
              className={`inline-flex items-center justify-center gap-1.5 rounded border border-[#E84057] bg-gradient-to-b from-[#E84057] to-[#A61B2E] px-5 py-2.5 font-mono text-xs font-black uppercase tracking-wider text-white shadow-[0_0_18px_rgba(232,64,87,0.35)] transition hover:brightness-110 disabled:cursor-not-allowed ${
                isStartingBan ? 'opacity-90' : 'disabled:opacity-35'
              }`}
            >
              {isStartingBan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isStartingBan ? 'ARENA 진입 중...' : `BAN PHASE 시작 (${uniqueNominatedCount})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
