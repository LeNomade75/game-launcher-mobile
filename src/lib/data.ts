import { supabase } from './supabase';
import type {
  ActivityData,
  DeviceGameStatRow,
  DeviceRow,
  PlaySessionRow,
  ProfileRow,
} from './types';

const PAGE_SIZE = 500;
const MAX_PAGES = 20;

function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function loadActivityData(): Promise<ActivityData> {
  if (!supabase) throw new Error('Supabase n’est pas configuré. Renseigne l’URL et la clé publique de ton projet Supabase pour continuer.');

  const { data: userData, error: userError } = await supabase.auth.getUser();
  throwIfError(userError);
  if (!userData.user) throw new Error('Session expirée. Connecte-toi à nouveau.');

  const [profileResult, devicesResult] = await Promise.all([
    supabase.from('gl_profiles').select('display_name, created_at, updated_at').maybeSingle(),
    supabase.from('gl_devices').select('device_id, device_name, created_at, last_seen_at').order('device_name', { ascending: true }),
  ]);
  throwIfError(profileResult.error);
  throwIfError(devicesResult.error);

  const sessions: PlaySessionRow[] = [];
  let sessionsTruncated = false;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from('gl_play_sessions')
      .select('session_id, device_id, game_id, game_name, hero_url, logo_url, cover_url, icon_url, started_at, duration_seconds')
      .order('started_at', { ascending: false })
      .order('session_id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    throwIfError(error);
    const rows = (data ?? []) as PlaySessionRow[];
    sessions.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    if (page === MAX_PAGES - 1) sessionsTruncated = true;
  }

  const gameStats: DeviceGameStatRow[] = [];
  let statsTruncated = false;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from('gl_device_game_stats')
      .select('device_id, game_id, game_name, source, playtime_minutes, playtime_2weeks_minutes, last_played, hero_url, logo_url, cover_url, icon_url, captured_at')
      .order('device_id', { ascending: true })
      .order('game_name', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    throwIfError(error);
    const rows = (data ?? []) as DeviceGameStatRow[];
    gameStats.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    if (page === MAX_PAGES - 1) statsTruncated = true;
  }

  return {
    profile: (profileResult.data as ProfileRow | null) ?? null,
    devices: (devicesResult.data ?? []) as DeviceRow[],
    sessions,
    gameStats,
    truncated: sessionsTruncated || statsTruncated,
    loadedAt: new Date().toISOString(),
  };
}

export async function signIn(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  throwIfError(error);
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  throwIfError(error);
}
