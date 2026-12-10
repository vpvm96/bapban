'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ChevronDown,
} from 'lucide-react';
import type {
  FetchRestaurantsParams,
  FetchRestaurantsResult,
  LunchRoom,
  Restaurant,
} from '@/types/bapban';
import { playPickSound } from '@/lib/sound';
import { getCategoryVisual, type CategoryVisual } from '@/lib/category-theme';
import { DEFAULT_FOOD_CATEGORIES } from '@/lib/restaurants';

interface FilterPaginationMeta {
  loaded: boolean;
  hasMore: boolean;
  nextWave: number | null;
  remoteIds: string[];
}

interface DraftViewProps {
  room: LunchRoom;
  currentUserId: string;
  restaurants: Restaurant[];
  hiddenIds: Set<string>;
  apiMode: 'kakao' | 'demo';
  officeKey: string;
  initialHasMore: boolean;
  initialNextWave: number | null;
  muted: boolean;
  isUpdating: boolean;
  pendingAction: 'pick' | 'start_ban' | 'decline_ban_start' | 'ban' | 'reset' | null;
  onSavePicks: (pickedIds: string[], ready: boolean) => Promise<void>;
  onHideRestaurant: (restaurant: Restaurant) => Promise<void>;
  onUnhideAll: () => Promise<void>;
  onStartBanPhase: () => Promise<void>;
  onDeclineBanStart: () => Promise<void>;
  onUpdateRules: (rules: {
    maxPicks?: number;
    turnSeconds?: number;
    shieldEnabled?: boolean;
  }) => Promise<void>;
  onFetchRestaurants: (params: FetchRestaurantsParams) => Promise<FetchRestaurantsResult>;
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
  initialHasMore,
  initialNextWave,
  muted,
  isUpdating,
  pendingAction,
  onSavePicks,
  onHideRestaurant,
  onUnhideAll,
  onStartBanPhase,
  onDeclineBanStart,
  onUpdateRules,
  onFetchRestaurants,
}: DraftViewProps) {
  const me = room.participants.find((p) => p.id === currentUserId);
  const mePickedIds = useMemo(
    () => (Array.isArray(me?.pickedIds) ? me.pickedIds : []),
    [me]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(mePickedIds);
  const prevWasReadyRef = useRef<boolean>(Boolean(me?.ready));

  // Clear local picks if another user triggered a full session reset while I was locked in
  useEffect(() => {
    const isNowReady = Boolean(me?.ready);
    if (prevWasReadyRef.current && !isNowReady && mePickedIds.length === 0) {
      const clearTimer = setTimeout(() => setSelectedIds([]), 0);
      prevWasReadyRef.current = isNowReady;
      return () => clearTimeout(clearTimer);
    }
    prevWasReadyRef.current = isNowReady;
  }, [me?.ready, mePickedIds.length]);

  const effectiveSelectedIds = me?.ready
    ? mePickedIds
    : selectedIds.slice(0, room.max_picks_per_user);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');
  const [filterMetaMap, setFilterMetaMap] = useState<Record<string, FilterPaginationMeta>>({});
  const [isFetchingFilter, setIsFetchingFilter] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const inFlightKeysRef = useRef<Set<string>>(new Set());

  const trimmedSearch = search.trim();
  const activeFilterKey = `${selectedCategory}::${trimmedSearch.toLowerCase()}`;

  const currentMeta: FilterPaginationMeta = useMemo(() => {
    const stored = filterMetaMap[activeFilterKey];
    if (stored) return stored;
    if (selectedCategory === '전체' && !trimmedSearch) {
      return {
        loaded: true,
        hasMore: initialHasMore,
        nextWave: initialNextWave,
        remoteIds: [],
      };
    }
    return {
      loaded: false,
      hasMore: false,
      nextWave: 0,
      remoteIds: [],
    };
  }, [filterMetaMap, activeFilterKey, selectedCategory, trimmedSearch, initialHasMore, initialNextWave]);

  const fetchWaveForFilter = useCallback(
    async (category: string, query: string, wave: number, isAppend: boolean) => {
      const cleanQuery = query.trim();
      const filterKey = `${category}::${cleanQuery.toLowerCase()}`;
      const requestKey = `${filterKey}::${wave}`;

      if (inFlightKeysRef.current.has(requestKey)) return;
      inFlightKeysRef.current.add(requestKey);

      if (isAppend) {
        setIsLoadingMore(true);
      } else {
        setIsFetchingFilter(true);
      }

      try {
        const result = await onFetchRestaurants({
          category: category !== '전체' ? category : undefined,
          query: cleanQuery || undefined,
          wave,
        });

        setFilterMetaMap((prev) => {
          const prevMeta = prev[filterKey];
          const mergedRemoteIds = new Set<string>(isAppend ? (prevMeta?.remoteIds ?? []) : []);
          result.restaurants.forEach((r) => mergedRemoteIds.add(r.id));

          return {
            ...prev,
            [filterKey]: {
              loaded: true,
              hasMore: result.hasMore,
              nextWave: result.nextWave,
              remoteIds: Array.from(mergedRemoteIds),
            },
          };
        });
      } finally {
        inFlightKeysRef.current.delete(requestKey);
        if (isAppend) {
          setIsLoadingMore(false);
        } else {
          setIsFetchingFilter(false);
        }
      }
    },
    [onFetchRestaurants]
  );

  // Debounced live Kakao search whenever user types a keyword (works with category filter too)
  useEffect(() => {
    if (trimmedSearch.length < 1) return;

    const filterKey = `${selectedCategory}::${trimmedSearch.toLowerCase()}`;
    if (filterMetaMap[filterKey]?.loaded) return;

    const timer = setTimeout(() => {
      void fetchWaveForFilter(selectedCategory, trimmedSearch, 0, false);
    }, 350);

    return () => {
      clearTimeout(timer);
    };
  }, [trimmedSearch, selectedCategory, filterMetaMap, fetchWaveForFilter]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    const clean = value.trim();
    if (clean.length < 1) {
      setIsFetchingFilter(false);
    } else {
      const nextKey = `${selectedCategory}::${clean.toLowerCase()}`;
      if (!filterMetaMap[nextKey]?.loaded) {
        setIsFetchingFilter(true);
      }
    }
  };

  const handleCategorySelect = (cat: string) => {
    setSelectedCategory(cat);
    const clean = search.trim();
    const nextKey = `${cat}::${clean.toLowerCase()}`;

    // If user switches to a specific category (or searches within it) and it hasn't been fetched yet, fetch from Kakao
    if ((cat !== '전체' || clean.length > 0) && !filterMetaMap[nextKey]?.loaded) {
      void fetchWaveForFilter(cat, clean, 0, false);
    }
  };

  const handleLoadMore = useCallback(() => {
    if (isLoadingMore || isFetchingFilter) return;
    if (!currentMeta.hasMore || currentMeta.nextWave === null) return;
    void fetchWaveForFilter(selectedCategory, trimmedSearch, currentMeta.nextWave, true);
  }, [
    isLoadingMore,
    isFetchingFilter,
    currentMeta.hasMore,
    currentMeta.nextWave,
    fetchWaveForFilter,
    selectedCategory,
    trimmedSearch,
  ]);

  // Infinite scroll observer on bottom sentinel
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel) return;
    if (!currentMeta.hasMore || currentMeta.nextWave === null) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '320px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [currentMeta.hasMore, currentMeta.nextWave, handleLoadMore]);

  const visibleRestaurants = useMemo(
    () => restaurants.filter((r) => !hiddenIds.has(r.id)),
    [restaurants, hiddenIds]
  );

  const categories = useMemo(() => {
    const cats = new Set<string>(DEFAULT_FOOD_CATEGORIES);
    visibleRestaurants.forEach((r) => cats.add(r.category));
    return Array.from(cats);
  }, [visibleRestaurants]);

  const filteredRestaurants = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    const remoteIdSet = new Set(currentMeta.remoteIds);

    return visibleRestaurants.filter((r) => {
      if (selectedCategory !== '전체') {
        const matchesCat =
          r.category === selectedCategory || r.subCategory.includes(selectedCategory);
        if (!matchesCat) return false;
      }

      if (!q) return true;

      const matchesLocal =
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.subCategory.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q));

      return matchesLocal || remoteIdSet.has(r.id);
    });
  }, [visibleRestaurants, selectedCategory, trimmedSearch, currentMeta.remoteIds]);

  const selectedRestaurants = useMemo(
    () =>
      effectiveSelectedIds
        .map(
          (id) =>
            restaurants.find((r) => r.id === id) ??
            me?.pickedRestaurants?.find((r) => r.id === id)
        )
        .filter((r): r is Restaurant => Boolean(r)),
    [effectiveSelectedIds, restaurants, me]
  );

  const lockedInParticipants = useMemo(
    () => room.participants.filter((p) => p.ready && Array.isArray(p.pickedIds) && p.pickedIds.length > 0),
    [room.participants]
  );
  const readyCount = lockedInParticipants.length;
  const lockedInNominatedCount = useMemo(() => {
    const set = new Set<string>();
    lockedInParticipants.forEach((p) => p.pickedIds.forEach((id) => set.add(id)));
    return set.size;
  }, [lockedInParticipants]);
  const acceptedParticipants = useMemo(
    () => lockedInParticipants.filter((p) => Boolean(p.banAccepted)),
    [lockedInParticipants]
  );
  const isBanReadyCheckActive = acceptedParticipants.length > 0;
  const isMeLockedIn = Boolean(me?.ready && mePickedIds.length > 0);
  const isMeBanAccepted = Boolean(me?.banAccepted);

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
      setSelectedIds(mePickedIds);
      await onSavePicks(mePickedIds, false);
    } else {
      if (effectiveSelectedIds.length === 0) return;
      await onSavePicks(effectiveSelectedIds, true);
    }
  };

  const slots = Array.from({ length: room.max_picks_per_user }, (_, i) => selectedRestaurants[i] ?? null);
  const isLockingIn = pendingAction === 'pick';
  const isStartingBan = pendingAction === 'start_ban';
  const isDecliningBan = pendingAction === 'decline_ban_start';
  const isFinalAcceptanceInFlight =
    isStartingBan &&
    isMeLockedIn &&
    !isMeBanAccepted &&
    acceptedParticipants.length + 1 >= lockedInParticipants.length;

  return (
    <div className="space-y-6 pb-32">
      {/* Hextech Transition Overlay when entering BAN Phase */}
      <AnimatePresence>
        {isFinalAcceptanceInFlight && (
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
                후보 식당 {lockedInNominatedCount}곳과 턴 순서를 세팅하고 있습니다.
              </p>

              <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-[#010A13] p-[1px] ring-1 ring-[#2B1D28]">
                <div className="animate-hex-scan h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#FF4655] to-[#C89B3C] shadow-[0_0_12px_rgba(255,70,85,0.6)]" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LoL Ready Check Modal for Locked-In Participants */}
      <AnimatePresence>
        {isBanReadyCheckActive && isMeLockedIn && !isFinalAcceptanceInFlight && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/85 px-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-md overflow-hidden rounded-xl border border-[#C89B3C]/70 bg-[#091428]/95 p-6 text-center shadow-[0_0_60px_rgba(200,155,60,0.28)] sm:p-7"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C89B3C] to-transparent" />

              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#0AC8B9] bg-[#041724] shadow-[0_0_24px_rgba(10,200,185,0.35)]">
                <Swords className="h-6 w-6 text-[#0AC8B9]" />
              </div>

              <p className="mt-4 font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#0AC8B9]">
                MATCH READY CHECK
              </p>
              <h3 className="mt-1.5 text-xl font-black tracking-tight text-[#F0E6D2]">
                밴 페이즈 시작 수락
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9AA6B8]">
                락인한 팀원 전원이 수락하면 후보 식당{' '}
                <strong className="text-[#C89B3C]">{lockedInNominatedCount}곳</strong>으로 즉시 밴
                페이즈가 시작됩니다.
              </p>

              {/* Acceptance Progress */}
              <div className="mt-5">
                <div className="flex items-center justify-between font-mono text-[11px] font-bold">
                  <span className="text-[#8A95A5]">LOCKED-IN ACCEPTANCE</span>
                  <span className="text-[#0AC8B9]">
                    {acceptedParticipants.length} / {lockedInParticipants.length}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#010A13] ring-1 ring-[#24344D]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0AC8B9] to-[#C89B3C] transition-all duration-300"
                    style={{
                      width: `${
                        lockedInParticipants.length > 0
                          ? Math.round(
                              (acceptedParticipants.length / lockedInParticipants.length) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Per-Participant Acceptance Chips */}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {lockedInParticipants.map((p) => (
                  <span
                    key={p.id}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition ${
                      p.banAccepted
                        ? 'border-[#0AC8B9] bg-[#0AC8B9]/15 text-[#B5FAF3]'
                        : 'border-[#24344D] bg-[#040D1A] text-[#8A95A5]'
                    }`}
                  >
                    {p.banAccepted ? (
                      <Check className="h-3.5 w-3.5 text-[#0AC8B9]" />
                    ) : (
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#C89B3C]" />
                    )}
                    {p.name}
                    <span className="font-mono text-[10px] opacity-80">
                      {p.banAccepted ? '수락' : '대기'}
                    </span>
                  </span>
                ))}
              </div>

              {/* Action Buttons */}
              {isMeBanAccepted ? (
                <div className="mt-6 space-y-3">
                  <div className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#0AC8B9]/40 bg-[#0AC8B9]/10 px-4 py-2.5 text-xs font-bold text-[#B5FAF3]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0AC8B9]" />
                    수락 완료 · 다른 락인 팀원을 기다리는 중...
                  </div>
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => void onDeclineBanStart()}
                    className="w-full rounded border border-[#24344D] bg-[#040D1A] px-4 py-2 text-xs font-bold text-[#9AA6B8] transition hover:border-[#E84057] hover:text-[#FF7A85] disabled:opacity-40"
                  >
                    {isDecliningBan ? '취소 중...' : '시작 요청 취소'}
                  </button>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => void onDeclineBanStart()}
                    className="inline-flex items-center justify-center gap-1.5 rounded border border-[#24344D] bg-[#040D1A] px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wider text-[#9AA6B8] transition hover:border-[#E84057] hover:text-[#FF7A85] disabled:opacity-40"
                  >
                    {isDecliningBan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {isDecliningBan ? '취소 중...' : '거절'}
                  </button>
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => void onStartBanPhase()}
                    className="inline-flex items-center justify-center gap-1.5 rounded border border-[#0AC8B9] bg-gradient-to-b from-[#0AC8B9] to-[#088E83] px-4 py-2.5 font-mono text-xs font-black uppercase tracking-wider text-[#010A13] shadow-[0_0_20px_rgba(10,200,185,0.35)] transition hover:brightness-110 disabled:opacity-40"
                  >
                    {isStartingBan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {isStartingBan ? '수락 중...' : '수락하기'}
                  </button>
                </div>
              )}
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
                {isBanReadyCheckActive && p.ready && (
                  <span
                    className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold ${
                      p.banAccepted
                        ? 'bg-[#0AC8B9]/25 text-[#B5FAF3]'
                        : 'bg-[#C89B3C]/20 text-[#C89B3C]'
                    }`}
                  >
                    {p.banAccepted ? '수락' : '대기'}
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
              POOL <strong className="text-[#C89B3C]">{lockedInNominatedCount}</strong>
            </span>
          </div>
        </div>

        {isBanReadyCheckActive && !isMeLockedIn && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-[#C89B3C]/40 bg-[#1B1609]/80 px-3.5 py-2 text-xs text-[#E8D5A8]">
            <span>
              락인한 팀원들이 밴 페이즈 시작을 수락 중입니다 ({acceptedParticipants.length}/
              {lockedInParticipants.length}). 지금 LOCK IN하면 수락 대기가 초기화되어 함께 참여할
              수 있습니다.
            </span>
          </div>
        )}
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
          {isFetchingFilter ? (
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
              onClick={() => handleCategorySelect(cat)}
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

      {/* Loaded count & live status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A95A5]">
        <div className="flex items-center gap-2">
          <span>
            표시 중인 식당{' '}
            <strong className="font-mono text-[#F0E6D2]">{filteredRestaurants.length}</strong>곳
          </span>
          {(isFetchingFilter || isLoadingMore) && (
            <span className="inline-flex items-center gap-1.5 text-[#C89B3C]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              주변 식당을 추가로 불러오는 중...
            </span>
          )}
        </div>
        {apiMode === 'kakao' && (
          <span className="font-mono text-[11px] text-[#6B7A8F]">
            {currentMeta.hasMore
              ? '스크롤하거나 카테고리·검색으로 더 많은 식당 탐색 가능'
              : '현재 조건의 반경 내 식당 탐색 완료'}
          </span>
        )}
      </div>

      {/* LoL Champion Portrait Card Grid */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
        {filteredRestaurants.map((restaurant) => {
          const pickIndex = effectiveSelectedIds.indexOf(restaurant.id);
          const isSelected = pickIndex !== -1;
          const isMaxReached = !isSelected && effectiveSelectedIds.length >= room.max_picks_per_user;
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

      {filteredRestaurants.length === 0 && !isFetchingFilter && (
        <div className="rounded-lg border border-[#24344D] bg-[#091428]/80 py-14 text-center text-sm text-[#8A95A5]">
          조건에 맞는 식당이 없습니다.
        </div>
      )}

      {/* Infinite Scroll Sentinel & Load More Controls */}
      <div ref={loadMoreRef} className="flex flex-col items-center justify-center py-4">
        {isLoadingMore || isFetchingFilter ? (
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#C89B3C]/40 bg-[#091428]/90 px-4 py-2.5 text-xs font-semibold text-[#C89B3C]">
            <Loader2 className="h-4 w-4 animate-spin" />
            반경 내 주변 식당을 더 불러오고 있습니다...
          </div>
        ) : currentMeta.hasMore && currentMeta.nextWave !== null ? (
          <button
            type="button"
            onClick={handleLoadMore}
            className="inline-flex items-center gap-1.5 rounded border border-[#785A28]/70 bg-[#091428] px-5 py-2.5 text-xs font-bold text-[#F0E6D2] transition hover:border-[#C89B3C] hover:bg-[#0D1D36]"
          >
            <ChevronDown className="h-4 w-4 text-[#C89B3C]" />
            주변 식당 더 불러오기
          </button>
        ) : filteredRestaurants.length > 0 && apiMode === 'kakao' ? (
          <p className="font-mono text-[11px] text-[#5B687A]">
            — 현재 조건에서 반경 내 탐색 가능한 식당을 모두 불러왔습니다 ({filteredRestaurants.length}곳) —
          </p>
        ) : null}
      </div>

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
              disabled={isUpdating || (!me?.ready && effectiveSelectedIds.length === 0)}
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
              disabled={
                isUpdating || !isMeLockedIn || lockedInNominatedCount < 2 || isMeBanAccepted
              }
              onClick={() => void onStartBanPhase()}
              title={!isMeLockedIn ? '먼저 LOCK IN을 완료해 주세요.' : undefined}
              className={`inline-flex items-center justify-center gap-1.5 rounded border border-[#E84057] bg-gradient-to-b from-[#E84057] to-[#A61B2E] px-5 py-2.5 font-mono text-xs font-black uppercase tracking-wider text-white shadow-[0_0_18px_rgba(232,64,87,0.35)] transition hover:brightness-110 disabled:cursor-not-allowed ${
                isStartingBan ? 'opacity-90' : 'disabled:opacity-35'
              }`}
            >
              {isStartingBan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isStartingBan
                ? isFinalAcceptanceInFlight
                  ? 'ARENA 진입 중...'
                  : '수락 요청 중...'
                : !isMeLockedIn
                  ? 'LOCK IN 후 시작 가능'
                  : isBanReadyCheckActive
                    ? isMeBanAccepted
                      ? `수락 대기 중 (${acceptedParticipants.length}/${lockedInParticipants.length})`
                      : `밴 시작 수락 (${acceptedParticipants.length}/${lockedInParticipants.length})`
                    : `BAN PHASE 시작 (${lockedInNominatedCount})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
