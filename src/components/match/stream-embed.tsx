'use client';

// Embeds the organiser's Twitch or YouTube stream. The URL is built from a validated, whitelisted description,
// and the iframe only renders on the client because Twitch requires the page's real hostname as `parent`.
import { useHostname } from '@/lib/client/hooks';
import { buildEmbedUrl } from '@/lib/stream';
import type { StreamInfo } from '@/lib/types';

// Renders the validated stream in an iframe once the page hostname is known (Twitch requires it).
export function StreamEmbed({ stream, title }: { stream: StreamInfo; title: string }) {
  const hostname = useHostname();
  return (
    <div className="hud">
      <div className="relative aspect-video w-full bg-black/60">
        {hostname ? (
          <iframe
            src={buildEmbedUrl(stream, hostname)}
            title={title}
            allow="autoplay; fullscreen; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 size-full border-0"
          />
        ) : (
          <div className="skeleton absolute inset-0" />
        )}
      </div>
    </div>
  );
}
