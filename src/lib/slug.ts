// URL-safe slug generation for tournament pages ("Vexora Champions Series #1" -> "vexora-champions-series-1").
export function slugify(input: string): string {
  const slug = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || 'tournament';
}

// Finds the first free slug (base, base-2, base-3 ...) using the caller's existence check.
export async function uniqueSlug(base: string, exists: (slug: string) => Promise<boolean>): Promise<string> {
  const root = slugify(base);
  if (!(await exists(root))) return root;
  for (let attempt = 2; attempt <= 50; attempt += 1) {
    const candidate = `${root}-${attempt}`;
    if (!(await exists(candidate))) return candidate;
  }
  return `${root}-${Math.random().toString(36).slice(2, 8)}`;
}
