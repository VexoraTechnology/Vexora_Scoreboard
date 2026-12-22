// Authenticated logo upload. Accepts one PNG/JPEG/WebP/GIF up to 2 MB, checks the extension and the file's real content,
// stores it under a random name (local disk or Cloudinary) and returns the URL to save.
import { AppError, badRequest, unprocessable } from '@/lib/errors';
import { adminRoute, json } from '@/lib/http/handler';
import { storeImage } from '@/lib/storage';
import { hasAllowedExtension, MAX_UPLOAD_BYTES, sniffImage } from '@/lib/uploads';

export const dynamic = 'force-dynamic';

// Accepts one image, verifies it by content, stores it under a random name and returns its /media path.
export const POST = adminRoute(async ({ req }) => {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Images can be at most 2 MB.');
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) throw badRequest('Attach an image in the "file" field.');
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Images can be at most 2 MB.');

  if (!hasAllowedExtension(file.name)) throw unprocessable('Upload a PNG, JPEG, WebP or GIF image.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) throw unprocessable('Upload a PNG, JPEG, WebP or GIF image.');
  return json({ url: await storeImage(bytes, kind) }, 201);
});
