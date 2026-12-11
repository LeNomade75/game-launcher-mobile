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
