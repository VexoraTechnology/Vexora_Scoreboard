// Detailed footer: brand, newsletter, navigation columns, legal links and (when configured) social channels.
import Link from 'next/link';
import { Logo } from '@/components/site/logo';
import { NewsletterForm } from '@/components/site/newsletter-form';
import { SocialIcon, type SocialName } from '@/components/site/social-icon';
import { registrationUrl } from '@/lib/registration';

const COLUMNS = [
  { title: 'Watch', links: [['Live scores', '/live'], ['Schedule', '/schedule'], ['Tournaments', '/tournaments'], ['Standings', '/standings'], ['Monthly and Weekly Mania', '/mania'], ['Top Scores', '/top-scores']] },
  { title: 'Game modes', links: [['Squad, 12 x 4', '/modes/squad'], ['Duo, 24 x 2', '/modes/duo'], ['Solo, 50 players', '/modes/solo']] },
  { title: 'Company', links: [['About us', '/about'], ['Tournament rules', '/rules'], ['Privacy policy', '/privacy'], ['Contact', '/contact']] },
  { title: 'Organisers', links: [['Organiser login', '/admin']] },
] as const;

// Social channels come from the environment so the footer never links to accounts that do not exist.
function configuredSocials(): Array<{ name: SocialName; label: string; href: string }> {
  const env = process.env;
  const candidates: Array<[SocialName, string, string | undefined]> = [['x', 'X', env.SOCIAL_X_URL], ['instagram', 'Instagram', env.SOCIAL_INSTAGRAM_URL], ['youtube', 'YouTube', env.SOCIAL_YOUTUBE_URL], ['twitch', 'Twitch', env.SOCIAL_TWITCH_URL], ['discord', 'Discord', env.SOCIAL_DISCORD_URL], ['facebook', 'Facebook', env.SOCIAL_FACEBOOK_URL]];
  return candidates.flatMap(([name, label, href]) => (href && /^https:\/\//.test(href) ? [{ name, label, href }] : []));
}

export function SiteFooter() {
  const socials = configuredSocials();
  const registration = registrationUrl();
  return (
    <footer data-chrome className="relative mt-24 border-t border-white/10 bg-gradient-to-b from-transparent to-black/60">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet/70 to-transparent" />
      <div className="mx-auto grid w-full max-w-[1760px] gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.3fr_2fr] lg:px-10">
        <div className="space-y-6">
          <Logo />
          <p className="max-w-md text-mute">Live esports scores, leaderboards and schedules. Squad, duo, solo and head-to-head tournaments, updated the instant the organiser enters them.</p>
          <NewsletterForm />
          {socials.length > 0 && (
            <ul className="flex flex-wrap gap-3" aria-label="Social channels">
              {socials.map((social) => (
                <li key={social.name}>
                  <a href={social.href} target="_blank" rel="noopener noreferrer" aria-label={`${social.label} (opens in a new tab)`} className="glass flex size-11 items-center justify-center text-mute transition-all hover:-translate-y-0.5 hover:border-cyan hover:text-cyan hover:shadow-[0_0_18px_rgba(34,230,255,0.35)]">
                    <SocialIcon name={social.name} className="size-5" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className="mb-4 text-2xl text-ice">{column.title}</h2>
              <ul className="space-y-2.5">
                {column.links.map(([label, href]) => <li key={href}><Link href={href} className="text-mute transition-colors hover:text-cyan">{label}</Link></li>)}
                {registration && column.title === 'Game modes' && (
                  <li><a href={registration} target="_blank" rel="noopener noreferrer" className="text-mute transition-colors hover:text-cyan">Register a roster<span className="sr-only"> (opens in a new tab)</span></a></li>
                )}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-[1760px] flex-col items-center justify-between gap-3 px-4 py-5 text-sm text-mute sm:flex-row sm:px-6 lg:px-10">
          <p>© {new Date().getFullYear()} Vexora Esport. All rights reserved.</p>
          <p className="flex gap-5"><Link href="/privacy" className="hover:text-cyan">Privacy</Link><Link href="/rules" className="hover:text-cyan">Rules</Link><a href="#main" className="hover:text-cyan">Back to top</a></p>
        </div>
      </div>
    </footer>
  );
}
