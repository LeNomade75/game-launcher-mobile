import { useEffect, useMemo, useState } from 'react';
import { GameArtwork } from './GameArtwork';
import type { DeviceGameStatRow, PlaySessionRow } from '../lib/types';
import { getLocalDateKey, selectSessions } from '../lib/format';

type PlayPeriod = 'day' | 'week' | 'month' | 'year' | 'total';
type ChartGame = {
  id: string;
  name: string;
  source: string;
  cover: string;
  icon: string;
  hero: string;
  logo: string;
  daily: Record<string, number>;
  lifetimeMinutes: number;
};
type ChartRow = ChartGame & { activeValue: number };

const PERIODS: { id: PlayPeriod; label: string }[] = [
  { id: 'day', label: 'Jour' },
  { id: 'week', label: 'Semaine' },
  { id: 'month', label: 'Mois' },
  { id: 'year', label: 'Année' },
  { id: 'total', label: 'Total' },
];
const DAY_MS = 86_400_000;

function localDayNumber(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  if (!year || !month || !day) return Number.NaN;
  return Date.UTC(year, month - 1, day);
}

function todayDayNumber(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatPeriodValue(minutes: number, period: PlayPeriod): string {
  const safe = Math.max(0, Math.floor(minutes));
  if (period === 'total') {
    if (safe <= 0) return '0 h';
    if (safe < 60) return `${safe} min`;
    const hours = safe / 60;
    return hours >= 100 ? `${Math.round(hours)} h` : `${hours.toFixed(1)} h`;
  }
  if (safe < 60) return `${safe} min`;
  const hours = Math.floor(safe / 60);
  const mins = Math.round(safe % 60);
  return mins > 0 ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${hours}h`;
}

function periodDescription(period: PlayPeriod): string {
  switch (period) {
    case 'day': return `Aujourd'hui`;
    case 'week': return '7 derniers jours';
    case 'month': return '30 derniers jours';
    case 'year': return 'Année en cours';
    case 'total': return 'Total cumulé';
  }
}

function buildRows(
  sessions: PlaySessionRow[],
  gameStats: DeviceGameStatRow[],
  deviceId: string,
  period: PlayPeriod,
  now: Date,
): ChartRow[] {
  const games = new Map<string, ChartGame>();
  const chosenSessions = selectSessions(sessions, deviceId);

  for (const session of chosenSessions) {
    const current = games.get(session.game_id) ?? {
      id: session.game_id,
      name: session.game_name || `Jeu ${session.game_id}`,
      source: '',
      cover: session.cover_url || '',
      icon: session.icon_url || '',
      hero: session.hero_url || '',
      logo: session.logo_url || '',
      daily: {},
      lifetimeMinutes: 0,
    };
    const dateKey = getLocalDateKey(session.started_at);
    if (dateKey) {
      current.daily[dateKey] = (current.daily[dateKey] ?? 0)
        + Math.floor(Math.max(0, session.duration_seconds) / 60);
    }
    if ((!current.name || /^\d+$/.test(current.name) || current.name === `Jeu ${session.game_id}`)
      && session.game_name && !/^\d+$/.test(session.game_name)) current.name = session.game_name;
    if (!current.cover && session.cover_url) current.cover = session.cover_url;
    if (!current.icon && session.icon_url) current.icon = session.icon_url;
    if (!current.hero && session.hero_url) current.hero = session.hero_url;
    if (!current.logo && session.logo_url) current.logo = session.logo_url;
    games.set(session.game_id, current);
  }

  // Lifetime snapshots are per-PC. In "Tous les PC" mode, keep the strongest
  // snapshot for each game instead of adding duplicate counters from several PCs.
  const relevantStats = gameStats.filter((stat) => deviceId === 'all' || stat.device_id === deviceId);
  const bestStatByGame = new Map<string, DeviceGameStatRow>();
  for (const stat of relevantStats) {
    const previous = bestStatByGame.get(stat.game_id);
    if (!previous || stat.playtime_minutes > previous.playtime_minutes
      || (stat.playtime_minutes === previous.playtime_minutes && stat.captured_at > previous.captured_at)) {
      bestStatByGame.set(stat.game_id, stat);
    }
  }

  for (const stat of bestStatByGame.values()) {
    const current = games.get(stat.game_id) ?? {
      id: stat.game_id,
      name: stat.game_name || `Jeu ${stat.game_id}`,
      source: stat.source || '',
      cover: stat.cover_url || '',
      icon: stat.icon_url || '',
      hero: stat.hero_url || '',
      logo: stat.logo_url || '',
      daily: {},
      lifetimeMinutes: 0,
    };
    if (stat.game_name && (!current.name || /^\d+$/.test(current.name) || current.name === `Jeu ${stat.game_id}`)) {
      current.name = stat.game_name;
    }
    current.source = stat.source || current.source;
    if (!current.cover && stat.cover_url) current.cover = stat.cover_url;
    if (!current.icon && stat.icon_url) current.icon = stat.icon_url;
    if (!current.hero && stat.hero_url) current.hero = stat.hero_url;
    if (!current.logo && stat.logo_url) current.logo = stat.logo_url;
    current.lifetimeMinutes = Math.max(0, stat.playtime_minutes || 0);
    games.set(stat.game_id, current);
  }

  const today = todayDayNumber(now);
  const yearStart = Date.UTC(now.getFullYear(), 0, 1);
  const windowStart = period === 'day' ? today
    : period === 'week' ? today - 6 * DAY_MS
      : period === 'month' ? today - 29 * DAY_MS
        : period === 'year' ? yearStart : Number.NEGATIVE_INFINITY;

  return [...games.values()]
    .map((game): ChartRow => {
      let activeValue = game.lifetimeMinutes;
      if (period !== 'total') {
        activeValue = Object.entries(game.daily).reduce((sum, [date, mins]) => {
          const day = localDayNumber(date);
          return Number.isFinite(day) && day >= windowStart && day <= today ? sum + mins : sum;
        }, 0);
      }
      return { ...game, activeValue };
    })
    .filter((row) => row.activeValue > 0)
    .sort((a, b) => b.activeValue - a.activeValue || a.name.localeCompare(b.name, 'fr'));
}

export function PerGamePlaytimeChart({
  sessions,
  gameStats,
  deviceId,
  palette,
}: {
  sessions: PlaySessionRow[];
  gameStats: DeviceGameStatRow[];
  deviceId: string;
  palette: 'mono' | 'ocean' | 'sage' | 'amber';
}) {
  const [period, setPeriod] = useState<PlayPeriod>('total');
  const [pinnedIdx, setPinnedIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const rows = useMemo(
    () => buildRows(sessions, gameStats, deviceId, period, new Date()),
    [sessions, gameStats, deviceId, period],
  );
  const topRows = rows.slice(0, 8);
  const activeIdx = hoveredIdx !== null && hoveredIdx < topRows.length
    ? hoveredIdx
    : Math.min(pinnedIdx, Math.max(0, topRows.length - 1));
  const activeRow = topRows[activeIdx] ?? null;
  const periodTotal = rows.reduce((sum, row) => sum + row.activeValue, 0);
  const maxValue = Math.max(1, topRows[0]?.activeValue ?? 1);
  const activePct = activeRow && periodTotal > 0
    ? Math.max(1, Math.round(activeRow.activeValue / periodTotal * 100))
    : 0;

  useEffect(() => {
    setPinnedIdx(0);
    setHoveredIdx(null);
  }, [period, deviceId]);

  const colors = {
    mono: ['#ffffff', '#d4d4d8', '#a1a1aa'],
    ocean: ['#56a3d9', '#9cd3f8', '#38bdf8'],
    sage: ['#8fd1ad', '#c9e8d3', '#56a07b'],
    amber: ['#f6c96c', '#fde68a', '#d69429'],
  }[palette];

  return (
    <section className="glass-panel per-game-panel">
      <header className="per-game-header">
        <div className="per-game-heading">
          <h2>Temps de jeu par jeu</h2>
          <p>{periodDescription(period)} · <strong>{formatPeriodValue(periodTotal, period)}</strong></p>
          <small>{period === 'total'
            ? (deviceId === 'all'
              ? 'Total : meilleur compteur cumulatif local relevé parmi vos PC, sans additionner les doublons.'
              : 'Total : compteur cumulatif local relevé sur ce PC.')
            : 'Périodes : sessions enregistrées par Game Launcher uniquement.'}</small>
        </div>
        <div className="per-game-periods" role="group" aria-label="Période de jeu">
          {PERIODS.map((item) => <button
            key={item.id}
            type="button"
            className={period === item.id ? 'selected' : ''}
            aria-pressed={period === item.id}
            onClick={() => setPeriod(item.id)}
          >{item.label}</button>)}
        </div>
      </header>

      {!topRows.length ? (
        <div className="per-game-empty">
          Aucune donnée disponible pour cette période. Les périodes récentes utilisent uniquement les sessions Game Launcher.
        </div>
      ) : <>
        {activeRow && <div className="per-game-selected">
          <div className="per-game-selected-game">
            <GameArtwork name={activeRow.name} gameId={activeRow.id} source={activeRow.source}
              cover={activeRow.cover} icon={activeRow.icon} hero={activeRow.hero} logo={activeRow.logo} />
            <strong>{activeRow.name}</strong>
          </div>
          <div className="per-game-selected-value">
            <strong>{formatPeriodValue(activeRow.activeValue, period)}</strong>
            <span>· {activePct}%</span>
          </div>
        </div>}

        <div className="per-game-chart-scroll" onMouseLeave={() => setHoveredIdx(null)}>
          <div className="per-game-chart-columns" style={{ gridTemplateColumns: `repeat(${topRows.length}, minmax(0, 1fr))` }}>
            {topRows.map((row, index) => {
              const isActive = index === activeIdx;
              const barHeight = Math.max(10, row.activeValue / maxValue * 100);
              return <button key={row.id} type="button" className="per-game-column"
                aria-pressed={index === pinnedIdx}
                title={row.name}
                onMouseEnter={() => setHoveredIdx(index)}
                onFocus={() => setHoveredIdx(index)}
                onBlur={() => setHoveredIdx(null)}
                onClick={() => { setPinnedIdx(index); setHoveredIdx(null); }}>
                <span className={`per-game-column-value ${isActive ? 'active' : ''}`}>{formatPeriodValue(row.activeValue, period)}</span>
                <span className="per-game-bar-well">
                  <span className={`per-game-bar-fill ${isActive ? 'active' : ''}`}
                    style={{ height: `${barHeight}%`, background: isActive
                      ? `linear-gradient(180deg, ${colors[0]}, ${colors[2]})`
                      : undefined }} />
                </span>
                <span className={`per-game-column-art ${isActive ? 'active' : ''}`}>
                  <GameArtwork name={row.name} gameId={row.id} source={row.source}
                    cover={row.cover} icon={row.icon} hero={row.hero} logo={row.logo} />
                </span>
              </button>;
            })}
          </div>
        </div>

        <div className="per-game-list">
          {rows.slice(0, 15).map((row, index) => {
            const highlighted = index < topRows.length && index === activeIdx;
            const canSelect = index < topRows.length;
            return <button key={row.id} type="button"
              className={`per-game-list-row ${highlighted ? 'highlighted' : ''}`}
              onMouseEnter={() => { if (canSelect) setHoveredIdx(index); }}
              onMouseLeave={() => { if (canSelect) setHoveredIdx(null); }}
              onClick={() => { if (canSelect) { setPinnedIdx(index); setHoveredIdx(null); } }}>
              <GameArtwork name={row.name} gameId={row.id} source={row.source}
                cover={row.cover} icon={row.icon} hero={row.hero} logo={row.logo} />
              <span className="per-game-list-main">
                <span className="per-game-list-top"><strong>{row.name}</strong><b>{formatPeriodValue(row.activeValue, period)}</b></span>
                <span className="per-game-list-track"><i style={{ width: `${Math.max(3, row.activeValue / maxValue * 100)}%` }} /></span>
              </span>
            </button>;
          })}
        </div>
      </>}
    </section>
  );
}
