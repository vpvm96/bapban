'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MapPin,
  RotateCcw,
  Volume2,
  VolumeX,
  Search,
  Check,
  History,
  Swords,
  Coins,
  ShoppingBag,
  LogOut,
  LogIn,
  Pencil,
  Bell,
  BellOff,
  Megaphone,
} from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { playBanSound, playPickSound, playShieldBreakSound } from '@/lib/sound';
import { DraftView } from '@/components/DraftView';
import { BanArenaView, type UseItemResult } from '@/components/BanArenaView';
import { ResultView } from '@/components/ResultView';
import { AuthModal } from '@/components/AuthModal';
import { ShopModal } from '@/components/ShopModal';
import type {
  AuthUser,
  FetchRestaurantsParams,
  FetchRestaurantsResult,
  ItemKey,
  LunchHistoryItem,
  LunchRoom,
  OfficeSettings,
  Restaurant,
} from '@/types/bapban';

interface LocationOption {
  name: string;
  address: string;
  x: number;
  y: number;
}

export default function HomePage() {
  const [todayDate, setTodayDate] = useState('');
  const [room, setRoom] = useState<LunchRoom | null>(null);
  const [office, setOffice] = useState<OfficeSettings | null>(null);
  const [history, setHistory] = useState<LunchHistoryItem[]>([]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [apiMode, setApiMode] = useState<'kakao' | 'demo'>('demo');
  const [initialHasMore, setInitialHasMore] = useState(false);
  const [initialNextWave, setInitialNextWave] = useState<number | null>(null);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');
  const [nicknameError, setNicknameError] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);

  const [showOfficeModal, setShowOfficeModal] = useState(false);
  const [locationQuery, setLocationQuery] = useState('');
  const [locationResults, setLocationResults] = useState<LocationOption[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [muted, setMuted] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >('default');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [dismissedNotifPrompt, setDismissedNotifPrompt] = useState(false);
  const [lunchCallBanner, setLunchCallBanner] = useState<string | null>(null);
  const [lunchCallCooldown, setLunchCallCooldown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    'pick' | 'start_ban' | 'decline_ban_start' | 'ban' | 'reset' | null
  >(null);

  const prevLogCountRef = useRef<number>(0);
  const prevPhaseRef = useRef<LunchRoom['phase'] | null>(null);
  const prevReadyCheckActiveRef = useRef<boolean>(false);
  const realtimeChannelRef = useRef<ReturnType<ReturnType<typeof getSupabaseClient>['channel']> | null>(
    null
  );
  const notificationsEnabledRef = useRef(notificationsEnabled);
  const userIdRef = useRef('');

  const userId = authUser?.id ?? '';
  const nickname = authUser?.nickname ?? '';

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
  }, [notificationsEnabled]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    if (!lunchCallBanner) return;
    const timer = setTimeout(() => setLunchCallBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [lunchCallBanner]);

  const refreshAuthUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { user: AuthUser | null };
        setAuthUser(data.user);
        if (!data.user) {
          setShowAuthModal(true);
        }
      }
    } finally {
      setAuthChecked(true);
    }
  }, []);

  const fetchDailySession = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/session', { cache: 'no-store' });
      if (!res.ok) {
        setLoadError('서버에서 오늘의 세션을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
      const data = (await res.json()) as {
        date: string;
        room: LunchRoom;
        office: OfficeSettings;
        hiddenIds: string[];
        history: LunchHistoryItem[];
      };
      setTodayDate(data.date);
      setRoom(data.room);
      setOffice(data.office);
      setHiddenIds(new Set(data.hiddenIds));
      setHistory(data.history);
      prevLogCountRef.current = data.room.ban_logs?.length ?? 0;
    } catch {
      setLoadError('네트워크 연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  }, []);

  // 1. Boot: load authenticated account + today's daily session, and prompt notification permission on entry
  useEffect(() => {
    const boot = async () => {
      await Promise.all([refreshAuthUser(), fetchDailySession()]);
      if (typeof window !== 'undefined') {
        if (!('Notification' in window)) {
          setNotificationPermission('unsupported');
          return;
        }
        const currentPerm = Notification.permission;
        setNotificationPermission(currentPerm);

        if (currentPerm === 'default') {
          try {
            const result = await Notification.requestPermission();
            setNotificationPermission(result);
            if (result === 'granted') {
              setNotificationsEnabled(true);
            }
          } catch {
            // Browsers requiring a user gesture (e.g. Safari) will keep 'default' and show the top banner
          }
        }
      }
    };
    void boot();
  }, [refreshAuthUser, fetchDailySession]);

  const requestBrowserNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    if (Notification.permission === 'default') {
      try {
        const result = await Notification.requestPermission();
        setNotificationPermission(result);
        if (result === 'granted') {
          setNotificationsEnabled(true);
        }
      } catch {
        // Ignore browser permission prompt errors
      }
    } else {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const handleToggleNotification = async () => {
    if (notificationPermission === 'unsupported') return;
    if (notificationPermission === 'default') {
      await requestBrowserNotificationPermission();
      return;
    }
    if (notificationPermission === 'granted') {
      setNotificationsEnabled((prev) => !prev);
    }
  };

  const handleCallLunchStart = async () => {
    if (lunchCallCooldown) return;
    setLunchCallCooldown(true);
    setTimeout(() => setLunchCallCooldown(false), 15000);

    const callerName = nickname || '팀원';

    if (realtimeChannelRef.current) {
      try {
        await realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'lunch_call',
          payload: {
            senderId: userId,
            senderName: callerName,
            sentAt: Date.now(),
          },
        });
      } catch {
        // Ignore broadcast send failure
      }
    }

    setLunchCallBanner('팀원들에게 밥밴 시작 알림을 보냈습니다.');
  };

  // Notify browser when the match transitions into BAN phase (only for locked-in participants in turn_order)
  const currentPhase = room?.phase ?? null;
  const currentRoomCode = room?.code ?? '';
  const currentNominationsCount = room?.nominations.length ?? 0;
  const currentTurnStartedAt = room?.turn_started_at ?? '';
  const isLockedInBanParticipant = Boolean(
    userId &&
      room?.participants.some((p) => p.id === userId && p.ready) &&
      room?.turn_order.includes(userId)
  );
  const myParticipant = room?.participants.find((p) => p.id === userId) ?? null;
  const isReadyCheckActive = Boolean(
    room?.phase === 'DRAFT' &&
      room.participants.some((p) => p.ready && p.pickedIds.length > 0 && p.banAccepted)
  );
  const needsMyBanAccept = Boolean(
    isReadyCheckActive &&
      myParticipant?.ready &&
      myParticipant.pickedIds.length > 0 &&
      !myParticipant.banAccepted
  );

  // Notify locked-in participant when another locked-in member requests BAN phase start
  useEffect(() => {
    const prevActive = prevReadyCheckActiveRef.current;
    prevReadyCheckActiveRef.current = isReadyCheckActive;

    if (!prevActive && isReadyCheckActive && needsMyBanAccept) {
      playPickSound(muted);

      if (
        notificationsEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const notification = new Notification('BAPBAN · 밴 페이즈 시작 수락 요청', {
            body: '락인한 팀원이 밴 페이즈 시작을 요청했습니다. 수락 버튼을 눌러주세요!',
            icon: '/icon.svg',
            tag: `bapban-ready-check-${currentRoomCode}`,
          });
          notification.onclick = () => {
            window.focus();
            notification.close();
          };
        } catch {
          // Ignore Notification constructor errors on restricted environments
        }
      }
    }
  }, [isReadyCheckActive, needsMyBanAccept, currentRoomCode, notificationsEnabled, muted]);

  useEffect(() => {
    if (!currentPhase) return;
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = currentPhase;

    if (prevPhase && prevPhase !== 'BAN' && currentPhase === 'BAN' && isLockedInBanParticipant) {
      playPickSound(muted);

      if (
        notificationsEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const notification = new Notification('BAPBAN · 밴 페이즈 시작!', {
            body: `후보 식당 ${currentNominationsCount}곳의 밴픽이 시작되었습니다. 지금 아레나로 돌아오세요!`,
            icon: '/icon.svg',
            tag: `bapban-ban-start-${currentRoomCode}-${currentTurnStartedAt}`,
          });
          notification.onclick = () => {
            window.focus();
            notification.close();
          };
        } catch {
          // Ignore Notification constructor errors on restricted environments
        }
      }
    }
  }, [
    currentPhase,
    currentRoomCode,
    currentNominationsCount,
    currentTurnStartedAt,
    isLockedInBanParticipant,
    notificationsEnabled,
    muted,
  ]);

  // 2. Subscribe to Supabase Realtime for today's shared room
  const roomCode = room?.code;
  useEffect(() => {
    if (!roomCode || !isSupabaseConfigured) return;
    const supabase = getSupabaseClient();

    const channel = supabase
      .channel(`bapban-daily-${roomCode}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rooms',
          filter: `code=eq.${roomCode}`,
        },
        (payload) => {
          const rawUpdated = payload.new as Partial<LunchRoom>;
          setRoom((prev) => {
            const updated: LunchRoom = {
              ...(prev ?? ({} as LunchRoom)),
              ...rawUpdated,
              participants: Array.isArray(rawUpdated.participants)
                ? rawUpdated.participants
                : (prev?.participants ?? []),
              nominations: Array.isArray(rawUpdated.nominations)
                ? rawUpdated.nominations
                : (prev?.nominations ?? []),
              turn_order: Array.isArray(rawUpdated.turn_order)
                ? rawUpdated.turn_order
                : (prev?.turn_order ?? []),
              ban_logs: Array.isArray(rawUpdated.ban_logs)
                ? rawUpdated.ban_logs
                : (prev?.ban_logs ?? []),
            };
            const nextLogCount = updated.ban_logs.length;
            if (nextLogCount > prevLogCountRef.current && updated.ban_logs[0]) {
              const latest = updated.ban_logs[0];
              if (latest.type === 'SHIELD_BREAK' || latest.type === 'ITEM_SHIELD') {
                playShieldBreakSound(muted);
              } else if (latest.type === 'BAN' || latest.type === 'AUTO_BAN') {
                playBanSound(muted);
              }
            }
            prevLogCountRef.current = nextLogCount;
            return updated;
          });

          // Refresh user points when a match reaches RESULT
          if (rawUpdated.phase === 'RESULT') {
            void refreshAuthUser();
          }
        }
      )
      .on('broadcast', { event: 'lunch_call' }, ({ payload }) => {
        const data = payload as { senderId?: string; senderName?: string } | null;
        if (!data || (data.senderId && data.senderId === userIdRef.current)) return;

        const callerName = data.senderName || '팀원';
        setLunchCallBanner(`${callerName}님이 밥밴 시작을 호출했습니다.`);

        if (
          notificationsEnabledRef.current &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            const notification = new Notification('BAPBAN · 밥밴 시작할까요?', {
              body: `${callerName}님이 오늘의 점심 밴픽 참여를 호출했습니다.`,
              icon: '/icon.svg',
              tag: 'bapban-lunch-call',
            });
            notification.onclick = () => {
              window.focus();
              notification.close();
            };
          } catch {
            // Ignore Notification errors
          }
        }
      })
      .on('broadcast', { event: 'ban_start_declined' }, ({ payload }) => {
        const data = payload as { senderId?: string; senderName?: string } | null;
        if (!data || (data.senderId && data.senderId === userIdRef.current)) return;

        const declinerName = data.senderName || '팀원';
        setLunchCallBanner(`${declinerName}님이 밴 페이즈 시작을 취소했습니다.`);
      })
      .subscribe();

    realtimeChannelRef.current = channel;

    return () => {
      realtimeChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [roomCode, muted, refreshAuthUser]);

  // 3. Auto-join shared daily room when logged in
  const isJoined = Boolean(room?.participants.some((p) => p.id === userId));
  useEffect(() => {
    if (!room || !userId || !nickname || isJoined) return;
    const join = async () => {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join', userId, name: nickname }),
      });
      if (res.ok) {
        const data = (await res.json()) as { room: LunchRoom };
        setRoom(data.room);
      }
    };
    void join();
  }, [room, userId, nickname, isJoined]);

  // 4. Load nearby restaurants whenever office coordinates/radius change
  const officeX = room?.office_x;
  const officeY = room?.office_y;
  const officeRadius = room?.office_radius;
  const officeKey = `${officeX ?? ''}:${officeY ?? ''}:${officeRadius ?? ''}`;

  useEffect(() => {
    if (officeX === undefined || officeY === undefined || officeRadius === undefined) return;
    let cancelled = false;

    const loadRestaurants = async () => {
      try {
        const res = await fetch(
          `/api/restaurants/nearby?x=${officeX}&y=${officeY}&radius=${officeRadius}&wave=0`
        );
        const data = (await res.json()) as {
          mode: 'kakao' | 'demo';
          restaurants: Restaurant[];
          hasMore?: boolean;
          nextWave?: number | null;
        };
        if (cancelled) return;
        setApiMode(data.mode);
        setRestaurants(data.restaurants ?? []);
        setInitialHasMore(Boolean(data.hasMore));
        setInitialNextWave(data.nextWave ?? null);
      } catch {
        // Ignore
      }
    };
    void loadRestaurants();

    return () => {
      cancelled = true;
    };
  }, [officeX, officeY, officeRadius]);

  const callSessionApi = useCallback(async (payload: Record<string, unknown>): Promise<boolean> => {
    const act = payload.action;
    const trackedAction =
      act === 'pick' ||
      act === 'start_ban' ||
      act === 'decline_ban_start' ||
      act === 'ban' ||
      act === 'reset'
        ? act
        : null;
    setIsUpdating(true);
    setPendingAction(trackedAction);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { room: LunchRoom };
        setRoom(data.room);
        if (data.room.phase === 'RESULT') {
          void refreshAuthUser();
        }
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      setIsUpdating(false);
      setPendingAction(null);
    }
  }, [refreshAuthUser]);

  const handleAuthSuccess = async (user: AuthUser) => {
    setAuthUser(user);
    setShowAuthModal(false);
    await callSessionApi({ action: 'join', userId: user.id, name: user.nickname });
  };

  const handleLogout = async () => {
    if (userId) {
      await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'leave', userId }),
      });
    }
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthUser(null);
    setShowShopModal(false);
    setShowNicknameModal(false);
    setShowAuthModal(true);
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nicknameInput.trim().slice(0, 12);
    if (!clean) {
      setNicknameError('닉네임을 입력해 주세요.');
      return;
    }
    setSavingNickname(true);
    setNicknameError('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: clean }),
      });
      const data = (await res.json()) as {
        user?: AuthUser;
        room?: LunchRoom | null;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setNicknameError(data.error ?? '닉네임 변경에 실패했습니다.');
        return;
      }
      setAuthUser(data.user);
      if (data.room) setRoom(data.room);
      setShowNicknameModal(false);
    } catch {
      setNicknameError('네트워크 오류가 발생했습니다.');
    } finally {
      setSavingNickname(false);
    }
  };

  const handleFetchRestaurants = useCallback(
    async ({
      query = '',
      category = '',
      wave = 0,
    }: FetchRestaurantsParams): Promise<FetchRestaurantsResult> => {
      if (officeX === undefined || officeY === undefined || officeRadius === undefined) {
        return { restaurants: [], hasMore: false, nextWave: null, mode: apiMode };
      }

      const params = new URLSearchParams({
        x: String(officeX),
        y: String(officeY),
        radius: String(officeRadius),
        wave: String(wave),
      });

      const cleanQuery = query.trim();
      if (cleanQuery) {
        params.set('query', cleanQuery);
      }
      if (category && category !== '전체') {
        params.set('category', category);
      }

      try {
        const res = await fetch(`/api/restaurants/nearby?${params.toString()}`);
        if (!res.ok) {
          return { restaurants: [], hasMore: false, nextWave: null, mode: apiMode };
        }
        const data = (await res.json()) as {
          mode: 'kakao' | 'demo';
          restaurants?: Restaurant[];
          hasMore?: boolean;
          nextWave?: number | null;
        };
        const found = data.restaurants ?? [];

        if (found.length > 0) {
          setRestaurants((prev) => {
            const existingIds = new Set(prev.map((r) => r.id));
            const additions = found.filter((r) => !existingIds.has(r.id));
            if (additions.length === 0) return prev;
            return [...prev, ...additions].sort((a, b) => a.distance - b.distance);
          });
        }

        return {
          restaurants: found,
          hasMore: Boolean(data.hasMore),
          nextWave: data.nextWave ?? null,
          mode: data.mode,
        };
      } catch {
        return { restaurants: [], hasMore: false, nextWave: null, mode: apiMode };
      }
    },
    [officeX, officeY, officeRadius, apiMode]
  );

  const handleSavePicks = async (pickedIds: string[], ready: boolean) => {
    if (!userId) {
      setShowAuthModal(true);
      return;
    }
    if (ready && notificationPermission === 'default') {
      void requestBrowserNotificationPermission();
    }
    const pickedRestaurants = pickedIds
      .map((id) => restaurants.find((r) => r.id === id))
      .filter((r): r is Restaurant => Boolean(r));
    await callSessionApi({
      action: 'pick',
      userId,
      name: nickname,
      pickedIds,
      pickedRestaurants,
      ready,
    });
  };

  const handleStartBanPhase = async () => {
    await callSessionApi({ action: 'start_ban', userId, restaurants });
  };

  const handleDeclineBanStart = async () => {
    await callSessionApi({ action: 'decline_ban_start', userId });
    if (realtimeChannelRef.current) {
      try {
        await realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'ban_start_declined',
          payload: {
            senderId: userId,
            senderName: nickname || '팀원',
            sentAt: Date.now(),
          },
        });
      } catch {
        // Ignore broadcast send failure
      }
    }
  };

  const handleBanRestaurant = useCallback(
    async (restaurantId: string, isAuto = false): Promise<boolean> => {
      return callSessionApi({ action: 'ban', userId, restaurantId, isAuto });
    },
    [callSessionApi, userId]
  );

  const handleUseItem = useCallback(
    async (itemKey: ItemKey, restaurantId: string): Promise<UseItemResult> => {
      setIsUpdating(true);
      try {
        const res = await fetch('/api/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'use_item', itemKey, restaurantId }),
        });
        const data = (await res.json()) as {
          room?: LunchRoom;
          user?: AuthUser;
          error?: string;
          revealed?: { restaurantId: string; restaurantName: string; nominatedBy: string[] };
        };
        if (!res.ok) {
          return { ok: false, error: data.error ?? '아이템 사용에 실패했습니다.' };
        }
        if (data.room) setRoom(data.room);
        if (data.user) setAuthUser(data.user);
        return { ok: true, revealed: data.revealed };
      } catch {
        return { ok: false, error: '네트워크 오류가 발생했습니다.' };
      } finally {
        setIsUpdating(false);
      }
    },
    []
  );

  const handleResetToday = async () => {
    setConfirmReset(false);
    await callSessionApi({ action: 'reset', keepParticipants: true });
  };

  const handleUpdateRules = async (rules: {
    maxPicks?: number;
    turnSeconds?: number;
    shieldEnabled?: boolean;
  }) => {
    await callSessionApi({ action: 'update_rules', ...rules });
  };

  const handleHideRestaurant = async (restaurant: Restaurant) => {
    setHiddenIds((prev) => new Set(prev).add(restaurant.id));
    await fetch('/api/office', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'hide',
        kakaoId: restaurant.id,
        name: restaurant.name,
        hiddenBy: nickname || '팀원',
      }),
    });
  };

  const handleUnhideAll = async () => {
    setHiddenIds(new Set());
    await fetch('/api/office', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'unhide_all' }),
    });
  };

  const handleSearchLocations = async (queryText: string) => {
    setSearchingLoc(true);
    try {
      const res = await fetch(
        `/api/restaurants/geocode?query=${encodeURIComponent(queryText.trim())}`
      );
      const data = (await res.json()) as { locations?: LocationOption[] };
      setLocationResults(data.locations ?? []);
    } finally {
      setSearchingLoc(false);
    }
  };

  const handleSelectOfficeLocation = async (loc: LocationOption, radius = office?.radius ?? 800) => {
    const res = await fetch('/api/office', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        office_name: loc.name,
        address: loc.address,
        x: loc.x,
        y: loc.y,
        radius,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { office: OfficeSettings; room: LunchRoom };
      setOffice(data.office);
      if (data.room) setRoom(data.room);
    }
    setShowOfficeModal(false);
  };

  const handleChangeRadius = async (newRadius: number) => {
    if (!office) return;
    await handleSelectOfficeLocation(
      { name: office.office_name, address: office.address, x: office.x, y: office.y },
      newRadius
    );
  };

  const stepIndex = room?.phase === 'BAN' ? 2 : room?.phase === 'RESULT' ? 3 : 1;

  return (
    <div className="min-h-screen">
      {/* Hextech Game Client Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#C89B3C]/35 bg-[#010A13]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded border border-[#C89B3C] bg-[#091428] text-[#C89B3C]">
                <Swords className="h-4 w-4" />
              </div>
              <span className="font-mono text-lg font-black tracking-[0.12em] text-[#F0E6D2]">
                BAP<span className="text-[#E84057]">BAN</span>
              </span>
            </div>
            {todayDate && (
              <span className="hidden rounded border border-[#24344D] bg-[#091428] px-2.5 py-0.5 font-mono text-[11px] text-[#8A95A5] md:inline-block">
                {todayDate} · DAILY ARENA
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {office && (
              <button
                type="button"
                onClick={() => {
                  setShowOfficeModal(true);
                  void handleSearchLocations('');
                }}
                className="inline-flex items-center gap-1.5 rounded border border-[#785A28]/60 bg-[#091428] px-2.5 py-1.5 text-xs font-semibold text-[#F0E6D2] transition hover:border-[#C89B3C]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#E84057]" />
                <span className="max-w-[84px] truncate sm:max-w-none">{office.office_name}</span>
                <span className="hidden font-mono text-[11px] text-[#C89B3C] sm:inline">
                  {office.radius >= 1000
                    ? `${(office.radius / 1000).toFixed(office.radius % 1000 === 0 ? 0 : 1)}km`
                    : `${office.radius}m`}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={lunchCallCooldown}
              onClick={() => void handleCallLunchStart()}
              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-semibold transition ${
                lunchCallCooldown
                  ? 'cursor-default border-[#0AC8B9]/40 bg-[#0AC8B9]/10 text-[#0AC8B9]'
                  : 'border-[#24344D] bg-[#091428] text-[#9AA6B8] hover:border-[#0AC8B9] hover:text-[#B5FAF3]'
              }`}
              title="접속 중인 팀원들에게 밥밴 시작 브라우저 알림 보내기"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {lunchCallCooldown ? '알림 전송됨' : '밥밴 호출'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-[#24344D] bg-[#091428] px-2.5 py-1.5 text-xs font-semibold text-[#9AA6B8] transition hover:border-[#C89B3C] hover:text-[#F0E6D2]"
              title="최근 점심 기록"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">기록</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 rounded border border-[#24344D] bg-[#091428] px-2.5 py-1.5 text-xs font-semibold text-[#9AA6B8] transition hover:border-[#E84057] hover:text-[#FF4655]"
              title="오늘 밴픽 초기화"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">리셋</span>
            </button>

            {/* Account Points & Item Shop */}
            {authUser ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void refreshAuthUser();
                    setShowShopModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-[#C89B3C]/70 bg-[#1B1609] px-2.5 py-1.5 font-mono text-xs font-black text-[#F0E6D2] transition hover:border-[#C89B3C] hover:brightness-110"
                  title="아이템 상점 열기"
                >
                  <Coins className="h-3.5 w-3.5 text-[#C89B3C]" />
                  <span>{authUser.points.toLocaleString()}P</span>
                  <ShoppingBag className="ml-0.5 hidden h-3.5 w-3.5 text-[#C89B3C] sm:inline" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setNicknameInput(authUser.nickname);
                    setNicknameError('');
                    setShowNicknameModal(true);
                  }}
                  title="닉네임 변경"
                  className="inline-flex items-center gap-1 rounded border border-[#0AC8B9]/50 bg-[#0AC8B9]/10 px-2.5 py-1.5 text-xs font-bold text-[#B5FAF3] transition hover:border-[#0AC8B9] hover:bg-[#0AC8B9]/20"
                >
                  <span className="max-w-[72px] truncate sm:max-w-none">{authUser.nickname}</span>
                  <Pencil className="h-3 w-3 text-[#0AC8B9]" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="rounded border border-[#24344D] bg-[#091428] p-1.5 text-[#9AA6B8] transition hover:border-[#E84057] hover:text-[#FF4655]"
                  title="로그아웃"
                  aria-label="로그아웃"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              authChecked && (
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="inline-flex items-center gap-1 rounded border border-[#C89B3C] bg-[#C89B3C] px-3 py-1.5 text-xs font-black text-[#010A13] hover:brightness-110"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  로그인
                </button>
              )
            )}

            {notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void handleToggleNotification()}
                className={`rounded border p-1.5 transition ${
                  notificationPermission === 'granted' && notificationsEnabled
                    ? 'border-[#0AC8B9]/60 bg-[#0AC8B9]/15 text-[#0AC8B9] hover:border-[#0AC8B9]'
                    : notificationPermission === 'denied'
                      ? 'cursor-not-allowed border-[#24344D] bg-[#091428] text-[#475569]'
                      : 'border-[#24344D] bg-[#091428] text-[#9AA6B8] hover:border-[#C89B3C] hover:text-[#F0E6D2]'
                }`}
                title={
                  notificationPermission === 'denied'
                    ? '브라우저 설정에서 알림이 차단되어 있습니다'
                    : notificationPermission === 'granted' && notificationsEnabled
                      ? '밴 페이즈 시작 알림 켜짐 (클릭하여 끄기)'
                      : '밴 페이즈 시작 브라우저 알림 켜기'
                }
                aria-label="브라우저 알림 설정"
              >
                {notificationPermission === 'granted' && notificationsEnabled ? (
                  <Bell className="h-4 w-4" />
                ) : (
                  <BellOff className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded border border-[#24344D] bg-[#091428] p-1.5 text-[#9AA6B8] transition hover:border-[#C89B3C] hover:text-[#F0E6D2]"
              aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* LoL Match Phase Stepper Bar */}
      <div className="border-b border-[#1D2D44] bg-[#040D1A]/85">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-2.5 text-xs sm:px-6">
          {[
            { num: '01', label: 'CHAMPION DRAFT' },
            { num: '02', label: 'SURVIVAL BAN' },
            { num: '03', label: 'VICTORY PICK' },
          ].map((step, idx) => {
            const active = stepIndex === idx + 1;
            const passed = stepIndex > idx + 1;
            return (
              <div
                key={step.num}
                className={`flex items-center gap-2 font-mono tracking-wider ${
                  active
                    ? 'font-black text-[#C89B3C]'
                    : passed
                      ? 'text-[#0AC8B9]'
                      : 'text-[#475569]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-sm border text-[10px] ${
                    active
                      ? 'border-[#C89B3C] bg-[#C89B3C]/20 text-[#F0E6D2]'
                      : passed
                        ? 'border-[#0AC8B9]/60 bg-[#0AC8B9]/15 text-[#0AC8B9]'
                        : 'border-[#24344D] text-[#475569]'
                  }`}
                >
                  {step.num}
                </span>
                <span className="text-[11px]">{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Notification Permission Banner (fallback when browser blocks auto-prompt without user gesture) */}
      {notificationPermission === 'default' && !dismissedNotifPrompt && (
        <div className="border-b border-[#C89B3C]/35 bg-[#121623]/95">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-[#E2D8C0] sm:px-6">
            <div className="flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 shrink-0 text-[#C89B3C]" />
              <span>
                브라우저 알림을 허용하면 <strong>밥밴 호출</strong>과{' '}
                <strong>밴 페이즈 시작</strong> 알림을 바로 받을 수 있습니다.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void requestBrowserNotificationPermission()}
                className="rounded border border-[#C89B3C] bg-[#C89B3C] px-2.5 py-1 font-bold text-[#010A13] transition hover:brightness-110"
              >
                알림 허용
              </button>
              <button
                type="button"
                onClick={() => setDismissedNotifPrompt(true)}
                className="text-[11px] text-[#8A95A5] hover:text-[#F0E6D2]"
              >
                나중에
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Lunch Call Toast Banner */}
      {lunchCallBanner && (
        <div className="border-b border-[#0AC8B9]/35 bg-[#061A26]/90">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-xs text-[#B5FAF3] sm:px-6">
            <div className="flex items-center gap-2">
              <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#0AC8B9]" />
              <span>{lunchCallBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setLunchCallBanner(null)}
              className="text-[11px] text-[#7DA8B5] hover:text-[#F0E6D2]"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Lunch History */}
      {showHistory && (
        <div className="border-b border-[#C89B3C]/30 bg-[#061121]">
          <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#C89B3C]">
                MATCH HISTORY · 최근 점심 기록
              </span>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-xs text-[#8A95A5] hover:text-[#F0E6D2]"
              >
                닫기
              </button>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-[#6B7A8F]">아직 기록된 점심이 없습니다.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="rounded border border-[#24344D] bg-[#091428] px-3 py-2 text-xs"
                  >
                    <div className="truncate font-bold text-[#F0E6D2]">{h.restaurant_name}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#8A95A5]">
                      <span>{h.category}</span>
                      <span className="font-mono text-[#C89B3C]">{h.played_at.slice(5)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main
        className={`mx-auto px-4 py-6 sm:px-6 ${
          room?.phase === 'BAN' ? 'max-w-[1360px]' : 'max-w-6xl'
        }`}
      >
        {loading ? (
          <div className="space-y-8 py-12">
            {/* LoL Hextech Arena Loading Crest */}
            <div className="relative mx-auto flex max-w-md flex-col items-center overflow-hidden rounded-xl border border-[#C89B3C]/40 bg-[#091428]/90 px-8 py-12 text-center shadow-[0_0_50px_rgba(0,0,0,0.65)]">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C89B3C] to-transparent" />
              <div className="pointer-events-none absolute -top-20 h-44 w-44 rounded-full bg-[#0AC8B9]/10 blur-3xl" />

              {/* Dual Rotating Hextech Rings + Center Crest */}
              <div className="relative flex h-24 w-24 items-center justify-center">
                <div className="animate-spin-slow absolute inset-0 rounded-full border border-dashed border-[#C89B3C]/65" />
                <div className="animate-spin-reverse-slow absolute inset-2.5 rounded-full border border-[#0AC8B9]/45" />
                <div className="relative flex h-12 w-12 rotate-45 items-center justify-center rounded-lg border-2 border-[#C89B3C] bg-[#010A13] shadow-[0_0_24px_rgba(200,155,60,0.45)]">
                  <Swords className="h-5 w-5 -rotate-45 text-[#F0E6D2]" />
                </div>
              </div>

              <p className="mt-6 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[#0AC8B9]">
                CONNECTING TO SUMMONER&apos;S LUNCH
              </p>
              <h2 className="text-gold-shimmer mt-1.5 font-mono text-lg font-black tracking-[0.18em]">
                BAPBAN ARENA
              </h2>
              <p className="mt-2 text-xs text-[#8A95A5]">
                오늘의 밴픽 세션과 주변 맛집 데이터를 불러오는 중입니다...
              </p>

              {/* Hextech Scanning Progress Bar */}
              <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-[#010A13] p-[1px] ring-1 ring-[#24344D]">
                <div className="animate-hex-scan h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#C89B3C] to-[#0AC8B9] shadow-[0_0_12px_rgba(200,155,60,0.6)]" />
              </div>
            </div>

            {/* Subtle Champion Card Skeleton Preview */}
            <div className="grid grid-cols-2 gap-3.5 opacity-45 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="overflow-hidden rounded-lg border border-[#1E2E47] bg-[#091428]/70"
                >
                  <div className="h-20 animate-pulse bg-[#0E1C36]" />
                  <div className="space-y-2 p-3">
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-[#1A2B45]" />
                    <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#132136]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : loadError || !room ? (
          <div className="mx-auto max-w-md rounded-lg border border-[#E84057]/50 bg-[#091428] p-8 text-center">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#E84057]">
              CONNECTION ERROR
            </p>
            <p className="mt-2 text-sm text-[#D4CCB8]">
              {loadError || '오늘의 아레나를 불러오지 못했습니다.'}
            </p>
            <button
              type="button"
              onClick={() => void fetchDailySession()}
              className="mt-5 rounded border border-[#C89B3C] bg-[#C89B3C] px-5 py-2 font-mono text-xs font-black uppercase tracking-wider text-[#010A13] hover:brightness-110"
            >
              다시 시도
            </button>
          </div>
        ) : (
          <>
            {(room.phase === 'DRAFT' || room.phase === 'LOBBY') && (
              <DraftView
                key={officeKey}
                room={room}
                currentUserId={userId}
                restaurants={restaurants}
                hiddenIds={hiddenIds}
                apiMode={apiMode}
                officeKey={officeKey}
                initialHasMore={initialHasMore}
                initialNextWave={initialNextWave}
                muted={muted}
                isUpdating={isUpdating}
                pendingAction={pendingAction}
                onSavePicks={handleSavePicks}
                onHideRestaurant={handleHideRestaurant}
                onUnhideAll={handleUnhideAll}
                onStartBanPhase={handleStartBanPhase}
                onDeclineBanStart={handleDeclineBanStart}
                onUpdateRules={handleUpdateRules}
                onFetchRestaurants={handleFetchRestaurants}
              />
            )}

            {room.phase === 'BAN' && (
              <BanArenaView
                room={room}
                currentUserId={userId}
                authUser={authUser}
                muted={muted}
                isUpdating={isUpdating}
                pendingAction={pendingAction === 'decline_ban_start' ? null : pendingAction}
                onBanRestaurant={handleBanRestaurant}
                onUseItem={handleUseItem}
                onOpenShop={() => {
                  void refreshAuthUser();
                  setShowShopModal(true);
                }}
              />
            )}

            {room.phase === 'RESULT' && (
              <ResultView
                room={room}
                currentUserId={userId}
                muted={muted}
                isUpdating={isUpdating}
                onReset={handleResetToday}
              />
            )}
          </>
        )}
      </main>

      {/* Simple Account Login / Register Modal */}
      {showAuthModal && (
        <AuthModal
          canClose={Boolean(authUser)}
          onClose={() => setShowAuthModal(false)}
          onSuccess={(user) => void handleAuthSuccess(user)}
        />
      )}

      {/* Hextech Item Shop Modal */}
      {showShopModal && authUser && (
        <ShopModal
          user={authUser}
          onClose={() => setShowShopModal(false)}
          onUserUpdated={(updatedUser) => setAuthUser(updatedUser)}
        />
      )}

      {/* Nickname Edit Modal */}
      {showNicknameModal && authUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/85 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveNickname(e)}
            className="w-full max-w-sm rounded-xl border border-[#0AC8B9]/60 bg-[#091428] p-6 shadow-[0_0_40px_rgba(0,0,0,0.85)]"
          >
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#0AC8B9]">
              SUMMONER PROFILE
            </p>
            <h3 className="mt-1.5 text-lg font-black text-[#F0E6D2]">닉네임 변경</h3>
            <p className="mt-1 text-xs text-[#8A95A5]">
              변경한 닉네임은 계정과 오늘의 밴픽 아레나에 즉시 반영됩니다.
            </p>

            <input
              type="text"
              autoFocus
              maxLength={12}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="닉네임을 적어주세요"
              className="mt-4 w-full rounded border border-[#0AC8B9]/60 bg-[#010A13] px-4 py-2.5 text-sm font-semibold text-[#F0E6D2] placeholder-[#5B687A] outline-none focus:border-[#0AC8B9]"
            />

            {nicknameError && (
              <p className="mt-2 text-xs font-semibold text-[#FF7A85]">{nicknameError}</p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNicknameModal(false)}
                className="rounded border border-[#24344D] px-4 py-2 text-sm font-semibold text-[#8A95A5] hover:text-[#F0E6D2]"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={savingNickname}
                className="rounded border border-[#0AC8B9] bg-gradient-to-b from-[#0AC8B9] to-[#088E83] px-5 py-2 text-sm font-black text-[#010A13] hover:brightness-110 disabled:opacity-40"
              >
                {savingNickname ? '저장 중...' : '변경하기'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Confirm Modal */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-lg border border-[#E84057]/60 bg-[#091428] p-6 shadow-[0_0_40px_rgba(0,0,0,0.8)]">
            <h3 className="text-lg font-black text-[#F0E6D2]">오늘의 밴픽을 초기화할까요?</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#8A95A5]">
              현재 선택된 후보와 BAN 기록이 모두 초기화되고, 참여자들은 유지된 채 처음(후보 선택)부터 다시 시작합니다.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded border border-[#24344D] px-4 py-2 text-sm font-semibold text-[#9AA6B8] hover:border-[#C89B3C] hover:text-[#F0E6D2]"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => void handleResetToday()}
                className="rounded border border-[#FF4655] bg-[#E84057] px-4 py-2 text-sm font-bold text-white hover:brightness-110"
              >
                초기화
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Office Location Modal */}
      {showOfficeModal && office && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-lg border border-[#C89B3C]/60 bg-[#091428] p-6 shadow-[0_0_40px_rgba(0,0,0,0.8)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#F0E6D2]">사무실 기준 위치 설정</h3>
              <button
                type="button"
                onClick={() => setShowOfficeModal(false)}
                className="text-xs text-[#8A95A5] hover:text-[#F0E6D2]"
              >
                닫기
              </button>
            </div>

            <div className="mt-4 flex items-center gap-1.5">
              <span className="mr-1 text-xs text-[#8A95A5]">반경:</span>
              {[500, 800, 1000, 1500].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void handleChangeRadius(r)}
                  className={`rounded border px-2.5 py-1 font-mono text-xs font-bold ${
                    office.radius === r
                      ? 'border-[#C89B3C] bg-[#C89B3C] text-[#010A13]'
                      : 'border-[#24344D] bg-[#010A13] text-[#8A95A5] hover:text-[#F0E6D2]'
                  }`}
                >
                  {r >= 1000 ? `${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}km` : `${r}m`}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSearchLocations(locationQuery);
              }}
              className="mt-4 flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#785A28]" />
                <input
                  type="text"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="역 이름이나 주소 검색 (예: 강남역, 판교역)"
                  className="w-full rounded border border-[#785A28]/60 bg-[#010A13] py-2.5 pl-9 pr-3 text-sm text-[#F0E6D2] placeholder-[#5B687A] outline-none focus:border-[#C89B3C]"
                />
              </div>
              <button
                type="submit"
                disabled={searchingLoc}
                className="rounded border border-[#C89B3C] bg-[#C89B3C] px-4 py-2 text-sm font-black text-[#010A13] hover:brightness-110"
              >
                검색
              </button>
            </form>

            <div className="mt-4 max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {locationResults.map((loc) => (
                <button
                  key={`${loc.name}-${loc.x}-${loc.y}`}
                  type="button"
                  onClick={() => void handleSelectOfficeLocation(loc)}
                  className="flex w-full items-center justify-between rounded border border-[#1E2E47] bg-[#040D1A] px-4 py-3 text-left transition hover:border-[#C89B3C] hover:bg-[#0C1B33]"
                >
                  <div>
                    <div className="text-sm font-bold text-[#F0E6D2]">{loc.name}</div>
                    <div className="text-xs text-[#8A95A5]">{loc.address}</div>
                  </div>
                  {office.office_name === loc.name && <Check className="h-4 w-4 text-[#0AC8B9]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
