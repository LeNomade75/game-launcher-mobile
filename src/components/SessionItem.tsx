import { Clock3, Monitor } from 'lucide-react';
import type { DeviceRow, PlaySessionRow } from '../lib/types';
import { formatDateTime, formatMinutes, getDeviceName } from '../lib/format';
import { GameArtwork } from './GameArtwork';

interface Props {
  session: PlaySessionRow;
  devices: DeviceRow[];
}

export function SessionItem({ session, devices }: Props) {
  const minutes = Math.floor(Math.max(0, session.duration_seconds) / 60);
  return (
    <article className="session-item">
      <GameArtwork name={session.game_name} gameId={session.game_id} cover={session.cover_url} icon={session.icon_url} hero={session.hero_url} logo={session.logo_url} />
      <div className="session-info">
        <strong className="session-game">{session.game_name || 'Jeu inconnu'}</strong>
        <div className="session-meta"><span>{formatDateTime(session.started_at)}</span><span className="meta-dot">·</span><span><Monitor size={11} /> {getDeviceName(devices, session.device_id)}</span></div>
      </div>
      <div className="session-duration"><Clock3 size={12} />{formatMinutes(minutes)}</div>
    </article>
  );
}
