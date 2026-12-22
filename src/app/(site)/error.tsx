'use client';

// Public error boundary: a readable message and a retry instead of a blank page.
export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl py-20 text-center">
      <h1 className="text-3xl font-bold">We hit a technical timeout</h1>
      <p className="mt-3 text-mute">Something went wrong while loading this page. Your data is safe. Try again in a moment.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-6">
        Try again
      </button>
    </div>
  );
}
