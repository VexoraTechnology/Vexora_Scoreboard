// Admin API: read, edit (stage, schedule, stream, map names, and teams/format before kick-off) and delete a match.
import { notFound } from '@/lib/errors';
import { adminRoute, readJson } from '@/lib/http/handler';
import { deleteMatch, getAdminMatch, updateMatch } from '@/lib/services/matches';
import { matchUpdateSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Reads one match with its editable fields.
export const GET = adminRoute<{ id: string }>(async ({ params }) => {
  const match = await getAdminMatch(params.id);
  if (!match) throw notFound('Match');
  return match;
});

// Edits schedule, stage, stream and map names; teams and format only while the match is upcoming.
export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => updateMatch(params.id, await readJson(req, matchUpdateSchema)));

// Deletes an upcoming or cancelled match; anything else is refused with a clear message.
export const DELETE = adminRoute<{ id: string }>(async ({ params }) => {
  await deleteMatch(params.id);
});
