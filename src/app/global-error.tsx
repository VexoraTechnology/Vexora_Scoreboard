'use client';

// Last-resort error screen when the root layout itself fails; it carries its own html and body.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: '#04050b', color: '#eef3ff', fontFamily: 'system-ui, sans-serif', display: 'grid', placeItems: 'center', minHeight: '100dvh', margin: 0 }}>
        <main style={{ textAlign: 'center', padding: '2rem' }}>
          <h1 style={{ fontSize: '2.5rem', margin: 0 }}>Something went wrong</h1>
          <p style={{ color: '#9aa8c7' }}>The page could not be shown. Please try again.</p>
          <button type="button" onClick={reset} style={{ marginTop: '1rem', padding: '0.7rem 1.4rem', background: '#22e6ff', color: '#04050b', border: 0, fontWeight: 700, cursor: 'pointer' }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
