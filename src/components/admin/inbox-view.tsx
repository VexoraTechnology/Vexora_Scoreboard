'use client';

// Inbox: contact messages (read/unread, delete) and newsletter subscribers (CSV export, remove).
import { Download, Mail, MailOpen, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { LocalTime } from '@/components/ui/local-time';
import { useAction } from '@/components/ui/toast';
import { api } from '@/lib/client/api';
import { cn } from '@/lib/utils';

interface Message { id: string; name: string; email: string; subject: string; message: string; readAt: string | null; createdAt: string }
interface Subscriber { id: string; email: string; createdAt: string }

export function InboxView({ messages, subscribers }: { messages: Message[]; subscribers: Subscriber[] }) {
  const router = useRouter();
  const run = useAction();
  const [tab, setTab] = useState<'messages' | 'subscribers'>('messages');
  const [open, setOpen] = useState<string | null>(null);
  const act = async (task: () => Promise<unknown>, success?: string): Promise<void> => {
    if ((await run(task, success)) !== undefined) router.refresh();
  };
  return (
    <div className="space-y-6">
      <div><h1 className="text-5xl">Inbox</h1><p className="mt-1 text-mute">Messages from the contact form and newsletter sign-ups.</p></div>
      <div role="tablist" aria-label="Inbox sections" className="flex gap-2">
        {([['messages', `Messages (${messages.length})`], ['subscribers', `Subscribers (${subscribers.length})`]] as const).map(([key, label]) => <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setTab(key)} className={cn('btn btn-sm', tab === key ? 'btn-primary' : 'btn-ghost')}>{label}</button>)}
      </div>
      {tab === 'messages' ? (
        messages.length === 0 ? <EmptyState title="No messages yet">Messages from the contact page appear here.</EmptyState> : (
          <div className="hud"><ul>
            {messages.map((item) => (
              <li key={item.id} className="border-b border-edge last:border-b-0">
                <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-cyan/10" aria-expanded={open === item.id} onClick={() => { setOpen(open === item.id ? null : item.id); if (!item.readAt) void act(() => api(`/api/admin/inbox/${item.id}`, { method: 'PATCH', body: { read: true } })); }}>
                  {item.readAt ? <MailOpen aria-hidden="true" className="size-5 shrink-0 text-mute" /> : <Mail aria-hidden="true" className="size-5 shrink-0 text-cyan" />}
                  <span className="min-w-0 flex-1"><span className={cn('block truncate', !item.readAt && 'font-bold')}>{item.subject}</span><span className="block truncate text-sm text-mute">{item.name}, {item.email}</span></span>
                  <LocalTime iso={item.createdAt} className="shrink-0 text-sm text-mute" />
                </button>
                {open === item.id && (
                  <div className="space-y-3 border-t border-edge bg-void/60 px-4 py-4">
                    <p className="whitespace-pre-wrap">{item.message}</p>
                    <div className="flex flex-wrap gap-2">
                      <a href={`mailto:${item.email}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`} className="btn btn-primary btn-sm">Reply by email</a>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void act(() => api(`/api/admin/inbox/${item.id}`, { method: 'PATCH', body: { read: false } }))}>Mark unread</button>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => void act(() => api(`/api/admin/inbox/${item.id}`, { method: 'DELETE' }), 'Message deleted')}><Trash2 aria-hidden="true" className="size-4" /> Delete</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul></div>
        )
      ) : (
        <div className="space-y-3">
          <a href="/api/admin/subscribers" className="btn btn-ghost btn-sm" download><Download aria-hidden="true" className="size-4" /> Export CSV</a>
          {subscribers.length === 0 ? <EmptyState title="No subscribers yet">Sign-ups from the footer form appear here.</EmptyState> : (
            <div className="hud"><ul>
              {subscribers.map((subscriber) => (
                <li key={subscriber.id} className="flex items-center gap-3 border-b border-edge px-4 py-2.5 last:border-b-0"><span className="min-w-0 flex-1 truncate">{subscriber.email}</span><LocalTime iso={subscriber.createdAt} className="text-sm text-mute" /><button type="button" className="btn btn-danger btn-sm" aria-label={`Remove ${subscriber.email}`} onClick={() => void act(() => api(`/api/admin/subscribers/${subscriber.id}`, { method: 'DELETE' }), 'Subscriber removed')}><Trash2 aria-hidden="true" className="size-4" /></button></li>
              ))}
            </ul></div>
          )}
        </div>
      )}
    </div>
  );
}
