// Logo uploads: strict image sniffing (magic bytes, never the client-declared type), random file names and a
// fixed storage directory. SVG is deliberately unsupported because it can carry scripts.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getEnv } from '@/lib/env';

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const UPLOAD_NAME_PATTERN = /^[0-9a-f-]{36}\.(?:png|jpg|webp|gif)$/;

export interface ImageKind {
  ext: 'png' | 'jpg' | 'webp' | 'gif';
  mime: string;
}

const MIME_BY_EXT: Record<ImageKind['ext'], string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

// Identifies PNG, JPEG, GIF and WebP from their leading bytes; anything else (including SVG) is rejected.
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  const startsWith = (signature: number[], offset = 0) => signature.every((value, index) => bytes[offset + index] === value);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: 'png', mime: MIME_BY_EXT.png };
  if (startsWith([0xff, 0xd8, 0xff])) return { ext: 'jpg', mime: MIME_BY_EXT.jpg };
  if (startsWith([0x47, 0x49, 0x46, 0x38]) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) {
    return { ext: 'gif', mime: MIME_BY_EXT.gif };
  }
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return { ext: 'webp', mime: MIME_BY_EXT.webp };
  return null;
}

// Rejects files whose own name carries a non-image extension (for example shell.php with PNG bytes inside). Names without an extension pass.
const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
export function hasAllowedExtension(fileName: string): boolean {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return dot < 0;
  return ALLOWED_EXTENSIONS.has(fileName.slice(dot + 1).toLowerCase());
}

// Content type for a stored file name.
export const mimeForUpload = (name: string): string => MIME_BY_EXT[name.split('.').pop() as ImageKind['ext']] ?? 'application/octet-stream';

// The directory is configurable at runtime (a mounted volume in production), so the bundler must not try to trace it.
const uploadDir = (): string => path.resolve(/* turbopackIgnore: true */ getEnv().UPLOAD_DIR);

// Writes the image under a random UUID name without overwriting existing files.
export async function saveUpload(bytes: Uint8Array, kind: ImageKind): Promise<string> {
  const name = `${randomUUID()}.${kind.ext}`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(/* turbopackIgnore: true */ uploadDir(), name), bytes, { flag: 'wx' });
  return name;
}

// Returns null when the file does not exist. The name is validated against a strict pattern, so no path traversal is possible.
export async function readUpload(name: string): Promise<Buffer | null> {
  if (!UPLOAD_NAME_PATTERN.test(name)) return null;
  try {
    return await readFile(path.join(/* turbopackIgnore: true */ uploadDir(), name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
