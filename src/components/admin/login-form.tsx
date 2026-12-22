'use client';

// Organiser sign-in form. Shows the server's message inline and returns to the page the organiser originally asked for.
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Field } from '@/components/ui/field';
import { ApiError, api, errorMessage } from '@/lib/client/api';

// Controlled sign-in form; server messages are shown inline and success returns to the requested page.
export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api('/api/auth/login', { method: 'POST', body: { email, password } });
      router.replace(next);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : errorMessage(caught));
      setPending(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5" noValidate>
      <Field label="Email">
        <input type="email" autoComplete="username" required className="input" value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label="Password">
        <input type="password" autoComplete="current-password" required className="input" value={password} onChange={(event) => setPassword(event.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending || !email || !password} className="btn btn-primary w-full min-h-12">
        {pending ? 'Signing in...' : 'Sign in'}
      </button>
    </form>
  );
}
