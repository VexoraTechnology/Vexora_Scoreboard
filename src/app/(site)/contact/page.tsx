// Contact page: styled form plus what to expect.
import { Clock, LifeBuoy, ShieldAlert } from 'lucide-react';
import type { Metadata } from 'next';
import { ContactForm } from '@/components/site/contact-form';
import { PageHero } from '@/components/site/page-hero';

export const metadata: Metadata = { title: 'Contact', description: 'Get in touch with the Vexora Esport organisers.' };

const NOTES = [
  { icon: Clock, title: 'Response time', text: 'We read every message and reply by email, usually within two working days.' },
  { icon: ShieldAlert, title: 'Reporting a match issue', text: 'Mention the tournament, match number and the participants involved so we can check the audit history quickly.' },
  { icon: LifeBuoy, title: 'Partnerships', text: 'Interested in sponsoring or hosting a tournament with us? Tell us about your idea.' },
] as const;

export default function ContactPage() {
  return (
    <div>
      <PageHero title="Contact us" subtitle="Questions, match disputes, partnerships or feedback. We would love to hear from you." />
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 lg:grid-cols-[1.4fr_1fr]">
        <ContactForm />
        <aside className="space-y-4" aria-label="Before you write">
          {NOTES.map((note) => (
            <div key={note.title} className="glass flex gap-4 p-5 transition-colors hover:border-cyan/60">
              <note.icon aria-hidden="true" className="size-8 shrink-0 text-cyan" />
              <div><h2 className="text-2xl">{note.title}</h2><p className="mt-1 text-mute">{note.text}</p></div>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
