// Client address used for rate limiting. The custom server overwrites an internal header with the address it actually saw
// (or, behind trusted proxies, the first untrusted hop), so a client can never choose the value by sending its own headers.
export const CLIENT_IP_HEADER = 'x-vexora-client-ip';

export function resolveClientIp(input: { remoteAddress: string | undefined; forwardedFor: string | undefined; trustedHops: number }): string {
  const peer = input.remoteAddress?.replace(/^::ffff:/, '') || 'unknown';
  if (input.trustedHops <= 0 || !input.forwardedFor) return peer;
  const chain = input.forwardedFor.split(',').map((part) => part.trim()).filter(Boolean);
  // Each trusted proxy appends the address it saw, so the entry `trustedHops` from the right is the client.
  return chain[chain.length - input.trustedHops] ?? peer;
}

export const clientAddress = (req: Request): string => req.headers.get(CLIENT_IP_HEADER) ?? 'unknown';
