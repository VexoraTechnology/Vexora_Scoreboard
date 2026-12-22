// Serves uploaded logos from the upload directory with long-lived caching. Files are immutable (random names),
// and the strict name pattern plus nosniff/CSP headers keep this endpoint inert even if a bad file slipped in.
import { notFound } from '@/lib/errors';
import { publicRoute } from '@/lib/http/handler';
import { mimeForUpload, readUpload } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

// Serves an uploaded logo by its strictly validated name with immutable caching.
export const GET = publicRoute<{ file: string }>(async ({ params }) => {
  const data = await readUpload(params.file);
  if (!data) throw notFound('File');
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': mimeForUpload(params.file),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
});
