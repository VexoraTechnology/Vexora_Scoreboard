// Tiny SVG trend line with a soft area fill, used on dashboard stat cards.
export function Sparkline({ data, color = '#22e6ff', className }: { data: number[]; color?: string; className?: string }) {
  const points = data.length > 1 ? data : [0, ...data, ...data];
  const max = Math.max(...points, 1);
  const step = 100 / (points.length - 1);
  const line = points.map((value, index) => `${(index * step).toFixed(2)},${(30 - (value / max) * 26).toFixed(2)}`).join(' ');
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={`Trend: ${data.join(', ')}`} className={className}>
      <polygon points={`0,32 ${line} 100,32`} fill={color} opacity="0.14" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
