import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const CONFIG_COOKIE = 'gl_activity_supabase_config';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(prefix));
  if (!entry) return null;
  try {
    return decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  if (readCookie(name) !== value) throw new Error('Le navigateur refuse les cookies. Autorise les cookies pour ce site puis réessaie.');
}

function removeCookie(name: string): void {
  if (typeof document === 'undefined') return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
}

function readSavedConfig(): SupabaseConfig | null {
  const stored = readCookie(CONFIG_COOKIE);
  if (!stored) return null;
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = parsed as Record<string, unknown>;
    if (typeof candidate.url !== 'string' || typeof candidate.anonKey !== 'string') return null;
    return { url: candidate.url.trim(), anonKey: candidate.anonKey.trim() };
  } catch {
    return null;
  }
}

function readEnvironmentConfig(): SupabaseConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  return url && anonKey ? { url, anonKey } : null;
}

function validateConfig(config: SupabaseConfig): SupabaseConfig {
  const url = config.url.trim().replace(/\/+$/, '');
  const anonKey = config.anonKey.trim();
  if (!url || !anonKey) throw new Error('Renseigne l’URL du projet et sa clé anon/publishable.');

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('L’URL Supabase est invalide. Exemple : https://xxxxx.supabase.co');
  }
  const localHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(localHost && parsed.protocol === 'http:')) {
    throw new Error('Utilise une URL HTTPS pour ton projet Supabase. HTTP est accepté uniquement en local.');
  }
  if (anonKey.length < 20) throw new Error('La clé anon/publishable semble trop courte.');
  return { url, anonKey };
}

let activeConfig: SupabaseConfig | null = readSavedConfig() ?? readEnvironmentConfig();
export let supabaseConfigured = false;
export let supabase: SupabaseClient | null = null;

function createSupabaseClient(config: SupabaseConfig): SupabaseClient {
  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

if (activeConfig) {
  try {
    activeConfig = validateConfig(activeConfig);
    supabase = createSupabaseClient(activeConfig);
    supabaseConfigured = true;
  } catch {
    activeConfig = null;
  }
}

export function getSupabaseConfig(): SupabaseConfig | null {
  return activeConfig ? { ...activeConfig } : null;
}

/** Save the user's public project URL/key in first-party, year-long cookies. */
export function setSupabaseConfig(config: SupabaseConfig): void {
  const validated = validateConfig(config);
  // Supabase anon/publishable keys are intended for public clients. Never store service_role keys here.
  writeCookie(CONFIG_COOKIE, JSON.stringify(validated));
  activeConfig = validated;
  supabase = createSupabaseClient(validated);
  supabaseConfigured = true;
}

export function clearSupabaseConfig(): void {
  removeCookie(CONFIG_COOKIE);
  activeConfig = null;
  supabase = null;
  supabaseConfigured = false;
}

export const READ_ONLY_TABLES = [
  'gl_profiles',
  'gl_devices',
  'gl_play_sessions',
  'gl_device_game_stats',
] as const;
