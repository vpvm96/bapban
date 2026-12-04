'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, RotateCcw, Volume2, VolumeX, Search, Check, History } from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { generateUserId } from '@/lib/game-engine';
import { playBanSound, playShieldBreakSound } from '@/lib/sound';
import { DraftView } from '@/components/DraftView';
import { BanArenaView } from '@/components/BanArenaView';
import { ResultView } from '@/components/ResultView';
import type { LunchHistoryItem, LunchRoom, OfficeSettings, Restaurant } from '@/types/bapban';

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

  const [userId, setUserId] = useState('');
  const [nickname, setNickname] = useState('');
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');

  const [showOfficeModal, setShowOfficeModal] = useState(false);
  const [locationQuery, setLocationQuery] = useState('');
  const [locationResults, setLocationResults] = useState<LocationOption[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);

  const prevLogCountRef = useRef<number>(0);

  // 1. Load identity & today's shared daily session
  const fetchDailySession = useCallback(async () => {
    try {
      const res = await fetch('/api/session', { cache: 'no-store' });
      if (!res.ok) return;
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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const boot = async () => {
      let storedId = localStorage.getItem('bapban_user_id');
      if (!storedId) {
        storedId = generateUserId();
        localStorage.setItem('bapban_user_id', storedId);
      }
      setUserId(storedId);

      const storedName = localStorage.getItem('bapban_nickname');
      if (storedName) {
        setNickname(storedName);
        setNicknameInput(storedName);
      } else {
        setShowNicknameModal(true);
      }

      await fetchDailySession();
    };
    void boot();
  }, [fetchDailySession]);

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
          const updated = payload.new as LunchRoom;
          const nextLogCount = updated.ban_logs?.length ?? 0;
          if (nextLogCount > prevLogCountRef.current && updated.ban_logs?.[0]) {
            const latest = updated.ban_logs[0];
            if (latest.type === 'SHIELD_BREAK') {
              playShieldBreakSound(muted);
            } else {
              playBanSound(muted);
            }
          }
          prevLogCountRef.current = nextLogCount;
          setRoom(updated);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomCode, muted]);

  // 3. Auto-join shared daily room when nickname is ready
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

  useEffect(() => {
    if (officeX === undefined || officeY === undefined || officeRadius === undefined) return;
    const loadRestaurants = async () => {
      try {
        const res = await fetch(
          `/api/restaurants/nearby?x=${officeX}&y=${officeY}&radius=${officeRadius}`
        );
        const data = (await res.json()) as {
          mode: 'kakao' | 'demo';
          restaurants: Restaurant[];
        };
        setApiMode(data.mode);
        setRestaurants(data.restaurants ?? []);
      } catch {
        // Ignore
      }
    };
    void loadRestaurants();
  }, [officeX, officeY, officeRadius]);

  const callSessionApi = useCallback(async (payload: Record<string, unknown>) => {
    setIsUpdating(true);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { room: LunchRoom };
        setRoom(data.room);
      }
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const handleConfirmNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nicknameInput.trim().slice(0, 12);
    if (!clean || !userId) return;
    localStorage.setItem('bapban_nickname', clean);
    setNickname(clean);
    setShowNicknameModal(false);
    await callSessionApi({ action: 'join', userId, name: clean });
  };

  const handleSavePicks = async (pickedIds: string[], ready: boolean) => {
    await callSessionApi({ action: 'pick', userId, pickedIds, ready });
  };

  const handleStartBanPhase = async () => {
    await callSessionApi({ action: 'start_ban', restaurants });
  };

  const handleBanRestaurant = useCallback(
    async (restaurantId: string, isAuto = false) => {
      await callSessionApi({ action: 'ban', userId, restaurantId, isAuto });
    },
    [callSessionApi, userId]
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

  const handleSelectOfficeLocation = async (loc: LocationOption, radius = office?.radius ?? 500) => {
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
      {/* Minimal Editorial Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4E2DA] bg-[#F6F5F0]/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-mono text-lg font-black tracking-tight text-[#141413]">
              BAPBAN
            </span>
            {todayDate && (
              <span className="hidden rounded-full border border-[#DCD9CE] bg-white px-2.5 py-0.5 font-mono text-[11px] text-[#6E6D68] sm:inline-block">
                {todayDate} · 매일 자동 초기화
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
                className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141413] transition hover:border-[#141413]"
              >
                <MapPin className="h-3.5 w-3.5 text-[#D93829]" />
                <span className="max-w-[96px] truncate sm:max-w-none">{office.office_name}</span>
                <span className="hidden font-mono text-[11px] text-[#6E6D68] sm:inline">
                  {office.radius}m
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#575651] transition hover:border-[#141413] hover:text-[#141413]"
              title="최근 점심 기록"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">기록</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#575651] transition hover:border-[#D93829] hover:text-[#D93829]"
              title="오늘 밴픽 초기화"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>리셋</span>
            </button>

            {nickname && (
              <button
                type="button"
                onClick={() => {
                  setNicknameInput(nickname);
                  setShowNicknameModal(true);
                }}
                className="hidden rounded-lg border border-[#E4E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#141413] hover:border-[#141413] sm:inline-block"
              >
                {nickname}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-[#E4E2DA] bg-white p-1.5 text-[#575651] transition hover:border-[#141413] hover:text-[#141413]"
              aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Stepper Bar */}
      <div className="border-b border-[#E4E2DA] bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-2.5 text-xs sm:px-6">
          {[
            { num: '01', label: '후보 선택' },
            { num: '02', label: '턴제 밴' },
            { num: '03', label: '오늘의 점심' },
          ].map((step, idx) => {
            const active = stepIndex === idx + 1;
            const passed = stepIndex > idx + 1;
            return (
              <div
                key={step.num}
                className={`flex items-center gap-1.5 ${
                  active
                    ? 'font-bold text-[#141413]'
                    : passed
                      ? 'text-[#6E6D68]'
                      : 'text-[#B4B2AA]'
                }`}
              >
                <span className="font-mono text-[11px]">{step.num}</span>
                <span>{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Collapsible Lunch History */}
      {showHistory && (
        <div className="border-b border-[#E4E2DA] bg-[#EFECE4]">
          <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#141413]">최근 선정된 점심</span>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-xs text-[#6E6D68] hover:text-[#141413]"
              >
                닫기
              </button>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-[#6E6D68]">아직 기록된 점심이 없습니다.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-[#E4E2DA] bg-white px-3 py-2 text-xs"
                  >
                    <div className="truncate font-semibold text-[#141413]">{h.restaurant_name}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#6E6D68]">
                      <span>{h.category}</span>
                      <span className="font-mono">{h.played_at.slice(5)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {loading || !room ? (
          <div className="py-24 text-center text-sm text-[#6E6D68]">
            오늘의 점심 보드를 불러오는 중...
          </div>
        ) : (
          <>
            {(room.phase === 'DRAFT' || room.phase === 'LOBBY') && (
              <DraftView
                room={room}
                currentUserId={userId}
                restaurants={restaurants}
                hiddenIds={hiddenIds}
                apiMode={apiMode}
                muted={muted}
                isUpdating={isUpdating}
                onSavePicks={handleSavePicks}
                onHideRestaurant={handleHideRestaurant}
                onUnhideAll={handleUnhideAll}
                onStartBanPhase={handleStartBanPhase}
                onUpdateRules={handleUpdateRules}
              />
            )}

            {room.phase === 'BAN' && (
              <BanArenaView
                room={room}
                currentUserId={userId}
                isUpdating={isUpdating}
                onBanRestaurant={handleBanRestaurant}
              />
            )}

            {room.phase === 'RESULT' && (
              <ResultView
                room={room}
                muted={muted}
                isUpdating={isUpdating}
                onReset={handleResetToday}
              />
            )}
          </>
        )}
      </main>

      {/* Nickname Modal */}
      {showNicknameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleConfirmNickname(e)}
            className="w-full max-w-sm rounded-2xl border border-[#E4E2DA] bg-white p-6 shadow-xl"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#6E6D68]">
              BAPBAN OFFICE
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#141413]">
              사용할 닉네임을 입력해 주세요
            </h2>
            <p className="mt-1 text-xs text-[#6E6D68]">
              접속한 모든 팀원이 오늘의 점심 보드를 실시간으로 공유합니다.
            </p>
            <input
              type="text"
              autoFocus
              maxLength={12}
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="예: 레오, 민수"
              className="mt-4 w-full rounded-xl border border-[#D4D1C7] bg-[#F6F5F0] px-4 py-3 text-sm font-semibold text-[#141413] outline-none focus:border-[#141413] focus:bg-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              {nickname && (
                <button
                  type="button"
                  onClick={() => setShowNicknameModal(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-[#6E6D68] hover:text-[#141413]"
                >
                  취소
                </button>
              )}
              <button
                type="submit"
                className="rounded-xl bg-[#141413] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2B2B29]"
              >
                입장하기
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Confirm Modal */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#E4E2DA] bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#141413]">오늘의 밴픽을 초기화할까요?</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E6D68]">
              현재 선택된 후보와 BAN 기록이 모두 초기화되고, 참여자들은 유지된 채 처음(후보 선택)부터 다시 시작합니다.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-xl border border-[#E4E2DA] px-4 py-2 text-sm font-medium text-[#575651] hover:border-[#141413]"
              >
                취소
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => void handleResetToday()}
                className="rounded-xl bg-[#D93829] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B92B1E]"
              >
                초기화
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Office Location Modal */}
      {showOfficeModal && office && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-[#E4E2DA] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#141413]">사무실 기준 위치 설정</h3>
              <button
                type="button"
                onClick={() => setShowOfficeModal(false)}
                className="text-xs text-[#6E6D68] hover:text-[#141413]"
              >
                닫기
              </button>
            </div>

            <div className="mt-4 flex items-center gap-1.5">
              <span className="mr-1 text-xs text-[#6E6D68]">반경:</span>
              {[300, 500, 800, 1000].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void handleChangeRadius(r)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-xs font-medium ${
                    office.radius === r
                      ? 'bg-[#141413] text-white'
                      : 'border border-[#E4E2DA] bg-[#F6F5F0] text-[#575651]'
                  }`}
                >
                  {r}m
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
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8B85]" />
                <input
                  type="text"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="역 이름이나 주소 검색 (예: 강남역, 판교역)"
                  className="w-full rounded-xl border border-[#D4D1C7] bg-[#F6F5F0] py-2.5 pl-9 pr-3 text-sm text-[#141413] outline-none focus:border-[#141413] focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={searchingLoc}
                className="rounded-xl bg-[#141413] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2B2B29]"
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
                  className="flex w-full items-center justify-between rounded-xl border border-[#ECEAE2] bg-[#F6F5F0]/60 px-4 py-3 text-left transition hover:border-[#141413] hover:bg-white"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#141413]">{loc.name}</div>
                    <div className="text-xs text-[#6E6D68]">{loc.address}</div>
                  </div>
                  {office.office_name === loc.name && <Check className="h-4 w-4 text-[#141413]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
