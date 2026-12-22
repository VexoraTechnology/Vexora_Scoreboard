// About page: what Vexora Esport does, how it works, the crew departments and partners.
import { Headphones, Radio, Swords } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SponsorMarquee, StatsStrip } from '@/components/home/sections';
import { Reveal } from '@/components/motion/reveal';
import { PageHero } from '@/components/site/page-hero';
import { getHomeData } from '@/lib/services/home';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'About', description: 'Vexora Esport runs live, transparent esports tournaments.' };

const CREW = [
  { icon: Swords, title: 'Tournament operations', text: 'Schedules, rosters, scoring and fair-play decisions for every event.' },
  { icon: Radio, title: 'Broadcast and live scoring', text: 'Organisers enter every elimination and result by hand, and the leaderboard updates in real time for everyone watching.' },
  { icon: Headphones, title: 'Community and support', text: 'Questions, disputes and feedback from players and fans are handled through the contact page.' },
] as const;

export default async function AboutPage() {
  const data = await getHomeData();
  return (
    <div>
      <PageHero title="About Vexora Esport" subtitle="We organise esports tournaments and put every result in front of the fans the moment it happens." />
      <div className="mx-auto max-w-6xl space-y-16">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <Reveal>
            <section aria-labelledby="story" className="space-y-4">
              <h2 id="story" className="text-5xl">Our story</h2>
              <p className="text-lg text-mute">Vexora Esport is an esports tournament organiser. We run squad, duo, solo and head-to-head competitions where the action is scored live by our organisers and shared on one site, so players, teams and fans always see the same truth.</p>
              <p className="text-lg text-mute">Every score change is logged, every placement can be traced, and standings update the instant a result is entered. No spreadsheets, no waiting for screenshots.</p>
            </section>
          </Reveal>
          <Reveal delay={0.1}>
            <section aria-labelledby="mission" className="hud hud-glow">
              <div className="space-y-4 p-8">
                <h2 id="mission" className="text-5xl">Our mission</h2>
                <p className="text-xl text-mute">Make competitive gaming fair, transparent and easy to follow, from the first drop to the final elimination.</p>
                <ul className="space-y-2 text-lg">{['Live results with a full audit trail', 'One clear scoring system per tournament', 'Fair play enforced the same way for everyone'].map((item) => <li key={item} className="flex items-center gap-3"><span aria-hidden="true" className="size-2 bg-cyan" />{item}</li>)}</ul>
              </div>
            </section>
          </Reveal>
        </div>
        <section aria-labelledby="crew">
          <h2 id="crew" className="mb-6 text-5xl">The crew behind the arena</h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {CREW.map((item, index) => (
              <Reveal key={item.title} delay={index * 0.08} scale>
                <div className="hud lift h-full"><div className="space-y-3 p-6"><item.icon aria-hidden="true" className="size-10 text-cyan" /><h3 className="text-3xl">{item.title}</h3><p className="text-mute">{item.text}</p></div></div>
              </Reveal>
            ))}
          </div>
        </section>
        <StatsStrip stats={data.stats} />
        {data.sponsors.length > 0 && <div><h2 className="mb-4 text-5xl">Partners</h2><SponsorMarquee sponsors={data.sponsors} /></div>}
        <div className="flex flex-wrap justify-center gap-3"><Link href="/tournaments" className="btn btn-primary btn-lg">See tournaments</Link><Link href="/contact" className="btn btn-ghost btn-lg">Get in touch</Link></div>
      </div>
    </div>
  );
}
