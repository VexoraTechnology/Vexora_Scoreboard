'use client';

// Canvas particle field for the hero. Pauses off-screen or in a hidden tab and is skipped with reduced motion.
import { useEffect, useRef } from 'react';

export function ParticleField({ className, count = 48 }: { className?: string; count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dots = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, vx: (Math.random() - 0.5) * 0.00006, vy: -0.00004 - Math.random() * 0.00012, hue: [186, 262, 322][Math.floor(Math.random() * 3)]!, a: 0.25 + Math.random() * 0.6 }));
    let frame = 0;
    let visible = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = (): void => {
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    const draw = (time: number): void => {
      frame = requestAnimationFrame(draw);
      if (!visible || document.hidden) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      for (const dot of dots) {
        dot.x = (dot.x + dot.vx * 16 + 1) % 1;
        dot.y = dot.y + dot.vy * 16 < 0 ? 1 : dot.y + dot.vy * 16;
        context.beginPath();
        context.fillStyle = `hsla(${dot.hue} 100% 70% / ${dot.a * (0.6 + 0.4 * Math.sin(time / 900 + dot.x * 9))})`;
        context.shadowColor = `hsl(${dot.hue} 100% 65%)`;
        context.shadowBlur = 10 * dpr;
        context.arc(dot.x * canvas.width, dot.y * canvas.height, dot.r * dpr, 0, Math.PI * 2);
        context.fill();
      }
    };
    resize();
    const observer = new IntersectionObserver(([entry]) => (visible = entry?.isIntersecting ?? true));
    observer.observe(canvas);
    window.addEventListener('resize', resize);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [count]);
  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
