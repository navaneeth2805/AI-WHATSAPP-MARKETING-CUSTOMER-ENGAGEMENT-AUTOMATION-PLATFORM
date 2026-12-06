import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
process.env.RELAY_DATA = mkdtempSync(tmpdir() + '/relay-');
const { db, uid, password, verify, allowed, tables } = await import('../db.ts');
test('authentication and roles', () => { const p = password('sample-pass'); assert(verify('sample-pass', p)); assert(!verify('wrong-password', p)); assert(!allowed('Viewer', 'customers')); assert(allowed('Sales Agent', 'leads')); });
test('all manifest tables exist and organizations are isolated', () => { let a = db(uid()), b = db(uid()); assert.equal(tables.length, 15); tables.forEach(t => assert.deepEqual(a.all(t), [])); let c = a.put('customers', { display_name: 'Test' }); assert(!b.get('customers', c.id)); assert.throws(() => b.put('leads', { customer_id: c.id })); a.put('customers', { id: c.id, display_name: 'Changed' }); assert.equal(a.get('customers', c.id).display_name, 'Changed'); a.remove('customers', c.id); assert(!a.get('customers', c.id)); });
