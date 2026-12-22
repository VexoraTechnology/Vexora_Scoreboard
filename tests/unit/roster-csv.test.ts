import { describe, expect, it } from 'vitest';
import { CLIENT_IP_HEADER, clientAddress, resolveClientIp } from '@/lib/http/client-ip';
import { parseRosterCsv } from '@/lib/roster-csv';

const HEADER = 'team_name,tag,region,player_1,role_1,player_2,role_2,player_3,role_3,player_4,role_4,contact_email,tournament';

describe('roster CSV parser', () => {
  it('reads the Registration Desk export: quotes, commas, BOM, CRLF and blank lines', () => {
    const csv = `\uFEFF${HEADER}\r\n"Nova Strike","NS","Odisha","Priya Sahoo","IGL","Rohan, Das","Rusher","","","","","nova@example.com","Squad Showdown"\r\n\r\n"Iron ""Wolves""","IW","","Manas","","Soumya","","","","","","",""\r\n`;
    const { rows, errors } = parseRosterCsv(csv);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: 'Nova Strike', tag: 'NS', region: 'Odisha', members: [{ playerName: 'Priya Sahoo', role: 'IGL' }, { playerName: 'Rohan, Das', role: 'Rusher' }] });
    expect(rows[1]).toMatchObject({ name: 'Iron "Wolves"', tag: 'IW', region: null, members: [{ playerName: 'Manas', role: null }, { playerName: 'Soumya', role: null }] });
  });

  it('removes the formula-guard apostrophe the exporter adds and accepts spaced or cased headers', () => {
    const { rows } = parseRosterCsv(`Team Name,Tag\n"'=Alpha",A1\n`);
    expect(rows[0]).toMatchObject({ name: '=Alpha', tag: 'A1' });
  });

  it('reports bad rows with line numbers and keeps the good ones', () => {
    const { rows, errors } = parseRosterCsv(`team_name,tag,region,player_1\nX,,,\nGood Team,TOOLONGTAG,,\nFine,OK,Cuttack,${'p'.repeat(41)}\nStable,ST,Puri,Ann\n`);
    expect(rows.map((row) => row.name)).toEqual(['Stable']);
    expect(errors).toEqual(['Line 2: team_name must be 2 to 60 characters.', 'Line 3: tag is longer than 6 characters.', 'Line 4: player_1 is longer than 40 characters.']);
  });

  it('requires a team_name column', () => {
    expect(parseRosterCsv('name,tag\nA,B').errors[0]).toMatch(/team_name/);
    expect(parseRosterCsv('').rows).toEqual([]);
  });
});

describe('client address', () => {
  it('uses the socket peer unless proxies are trusted, and ignores spoofed forwarding headers', () => {
    expect(resolveClientIp({ remoteAddress: '::ffff:203.0.113.5', forwardedFor: '1.2.3.4', trustedHops: 0 })).toBe('203.0.113.5');
    expect(resolveClientIp({ remoteAddress: undefined, forwardedFor: undefined, trustedHops: 0 })).toBe('unknown');
  });
  it('takes the entry added by the trusted proxy, so a client-supplied prefix cannot change it', () => {
    expect(resolveClientIp({ remoteAddress: '10.0.0.2', forwardedFor: '9.9.9.9, 198.51.100.7', trustedHops: 1 })).toBe('198.51.100.7');
    expect(resolveClientIp({ remoteAddress: '10.0.0.2', forwardedFor: '198.51.100.7, 10.0.0.1', trustedHops: 2 })).toBe('198.51.100.7');
    expect(resolveClientIp({ remoteAddress: '10.0.0.2', forwardedFor: 'only-one', trustedHops: 3 })).toBe('10.0.0.2');
  });
  it('reads the internal header on a request', () => {
    expect(clientAddress(new Request('http://x', { headers: { [CLIENT_IP_HEADER]: '198.51.100.9' } }))).toBe('198.51.100.9');
    expect(clientAddress(new Request('http://x'))).toBe('unknown');
  });
});
