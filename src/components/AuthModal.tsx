'use client';

import { useState } from 'react';
import { Swords, LogIn, UserPlus, X } from 'lucide-react';
import type { AuthUser } from '@/types/bapban';

interface AuthModalProps {
  canClose: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export function AuthModal({ canClose, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { username, password, nickname }
          : { username, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error ?? '요청 처리에 실패했습니다.');
        return;
      }

      onSuccess(data.user);
    } catch {
      setError('네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/85 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-sm overflow-hidden rounded-xl border border-[#C89B3C]/70 bg-[#091428] p-6 shadow-[0_0_50px_rgba(0,0,0,0.85)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C89B3C] to-transparent" />

        {canClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="absolute right-4 top-4 text-[#8A95A5] hover:text-[#F0E6D2]"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded border border-[#C89B3C] bg-[#040D1A] text-[#C89B3C]">
            <Swords className="h-4 w-4" />
          </div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C89B3C]">
            SUMMONER ACCOUNT
          </p>
        </div>

        <h2 className="mt-2 text-xl font-black tracking-tight text-[#F0E6D2]">
          {mode === 'login' ? '사내 간편 로그인' : '간편 회원가입'}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#8A95A5]">
          내가 추천한 식당이 최종 선정되면{' '}
          <strong className="text-[#C89B3C]">+100P</strong>를 획득해 아이템 상점에서 사용할 수 있습니다.
        </p>

        {/* Mode Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg border border-[#1E2E47] bg-[#040D1A] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded py-2 text-xs font-bold transition ${
              mode === 'login'
                ? 'bg-[#C89B3C] text-[#010A13]'
                : 'text-[#8A95A5] hover:text-[#F0E6D2]'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            로그인
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded py-2 text-xs font-bold transition ${
              mode === 'register'
                ? 'bg-[#0AC8B9] text-[#010A13]'
                : 'text-[#8A95A5] hover:text-[#F0E6D2]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            회원가입
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8A95A5]">
              ID (영문/숫자 3자 이상)
            </label>
            <input
              type="text"
              autoFocus
              required
              minLength={3}
              maxLength={20}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="아이디를 입력해 주세요"
              className="mt-1 w-full rounded border border-[#785A28]/70 bg-[#010A13] px-3.5 py-2.5 text-sm font-semibold text-[#F0E6D2] placeholder-[#5B687A] outline-none focus:border-[#C89B3C]"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8A95A5]">
              PASSWORD (4자 이상)
            </label>
            <input
              type="password"
              required
              minLength={4}
              maxLength={50}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호를 입력해 주세요"
              className="mt-1 w-full rounded border border-[#785A28]/70 bg-[#010A13] px-3.5 py-2.5 text-sm font-semibold text-[#F0E6D2] placeholder-[#5B687A] outline-none focus:border-[#C89B3C]"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#8A95A5]">
                NICKNAME
              </label>
              <input
                type="text"
                required
                maxLength={12}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="닉네임을 적어주세요"
                className="mt-1 w-full rounded border border-[#0AC8B9]/60 bg-[#010A13] px-3.5 py-2.5 text-sm font-semibold text-[#F0E6D2] placeholder-[#5B687A] outline-none focus:border-[#0AC8B9]"
              />
            </div>
          )}

          {error && (
            <div className="rounded border border-[#E84057]/50 bg-[#1B0910] px-3 py-2 text-xs font-semibold text-[#FF7A85]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`mt-2 w-full rounded border py-3 font-mono text-sm font-black uppercase tracking-wider transition disabled:opacity-40 ${
              mode === 'register'
                ? 'border-[#0AC8B9] bg-gradient-to-b from-[#0AC8B9] to-[#088E83] text-[#010A13] hover:brightness-110'
                : 'border-[#F0E6D2]/40 bg-gradient-to-b from-[#C89B3C] to-[#946E22] text-[#010A13] hover:brightness-110'
            }`}
          >
            {submitting
              ? '처리 중...'
              : mode === 'register'
                ? '가입하고 입장하기'
                : '로그인하기'}
          </button>
        </form>
      </div>
    </div>
  );
}
