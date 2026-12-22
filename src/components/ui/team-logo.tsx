'use client';

// Team/tournament logo with a graceful fallback: a gradient monogram of the tag when there is no image or it fails to load.
// The logo is decorative because the team name is always rendered next to it.
import { useState } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  name: string;
  tag?: string;
  logoUrl: string | null;
  // Pixels, or any CSS length such as "clamp(64px, 14vw, 200px)" for fluid scoreboards.
  size?: number | string;
  className?: string;
  // Hexagon frame with a glowing ring (leaderboards and rosters).
  hex?: boolean;
}

const GRADIENTS = [
  'linear-gradient(135deg,#2f7bff,#8b5cff)',
  'linear-gradient(135deg,#2ee6ff,#2f7bff)',
  'linear-gradient(135deg,#8b5cff,#ff3d9a)',
  'linear-gradient(135deg,#2f7bff,#2ee6ff 60%,#8b5cff)',
  'linear-gradient(135deg,#6d4aff,#2ee6ff)',
];

// Deterministic colour per team so the same team always gets the same monogram.
function gradientFor(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return GRADIENTS[hash % GRADIENTS.length] ?? GRADIENTS[0]!;
}

// Team or tournament logo with a deterministic monogram fallback; decorative because the name is always shown beside it.
export function TeamLogo({ name, tag, logoUrl, size = 48, className, hex = false }: Props) {
  const logo = <LogoInner name={name} tag={tag} logoUrl={logoUrl} size={size} className={className} hex={hex} />;
  return hex ? <span className="hex-ring">{logo}</span> : logo;
}

function LogoInner({ name, tag, logoUrl, size, className, hex }: Required<Pick<Props, 'size' | 'hex'>> & Omit<Props, 'size' | 'hex'>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = logoUrl !== null && logoUrl !== failedUrl;
  const css = typeof size === 'number' ? `${size}px` : size;
  const dimension = { width: css, height: css };

  if (showImage) {
    return (
      // A plain <img> is intentional: logos come from uploads or arbitrary https hosts the organiser pastes,
      // and the optimiser would require every host to be pre-configured.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt=""
        width={typeof size === 'number' ? size : undefined}
        height={typeof size === 'number' ? size : undefined}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(logoUrl)}
        className={cn('shrink-0', hex ? 'hex bg-panel object-cover' : 'object-contain', className)}
        style={dimension}
      />
    );
  }

  const label = (tag ?? name).slice(0, 4).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center font-display font-bold text-white', hex && 'hex', className)}
      style={{
        ...dimension,
        fontSize: `calc(${css} * ${label.length > 3 ? 0.26 : 0.34})`,
        background: gradientFor(name),
        clipPath: hex ? undefined : 'polygon(22% 0, 100% 0, 100% 78%, 78% 100%, 0 100%, 0 22%)',
      }}
    >
      {label}
    </span>
  );
}
