// Site content managed by organisers: contact messages, newsletter subscribers and sponsors.
import { db } from '@/lib/db';
import { conflict, notFound } from '@/lib/errors';
import type { z } from 'zod';
import type { contactSchema, sponsorSchema } from '@/lib/validation/schemas';

export const createContactMessage = (input: Omit<z.output<typeof contactSchema>, 'website'>) => db().contactMessage.create({ data: input, select: { id: true } });

export async function subscribeEmail(email: string): Promise<{ created: boolean }> {
  if (await db().newsletterSubscriber.findUnique({ where: { email }, select: { id: true } })) return { created: false };
  await db().newsletterSubscriber.create({ data: { email } });
  return { created: true };
}

export const listMessages = () => db().contactMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
export const listSubscribers = () => db().newsletterSubscriber.findMany({ orderBy: { createdAt: 'desc' }, take: 5000 });
export const unreadMessageCount = () => db().contactMessage.count({ where: { readAt: null } });

export async function markMessageRead(id: string, read: boolean): Promise<void> {
  if ((await db().contactMessage.updateMany({ where: { id }, data: { readAt: read ? new Date() : null } })).count === 0) throw notFound('Message');
}
export async function deleteMessage(id: string): Promise<void> {
  if ((await db().contactMessage.deleteMany({ where: { id } })).count === 0) throw notFound('Message');
}
export async function deleteSubscriber(id: string): Promise<void> {
  if ((await db().newsletterSubscriber.deleteMany({ where: { id } })).count === 0) throw notFound('Subscriber');
}

export const listSponsors = () => db().sponsor.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
export async function createSponsor(input: z.output<typeof sponsorSchema>) {
  if ((await db().sponsor.count()) >= 24) throw conflict('You can list at most 24 sponsors.');
  return db().sponsor.create({ data: { name: input.name, logoUrl: input.logoUrl ?? null, websiteUrl: input.websiteUrl ?? null, sortOrder: input.sortOrder ?? 0 } });
}
export async function updateSponsor(id: string, input: Partial<z.output<typeof sponsorSchema>>) {
  if ((await db().sponsor.updateMany({ where: { id }, data: { name: input.name, logoUrl: input.logoUrl, websiteUrl: input.websiteUrl, sortOrder: input.sortOrder } })).count === 0) throw notFound('Sponsor');
  return db().sponsor.findUniqueOrThrow({ where: { id } });
}
export async function deleteSponsor(id: string): Promise<void> {
  if ((await db().sponsor.deleteMany({ where: { id } })).count === 0) throw notFound('Sponsor');
}

// CSV cell with spreadsheet formula injection neutralised (=, +, -, @ at the start).
const csvCell = (value: string): string => `"${(/^[=+\-@]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
export const subscribersCsv = async (): Promise<string> => ['email,subscribed_at', ...(await listSubscribers()).map((row) => `${csvCell(row.email)},${row.createdAt.toISOString()}`)].join('\n');
