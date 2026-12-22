'use client';

// Logo picker: upload an image (PNG, JPEG, WebP or GIF up to 2 MB) or paste an https image link.
import { Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Field } from '@/components/ui/field';
import { TeamLogo } from '@/components/ui/team-logo';
import { ApiError, errorMessage, uploadImage } from '@/lib/client/api';

interface Props {
  label: string;
  name: string;
  tag: string;
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
}

// Logo picker supporting upload (2 MB limit) or a pasted https link, with a live preview.
export function ImageField({ label, name, tag, value, onChange, error }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const pick = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Images can be at most 2 MB.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      onChange(await uploadImage(file));
    } catch (caught) {
      setUploadError(caught instanceof ApiError ? caught.message : errorMessage(caught));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{label}</p>
      <div className="flex flex-wrap items-center gap-4">
        <TeamLogo name={name || 'Preview'} tag={tag || '?'} logoUrl={value} size={64} />
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" aria-label={`Upload ${label}`} onChange={(event) => void pick(event.target.files?.[0])} />
          <button type="button" className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => input.current?.click()}>
            <Upload aria-hidden="true" className="size-4" />
            {uploading ? 'Uploading...' : 'Upload image'}
          </button>
          {value && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
              <Trash2 aria-hidden="true" className="size-4" />
              Remove
            </button>
          )}
        </div>
      </div>
      <Field label="Or paste an image link" error={error ?? uploadError ?? undefined} hint="Must start with https://">
        <input type="url" inputMode="url" className="input" placeholder="https://..." value={value && !value.startsWith('/media/') ? value : ''} onChange={(event) => onChange(event.target.value.trim() || null)} />
      </Field>
    </div>
  );
}
