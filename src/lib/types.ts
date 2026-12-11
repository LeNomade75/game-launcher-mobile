export type ActivityTab = 'activity' | 'games' | 'devices' | 'account';

export interface ProfileRow {
  display_name: string;
  created_at?: string;
  updated_at?: string;
}

export interface DeviceRow {
  device_id: string;
  device_name: string;
  created_at: string;
  last_seen_at: string;
}

export interface PlaySessionRow {
  session_id: string;
  device_id: string;
  game_id: string;
  game_name: string;
  hero_url: string;
  logo_url: string;
  cover_url: string;
  icon_url: string;
  started_at: string;
  duration_seconds: number;
}

export interface DeviceGameStatRow {
  device_id: string;
  game_id: string;
  game_name: string;
  source: string;
  playtime_minutes: number;
  playtime_2weeks_minutes: number;
  last_played: number;
  hero_url: string;
  logo_url: string;
  cover_url: string;
  icon_url: string;
  captured_at: number;
}

export interface ActivityData {
  profile: ProfileRow | null;
  devices: DeviceRow[];
  sessions: PlaySessionRow[];
  gameStats: DeviceGameStatRow[];
  truncated: boolean;
  loadedAt: string;
}

export interface DailyActivity {
  date: string;
  minutes: number;
  sessions: number;
}

export interface GameActivity {
  game_id: string;
  game_name: string;
  minutes: number;
  sessions: number;
  hero_url?: string;
  logo_url?: string;
  cover_url?: string;
  icon_url?: string;
  source?: string;
}
