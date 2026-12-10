export type GamePhase = 'LOBBY' | 'DRAFT' | 'BAN' | 'RESULT';

export interface Restaurant {
  id: string;
  name: string;
  category: string;
  subCategory: string;
  tags: string[];
  distance: number; // meters
  walkMinutes: number;
  address: string;
  phone?: string;
  mapUrl: string;
}

export interface FetchRestaurantsParams {
  query?: string;
  category?: string;
  wave?: number;
}

export interface FetchRestaurantsResult {
  restaurants: Restaurant[];
  hasMore: boolean;
  nextWave: number | null;
  mode: 'kakao' | 'demo';
}

export interface OfficeSettings {
  id: string;
  office_name: string;
  address: string;
  x: number;
  y: number;
  radius: number;
}

export interface Participant {
  id: string;
  name: string;
  isHost: boolean;
  ready: boolean;
  pickedIds: string[];
  pickedRestaurants?: Restaurant[];
  banAccepted?: boolean;
}

export interface NominationItem {
  restaurant: Restaurant;
  nominatedBy: string[]; // participant names
  nominatedByIds: string[]; // participant ids
  shield: number; // extra hits required before ban
  maxShield: number;
  isBanned: boolean;
  bannedBy?: string;
  banOrder?: number;
  rewardedUserIds?: string[];
}

export interface BanLog {
  id: string;
  actorName: string;
  restaurantId: string;
  restaurantName: string;
  type: 'BAN' | 'SHIELD_BREAK' | 'AUTO_BAN' | 'TURN_SKIP' | 'ITEM_SHIELD' | 'ITEM_REVIVE';
  createdAt: string;
}

export type ItemKey = 'ban_shield' | 'revive_ga' | 'control_ward';

export interface ShopItemDefinition {
  key: ItemKey;
  name: string;
  subtitle: string;
  price: number;
  description: string;
}

export interface PointTransaction {
  id: string;
  amount: number;
  type: string;
  description: string;
  played_at: string;
  created_at: string;
}

export interface AuthUser {
  id: string;
  username: string;
  nickname: string;
  points: number;
  items: Record<ItemKey, number>;
  transactions?: PointTransaction[];
}

export interface LunchRoom {
  id: string;
  code: string;
  host_id: string;
  phase: GamePhase;
  max_picks_per_user: number;
  turn_seconds: number;
  shield_enabled: boolean;
  office_name: string;
  office_x: number;
  office_y: number;
  office_radius: number;
  participants: Participant[];
  nominations: NominationItem[];
  turn_order: string[];
  current_turn_index: number;
  turn_started_at: string | null;
  ban_logs: BanLog[];
  winner: NominationItem | null;
  created_at: string;
  updated_at: string;
}

export interface LunchHistoryItem {
  id: string;
  room_code: string;
  restaurant_id: string;
  restaurant_name: string;
  category: string;
  nominated_by: string[];
  played_at: string;
  created_at: string;
}
