import type { LucideIcon } from 'lucide-react';

interface Props {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  index?: number;
}

export function MetricCard({ label, value, detail, icon: Icon, index = 0 }: Props) {
  return (
    <div className={`metric-card metric-card-${index}`}>
      <div className="metric-top"><span>{label}</span><Icon size={15} strokeWidth={1.7} /></div>
      <div className="metric-value">{value}</div>
      <div className="metric-detail">{detail}</div>
    </div>
  );
}
