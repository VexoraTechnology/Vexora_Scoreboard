// Public newsletter endpoint: strict validation, a honeypot field and per-address rate limiting.
import { publicFormLimiter } from '@/lib/auth/rate-limit';
import { tooManyRequests } from '@/lib/errors';
import { clientAddress } from '@/lib/http/client-ip';
import { assertSameOrigin, json, publicRoute, readJson } from '@/lib/http/handler';
import { subscribeEmail } from '@/lib/services/content';
import { newsletterSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';


export const POST = publicRoute(async ({ req }) => {
  assertSameOrigin(req);
  const limit = publicFormLimiter().check(clientAddress(req));
  if (!limit.allowed) throw tooManyRequests(limit.retryAfterSeconds);
  const { website, ...input } = await readJson(req, newsletterSchema);
  const result = await subscribeEmail(input.email);
  void website;
  return json({ ok: true, created: result.created }, result.created ? 201 : 200);
});
