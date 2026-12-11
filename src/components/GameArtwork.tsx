import { useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface Props {
  name: string;
  hero?: string | null;
  cover?: string | null;
  icon?: string | null;
  shape?: 'portrait' | 'square' | 'wide';
}

export function GameArtwork({ name, hero, cover, icon, shape = 'square' }: Props) {
  const [stage, setStage] = useState(0);
  const candidates = [cover, icon, hero].filter((item): item is string => Boolean(item && /^https?:\/\//i.test(item)));
  const source = candidates[stage];
  return (
    <div className={`game-art game-art-${shape}`}>
      {source ? <img src={source} alt={name} loading="lazy" onError={() => setStage((value) => value + 1)} /> : <Gamepad2 size={19} strokeWidth={1.6} />}
    </div>
  );
}
