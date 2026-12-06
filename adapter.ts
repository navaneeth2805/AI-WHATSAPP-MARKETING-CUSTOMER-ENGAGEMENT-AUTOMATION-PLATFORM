// Offline, read-only projection of manifest columns. No remote writes.
import { M, auth, db, check, tables } from './db.ts';
import { writeFileSync } from 'node:fs';
const [org, destination] = process.argv.slice(2);
check(destination && auth.prepare("SELECT id FROM org WHERE id=? AND demo=0").get(org), 'Usage: node adapter.ts <non-demo organization UUID> <new private file.json>');
const s = db(org);
const projection = s.tx(() => tables.map(t => {
    const name = 'wf16_' + t, { id, columns } = M.data_tables[name];
    const rows = s.all(t).map(row => Object.fromEntries(columns.map((c: string) => {
        const [key, kind] = c.split(':');
        const value = row[key];
        return [key, value == null ? null : kind === 'boolean' ? Boolean(value) : kind === 'number' ? Number(value) : value];
    })));
    return { name, id, rows };
}));
writeFileSync(destination, JSON.stringify({ organization_id: org, manifest_version: M.manifest_version, tables: projection }, null, 2), { flag: 'wx', mode: 0o600 });
console.log('Exported all manifest tables. Treat this file as sensitive customer data.');
