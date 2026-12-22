// Skeleton placeholders with a shimmer, shown by route loading states while server data streams in.
import { cn } from '@/lib/utils';

function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton', className)} />;
}

export function PageSkeleton({ label = 'Loading', cards = 6 }: { label?: string; cards?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-8">
      <div className="space-y-3"><SkeletonBlock className="h-14 w-72 max-w-full" /><SkeletonBlock className="h-5 w-96 max-w-full" /></div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: cards }, (_, index) => <SkeletonBlock key={index} className="h-52" />)}</div>
    </div>
  );
}
