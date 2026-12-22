// Organiser login page (the proxy redirects here whenever a protected admin URL is opened without a session).
import Image from 'next/image';
import Link from 'next/link';
import { LoginForm } from '@/components/admin/login-form';

export const dynamic = 'force-dynamic';

// Only same-site admin paths are accepted as a post-login destination, which rules out open redirects.
function safeNext(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && /^\/admin(?:[/?#]|$)/.test(candidate) && !candidate.includes('//') && !candidate.includes('\\') ? candidate : '/admin';
}

// Login screen. The post-login destination is validated by safeNext, so it can never become an open redirect.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNext((await searchParams).next);
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="hud hud-glow w-full max-w-md">
        <div className="space-y-6 p-7 sm:p-9">
          <Image src="/logo.png" alt="Vexora Esport" width={720} height={720} unoptimized priority className="mx-auto w-40" />
          <div className="text-center">
            <h1 className="text-3xl font-bold">Organiser login</h1>
            <p className="mt-1 text-mute">Sign in to manage tournaments and live scores.</p>
          </div>
          <LoginForm next={next} />
          <p className="text-center text-sm text-mute">
            <Link href="/" className="hover:text-cyan">
              Back to the public site
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
