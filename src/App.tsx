import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Activity, CalendarDays, Check, ChevronDown, Clock3, Gamepad2,
  Laptop, LogOut, Monitor, RefreshCw, ShieldCheck, UserRound, Wifi, WifiOff,
} from 'lucide-react';
import { ActivityHeatmap } from './components/ActivityHeatmap';
import { GameArtwork } from './components/GameArtwork';
import { PerGamePlaytimeChart } from './components/PerGamePlaytimeChart';
import { MetricCard } from './components/MetricCard';
import { SessionItem } from './components/SessionItem';
import { buildDailyTotals, buildMonthlyRecap, buildTopGames, buildWeeklyActivityStats, formatDate, formatMinutes, formatRelativeTime, getDeviceName, selectSessions } from './lib/format';
import { loadActivityData, signIn, signOut } from './lib/data';
import { clearSupabaseConfig, getSupabaseConfig, READ_ONLY_TABLES, setSupabaseConfig, supabase, supabaseConfigured, type SupabaseConfig } from './lib/supabase';
import type { ActivityData, ActivityTab, DeviceGameStatRow, GameActivity, PlaySessionRow } from './lib/types';
import './styles.css';

type Palette = 'mono' | 'ocean' | 'sage' | 'amber';

const PALETTE_OPTIONS: { id: Palette; label: string; swatches: string[] }[] = [
  { id: 'mono', label: 'Mono', swatches: ['#17171b', '#fff', '#a1a1aa'] },
  { id: 'ocean', label: 'Ocean', swatches: ['#1d4e73', '#56a3d9', '#9cd3f8'] },
  { id: 'sage', label: 'Sage', swatches: ['#1f4b38', '#56a07b', '#96dbb6'] },
  { id: 'amber', label: 'Amber', swatches: ['#664410', '#d69429', '#f6c96c'] },
];

const NAV_ITEMS: { id: ActivityTab; label: string; icon: typeof Activity }[] = [
  { id: 'activity', label: 'Activité', icon: Activity },
  { id: 'games', label: 'Jeux', icon: Gamepad2 },
  { id: 'devices', label: 'PC', icon: Monitor },
  { id: 'account', label: 'Compte', icon: UserRound },
];

function sumSince(sessions: PlaySessionRow[], days: number, deviceId: string): number {
  const cutoff = Date.now() - days * 86_400_000;
  return selectSessions(sessions, deviceId).reduce((sum, session) => {
    const started = new Date(session.started_at).getTime();
    return started >= cutoff ? sum + Math.floor(Math.max(0, session.duration_seconds) / 60) : sum;
  }, 0);
}

function LoginScreen({ onChangeSupabase }: { onChangeSupabase: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Connexion impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-screen">
      <div className="login-glow" />
      <div className="login-brand"><div className="brand-mark"><Gamepad2 size={24} /></div><div><strong>GAME LAUNCHER</strong><span>ACTIVITY COMPANION</span></div></div>
      <section className="login-card glass-panel">
        <div className="eyebrow">VOTRE ACTIVITÉ, PARTOUT</div>
        <h1>Retrouvez votre<br /><span>historique de jeu.</span></h1>
        <p className="login-subtitle">Connectez-vous avec le compte Game Launcher utilisé sur vos ordinateurs.</p>
        <form onSubmit={submit} className="login-form">
          <label htmlFor="email">Adresse e-mail</label>
          <input id="email" type="email" autoComplete="email" placeholder="vous@exemple.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="password">Mot de passe</label>
          <input id="password" type="password" autoComplete="current-password" placeholder="••••••••••••" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <div className="form-error">{error}</div>}
          <button className="primary-button login-submit" type="submit" disabled={busy || !email || !password}>{busy ? <RefreshCw size={16} className="spin" /> : <span>Se connecter</span>}<span className="button-arrow">↗</span></button>
        </form>
        <div className="login-foot"><ShieldCheck size={14} /> Connexion sécurisée via Supabase Auth</div>
        <button className="login-project-link" type="button" onClick={onChangeSupabase}>Modifier la configuration Supabase</button>
      </section>
      <p className="login-readonly"><span className="status-dot" /> Accès en lecture seule aux données Activity</p>
    </main>
  );
}

function Header({
  email, activeTab, loading, devices, selectedDeviceId, onSelectDevice, onRefresh, onSignOut,
}: {
  email: string;
  activeTab: ActivityTab;
  loading: boolean;
  devices: ActivityData['devices'];
  selectedDeviceId: string;
  onSelectDevice: (value: string) => void;
  onRefresh: () => void;
  onSignOut: () => void;
}) {
  const showDevicePicker = activeTab === 'activity' || activeTab === 'games';
  return (
    <header className="topbar">
      <div className="topbar-brand">
        <div className="brand-mark brand-mark-small"><Gamepad2 size={17} /></div>
        <div className="brand-text"><strong>GAME LAUNCHER</strong><span>ACTIVITY</span></div>
      </div>
      <div className="topbar-actions">
        <div className="readonly-pill"><ShieldCheck size={12} /><span>LECTURE SEULE</span></div>
        {showDevicePicker && devices.length > 0 && (
          <label className="device-picker"><Monitor size={13} /><select aria-label="Filtrer par ordinateur" value={selectedDeviceId} onChange={(event) => onSelectDevice(event.target.value)}><option value="all">Tous les PC</option>{devices.map((device) => <option key={device.device_id} value={device.device_id}>{device.device_name}</option>)}</select><ChevronDown size={12} /></label>
        )}
        <button className="icon-button" type="button" title="Actualiser" aria-label="Actualiser les données" onClick={onRefresh} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} /></button>
        <button className="avatar-button" type="button" title={`Déconnecter ${email}`} aria-label="Se déconnecter" onClick={onSignOut}><LogOut size={15} /></button>
      </div>
    </header>
  );
}

function PageTitle({ eyebrow, title, note }: { eyebrow: string; title: string; note: string }) {
  return <div className="page-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{note}</p></div></div>;
}

function WeekBars({ sessions, deviceId }: { sessions: PlaySessionRow[]; deviceId: string }) {
  const days = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const map = new Map<string, number>();
    for (const session of selectSessions(sessions, deviceId)) {
      const date = new Date(session.started_at);
      if (date < start) continue;
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      map.set(key, (map.get(key) ?? 0) + Math.floor(Math.max(0, session.duration_seconds) / 60));
    }
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      return { label: new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(date).replace('.', ''), minutes: map.get(key) ?? 0, today: index === 6 };
    });
  }, [sessions, deviceId]);
  const max = Math.max(60, ...days.map((day) => day.minutes));
  return (
    <section className="glass-panel week-panel">
      <div className="section-heading"><div><div className="eyebrow">RYTHME HEBDOMADAIRE</div><h2>Les 7 derniers jours</h2></div><div className="tiny-stat"><span>MOYENNE / JOUR</span><strong>{formatMinutes(Math.round(days.reduce((sum, day) => sum + day.minutes, 0) / 7))}</strong></div></div>
      <div className="week-bars">{days.map((day, index) => <div className="week-bar-col" key={`${day.label}-${index}`}><div className="week-bar-track"><div className={`week-bar-fill ${day.today ? 'is-today' : ''}`} style={{ height: `${Math.max(day.minutes ? 7 : 3, (day.minutes / max) * 100)}%` }} title={formatMinutes(day.minutes)} /></div><span className={day.today ? 'day-today' : ''}>{day.label}</span></div>)}</div>
    </section>
  );
}

const WEEKDAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const SLOT_NAMES = ['Nuit (0h–8h)', 'Matin (8h–12h)', 'Après-midi (12h–18h)', 'Soirée (18h–0h)'];

function WeeklyActivityPanel({ sessions, deviceId }: { sessions: PlaySessionRow[]; deviceId: string }) {
  const stats = useMemo(() => buildWeeklyActivityStats(sessions, deviceId), [sessions, deviceId]);
  const label = stats.score >= 75 ? 'Rythme intense' : stats.score >= 45 ? 'Bonne régularité' : stats.score > 0 ? 'Semaine modérée' : 'En attente de sessions';
  const ratio = stats.score / 100;
  const angle = Math.PI * (1 - ratio);
  const x = 140 + 86 * Math.cos(angle);
  const y = 138 - 86 * Math.sin(angle);
  return <section className="glass-panel weekly-index-panel">
    <div className="eyebrow">INDICE D'ACTIVITÉ HEBDOMADAIRE</div>
    <div className="weekly-index-layout">
      <div className="weekly-gauge-wrap">
        <svg viewBox="0 0 280 160" role="img" aria-label={`Indice d'activité : ${stats.score} sur 100`}>
          {Array.from({ length: 31 }, (_, i) => {
            const t = Math.PI * (1 - i / 30), major = i % 5 === 0;
            const r1 = major ? 104 : 108, r2 = major ? 117 : 114;
            return <line key={i} x1={140 + r1 * Math.cos(t)} y1={138 - r1 * Math.sin(t)} x2={140 + r2 * Math.cos(t)} y2={138 - r2 * Math.sin(t)} className={i / 30 <= ratio ? 'gauge-tick active' : 'gauge-tick'} />;
          })}
          <path d="M54 138 A86 86 0 0 1 226 138" className="gauge-track" />
          <path d="M54 138 A86 86 0 0 1 226 138" className="gauge-progress" pathLength="100" strokeDasharray={`${Math.max(.03, ratio) * 100} 100`} />
          <circle cx={x} cy={y} r="8" className="gauge-knob" />
          <text x="140" y="126" textAnchor="middle" className="gauge-number">{stats.score}</text>
          <text x="140" y="148" textAnchor="middle" className="gauge-caption">sur 100 points</text>
        </svg>
      </div>
      <div className="weekly-index-copy">
        <h2>{label}</h2>
        <p>{stats.topGameName ? `${stats.topGameName} représente ${stats.topGamePct}% de votre temps sur 7 jours (${formatMinutes(stats.minutes)} sur ${stats.activeDays} j. actifs).` : 'Jouez à un jeu pour commencer à construire votre indice.'}</p>
        <div className="score-chips"><span>Régularité · {stats.regularity}/50</span><span>Volume · {stats.volume}/50</span>{stats.delta !== 0 && <span className={stats.delta > 0 ? 'score-up' : 'score-down'}>{stats.delta > 0 ? '↑' : '↓'} {Math.abs(stats.delta)} pts</span>}</div>
        <small>50 pts selon les jours actifs · 50 pts selon le volume, plafonné à 14 h par semaine.</small>
      </div>
    </div>
  </section>;
}

function MonthlyRecapPanel({ sessions, deviceId }: { sessions: PlaySessionRow[]; deviceId: string }) {
  const [offset, setOffset] = useState<0 | -1>(0);
  const recap = useMemo(() => buildMonthlyRecap(sessions, deviceId, offset), [sessions, deviceId, offset]);
  const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(`${recap.monthKey}-01T12:00:00`));
  const prettyMonth = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
  const top = recap.topGame;
  return <section className="glass-panel monthly-recap-panel">
    <header className="monthly-recap-header">
      <div><div className="eyebrow">✧ RÉCAP MENSUEL · {prettyMonth.toLocaleUpperCase('fr-FR')}</div><p>Vos temps forts et records personnels du mois</p></div>
      <div className="period-toggle"><button type="button" className={offset === 0 ? 'selected' : ''} onClick={() => setOffset(0)}>Ce mois</button><button type="button" className={offset === -1 ? 'selected' : ''} onClick={() => setOffset(-1)}>Mois dernier</button></div>
    </header>
    {recap.minutes === 0 ? <EmptyState icon={CalendarDays} text={`Aucune session enregistrée pour ${prettyMonth}.`} /> : <>
      <div className="monthly-recap-grid">
        <div className="monthly-spotlight">
          <div className="monthly-total-label">Temps de jeu du mois</div>
          <div className="monthly-total">{formatMinutes(recap.minutes)}</div>
          {top && <div className="monthly-top-game">
            <GameArtwork name={top.name} gameId={top.gameId} cover={top.coverUrl} icon={top.iconUrl} hero={top.heroUrl} />
            <div className="monthly-top-copy"><span className="monthly-winner">🏆 JEU #1 DU MOIS</span><strong>{top.name}</strong><span>{formatMinutes(top.minutes)} · {Math.round(top.minutes / recap.minutes * 100)}% du mois</span></div>
          </div>}
          {top && <div className="monthly-share-track"><i style={{ width: `${Math.min(100, top.minutes / recap.minutes * 100)}%` }} /></div>}
          <div className="monthly-mini-stats">
            <div><span>Jours actifs</span><strong>{recap.activeDays} j</strong></div>
            <div><span>Série max</span><strong>🔥 {recap.bestStreak} j</strong></div>
            <div><span>Créneau favori</span><strong>{recap.peakDay === null || recap.peakSlot === null ? 'Données insuffisantes' : `${WEEKDAY_NAMES[recap.peakDay]} · ${SLOT_NAMES[recap.peakSlot]}`}</strong></div>
          </div>
          <div className="monthly-delta">{recap.deltaPct === null ? 'Pas de mois précédent comparable' : `${recap.deltaPct >= 0 ? '↑' : '↓'} ${Math.abs(Math.round(recap.deltaPct))}% par rapport au mois précédent`}</div>
        </div>
        <div className="monthly-podium">
          <div className="eyebrow">PODIUM DU MOIS</div>
          {recap.podium.map((game, index) => <div className="podium-row" key={game.gameId}>
            <span className="podium-rank">#{index + 1}</span><GameArtwork name={game.name} gameId={game.gameId} cover={game.coverUrl} icon={game.iconUrl} hero={game.heroUrl} />
            <div className="podium-info"><div><strong>{game.name}</strong><span>{formatMinutes(game.minutes)}</span></div><div className="podium-track"><i style={{ width: `${Math.max(3, game.minutes / (recap.podium[0]?.minutes || 1) * 100)}%` }} /></div></div>
          </div>)}
          <div className="longest-session"><span><Clock3 size={15}/> Plus longue session</span><strong>{recap.longestSession ? `${formatMinutes(Math.floor(recap.longestSession.duration_seconds / 60))} · ${recap.longestSession.game_name}` : 'Aucune session'}</strong></div>
        </div>
      </div>
    </>}
  </section>;
}

function ActivityPage({ data, deviceId, palette }: { data: ActivityData; deviceId: string; palette: Palette }) {
  const sessions = useMemo(() => selectSessions(data.sessions, deviceId), [data.sessions, deviceId]);
  const dailyTotals = useMemo(() => buildDailyTotals(data.sessions, deviceId), [data.sessions, deviceId]);
  const sevenDays = sumSince(data.sessions, 7, deviceId);
  const thirtyDays = sumSince(data.sessions, 30, deviceId);
  const totalMinutes = sessions.reduce((sum, session) => sum + Math.floor(Math.max(0, session.duration_seconds) / 60), 0);
  const average = sessions.length ? Math.round(totalMinutes / sessions.length) : 0;
  const recent = sessions.slice().sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()).slice(0, 7);
  const topGames = buildTopGames(data.sessions, deviceId, 30).slice(0, 4).map((game) => {
    const stat = data.gameStats.find((item) => item.game_id === game.game_id);
    return { ...game, source: stat?.source ?? '' };
  });
  const recentDeviceNote = deviceId === 'all' ? `${data.devices.length} ordinateurs synchronisés` : getDeviceName(data.devices, deviceId);

  return (
    <div className="page-content">
      <PageTitle eyebrow="VUE D’ENSEMBLE" title="Votre activité" note={`Toutes vos sessions Game Launcher · ${recentDeviceNote}`} />
      <div className="metrics-grid">
        <MetricCard label="7 DERNIERS JOURS" value={formatMinutes(sevenDays)} detail="Temps de jeu récent" icon={CalendarDays} index={0} />
        <MetricCard label="30 DERNIERS JOURS" value={formatMinutes(thirtyDays)} detail="Sur le dernier mois" icon={Activity} index={1} />
        <MetricCard label="SESSIONS" value={sessions.length.toLocaleString('fr-FR')} detail="Sessions enregistrées" icon={Gamepad2} index={2} />
        <MetricCard label="DURÉE MOYENNE" value={formatMinutes(average)} detail="Par session" icon={Clock3} index={3} />
      </div>

      <ActivityHeatmap dailyMinutes={dailyTotals} palette={palette} />
      <PerGamePlaytimeChart sessions={data.sessions} gameStats={data.gameStats} deviceId={deviceId} palette={palette} />\n      <WeeklyActivityPanel sessions={data.sessions} deviceId={deviceId} />\n      <MonthlyRecapPanel sessions={data.sessions} deviceId={deviceId} />

      <div className="content-two-col">
        <WeekBars sessions={data.sessions} deviceId={deviceId} />
        <section className="glass-panel top-games-panel">
          <div className="section-heading"><div><div className="eyebrow">VOS HABITUDES</div><h2>Jeux les plus joués</h2></div><span className="period-chip">30 J</span></div>
          {topGames.length ? <div className="top-games-list">{topGames.map((game, index) => <TopGameRow key={game.game_id} game={game} index={index} maxMinutes={topGames[0]?.minutes ?? game.minutes} />)}</div> : <EmptyState icon={Gamepad2} text="Aucune session de jeu sur les 30 derniers jours." />}
        </section>
      </div>

      <section className="glass-panel recent-panel">
        <div className="section-heading"><div><div className="eyebrow">DERNIÈRES SESSIONS</div><h2>Votre historique récent</h2></div><span className="muted small">{sessions.length.toLocaleString('fr-FR')} au total</span></div>
        {recent.length ? <div className="session-list">{recent.map((session) => <SessionItem key={`${session.device_id}-${session.session_id}`} session={session} devices={data.devices} />)}</div> : <EmptyState icon={Clock3} text="Vos sessions apparaîtront ici une fois synchronisées depuis un PC." />}
      </section>
      <p className="footnote"><ShieldCheck size={13} /> Les statistiques datées proviennent uniquement des sessions Game Launcher. Les compteurs Steam / Playnite sont consultables par PC dans l’onglet Jeux.</p>
    </div>
  );
}

function TopGameRow({ game, index, maxMinutes }: { game: GameActivity; index: number; maxMinutes: number }) {
  const max = Math.max(1, maxMinutes);
  return <div className="top-game-row"><span className="rank">{`${index + 1}`.padStart(2, '0')}</span><GameArtwork name={game.game_name} gameId={game.game_id} source={game.source} cover={game.cover_url} icon={game.icon_url} hero={game.hero_url} logo={game.logo_url} /><div className="top-game-info"><strong>{game.game_name}</strong><div className="game-progress"><i style={{ width: `${Math.max(14, (game.minutes / Math.max(max, 1)) * 100)}%` }} /></div></div><span className="top-game-time">{formatMinutes(game.minutes)}</span></div>;
}

function EmptyState({ icon: Icon, text }: { icon: typeof Activity; text: string }) {
  return <div className="empty-state"><Icon size={20} /><span>{text}</span></div>;
}

function StatCard({ stat, deviceName }: { stat: DeviceGameStatRow; deviceName: string }) {
  return <article className="game-stat-card"><GameArtwork name={stat.game_name} gameId={stat.game_id} source={stat.source} cover={stat.cover_url} icon={stat.icon_url} hero={stat.hero_url} logo={stat.logo_url} shape="portrait" /><div className="game-stat-main"><div className="game-stat-title"><strong>{stat.game_name || 'Jeu inconnu'}</strong><span>{stat.source || 'Jeu'}</span></div><div className="game-stat-numbers"><strong>{formatMinutes(stat.playtime_minutes)}</strong><span>{formatMinutes(stat.playtime_2weeks_minutes)} ces 14 derniers jours</span></div><div className="game-stat-footer"><span><Monitor size={11} /> {deviceName}</span><span>Vu {formatRelativeTime(stat.captured_at * 1000)}</span></div></div></article>;
}

function GamesPage({ data, deviceId }: { data: ActivityData; deviceId: string }) {
  const groups = useMemo(() => {
    const filtered = deviceId === 'all' ? data.gameStats : data.gameStats.filter((stat) => stat.device_id === deviceId);
    const byDevice = new Map<string, DeviceGameStatRow[]>();
    for (const stat of filtered) {
      const rows = byDevice.get(stat.device_id) ?? [];
      rows.push(stat);
      byDevice.set(stat.device_id, rows);
    }
    return [...byDevice.entries()].map(([id, stats]) => ({ id, name: getDeviceName(data.devices, id), stats: stats.sort((a, b) => b.playtime_minutes - a.playtime_minutes) }));
  }, [data.gameStats, data.devices, deviceId]);
  const count = groups.reduce((sum, group) => sum + group.stats.length, 0);

  return <div className="page-content">
    <PageTitle eyebrow="BIBLIOTHÈQUE & COMPTEURS" title="Vos jeux" note={deviceId === 'all' ? 'Snapshots Steam / Playnite classés par ordinateur' : `Compteurs enregistrés sur ${getDeviceName(data.devices, deviceId)}`} />
    <div className="info-banner"><ShieldCheck size={17} /><span>Les temps de jeu affichés ici sont les compteurs relevés sur chaque PC. Ils ne sont pas additionnés entre machines pour éviter les doublons.</span></div>
    <div className="games-toolbar"><div><strong>{count.toLocaleString('fr-FR')}</strong><span> jeux suivis</span></div><span className="muted small">Données de bibliothèque</span></div>
    {!groups.length ? <section className="glass-panel"><EmptyState icon={Gamepad2} text="Aucun compteur disponible. Lance une synchronisation depuis Game Launcher sur un ordinateur." /></section> : groups.map((group) => <section className="glass-panel game-group" key={group.id}><div className="section-heading"><div><div className="eyebrow">ORDINATEUR</div><h2><Monitor size={17} /> {group.name}</h2></div><span className="period-chip">{group.stats.length} JEUX</span></div><div className="game-stats-grid">{group.stats.slice(0, 60).map((stat) => <StatCard key={`${stat.device_id}-${stat.game_id}`} stat={stat} deviceName={group.name} />)}</div>{group.stats.length > 60 && <p className="muted small">Affichage des 60 premiers jeux pour préserver les performances mobiles.</p>}</section>)}
  </div>;
}

function DevicesPage({ data }: { data: ActivityData }) {
  const sessions = useMemo(() => selectSessions(data.sessions, 'all'), [data.sessions]);
  return <div className="page-content">
    <PageTitle eyebrow="SYNCHRONISATION MULTI-PC" title="Vos ordinateurs" note="Consultez les machines qui partagent vos données Game Launcher." />
    <div className="device-summary"><div><span>ORDINATEURS CONNECTÉS</span><strong>{data.devices.length}</strong></div><div><span>SESSIONS DATÉES</span><strong>{sessions.length.toLocaleString('fr-FR')}</strong></div></div>
    {!data.devices.length ? <section className="glass-panel"><EmptyState icon={Laptop} text="Aucun ordinateur synchronisé pour le moment." /></section> : <div className="device-grid">{data.devices.map((device) => {
      const deviceSessions = sessions.filter((session) => session.device_id === device.device_id);
      const stats = data.gameStats.filter((stat) => stat.device_id === device.device_id);
      const lastSession = deviceSessions[0];
      const lastGame = lastSession ? data.gameStats.find((item) => item.device_id === device.device_id && item.game_id === lastSession.game_id) : undefined;
      const lastSeen = device.last_seen_at ? formatRelativeTime(device.last_seen_at) : 'Inconnu';
      return <article className="glass-panel device-card" key={device.device_id}><div className="device-card-top"><div className="device-icon"><Monitor size={21} /></div><span className="device-state"><i /> Synchronisé</span></div><h2>{device.device_name}</h2><p className="device-id">{device.device_id}</p><div className="device-stats"><div><strong>{deviceSessions.length}</strong><span>sessions</span></div><div><strong>{stats.length}</strong><span>jeux suivis</span></div></div><div className="device-last"><span>Dernière synchro</span><strong>{lastSeen}</strong></div>{lastSession && lastGame && <div className="device-last-game"><GameArtwork name={lastGame.game_name} gameId={lastGame.game_id} source={lastGame.source} cover={lastGame.cover_url} icon={lastGame.icon_url} hero={lastGame.hero_url} logo={lastGame.logo_url} /><div><span>DERNIER JEU</span><strong>{lastSession.game_name}</strong><small>{formatDate(lastSession.started_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div></div>}</article>;
    })}</div>}
  </div>;
}

function AccountPage({ email, displayName, loadedAt, palette, onPaletteChange, onSignOut, onChangeSupabase }: { email: string; displayName: string; loadedAt: string; palette: Palette; onPaletteChange: (value: Palette) => void; onSignOut: () => void; onChangeSupabase: () => void }) {
  const projectUrl = getSupabaseConfig()?.url ?? '';
  let projectHost = projectUrl;
  try { projectHost = new URL(projectUrl).host; } catch { /* Keep the configured value visible if it is a custom endpoint. */ }
  return <div className="page-content">
    <PageTitle eyebrow="SESSION & CONFIDENTIALITÉ" title="Compte" note="Connexion à votre espace Game Launcher." />
    <section className="glass-panel account-card"><div className="account-avatar"><UserRound size={25} /></div><div className="account-identity"><strong>{displayName || email.split('@')[0] || 'Joueur'}</strong><span>{email}</span></div><span className="verified-pill"><Check size={12} /> Connecté</span></section>
    <section className="glass-panel account-section palette-section"><div className="section-heading"><div><div className="eyebrow">APPARENCE</div><h2>Palette Activity</h2></div></div><div className="palette-options">{PALETTE_OPTIONS.map((option) => <button key={option.id} type="button" className={`palette-option ${palette === option.id ? 'selected' : ''}`} onClick={() => onPaletteChange(option.id)}><span className="palette-swatches">{option.swatches.map((swatch) => <i key={swatch} style={{ background: swatch }} />)}</span><span>{option.label}</span>{palette === option.id && <Check size={13} />}</button>)}</div></section>
    <section className="glass-panel account-section"><div className="section-heading"><div><div className="eyebrow">SOURCE DES DONNÉES</div><h2>Votre projet Supabase</h2></div><Wifi size={18} /></div><div className="supabase-project-row"><span>URL du projet</span><strong>{projectHost || 'Non renseignée'}</strong></div><p className="muted">L’adresse et la clé publique sont conservées dans un cookie sur cet appareil pendant un an. Elles seront préremplies à votre prochaine visite.</p><button className="secondary-action" type="button" onClick={onChangeSupabase}>Changer de projet Supabase</button></section>
    <section className="glass-panel account-section"><div className="section-heading"><div><div className="eyebrow">CONFIDENTIALITÉ</div><h2>Accès en lecture seule</h2></div><ShieldCheck size={19} /></div><p className="muted">Cette webapp lit vos données d’activité et vos snapshots de bibliothèque. Elle ne modifie aucune donnée Game Launcher sur Supabase.</p><div className="readonly-table-list">{READ_ONLY_TABLES.map((table) => <div key={table}><span className="table-icon"><Activity size={13} /></span><code>{table}</code><span className="select-badge">SELECT</span></div>)}</div></section>
    <section className="glass-panel account-section"><div className="section-heading"><div><div className="eyebrow">ÉTAT DES DONNÉES</div><h2>Dernière actualisation</h2></div><Wifi size={18} /></div><div className="last-refresh"><strong>{formatDate(loadedAt, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong><span>Actualisation manuelle depuis Supabase</span></div></section>
    <button className="logout-button" type="button" onClick={onSignOut}><LogOut size={16} /> Se déconnecter</button>
  </div>;
}

function ConfigScreen({ onSave, onClear, onCancel, initialConfig }: {
  onSave: (config: SupabaseConfig) => void;
  onClear: () => void;
  onCancel?: () => void;
  initialConfig: SupabaseConfig | null;
}) {
  const [url, setUrl] = useState(initialConfig?.url ?? '');
  const [anonKey, setAnonKey] = useState(initialConfig?.anonKey ?? '');
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      onSave({ url: url.trim(), anonKey: anonKey.trim() });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Configuration Supabase invalide.');
      setSaving(false);
    }
  };

  return <main className="login-screen config-login-screen">
    <div className="login-glow" />
    <div className="login-brand"><div className="brand-mark"><Gamepad2 size={24} /></div><div><strong>GAME LAUNCHER</strong><span>ACTIVITY COMPANION</span></div></div>
    <section className="login-card glass-panel config-card">
      <div className="eyebrow">CONNEXION À VOTRE INSTANCE</div>
      <h1>Votre Supabase,<br /><span>vos données.</span></h1>
      <p className="login-subtitle">Renseignez le même projet Supabase que celui utilisé par Game Launcher sur vos ordinateurs.</p>
      <form className="login-form" onSubmit={submit}>
        <label htmlFor="supabase-url">URL du projet Supabase</label>
        <input id="supabase-url" type="url" inputMode="url" autoComplete="url" placeholder="https://xxxxxxxx.supabase.co" value={url} onChange={(event) => setUrl(event.target.value)} required />
        <label htmlFor="supabase-key">Clé anon / publishable</label>
        <div className="secret-input-wrap"><input id="supabase-key" type={showKey ? 'text' : 'password'} autoComplete="off" spellCheck={false} placeholder="sb_publishable_… ou clé anon" value={anonKey} onChange={(event) => setAnonKey(event.target.value)} required /><button className="reveal-key-button" type="button" onClick={() => setShowKey((visible) => !visible)} aria-label={showKey ? 'Masquer la clé' : 'Afficher la clé'}>{showKey ? 'Masquer' : 'Afficher'}</button></div>
        {error && <div className="form-error">{error}</div>}
        <button className="primary-button login-submit" type="submit" disabled={saving || !url.trim() || !anonKey.trim()}><span>Enregistrer et continuer</span><span className="button-arrow">↗</span></button>
      </form>
      <div className="cookie-note"><ShieldCheck size={15} /><span>Ces deux paramètres sont mémorisés dans un cookie sur cet appareil pendant un an. Vous pourrez les modifier depuis l’onglet Compte.</span></div>
      <div className="config-security-note">Utilisez uniquement la clé publique anon/publishable. N’utilisez jamais une clé <code>service_role</code>.</div>
      {initialConfig && <div className="config-footer-actions"><button type="button" onClick={onClear}>Effacer la configuration mémorisée</button>{onCancel && <button type="button" onClick={onCancel}>Annuler</button>}</div>}
    </section>
    <p className="login-readonly"><span className="status-dot" /> Accès en lecture seule aux données Activity</p>
  </main>;
}
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState<ActivityData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ActivityTab>('activity');
  const [selectedDeviceId, setSelectedDeviceId] = useState('all');
  const [palette, setPalette] = useState<Palette>('mono');
  const [showConfig, setShowConfig] = useState(!supabaseConfigured);
  const [configRevision, setConfigRevision] = useState(0);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      setAuthReady(true);
      return;
    }
    setAuthReady(false);
    let alive = true;
    void supabase.auth.getSession().then(({ data: result }) => {
      if (alive) {
        setSession(result.session);
        setAuthReady(true);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [configRevision]);

  const refresh = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const next = await loadActivityData();
      setData(next);
      setSelectedDeviceId((current) => current !== 'all' && !next.devices.some((device) => device.device_id === current) ? 'all' : current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible de charger les données.');
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { if (session) void refresh(); else setData(null); }, [session, refresh]);

  const handleSignOut = async () => {
    try { await signOut(); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Déconnexion impossible.'); }
  };

  const handleSaveSupabase = (config: SupabaseConfig) => {
    setSupabaseConfig(config);
    setSession(null);
    setData(null);
    setError('');
    setAuthReady(false);
    setShowConfig(false);
    setConfigRevision((revision) => revision + 1);
  };

  const handleOpenSupabaseConfig = async () => {
    try { if (supabase) await signOut(); } catch { /* The project can still be changed if its auth service is unavailable. */ }
    setSession(null);
    setData(null);
    setShowConfig(true);
  };

  const handleClearSupabaseConfig = () => {
    try { if (supabase) void signOut(); } catch { /* Clear local config even if sign-out fails. */ }
    clearSupabaseConfig();
    setSession(null);
    setData(null);
    setAuthReady(true);
    setShowConfig(true);
    setConfigRevision((revision) => revision + 1);
  };

  if (showConfig || !supabaseConfigured) return <ConfigScreen initialConfig={getSupabaseConfig()} onSave={handleSaveSupabase} onClear={handleClearSupabaseConfig} onCancel={supabaseConfigured ? () => setShowConfig(false) : undefined} />;
  if (!authReady) return <div className="boot-screen"><div className="boot-mark"><Gamepad2 size={24} /></div><div className="boot-spinner" /><span>Préparation de votre Activity…</span></div>;
  if (!session) return <LoginScreen onChangeSupabase={() => void handleOpenSupabaseConfig()} />;

  return <div className={`app-shell palette-${palette}`}>
    <div className="ambient ambient-one" /><div className="ambient ambient-two" />
    <Header email={session.user.email ?? ''} activeTab={activeTab} loading={loading} devices={data?.devices ?? []} selectedDeviceId={selectedDeviceId} onSelectDevice={setSelectedDeviceId} onRefresh={() => void refresh()} onSignOut={() => void handleSignOut()} />
    <main className="main-scroll">
      {error && <div className="error-banner"><WifiOff size={15} /><span>{error}</span><button type="button" onClick={() => void refresh()}>Réessayer</button></div>}
      {loading && !data ? <LoadingState /> : data ? <>
        {data.truncated && <div className="notice-banner">Historique volumineux : seules les 10 000 premières lignes par table sont chargées. Actualise ou consulte le dépôt pour ajuster la pagination.</div>}
        {activeTab === 'activity' && <ActivityPage data={data} deviceId={selectedDeviceId} palette={palette} />}
        {activeTab === 'games' && <GamesPage data={data} deviceId={selectedDeviceId} />}
        {activeTab === 'devices' && <DevicesPage data={data} />}
        {activeTab === 'account' && <AccountPage email={session.user.email ?? ''} displayName={data.profile?.display_name ?? ''} loadedAt={data.loadedAt} palette={palette} onPaletteChange={setPalette} onSignOut={() => void handleSignOut()} onChangeSupabase={() => void handleOpenSupabaseConfig()} />}
      </> : <LoadingState />}
    </main>
    <nav className="bottom-nav" aria-label="Navigation principale">{NAV_ITEMS.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={`bottom-nav-item ${activeTab === id ? 'active' : ''}`} aria-current={activeTab === id ? 'page' : undefined} onClick={() => setActiveTab(id)}><Icon size={19} strokeWidth={activeTab === id ? 2.2 : 1.65} /><span>{label}</span></button>)}</nav>
    <div className="connection-indicator"><i /> Supabase · connecté</div>
  </div>;
}

function LoadingState() {
  return <div className="loading-state"><div className="skeleton-title" /><div className="skeleton-metrics">{[1, 2, 3, 4].map((item) => <div key={item} className="skeleton-card" />)}</div><div className="skeleton-card skeleton-heat" /><div className="skeleton-card skeleton-heat" /></div>;
}
