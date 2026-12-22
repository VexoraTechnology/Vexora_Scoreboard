'use client';

// Sponsors shown in the home marquee and on the About page: add, edit, reorder (by number) and remove.
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ImageField } from '@/components/admin/image-field';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';

interface Sponsor { id: string; name: string; logoUrl: string | null; websiteUrl: string | null; sortOrder: number }

function SponsorForm({ initial, onDone }: { initial?: Sponsor; onDone: () => void }) {
  const { pending, error, run } = useSubmit();
  const [values, setValues] = useState({ name: initial?.name ?? '', logoUrl: initial?.logoUrl ?? (null as string | null), websiteUrl: initial?.websiteUrl ?? '', sortOrder: String(initial?.sortOrder ?? 0) });
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      const body = { name: values.name, logoUrl: values.logoUrl, websiteUrl: values.websiteUrl.trim() || null, sortOrder: Number(values.sortOrder) || 0 };
      if (initial) await api(`/api/admin/sponsors/${initial.id}`, { method: 'PATCH', body });
      else await api('/api/admin/sponsors', { method: 'POST', body });
      onDone();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Name" error={error?.issueFor('name')}><input required className="input" maxLength={60} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} /></Field>
      <Field label="Website (optional)" error={error?.issueFor('websiteUrl')} hint="Must start with https://"><input className="input" value={values.websiteUrl} onChange={(event) => setValues({ ...values, websiteUrl: event.target.value })} /></Field>
      <Field label="Display order" error={error?.issueFor('sortOrder')} hint="Lower numbers come first."><input type="number" min={0} max={999} className="input" value={values.sortOrder} onChange={(event) => setValues({ ...values, sortOrder: event.target.value })} /></Field>
      <ImageField label="Logo (optional, a text wordmark is used without one)" name={values.name} tag={values.name.slice(0, 3)} value={values.logoUrl} onChange={(value) => setValues({ ...values, logoUrl: value })} error={error?.issueFor('logoUrl')} />
      {error && <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">{error.message}</p>}
      <div className="flex justify-end"><button type="submit" disabled={pending} className="btn btn-primary">{pending ? 'Saving...' : 'Save sponsor'}</button></div>
    </form>
  );
}

export function SponsorManager({ sponsors }: { sponsors: Sponsor[] }) {
  const router = useRouter();
  const run = useAction();
  const [dialog, setDialog] = useState<{ sponsor?: Sponsor } | null>(null);
  const [doomed, setDoomed] = useState<Sponsor | null>(null);
  const remove = async (): Promise<void> => {
    if (!doomed) return;
    const result = await run(() => api(`/api/admin/sponsors/${doomed.id}`, { method: 'DELETE' }), 'Sponsor removed');
    setDoomed(null);
    if (result !== undefined) router.refresh();
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-5xl">Sponsors</h1><p className="mt-1 text-mute">Shown in the home page marquee and on the About page.</p></div><button type="button" className="btn btn-primary" onClick={() => setDialog({})}><Plus aria-hidden="true" className="size-4" /> Add sponsor</button></div>
      {sponsors.length === 0 ? <EmptyState title="No sponsors listed">Add partners to show them on the home page.</EmptyState> : (
        <div className="hud"><ul>
          {sponsors.map((sponsor) => (
            <li key={sponsor.id} className="flex items-center gap-3 border-b border-edge px-4 py-3 last:border-b-0">
              <TeamLogo name={sponsor.name} logoUrl={sponsor.logoUrl} size={44} />
              <span className="min-w-0 flex-1"><span className="block truncate font-display text-xl font-bold uppercase">{sponsor.name}</span><span className="block truncate text-sm text-mute">{sponsor.websiteUrl ?? 'No website'}</span></span>
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`Edit ${sponsor.name}`} onClick={() => setDialog({ sponsor })}><Pencil aria-hidden="true" className="size-4" /></button>
              <button type="button" className="btn btn-danger btn-sm" aria-label={`Remove ${sponsor.name}`} onClick={() => setDoomed(sponsor)}><Trash2 aria-hidden="true" className="size-4" /></button>
            </li>
          ))}
        </ul></div>
      )}
      <Dialog open={dialog !== null} onClose={() => setDialog(null)} title={dialog?.sponsor ? 'Edit sponsor' : 'Add sponsor'}>{dialog && <SponsorForm initial={dialog.sponsor} onDone={() => { setDialog(null); router.refresh(); }} />}</Dialog>
      <ConfirmDialog open={doomed !== null} title={`Remove ${doomed?.name ?? 'sponsor'}?`} message="It disappears from the public site immediately." confirmLabel="Remove" danger onConfirm={() => void remove()} onCancel={() => setDoomed(null)} />
    </div>
  );
}
