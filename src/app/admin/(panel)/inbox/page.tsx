// Admin: contact messages and newsletter subscribers.
import { InboxView } from '@/components/admin/inbox-view';
import { requireOrganiserPage } from '@/lib/auth/page';
import { listMessages, listSubscribers } from '@/lib/services/content';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Inbox' };

export default async function InboxPage() {
  await requireOrganiserPage();
  const [messages, subscribers] = await Promise.all([listMessages(), listSubscribers()]);
  const iso = (date: Date | null): string | null => date?.toISOString() ?? null;
  return <InboxView messages={messages.map((item) => ({ id: item.id, name: item.name, email: item.email, subject: item.subject, message: item.message, readAt: iso(item.readAt), createdAt: item.createdAt.toISOString() }))} subscribers={subscribers.map((item) => ({ id: item.id, email: item.email, createdAt: item.createdAt.toISOString() }))} />;
}
