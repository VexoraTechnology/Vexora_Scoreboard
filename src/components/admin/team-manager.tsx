'use client';

// Team directory: create, edit (logo, tag, region, social links), archive/restore and delete teams.
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ImageField } from '@/components/admin/image-field';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { TeamLogo } from '@/components/ui/team-logo';
import { useAction, useToast } from '@/components/ui/toast';
import { useSubmit } from '@/components/ui/use-submit';
import { api } from '@/lib/client/api';
import { SOCIAL_PLATFORMS, type SocialLinks, type TeamDTO } from '@/lib/types';
import { cn } from '@/lib/utils';

// Team create/edit form including logo and social links.
function TeamForm({ initial, onDone, onCancel }: { initial?: TeamDTO; onDone: () => void; onCancel: () => void }) {
  const { pending, error, run } = useSubmit();
  const [values, setValues] = useState({
    name: initial?.name ?? '',
    tag: initial?.tag ?? '',
    region: initial?.region ?? '',
    logoUrl: initial?.logoUrl ?? (null as string | null),
    status: initial?.status ?? ('ACTIVE' as TeamDTO['status']),
    socials: Object.fromEntries(SOCIAL_PLATFORMS.map((platform) => [platform, initial?.socialLinks[platform] ?? ''])) as Record<(typeof SOCIAL_PLATFORMS)[number], string>,
  });

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      const socialLinks: SocialLinks = {};
      for (const platform of SOCIAL_PLATFORMS) {
        const link = values.socials[platform].trim();
        if (link) socialLinks[platform] = link;
      }
      const body = { name: values.name, tag: values.tag, region: values.region, logoUrl: values.logoUrl, socialLinks, status: values.status };
      if (initial) await api(`/api/admin/teams/${initial.id}`, { method: 'PATCH', body });
      else await api('/api/admin/teams', { method: 'POST', body });
      onDone();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Team name" error={error?.issueFor('name')}>
          <input required className="input" maxLength={60} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} />
        </Field>
        <Field label="Tag" error={error?.issueFor('tag')} hint="2 to 6 letters or numbers, shown on logos.">
          <input required className="input uppercase" maxLength={6} value={values.tag} onChange={(event) => setValues({ ...values, tag: event.target.value })} />
        </Field>
        <Field label="Region" error={error?.issueFor('region')}>
          <input required className="input" maxLength={40} placeholder="India, SEA, Europe..." value={values.region} onChange={(event) => setValues({ ...values, region: event.target.value })} />
        </Field>
        {initial && (
          <Field label="Status" error={error?.issueFor('status')} hint="Archived teams cannot be added to new tournaments.">
            <select className="input" value={values.status} onChange={(event) => setValues({ ...values, status: event.target.value as TeamDTO['status'] })}>
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </Field>
        )}
      </div>

      <ImageField label="Team logo" name={values.name} tag={values.tag} value={values.logoUrl} onChange={(logoUrl) => setValues({ ...values, logoUrl })} error={error?.issueFor('logoUrl')} />

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Social links</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {SOCIAL_PLATFORMS.map((platform) => (
            <Field key={platform} label={platform[0]!.toUpperCase() + platform.slice(1)} error={error?.issueFor(`socialLinks.${platform}`)}>
              <input type="url" inputMode="url" className="input" placeholder="https://..." value={values.socials[platform]} onChange={(event) => setValues({ ...values, socials: { ...values.socials, [platform]: event.target.value } })} />
            </Field>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="border border-live/60 bg-live/10 px-3 py-2 text-sm text-[#ff9db0]">
          {error.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? 'Saving...' : initial ? 'Save team' : 'Create team'}
        </button>
      </div>
    </form>
  );
}

// Team directory with create, edit, archive/restore and delete flows.
export function TeamManager({ teams, autoOpen }: { teams: TeamDTO[]; autoOpen: boolean }) {
  const router = useRouter();
  const run = useAction();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ team?: TeamDTO } | null>(autoOpen ? {} : null);
  const [deleting, setDeleting] = useState<TeamDTO | null>(null);
  const [working, setWorking] = useState(false);

  const setStatus = async (team: TeamDTO, status: TeamDTO['status']): Promise<void> => {
    const result = await run(() => api(`/api/admin/teams/${team.id}`, { method: 'PATCH', body: { status } }), status === 'ARCHIVED' ? `${team.name} archived` : `${team.name} restored`);
    if (result !== undefined) router.refresh();
  };

  const remove = async (): Promise<void> => {
    if (!deleting) return;
    setWorking(true);
    const result = await run(() => api(`/api/admin/teams/${deleting.id}`, { method: 'DELETE' }), `${deleting.name} deleted`);
    setWorking(false);
    setDeleting(null);
    if (result !== undefined) router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold sm:text-4xl">Teams</h1>
        <button type="button" className="btn btn-primary" onClick={() => setDialog({})}>
          <Plus aria-hidden="true" className="size-4" />
          New team
        </button>
      </div>

      {teams.length === 0 ? (
        <EmptyState title="No teams yet">Add the teams that will compete, then register them in a tournament.</EmptyState>
      ) : (
        <div className="hud">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left">
              <caption className="sr-only">All teams</caption>
              <thead>
                <tr className="border-b border-edge text-sm text-mute">
                  <th scope="col" className="px-4 py-3 font-semibold">Team</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Region</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Links</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team.id} className={cn('border-b border-edge/70 last:border-b-0', team.status === 'ARCHIVED' && 'opacity-70')}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <TeamLogo name={team.name} tag={team.tag} logoUrl={team.logoUrl} size={40} />
                        <div>
                          <p className="font-display font-semibold">{team.name}</p>
                          <p className="text-sm text-mute">{team.tag}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-mute">{team.region}</td>
                    <td className="px-4 py-3 text-mute">{Object.keys(team.socialLinks).length}</td>
                    <td className="px-4 py-3">
                      <span className={cn('chip', team.status === 'ACTIVE' ? 'border-cyan/40 text-cyan' : 'text-mute')}>{team.status === 'ACTIVE' ? 'Active' : 'Archived'}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDialog({ team })}>
                          <Pencil aria-hidden="true" className="size-4" />
                          Edit
                          <span className="sr-only"> {team.name}</span>
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void setStatus(team, team.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE')}>
                          {team.status === 'ACTIVE' ? <Archive aria-hidden="true" className="size-4" /> : <ArchiveRestore aria-hidden="true" className="size-4" />}
                          {team.status === 'ACTIVE' ? 'Archive' : 'Restore'}
                          <span className="sr-only"> {team.name}</span>
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleting(team)}>
                          <Trash2 aria-hidden="true" className="size-4" />
                          Delete
                          <span className="sr-only"> {team.name}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog open={dialog !== null} onClose={() => setDialog(null)} title={dialog?.team ? `Edit ${dialog.team.name}` : 'New team'}>
        <TeamForm
          initial={dialog?.team}
          onCancel={() => setDialog(null)}
          onDone={() => {
            toast.success(dialog?.team ? 'Team saved' : 'Team created');
            setDialog(null);
            router.refresh();
          }}
        />
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? 'team'}?`}
        message="This removes the team from every tournament. Teams that already have matches cannot be deleted; archive them instead."
        confirmLabel="Delete team"
        danger
        pending={working}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
