import { useMemo, useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface Props {
  name: string;
  source?: string | null;
  gameId?: string | null;
  hero?: string | null;
  cover?: string | null;
  logo?: string | null;
  icon?: string | null;
  shape?: 'portrait' | 'square' | 'wide';
}

const STEAM_CDN = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps';

function cleanImageUrl(value?: string | null): string {
  const raw = value?.trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('data:image/')) {
    return raw.startsWith('http://') ? raw.replace(/^http:\/\//i, 'https://') : raw;
  }
  return '';
}

function steamFallbackCandidates(gameId: string): string[] {
  const appId = gameId.match(/^\d+$/)?.[0];
  if (!appId) return [];
  return [
    `${STEAM_CDN}/${appId}/library_600x900.jpg`,
    `${STEAM_CDN}/${appId}/library_600x900.png`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`,
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`,
  ];
}

function curatedCandidates(source: string, gameId: string, name: string): string[] {
  const key = `${gameId} ${name}`.toLowerCase();
  if (source === 'riot' || key.includes('valorant')) {
    return ['https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/fullportrait.png'];
  }
  if (key.includes('league of legends') || key.includes('league_of_legends')) {
    return ['https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Jinx_0.jpg'];
  }
  if (key.includes('minecraft')) {
    return ['https://www.minecraft.net/content/dam/games/minecraft/key-art/Games_Subnav_Minecraft-300x465.jpg'];
  }
  if (source === 'battlenet' || key.includes('overwatch') || key.includes('diablo')) {
    const steamId = key.includes('overwatch') ? '2357570' : key.includes('diablo') ? '2344520' : '';
    return steamId ? [`${STEAM_CDN}/${steamId}/library_600x900.jpg`] : [];
  }
  return [];
}

function hash(value: string): number {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function initials(name: string): string {
  const words = name.normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return words.length === 1 ? words[0].slice(0, 2).toUpperCase() : `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function fallbackSvg(name: string, source: string): string {
  const seed = hash(name || source || 'game');
  const hue = seed % 360;
  const secondHue = (hue + 42) % 360;
  const label = (source || 'GAME').replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 20).toUpperCase();
  const safeInitials = initials(name).replace(/[&<>"]/g, '');
  const safeLabel = label.replace(/[&<>"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 26%)"/><stop offset="1" stop-color="hsl(${secondHue} 50% 12%)"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><path d="M0 220 200 65V300H0Z" fill="rgba(255,255,255,.035)"/><text x="100" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="78" font-weight="700" fill="rgba(255,255,255,.88)">${safeInitials}</text><text x="100" y="278" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" letter-spacing="2" fill="rgba(255,255,255,.5)">${safeLabel}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function GameArtwork({ name: rawName, source: rawSource, gameId: rawGameId, hero, cover, logo, icon, shape = 'square' }: Props) {
  const name = String(rawName ?? 'Jeu inconnu');
  const source = String(rawSource ?? '');
  const gameId = String(rawGameId ?? '');
  const candidates = useMemo(() => {
    const ordered = [
      cover,
      ...steamFallbackCandidates(gameId),
      ...curatedCandidates(source ?? '', gameId, name),
      icon,
      hero,
      logo,
    ].map((value) => cleanImageUrl(value)).filter(Boolean);
    return [...new Set(ordered)];
  }, [cover, gameId, name, source, icon, hero, logo]);
  const [failed, setFailed] = useState<string[]>([]);
  const fallbackName = String(name ?? 'Jeu inconnu');
  const fallbackSource = String(source ?? 'GAME');
  const fallback = useMemo(() => fallbackSvg(fallbackName, fallbackSource), [fallbackName, fallbackSource]);
  const current = candidates.find((candidate): candidate is string => !failed.includes(candidate));
  return (
    <div className={`game-art game-art-${shape}`}>
      {current ? (
        <img
          src={current}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed((items) => items.includes(current) ? items : [...items, current])}
        />
      ) : (
        <>
          <img src={fallback} alt={name} loading="lazy" decoding="async" />
          <Gamepad2 className="game-art-fallback-mark" size={13} strokeWidth={1.6} aria-hidden="true" />
        </>
      )}
    </div>
  );
}
