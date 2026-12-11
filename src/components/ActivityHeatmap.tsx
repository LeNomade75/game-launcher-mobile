import { useMemo, useState } from 'react';
import { formatDate, formatMinutes } from '../lib/format';

type Palette = 'mono' | 'ocean' | 'sage' | 'amber';

interface Props {
  dailyMinutes: Record<string, number>;
  palette: Palette;
}

const DAY = 86_400_000;

function dateKey(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ActivityHeatmap({ dailyMinutes, palette }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const data = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const first = new Date(today.getTime() - 370 * DAY);
    // Align the first cell to Sunday, matching the desktop heatmap's week columns.
    first.setDate(first.getDate() - first.getDay());
    const count = Math.ceil((today.getTime() - first.getTime()) / DAY) + 1;
    const days = Array.from({ length: count }, (_, index) => {
      const date = new Date(first.getTime() + index * DAY);
      const key = dateKey(date);
      return { key, date, minutes: dailyMinutes[key] ?? 0 };
    });
    const weeks: (typeof days[number] | null)[][] = [];
    for (let index = 0; index < days.length; index += 7) {
      weeks.push(days.slice(index, index + 7));
    }
    return { days, weeks };
  }, [dailyMinutes]);

  const total = data.days.reduce((sum, day) => sum + day.minutes, 0);
  const activeDays = data.days.filter((day) => day.minutes > 0).length;
  const max = Math.max(30, ...data.days.map((day) => day.minutes));
  const currentSelected = data.days.find((day) => day.key === selected);
  const monthLabels = useMemo(() => {
    const labels: { index: number; text: string }[] = [];
    let last = -1;
    data.weeks.forEach((week, index) => {
      const firstDay = week.find(Boolean);
      if (!firstDay) return;
      const month = firstDay.date.getMonth();
      if (month !== last) {
        labels.push({ index, text: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(firstDay.date) });
        last = month;
      }
    });
    return labels;
  }, [data.weeks]);

  const cell = 6;
  const gap = 2;
  const step = cell + gap;
  const left = 25;
  const top = 19;
  const width = left + data.weeks.length * step;
  const height = top + 7 * step;
  const paletteSteps: Record<Palette, string[]> = {
    mono: ['rgba(255,255,255,.065)', 'rgba(255,255,255,.24)', 'rgba(255,255,255,.43)', 'rgba(255,255,255,.68)', 'rgba(255,255,255,.94)'],
    ocean: ['rgba(255,255,255,.065)', '#1d4e73', '#2b73a8', '#56a3d9', '#9cd3f8'],
    sage: ['rgba(255,255,255,.065)', '#1f4b38', '#2f6b4f', '#56a07b', '#96dbb6'],
    amber: ['rgba(255,255,255,.065)', '#664410', '#9c6818', '#d69429', '#f6c96c'],
  };
  const color = (minutes: number) => {
    if (!minutes) return paletteSteps[palette][0];
    const intensity = Math.min(1, minutes / max);
    const level = intensity < 0.25 ? 1 : intensity < 0.5 ? 2 : intensity < 0.75 ? 3 : 4;
    return paletteSteps[palette][level];
  };

  return (
    <section className="glass-panel heatmap-panel">
      <div className="section-heading heatmap-heading">
        <div>
          <div className="eyebrow">SUR 12 MOIS</div>
          <h2>Calendrier d’activité</h2>
          <p className="muted small">{formatMinutes(total)} jouées · {activeDays} jours actifs</p>
        </div>
        <div className="heat-legend" aria-label="Moins vers plus d'activité">
          <span>Moins</span>
          {[0, 1, 2, 3, 4].map((level) => <i key={level} className={`heat-level heat-${level}`} />)}
          <span>Plus</span>
        </div>
      </div>

      <div className="heatmap-scroll">
        <svg className="heatmap-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Activité sur les 12 derniers mois">
          {monthLabels.map((label) => (
            <text key={`${label.index}-${label.text}`} x={left + label.index * step} y="10" className="heat-month">{label.text}</text>
          ))}
          {[1, 3, 5].map((row, index) => (
            <text key={row} x="0" y={top + row * step + 5.2} className="heat-weekday">{['L', 'M', 'V'][index]}</text>
          ))}
          {data.weeks.map((week, column) => week.map((day, row) => {
            if (!day || day.date.getTime() > Date.now()) return null;
            const level = day.minutes <= 0 ? 0 : day.minutes / max < .25 ? 1 : day.minutes / max < .5 ? 2 : day.minutes / max < .75 ? 3 : 4;
            const isSelected = selected === day.key;
            return (
              <rect
                key={day.key}
                x={left + column * step}
                y={top + row * step}
                width={cell}
                height={cell}
                rx="1.7"
                fill={color(day.minutes)}
                stroke={isSelected ? '#fff' : 'transparent'}
                strokeWidth="1"
                className={`heat-cell heat-cell-${level}`}
                role="button"
                tabIndex={0}
                aria-label={`${formatDate(day.date.getTime())} : ${day.minutes ? formatMinutes(day.minutes) : 'aucune activité'}`}
                onClick={() => setSelected(day.key)}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelected(day.key); }}
              />
            );
          }))}
        </svg>
      </div>
      <div className={`heat-detail ${currentSelected ? 'is-visible' : ''}`} aria-live="polite">
        {currentSelected ? (
          <><span className="heat-detail-date">{formatDate(currentSelected.date.getTime())}</span><strong>{currentSelected.minutes ? formatMinutes(currentSelected.minutes) : 'Aucune activité'}</strong></>
        ) : <span>Touchez une journée pour afficher le détail</span>}
      </div>
    </section>
  );
}
