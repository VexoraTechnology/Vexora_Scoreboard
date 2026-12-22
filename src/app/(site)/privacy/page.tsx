// Privacy policy with a sticky table of contents. It describes what this site actually does: no analytics or ad trackers.
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/site/page-hero';

export const metadata: Metadata = { title: 'Privacy policy', description: 'How Vexora Esport handles your data.' };

const UPDATED = '27 November 2026';
const SECTIONS: Array<{ id: string; title: string; body: string[] }> = [
  { id: 'who', title: 'Who we are', body: ['This website is operated by Vexora Esport (the organiser). Questions about this policy can be sent through the contact page.'] },
  { id: 'collect', title: 'What we collect', body: ['Contact form: your name, email address, subject and message, so we can reply to you.', 'Newsletter: your email address, only if you subscribe.', 'Organiser accounts: name, email address and a password stored only as a one-way hash. This applies to organisers, not to visitors.', 'Server logs: standard technical data such as IP address, browser and requested page, kept for security and troubleshooting.', 'We do not use advertising trackers or third-party analytics on this site, and we do not sell personal data.'] },
  { id: 'use', title: 'How we use it', body: ['To answer your messages, send the updates you asked for, run tournaments, keep the site secure and prevent abuse such as repeated form submissions or login attempts.'] },
  { id: 'cookies', title: 'Cookies and local storage', body: ['vx_session: set only when an organiser signs in. It is essential, httpOnly and expires after 12 hours.', 'vx_seen: a short-lived (30 minute) cookie that remembers the loading screen was already shown. It contains no personal data.', 'Fonts and scripts are served from this site; no third-party font or analytics requests are made.'] },
  { id: 'third', title: 'Third-party content', body: ['Match pages can embed Twitch or YouTube streams chosen by the organiser. When you press play, those services may set their own cookies and process your data under their own policies.', 'Share buttons only open the chosen social network when you click them.'] },
  { id: 'retention', title: 'How long we keep data', body: ['Contact messages and newsletter addresses are kept until you ask us to delete them or you unsubscribe. Match and tournament results are part of the public record of each event.'] },
  { id: 'rights', title: 'Your rights', body: ['Depending on where you live you may have the right to access, correct, delete or export your data, and to object to or restrict its use. Contact us and we will respond within a reasonable time.'] },
  { id: 'security', title: 'Security', body: ['Connections are encrypted when the site is served over HTTPS. Organiser access is protected by hashed passwords, signed sessions, rate limiting and origin checks, and every score change is logged.'] },
  { id: 'children', title: 'Children', body: ['The site is not directed at children under 13, and we do not knowingly collect their personal data.'] },
  { id: 'changes', title: 'Changes to this policy', body: [`We may update this policy as the site changes. The date at the top shows the latest version (${UPDATED}).`] },
];

export default function PrivacyPage() {
  return (
    <div>
      <PageHero title="Privacy policy" subtitle={`Last updated ${UPDATED}`} />
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
          <p className="mb-3 font-display text-xl font-bold uppercase text-mute">On this page</p>
          <ol className="space-y-1 border-l border-white/10">
            {SECTIONS.map((section, index) => (
              <li key={section.id}><a href={`#${section.id}`} className="-ml-px block border-l-2 border-transparent px-4 py-1.5 text-mute transition-all hover:border-cyan hover:text-cyan focus-visible:border-cyan">{index + 1}. {section.title}</a></li>
            ))}
          </ol>
        </nav>
        <article className="space-y-10">
          {SECTIONS.map((section, index) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
              <h2 id={`${section.id}-title`} className="mb-4 text-4xl"><span className="text-cyan">{index + 1}.</span> {section.title}</h2>
              <div className="space-y-3 text-lg text-mute">{section.body.map((line) => <p key={line}>{line}</p>)}</div>
            </section>
          ))}
          <p className="text-mute">Questions? <Link href="/contact" className="text-cyan underline">Contact us</Link>.</p>
        </article>
      </div>
    </div>
  );
}
