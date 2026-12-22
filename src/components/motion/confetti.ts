// Golden confetti burst for winner announcements (loaded on demand; skipped with reduced motion).
export async function celebrate(): Promise<void> {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { default: confetti } = await import('canvas-confetti');
  const colors = ['#ffc94d', '#ffe08a', '#22e6ff', '#8b5cff', '#ff3da6'];
  const burst = (x: number): void => void confetti({ particleCount: 70, spread: 75, startVelocity: 48, origin: { x, y: 0.7 }, colors, ticks: 220, disableForReducedMotion: true });
  burst(0.2);
  burst(0.8);
  setTimeout(() => void confetti({ particleCount: 110, spread: 120, origin: { x: 0.5, y: 0.55 }, colors, ticks: 260, disableForReducedMotion: true }), 260);
}
