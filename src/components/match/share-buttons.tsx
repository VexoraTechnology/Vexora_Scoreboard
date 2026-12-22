'use client';

// Social sharing: native share sheet where available, plus X, WhatsApp, Facebook, Telegram and copy-link.
import { Check, Link2, Share2 } from 'lucide-react';
import { useState } from 'react';
import { useCanNativeShare, useOrigin } from '@/lib/client/hooks';

interface Props {
  path: string;
  text: string;
  fallbackOrigin: string;
}

// Native share sheet where supported plus X, WhatsApp, Facebook, Telegram and copy-link.
export function ShareButtons({ path, text, fallbackOrigin }: Props) {
  const origin = useOrigin(fallbackOrigin);
  const canShare = useCanNativeShare();
  const [copied, setCopied] = useState(false);
  const url = `${origin}${path}`;
  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(text);

  const targets = [
    { label: 'X', href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}` },
    { label: 'WhatsApp', href: `https://wa.me/?text=${encodedText}%20${encodedUrl}` },
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}` },
    { label: 'Telegram', href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}` },
  ];

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link', url);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Share this match">
      <span className="mr-1 font-display text-sm font-semibold text-mute">Share</span>
      {canShare && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void navigator.share({ title: text, url }).catch(() => undefined)}>
          <Share2 aria-hidden="true" className="size-4" />
          Share
        </button>
      )}
      {targets.map((target) => (
        <a key={target.label} href={target.href} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
          {target.label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy()}>
        {copied ? <Check aria-hidden="true" className="size-4 text-cyan" /> : <Link2 aria-hidden="true" className="size-4" />}
        {copied ? 'Link copied' : 'Copy link'}
      </button>
    </div>
  );
}
