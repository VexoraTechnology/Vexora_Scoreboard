// Admin API: import participants from a roster CSV (the Registration Desk export). Parsing and validation happen here, on the server.
import { unprocessable } from '@/lib/errors';
import { adminRoute, readJson } from '@/lib/http/handler';
import { importParticipants } from '@/lib/services/participants';
import { parseRosterCsv } from '@/lib/roster-csv';
import { participantImportSchema } from '@/lib/validation/schemas';

export const dynamic = 'force-dynamic';

// Valid rows are imported; rows with problems are listed back so the organiser can fix the file.
export const POST = adminRoute<{ id: string }>(async ({ req, params }) => {
  const { rows, errors } = parseRosterCsv((await readJson(req, participantImportSchema)).csv);
  if (rows.length === 0) throw unprocessable(errors[0] ?? 'The file has no rows to import.');
  return { ...(await importParticipants(params.id, rows)), errors };
});
