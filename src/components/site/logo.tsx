// Brand lockup built from the supplied Vexora Esport logo: the V mark next to the wordmark.
import Image from 'next/image';
import { cn } from '@/lib/utils';

// Vexora mark plus wordmark from the supplied logo; static assets, so the image optimiser is not needed.
export function Logo({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <Image src="/logo-mark.png" alt="" width={400} height={344} unoptimized priority={priority} className="h-9 w-auto" />
      <Image src="/logo-wordmark.png" alt="Vexora Esport" width={620} height={144} unoptimized priority={priority} className="h-5 w-auto sm:h-6" />
    </span>
  );
}
