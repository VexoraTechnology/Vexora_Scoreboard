// Global 404 for URLs outside any layout group.
import Link from 'next/link';
import { Logo } from '@/components/site/logo';

// Global 404 for URLs outside any layout group.
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <p className="score-num text-7xl text-cyan">404</p>
      <h1 className="text-3xl font-bold">That page is out of bounds</h1>
      <Link href="/" className="btn btn-primary">
        Back to home
      </Link>
    </main>
  );
}
