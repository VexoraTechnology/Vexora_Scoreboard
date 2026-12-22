// Admin API: mark a contact message read/unread or delete it.
import { z } from 'zod';
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteMessage, markMessageRead } from '@/lib/services/content';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => {
  await markMessageRead(params.id, (await readJson(req, z.strictObject({ read: z.boolean() }))).read);
});

export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteMessage(params.id);
});
