'use client';

// Contact form with glowing focus states, inline errors and a success confirmation; a hidden honeypot deters bots.
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/ui/field';
import { ApiError, api } from '@/lib/client/api';

export function ContactForm() {
  const [values, setValues] = useState({ name: '', email: '', subject: '', message: '' });
  const [state, setState] = useState<{ kind: 'idle' | 'sending' | 'sent' | 'error'; error?: Error }>({ kind: 'idle' });
  const set = (key: keyof typeof values, value: string): void => setValues((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const website = (new FormData(event.currentTarget).get('website') as string | null) ?? '';
    setState({ kind: 'sending' });
    try {
      await api('/api/contact', { method: 'POST', body: { ...values, website } });
      setValues({ name: '', email: '', subject: '', message: '' });
      setState({ kind: 'sent' });
    } catch (error) {
      setState({ kind: 'error', error: error instanceof Error ? error : new Error('Could not send your message.') });
    }
  };
  if (state.kind === 'sent') {
    return (
      <div role="status" className="hud hud-glow">
        <div className="flex flex-col items-center gap-3 p-10 text-center">
          <CheckCircle2 aria-hidden="true" className="size-14 text-alive" />
          <h2 className="text-4xl">Message sent</h2>
          <p className="text-mute">Thanks for reaching out. We will reply to the email address you provided.</p>
          <button type="button" className="btn btn-ghost mt-2" onClick={() => setState({ kind: 'idle' })}>Send another message</button>
        </div>
      </div>
    );
  }
  const error = state.error instanceof ApiError ? state.error : undefined;
  return (
    <form onSubmit={(event) => void submit(event)} className="hud" noValidate>
      <div className="space-y-5 p-6 sm:p-8">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Your name" error={error?.issueFor('name')}><input required autoComplete="name" className="input" value={values.name} maxLength={80} onChange={(event) => set('name', event.target.value)} /></Field>
          <Field label="Email" error={error?.issueFor('email')}><input type="email" required autoComplete="email" className="input" value={values.email} onChange={(event) => set('email', event.target.value)} /></Field>
        </div>
        <Field label="Subject" error={error?.issueFor('subject')}><input required className="input" value={values.subject} maxLength={120} onChange={(event) => set('subject', event.target.value)} /></Field>
        <Field label="Message" error={error?.issueFor('message')} hint="Include tournament and match names if you are reporting an issue."><textarea required className="input min-h-40" value={values.message} maxLength={3000} onChange={(event) => set('message', event.target.value)} /></Field>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
        {state.kind === 'error' && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{state.error?.message}</p>}
        <button type="submit" className="btn btn-primary btn-lg w-full sm:w-auto" disabled={state.kind === 'sending'}>
          {state.kind === 'sending' ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : <Send aria-hidden="true" className="size-5" />}
          Send message
        </button>
      </div>
    </form>
  );
}
