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
}

export interface BanLog {
  id: string;
  actorName: string;
  restaurantId: string;
  restaurantName: string;
  type: 'BAN' | 'SHIELD_BREAK' | 'AUTO_BAN';
  createdAt: string;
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
