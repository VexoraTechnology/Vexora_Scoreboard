// 404 inside the public layout.
import Link from 'next/link';

// Branded 404 shown inside the public layout.
export default function SiteNotFound() {
  return (
    <div className="mx-auto max-w-xl py-20 text-center">
      <p className="score-num text-7xl text-cyan">404</p>
      <h1 className="mt-4 text-3xl font-bold">That page is out of bounds</h1>
      <p className="mt-3 text-mute">The match or tournament you are looking for does not exist or has been removed.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-primary">
          Back to home
        </Link>
        <Link href="/live" className="btn btn-ghost">
          View live scores
        </Link>
      </div>
    </div>
  );
}
