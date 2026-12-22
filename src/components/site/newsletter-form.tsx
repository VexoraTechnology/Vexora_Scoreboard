'use client';

// Newsletter sign-up with inline feedback; a hidden honeypot field keeps simple bots out.
import { Check, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, api } from '@/lib/client/api';

export function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<{ kind: 'idle' | 'loading' | 'done' | 'error'; message?: string }>({ kind: 'idle' });
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const website = (new FormData(event.currentTarget).get('website') as string | null) ?? '';
    setState({ kind: 'loading' });
    try {
      await api('/api/newsletter', { method: 'POST', body: { email, website } });
      setEmail('');
      setState({ kind: 'done', message: 'You are on the list. See you in the arena.' });
    } catch (error) {
      setState({ kind: 'error', message: error instanceof ApiError ? error.message : 'Could not subscribe. Try again.' });
    }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-2" noValidate>
      <label htmlFor="newsletter-email" className="font-display text-xl font-bold uppercase">Match alerts in your inbox</label>
      <div className="flex gap-2">
        <input id="newsletter-email" type="email" required autoComplete="email" placeholder="you@example.com" className="input" value={email} onChange={(event) => setEmail(event.target.value)} />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
        <button type="submit" className="btn btn-primary shrink-0" disabled={state.kind === 'loading' || !email}>
          {state.kind === 'loading' ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : state.kind === 'done' ? <Check aria-hidden="true" className="size-4" /> : null}
          Subscribe
        </button>
      </div>
      <p role="status" className={state.kind === 'error' ? 'text-sm text-[#ff9db0]' : 'text-sm text-mute'}>{state.message ?? 'Occasional updates about upcoming tournaments. Unsubscribe any time.'}</p>
    </form>
  );
}
