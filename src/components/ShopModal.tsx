'use client';

import { useState } from 'react';
import { Shield, Sparkles, Eye, Coins, X, ShoppingBag } from 'lucide-react';
import { SHOP_ITEMS } from '@/lib/items';
import type { AuthUser, ItemKey } from '@/types/bapban';

interface ShopModalProps {
  user: AuthUser;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
}

function ItemIcon({ itemKey, className }: { itemKey: ItemKey; className?: string }) {
  if (itemKey === 'ban_shield') return <Shield className={className} />;
  if (itemKey === 'revive_ga') return <Sparkles className={className} />;
  return <Eye className={className} />;
}

export function ShopModal({ user, onClose, onUserUpdated }: ShopModalProps) {
  const [buyingKey, setBuyingKey] = useState<ItemKey | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleBuy = async (itemKey: ItemKey) => {
    setBuyingKey(itemKey);
    setFeedback(null);
    try {
      const res = await fetch('/api/shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemKey }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setFeedback({ type: 'err', text: data.error ?? '구매에 실패했습니다.' });
        return;
      }
      onUserUpdated(data.user);
      setFeedback({ type: 'ok', text: '아이템을 구매했습니다! BAN 단계에서 사용할 수 있습니다.' });
    } catch {
      setFeedback({ type: 'err', text: '네트워크 오류가 발생했습니다.' });
    } finally {
      setBuyingKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010A13]/85 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#C89B3C]/70 bg-[#091428] shadow-[0_0_60px_rgba(0,0,0,0.9)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#C89B3C] to-transparent" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E2E47] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded border border-[#C89B3C] bg-[#040D1A] text-[#C89B3C]">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#C89B3C]">
                HEXTECH ITEM SHOP
              </p>
              <h2 className="text-lg font-black text-[#F0E6D2]">밥밴 아이템 상점</h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C89B3C]/60 bg-[#1B1609] px-3.5 py-1.5 font-mono text-sm font-black text-[#F0E6D2]">
              <Coins className="h-4 w-4 text-[#C89B3C]" />
              <span>{user.points.toLocaleString()}</span>
              <span className="text-xs text-[#C89B3C]">P</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="rounded border border-[#24344D] p-1.5 text-[#8A95A5] hover:border-[#C89B3C] hover:text-[#F0E6D2]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {feedback && (
            <div
              className={`rounded border px-4 py-2.5 text-xs font-semibold ${
                feedback.type === 'ok'
                  ? 'border-[#0AC8B9]/60 bg-[#051B28] text-[#B5FAF3]'
                  : 'border-[#E84057]/60 bg-[#1B0910] text-[#FF7A85]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Shop Items Grid */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {SHOP_ITEMS.map((item) => {
              const owned = user.items[item.key] ?? 0;
              const canAfford = user.points >= item.price;
              const accentColor =
                item.key === 'ban_shield'
                  ? 'text-[#0AC8B9] border-[#0AC8B9]/50'
                  : item.key === 'revive_ga'
                    ? 'text-[#C89B3C] border-[#C89B3C]/50'
                    : 'text-[#C084FC] border-[#C084FC]/50';

              return (
                <div
                  key={item.key}
                  className="flex flex-col justify-between rounded-lg border border-[#24344D] bg-[#050E1D] p-4"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-lg border bg-[#010A13] ${accentColor}`}
                      >
                        <ItemIcon itemKey={item.key} className="h-5 w-5" />
                      </div>
                      <span className="rounded border border-[#24344D] bg-[#091428] px-2 py-0.5 font-mono text-[10px] font-bold text-[#A9B5C7]">
                        보유 {owned}개
                      </span>
                    </div>

                    <p className="mt-3 font-mono text-[10px] font-bold uppercase tracking-wider text-[#6B7A8F]">
                      {item.subtitle}
                    </p>
                    <h3 className="text-base font-black text-[#F0E6D2]">{item.name}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8A95A5]">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-4 border-t border-[#182538] pt-3">
                    <button
                      type="button"
                      disabled={!canAfford || buyingKey !== null}
                      onClick={() => void handleBuy(item.key)}
                      className={`flex w-full items-center justify-center gap-1.5 rounded border py-2 font-mono text-xs font-black transition ${
                        canAfford
                          ? 'border-[#C89B3C] bg-gradient-to-b from-[#C89B3C] to-[#946E22] text-[#010A13] hover:brightness-110'
                          : 'cursor-not-allowed border-[#1E2E47] bg-[#091428] text-[#475569]'
                      }`}
                    >
                      <Coins className="h-3.5 w-3.5" />
                      {buyingKey === item.key ? '구매 중...' : `${item.price}P 구매`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Point Ledger */}
          <div className="rounded-lg border border-[#1E2E47] bg-[#040C19] p-4">
            <div className="flex items-center justify-between border-b border-[#182538] pb-2.5">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#C89B3C]">
                POINT HISTORY · 최근 포인트 내역
              </p>
              <span className="text-[11px] text-[#6B7A8F]">
                2인 이상 참여 우승 시 1일 1회 +100P
              </span>
            </div>

            {!user.transactions || user.transactions.length === 0 ? (
              <p className="py-5 text-center text-xs text-[#5B687A]">
                아직 포인트 내역이 없습니다. 오늘 점심에서 우승해 첫 +100P를 획득해 보세요!
              </p>
            ) : (
              <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {user.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded border border-[#142033] bg-[#071122] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="truncate font-semibold text-[#D4CCB8]">
                        {tx.description}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-[#5B687A]">
                        {tx.played_at}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 font-mono font-black ${
                        tx.amount >= 0 ? 'text-[#0AC8B9]' : 'text-[#FF5568]'
                      }`}
                    >
                      {tx.amount >= 0 ? `+${tx.amount}P` : `${tx.amount}P`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
