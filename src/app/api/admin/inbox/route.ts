// Admin API: contact messages and newsletter subscribers.
import { adminRoute } from '@/lib/http/handler';
import { listMessages, listSubscribers } from '@/lib/services/content';

export const dynamic = 'force-dynamic';

export const GET = adminRoute(async () => ({ messages: await listMessages(), subscribers: await listSubscribers() }));
