// Image storage driver. Development keeps files on the server's disk and serves them from /media; production sends them to
// Cloudinary, so logos survive redeploys and are served from a CDN. Both return the URL to store (the validators accept either form).
import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '@/lib/errors';
import { getEnv } from '@/lib/env';
import { saveUpload, type ImageKind } from '@/lib/uploads';

// Cloudinary signs the sorted key=value pairs (joined with &, file and api_key excluded) followed by the API secret, with SHA-1.
export function cloudinarySignature(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&');
  return createHash('sha1').update(toSign + apiSecret).digest('hex');
}

export async function storeImage(bytes: Uint8Array, kind: ImageKind): Promise<string> {
  const env = getEnv();
  if (env.STORAGE_DRIVER !== 'cloudinary') return `/media/${await saveUpload(bytes, kind)}`;

  const publicId = randomUUID();
  const params = { allowed_formats: 'png,jpg,webp,gif', folder: env.CLOUDINARY_FOLDER, overwrite: 'false', public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  for (const [key, value] of Object.entries(params)) form.set(key, String(value));
  form.set('api_key', env.CLOUDINARY_API_KEY ?? '');
  form.set('signature', cloudinarySignature(params, env.CLOUDINARY_API_SECRET ?? ''));
  form.set('file', new Blob([new Uint8Array(bytes)], { type: kind.mime }), `${publicId}.${kind.ext}`);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  const data = response?.ok ? ((await response.json().catch(() => null)) as { secure_url?: unknown } | null) : null;
  if (typeof data?.secure_url !== 'string' || !data.secure_url.startsWith('https://')) throw new AppError(502, 'STORAGE_FAILED', 'The image could not be stored. Please try again.');
  return data.secure_url;
}
