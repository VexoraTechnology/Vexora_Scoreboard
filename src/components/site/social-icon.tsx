// Brand icons from the simple-icons set (only the icons used here are bundled).
import { siDiscord, siFacebook, siInstagram, siTwitch, siX, siYoutube } from 'simple-icons';

const ICONS = { x: siX, instagram: siInstagram, youtube: siYoutube, twitch: siTwitch, discord: siDiscord, facebook: siFacebook } as const;
export type SocialName = keyof typeof ICONS;

export function SocialIcon({ name, className }: { name: SocialName; className?: string }) {
  const icon = ICONS[name];
  return (
    <svg viewBox="0 0 24 24" role="img" aria-label={icon.title} fill="currentColor" className={className}>
      <path d={icon.path} />
    </svg>
  );
}
