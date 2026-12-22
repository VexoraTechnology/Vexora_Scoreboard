// Parses the roster CSV exported by the Vexora Registration Desk (or any spreadsheet with the same columns):
// team_name, tag, region, player_1..player_4 with role_1..role_4. Bad rows are reported and skipped, never guessed.
export interface RosterRow {
  line: number;
  name: string;
  tag: string | null;
  region: string | null;
  members: Array<{ playerName: string; role: string | null }>;
}
interface RosterParse {
  rows: RosterRow[];
  errors: string[];
}

// RFC 4180 style: quoted cells, doubled quotes, CRLF or LF line ends, optional BOM, blank lines ignored.
function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = (): void => {
    row.push(cell);
    cell = '';
    if (row.some((value) => value.trim() !== '')) records.push(row);
    row = [];
  };
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      endRow();
    } else cell += char;
  }
  endRow();
  return records;
}

// Trims a cell and removes the apostrophe the exporter adds in front of values a spreadsheet could run as a formula.
const clean = (value: string | undefined): string => {
  const text = (value ?? '').trim();
  return /^'[=+\-@]/.test(text) ? text.slice(1) : text;
};

export function parseRosterCsv(text: string): RosterParse {
  const records = parseCsv(text);
  const header = (records[0] ?? []).map((name) => name.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const column = (name: string): number => header.indexOf(name);
  if (column('team_name') === -1) return { rows: [], errors: ['The first row must contain a "team_name" column.'] };

  const rows: RosterRow[] = [];
  const errors: string[] = [];
  records.slice(1).forEach((record, offset) => {
    const line = offset + 2;
    const cell = (name: string): string => clean(record[column(name)]);
    const name = cell('team_name');
    const tag = cell('tag');
    const region = cell('region');
    const problems: string[] = [];
    if (name.length < 2 || name.length > 60) problems.push('team_name must be 2 to 60 characters');
    if (tag.length > 6) problems.push('tag is longer than 6 characters');
    if (region.length > 40) problems.push('region is longer than 40 characters');
    const members: RosterRow['members'] = [];
    for (let slot = 1; slot <= 4; slot += 1) {
      const playerName = cell(`player_${slot}`);
      const role = cell(`role_${slot}`);
      if (!playerName) continue;
      if (playerName.length > 40) problems.push(`player_${slot} is longer than 40 characters`);
      if (role.length > 30) problems.push(`role_${slot} is longer than 30 characters`);
      members.push({ playerName, role: role || null });
    }
    if (problems.length > 0) errors.push(`Line ${line}: ${problems.join(', ')}.`);
    else rows.push({ line, name, tag: tag || null, region: region || null, members });
  });
  return { rows, errors };
}
