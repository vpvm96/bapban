import type { ItemKey, ShopItemDefinition } from '@/types/bapban';

export const WIN_REWARD_POINTS = 100;

export const SHOP_ITEMS: ShopItemDefinition[] = [
  {
    key: 'ban_shield',
    name: '밴 방어권',
    subtitle: '존야의 모래시계',
    price: 150,
    description: 'BAN 단계에서 생존 중인 식당 1곳에 SHIELD +1을 부여해 BAN을 1회 막아냅니다. (최대 2스택)',
  },
  {
    key: 'revive_ga',
    name: '수호천사 부활권',
    subtitle: 'GUARDIAN ANGEL',
    price: 300,
    description: '이미 BAN되어 무덤에 간 식당 1곳을 즉시 전장으로 부활시킵니다.',
  },
  {
    key: 'control_ward',
    name: '제어 와드',
    subtitle: 'CONTROL WARD',
    price: 100,
    description: '전장의 안개를 걷어내고 특정 식당 1곳의 비공개 추천인을 나만 몰래 확인합니다.',
  },
];

export const SHOP_ITEM_MAP: Record<ItemKey, ShopItemDefinition> = {
  ban_shield: SHOP_ITEMS[0],
  revive_ga: SHOP_ITEMS[1],
  control_ward: SHOP_ITEMS[2],
};

export function isValidItemKey(raw: unknown): raw is ItemKey {
  return raw === 'ban_shield' || raw === 'revive_ga' || raw === 'control_ward';
}
