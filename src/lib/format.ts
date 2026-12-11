import type { DeviceRow, GameActivity, PlaySessionRow } from './types';

const MINUTE = 60_000;
const DAY = 86_400_000;

export function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} h`;
  return `${hours} h ${mins.toString().padStart(2, '0')}`;
}

export function formatRelativeTime(timestamp: string | number): string {
  const value = typeof timestamp === 'number' ? timestamp : new Date(timestamp).getTime();
  if (!Number.isFinite(value) || value <= 0) return 'Jamais';
  const delta = Date.now() - value;
  if (delta < MINUTE) return 'À l’instant';
  if (delta < 60 * MINUTE) return `Il y a ${Math.floor(delta / MINUTE)} min`;
  if (delta < DAY) return `Il y a ${Math.floor(delta / (60 * MINUTE))} h`;
  if (delta < 30 * DAY) return `Il y a ${Math.floor(delta / DAY)} j`;
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(value);
}

export function formatDate(value: string | number, options?: Intl.DateTimeFormatOptions): string {
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date inconnue';
  return new Intl.DateTimeFormat('fr-FR', options ?? { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

export function formatDateTime(timestamp: string): string {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return 'Date inconnue';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
}

export function getLocalDateKey(value: string | number): string {
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isActivitySession(session: PlaySessionRow): boolean {
  return typeof session.session_id === 'string'
    && session.session_id.startsWith('gl_')
    && Number(session.duration_seconds) > 0;
}

export function selectSessions(sessions: PlaySessionRow[], deviceId: string): PlaySessionRow[] {
  return sessions.filter((session) => isActivitySession(session) && (deviceId === 'all' || session.device_id === deviceId));
}

export function buildDailyTotals(sessions: PlaySessionRow[], deviceId: string): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const session of selectSessions(sessions, deviceId)) {
    const key = getLocalDateKey(session.started_at);
    if (!key) continue;
    totals[key] = (totals[key] ?? 0) + Math.floor(Math.max(0, session.duration_seconds) / 60);
  }
  return totals;
}

export function buildTopGames(sessions: PlaySessionRow[], deviceId: string, days = 30): GameActivity[] {
  const cutoff = Date.now() - days * DAY;
  const map = new Map<string, GameActivity>();
  for (const session of selectSessions(sessions, deviceId)) {
    const started = new Date(session.started_at).getTime();
    if (!Number.isFinite(started) || started < cutoff) continue;
    const game = map.get(session.game_id) ?? {
      game_id: session.game_id,
      game_name: session.game_name,
      minutes: 0,
      sessions: 0,
      hero_url: session.hero_url,
      logo_url: session.logo_url,
      cover_url: session.cover_url,
      icon_url: session.icon_url,
      source: 'steam',
    };
    game.minutes += Math.floor(Math.max(0, session.duration_seconds) / 60);
    game.sessions += 1;
    if (!game.game_name && session.game_name) game.game_name = session.game_name;
    if (!game.hero_url && session.hero_url) game.hero_url = session.hero_url;
    if (!game.cover_url && session.cover_url) game.cover_url = session.cover_url;
    if (!game.icon_url && session.icon_url) game.icon_url = session.icon_url;
    if (!game.logo_url && session.logo_url) game.logo_url = session.logo_url;
    map.set(session.game_id, game);
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 8);
}

export function getDeviceName(devices: DeviceRow[], deviceId: string): string {
  return devices.find((device) => device.device_id === deviceId)?.device_name ?? 'Ordinateur';
}


export interface WeeklyActivityStats {
  score: number;
  regularity: number;
  volume: number;
  delta: number;
  minutes: number;
  activeDays: number;
  topGameName: string;
  topGameMinutes: number;
  topGamePct: number;
}

export interface MonthlyGameStats {
  gameId: string;
  name: string;
  minutes: number;
  coverUrl: string;
  iconUrl: string;
  heroUrl: string;
}

export interface MonthlyRecapStats {
  monthKey: string;
  previousMonthKey: string;
  minutes: number;
  previousMinutes: number;
  deltaPct: number | null;
  activeDays: number;
  bestStreak: number;
  topGame: MonthlyGameStats | null;
  podium: MonthlyGameStats[];
  longestSession: PlaySessionRow | null;
  peakDay: number | null;
  peakSlot: number | null;
  peakMinutes: number;
}

function localMonthKey(value: Date | number): string {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthKey(key: string, offset: number): string {
  const [year, month] = key.split('-').map(Number);
  return localMonthKey(new Date(year, month - 1 + offset, 1));
}

function consecutiveStreak(dateKeys: string[]): number {
  const sorted = [...new Set(dateKeys)].sort();
  let best = 0;
  let current = 0;
  let previous = 0;
  for (const key of sorted) {
    const [year, month, day] = key.split('-').map(Number);
    const stamp = Date.UTC(year, month - 1, day);
    current = previous && stamp - previous === DAY ? current + 1 : 1;
    best = Math.max(best, current);
    previous = stamp;
  }
  return best;
}

/** Desktop-equivalent weekly index: 50 points consistency + 50 points up to 14h. */
export function buildWeeklyActivityStats(
  sessions: PlaySessionRow[],
  deviceId: string,
  now = new Date(),
): WeeklyActivityStats {
  const selected = selectSessions(sessions, deviceId);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMinutes = new Map<string, number>();
  const gameMinutes = new Map<string, { name: string; minutes: number }>();

  for (const session of selected) {
    const started = new Date(session.started_at).getTime();
    if (!Number.isFinite(started)) continue;
    const key = getLocalDateKey(started.getTime());
    const mins = Math.floor(Math.max(0, session.duration_seconds) / 60);
    if (started >= todayStart - 6 * DAY && started < todayStart + DAY) {
      dayMinutes.set(key, (dayMinutes.get(key) ?? 0) + mins);
    }
    if (started >= todayStart - 6 * DAY && started < todayStart + DAY) {
      const current = gameMinutes.get(session.game_id) ?? { name: session.game_name, minutes: 0 };
      current.minutes += mins;
      if (!current.name && session.game_name) current.name = session.game_name;
      gameMinutes.set(session.game_id, current);
    }
  }

  const weekKeys = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(todayStart - (6 - index) * DAY);
    return getLocalDateKey(date.getTime());
  });
  const activeDays = weekKeys.filter((key) => (dayMinutes.get(key) ?? 0) > 0).length;
  const minutes = weekKeys.reduce((sum, key) => sum + (dayMinutes.get(key) ?? 0), 0);
  const previousStart = todayStart - 13 * DAY;
  const previousEnd = todayStart - 7 * DAY;
  const previousMap = new Map<string, number>();
  for (const session of selected) {
    const started = new Date(session.started_at).getTime();
    if (!Number.isFinite(started) || started < previousStart || started >= previousEnd + DAY) continue;
    const key = getLocalDateKey(started.getTime());
    previousMap.set(key, (previousMap.get(key) ?? 0) + Math.floor(Math.max(0, session.duration_seconds) / 60));
  }
  const previousKeys = Array.from({ length: 7 }, (_, index) =>
    getLocalDateKey(previousStart + index * DAY),
  );
  const previousActiveDays = previousKeys.filter((key) => (previousMap.get(key) ?? 0) > 0).length;
  const previousMinutes = previousKeys.reduce((sum, key) => sum + (previousMap.get(key) ?? 0), 0);
  const regularity = Math.min(50, Math.round((activeDays / 7) * 50));
  const volume = Math.min(50, Math.round(Math.min(1, minutes / 840) * 50));
  const score = Math.min(100, regularity + volume);
  const previousScore = Math.min(
    100,
    Math.round((previousActiveDays / 7) * 50 + Math.min(1, previousMinutes / 840) * 50),
  );
  const leader = [...gameMinutes.values()].sort((a, b) => b.minutes - a.minutes)[0];
  return {
    score, regularity, volume, delta: score - previousScore, minutes, activeDays,
    topGameName: leader?.name ?? '',
    topGameMinutes: leader?.minutes ?? 0,
    topGamePct: minutes > 0 && leader ? Math.round((leader.minutes / minutes) * 100) : 0,
  };
}

/** Monthly recap follows the desktop's calendar-month session aggregation. */
export function buildMonthlyRecap(
  sessions: PlaySessionRow[],
  deviceId: string,
  monthOffset: 0 | -1 = 0,
  now = new Date(),
): MonthlyRecapStats {
  const selected = selectSessions(sessions, deviceId);
  const baseKey = localMonthKey(now);
  const monthKey = shiftMonthKey(baseKey, monthOffset);
  const previousMonthKey = shiftMonthKey(monthKey, -1);
  const perGame = new Map<string, MonthlyGameStats>();
  const activeDates = new Set<string>();
  const hourly = Array.from({ length: 4 }, () => Array<number>(7).fill(0));
  let minutes = 0;
  let previousMinutes = 0;
  let longestSession: PlaySessionRow | null = null;

  for (const session of selected) {
    const started = new Date(session.started_at);
    if (!Number.isFinite(started.getTime())) continue;
    const key = getLocalDateKey(started.getTime());
    const month = localMonthKey(started.getTime());
    const duration = Math.max(0, session.duration_seconds);
    const mins = Math.floor(duration / 60);
    if (month === previousMonthKey) previousMinutes += mins;
    if (month !== monthKey) continue;

    minutes += mins;
    if (mins > 0) activeDates.add(key);
    const hour = started.getHours();
    const slot = hour < 8 ? 0 : hour < 12 ? 1 : hour < 18 ? 2 : 3;
    const weekday = (started.getDay() + 6) % 7;
    hourly[slot][weekday] += mins;

    const game = perGame.get(session.game_id) ?? {
      gameId: session.game_id,
      name: session.game_name || `Jeu ${session.game_id}`,
      minutes: 0,
      coverUrl: session.cover_url || '',
      iconUrl: session.icon_url || '',
      heroUrl: session.hero_url || '',
    };
    game.minutes += mins;
    if (!game.coverUrl && session.cover_url) game.coverUrl = session.cover_url;
    if (!game.iconUrl && session.icon_url) game.iconUrl = session.icon_url;
    if (!game.heroUrl && session.hero_url) game.heroUrl = session.hero_url;
    if ((!game.name || /^\\d+$/.test(game.name)) && session.game_name && !/^\\d+$/.test(session.game_name)) game.name = session.game_name;
    perGame.set(session.game_id, game);

    if (!longestSession || duration > longestSession.duration_seconds) longestSession = session;
  }

  const podium = [...perGame.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 3);
  let peakSlot = 0;
  let peakDay = 0;
  let peakMinutes = 0;
  for (let slot = 0; slot < hourly.length; slot += 1) {
    for (let day = 0; day < 7; day += 1) {
      if (hourly[slot][day] > peakMinutes) {
        peakMinutes = hourly[slot][day];
        peakSlot = slot;
        peakDay = day;
      }
    }
  }

  return {
    monthKey, previousMonthKey, minutes, previousMinutes,
    deltaPct: previousMinutes > 0 ? ((minutes - previousMinutes) / previousMinutes) * 100 : null,
    activeDays: activeDates.size,
    bestStreak: consecutiveStreak([...activeDates]),
    topGame: podium[0] ?? null,
    podium,
    longestSession,
    peakDay: peakMinutes > 0 ? peakDay : null,
    peakSlot: peakMinutes > 0 ? peakSlot : null,
    peakMinutes,
  };
}
