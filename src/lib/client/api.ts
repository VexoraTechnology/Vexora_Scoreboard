// Browser-side helper for the admin API: JSON in/out, readable errors, and a typed upload helper.
interface ApiIssue {
  path: string;
  message: string;
}

// Error carrying the server's status, code and per-field issues so forms can show inline messages.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: ApiIssue[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  issueFor(path: string): string | undefined {
    return this.issues.find((issue) => issue.path === path)?.message;
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: { issues?: ApiIssue[] } };
}

// Converts a failed response into an ApiError.
async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ErrorBody | null;
  return new ApiError(response.status, body?.error?.code ?? 'ERROR', body?.error?.message ?? 'The request failed.', body?.error?.details?.issues ?? []);
}

// JSON fetch helper for the admin API with readable network errors.
export async function api<T = void>(url: string, options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  if (response.status === 204) return undefined as T;
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

// Multipart upload helper; resolves to the stored /media path.
export async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.set('file', file);
  let response: Response;
  try {
    response = await fetch('/api/admin/uploads', { method: 'POST', body: form, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  if (!response.ok) throw await toApiError(response);
  return ((await response.json()) as { url: string }).url;
}

// Best-effort message for any thrown value.
export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong.');
