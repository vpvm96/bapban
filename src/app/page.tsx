'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Swords,
  MapPin,
  Plus,
  LogIn,
  History,
  Settings2,
  Search,
  Check,
  Shield,
  Clock,
  Utensils,
} from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { generateRoomCode, generateUserId } from '@/lib/game-engine';
import type { LunchHistoryItem, OfficeSettings } from '@/types/bapban';

interface LocationOption {
  name: string;
  address: string;
  x: number;
  y: number;
}

const DEFAULT_OFFICE: OfficeSettings = {
  id: 'default',
  office_name: '우리 사무실 (강남역)',
  address: '서울 강남구 강남대로 396',
  x: 127.027621,
  y: 37.497942,
  radius: 500,
};

export default function HomePage() {
  const router = useRouter();

  const [nickname, setNickname] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [maxPicks, setMaxPicks] = useState(3);
  const [turnSeconds, setTurnSeconds] = useState(20);
  const [shieldEnabled, setShieldEnabled] = useState(true);

  const [office, setOffice] = useState<OfficeSettings>(DEFAULT_OFFICE);
  const [history, setHistory] = useState<LunchHistoryItem[]>([]);

  const [showOfficeModal, setShowOfficeModal] = useState(false);
  const [locationQuery, setLocationQuery] = useState('');
  const [locationResults, setLocationResults] = useState<LocationOption[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const loadInitialData = async () => {
      const savedName = localStorage.getItem('bapban_nickname');
      if (savedName) setNickname(savedName);
      if (!localStorage.getItem('bapban_user_id')) {
        localStorage.setItem('bapban_user_id', generateUserId());
      }

      if (!isSupabaseConfigured) return;

      try {
        const supabase = getSupabaseClient();
        const [officeRes, historyRes] = await Promise.all([
          supabase.from('office_settings').select('*').eq('id', 'default').maybeSingle(),
          supabase
            .from('lunch_history')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(6),
        ]);

        if (officeRes.data) {
          setOffice(officeRes.data as OfficeSettings);
        }
        if (historyRes.data) {
          setHistory(historyRes.data as LunchHistoryItem[]);
        }
      } catch {
        // Ignore initial load error gracefully
      }
    };

    void loadInitialData();
  }, []);

  const ensureUserIdentity = (): { userId: string; cleanName: string } | null => {
    const cleanName = nickname.trim();
    if (!cleanName) {
      setErrorMsg('닉네임을 먼저 입력해 주세요.');
      return null;
    }
    let userId = localStorage.getItem('bapban_user_id');
    if (!userId) {
      userId = generateUserId();
      localStorage.setItem('bapban_user_id', userId);
    }
    localStorage.setItem('bapban_nickname', cleanName);
    return { userId, cleanName };
  };

  const handleCreateRoom = async () => {
    setErrorMsg(null);
    const identity = ensureUserIdentity();
    if (!identity) return;

    if (!isSupabaseConfigured) {
      setErrorMsg('Supabase 환경 변수가 설정되지 않았습니다.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const code = generateRoomCode(4);

      const { error } = await supabase.from('rooms').insert({
        code,
        host_id: identity.userId,
        phase: 'LOBBY',
        max_picks_per_user: maxPicks,
        turn_seconds: turnSeconds,
        shield_enabled: shieldEnabled,
        office_name: office.office_name,
        office_x: office.x,
        office_y: office.y,
        office_radius: office.radius,
        participants: [
          {
            id: identity.userId,
            name: identity.cleanName,
            isHost: true,
            ready: false,
            pickedIds: [],
          },
        ],
      });

      if (error) {
        throw error;
      }

      router.push(`/room/${code}`);
    } catch {
      setErrorMsg('방 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      setLoading(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const identity = ensureUserIdentity();
    if (!identity) return;

    const cleanCode = roomCodeInput.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setErrorMsg('4자리 방 코드를 입력해 주세요.');
      return;
    }

    router.push(`/room/${cleanCode}`);
  };

  const handleSearchLocations = async (queryText: string) => {
    setSearchingLoc(true);
    try {
      const res = await fetch(
        `/api/restaurants/geocode?query=${encodeURIComponent(queryText.trim())}`
      );
      const data = (await res.json()) as { locations?: LocationOption[] };
      setLocationResults(data.locations ?? []);
    } catch {
      setLocationResults([]);
    } finally {
      setSearchingLoc(false);
    }
  };

  const handleSelectOfficeLocation = async (loc: LocationOption, newRadius = office.radius) => {
    const nextOffice: OfficeSettings = {
      id: 'default',
      office_name: loc.name,
      address: loc.address,
      x: loc.x,
      y: loc.y,
      radius: newRadius,
    };
    setOffice(nextOffice);

    if (isSupabaseConfigured) {
      try {
        const supabase = getSupabaseClient();
        await supabase.from('office_settings').upsert({
          ...nextOffice,
          updated_at: new Date().toISOString(),
        });
      } catch {
        // Ignore save error
      }
    }
    setShowOfficeModal(false);
  };

  const handleChangeRadius = async (newRadius: number) => {
    const nextOffice = { ...office, radius: newRadius };
    setOffice(nextOffice);
    if (isSupabaseConfigured) {
      try {
        const supabase = getSupabaseClient();
        await supabase
          .from('office_settings')
          .update({ radius: newRadius, updated_at: new Date().toISOString() })
          .eq('id', 'default');
      } catch {
        // Ignore update error
      }
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Hero */}
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-bold tracking-wider text-rose-300">
          <Swords className="h-3.5 w-3.5" />
          OFFICE LUNCH SURVIVAL BAN-PICK
        </div>
        <h1 className="mt-4 bg-gradient-to-r from-amber-300 via-white to-rose-400 bg-clip-text text-5xl font-black tracking-tight text-transparent sm:text-6xl">
          BapBan
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-slate-400 sm:text-base">
          &ldquo;오늘 점심 뭐 먹지?&rdquo; 고민 끝! 인당 최대 3곳을 몰래 추천하고, 돌아가며 하나씩{' '}
          <span className="font-bold text-rose-400">BAN</span>해서 최후의 1곳을 뽑으세요.
        </p>
      </div>

      {/* Office Location Bar */}
      <div className="mx-auto mt-8 flex max-w-3xl flex-col items-start justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5 text-sm">
          <MapPin className="h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <span className="font-bold text-white">{office.office_name}</span>
            <span className="ml-2 text-xs text-slate-400">반경 {office.radius}m 식당 기준</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowOfficeModal(true);
            void handleSearchLocations('');
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50 hover:text-white"
        >
          <Settings2 className="h-3.5 w-3.5 text-amber-400" />
          사무실 위치 변경
        </button>
      </div>

      {/* Main Action Cards */}
      <div className="mx-auto mt-6 max-w-3xl space-y-5">
        {/* Nickname Box */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <label htmlFor="nickname" className="block text-xs font-bold uppercase tracking-wider text-slate-400">
            내 닉네임 (팀원들에게 표시됩니다)
          </label>
          <input
            id="nickname"
            type="text"
            maxLength={12}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="예: 레오, 김대리, 민수"
            className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base font-semibold text-white placeholder-slate-500 outline-none focus:border-amber-400"
          />
          {errorMsg && <p className="mt-2 text-xs font-semibold text-rose-400">{errorMsg}</p>}
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Create Room */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                <Plus className="h-5 w-5 text-amber-400" />
                새 밴픽 방 만들기
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                방을 만들고 초대 링크를 팀원들에게 공유하세요.
              </p>

              <div className="mt-5 space-y-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Utensils className="h-3.5 w-3.5 text-amber-400" />
                    인당 최대 추천 수
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMaxPicks(n)}
                        className={`rounded-lg px-2.5 py-1 font-bold transition ${
                          maxPicks === n
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {n}개
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-rose-400" />
                    BAN 턴 제한시간
                  </span>
                  <div className="flex gap-1">
                    {[15, 20, 30].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setTurnSeconds(sec)}
                        className={`rounded-lg px-2.5 py-1 font-bold transition ${
                          turnSeconds === sec
                            ? 'bg-rose-500 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {sec}초
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <Shield className="h-3.5 w-3.5 text-sky-400" />
                    중복 추천 쉴드 (1회 방어)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShieldEnabled((v) => !v)}
                    className={`rounded-lg px-3 py-1 font-bold transition ${
                      shieldEnabled
                        ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {shieldEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleCreateRoom()}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-rose-500/20 transition hover:brightness-110 disabled:opacity-50"
            >
              <Swords className="h-4 w-4" />
              {loading ? '방 생성 중...' : '밴픽 방 생성하기'}
            </button>
          </div>

          {/* Join Room */}
          <form
            onSubmit={handleJoinRoom}
            className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-6"
          >
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                <LogIn className="h-5 w-5 text-emerald-400" />
                방 코드로 입장
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                팀원이 공유한 4자리 코드를 입력하거나 링크로 바로 들어오세요.
              </p>

              <input
                type="text"
                maxLength={6}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="예: BAP7"
                className="mt-6 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.35em] text-emerald-300 placeholder-slate-600 outline-none focus:border-emerald-400"
              />
            </div>

            <button
              type="submit"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-3.5 text-sm font-extrabold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
            >
              <LogIn className="h-4 w-4" />
              방 입장하기
            </button>
          </form>
        </div>

        {/* Recent Lunch History */}
        {history.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-200">
              <History className="h-4 w-4 text-amber-400" />
              최근 우리 팀 점심 기록
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold text-white">
                      {item.restaurant_name}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-500">{item.played_at}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">{item.category}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Office Location Modal */}
      {showOfficeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">사무실 위치 & 반경 설정</h3>
              <button
                type="button"
                onClick={() => setShowOfficeModal(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                닫기
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs text-slate-400">검색 반경:</span>
              {[300, 500, 800, 1000].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void handleChangeRadius(r)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    office.radius === r
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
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
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="역 이름이나 회사 주소 검색 (예: 강남역, 판교역)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>
              <button
                type="submit"
                disabled={searchingLoc}
                className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                검색
              </button>
            </form>

            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
              {locationResults.map((loc) => (
                <button
                  key={`${loc.name}-${loc.x}-${loc.y}`}
                  type="button"
                  onClick={() => void handleSelectOfficeLocation(loc)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-left transition hover:border-amber-400/50 hover:bg-slate-800"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{loc.name}</div>
                    <div className="text-xs text-slate-400">{loc.address}</div>
                  </div>
                  {office.office_name === loc.name && (
                    <Check className="h-4 w-4 text-emerald-400" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
