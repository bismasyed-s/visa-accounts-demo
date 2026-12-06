// API tests. They DELETE and reload the demo data, so they only run on a local database.
require('dotenv').config({ quiet: true });
const test = require('node:test');
const assert = require('node:assert');

if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || '')) {
  console.error('Tests reset the database, so they only run against a local DATABASE_URL.');
  process.exit(1);
}

const app = require('./index');
const { setupDatabase } = require('./seed');
const { pool } = require('./db');

let server, base, token;
const call = async (method, path, body, auth = true) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth && token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

test.before(async () => {
  await setupDatabase({ reset: true });
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
});
test.after(async () => { server.close(); await pool.end(); });

test('health', async () => {
  const r = await call('GET', '/api/health', null, false);
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
});

test('login: wrong password 401, no token 401, right password gives token', async () => {
  assert.equal((await call('POST', '/api/auth/login', { email: 'owner@demo.com', password: 'nope' }, false)).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { email: 'owner@demo.com' }, false)).status, 400);
  assert.equal((await call('GET', '/api/clients', null, false)).status, 401);
  const r = await call('POST', '/api/auth/login', { email: 'OWNER@demo.com', password: 'Demo@1234' }, false);
  assert.equal(r.status, 200);
  token = r.body.token;
  assert.equal((await call('GET', '/api/auth/me')).body.user.email, 'owner@demo.com');
});

test('agents list has counts and totals', async () => {
  const r = await call('GET', '/api/agents');
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 5);
  const usman = r.body.find((a) => a.name === 'Usman Tariq');
  assert.equal(usman.clients_count, 3);
  assert.equal(usman.total_sales, 350000 + 360000 + 680000);
});

test('client, payments, balance flow', async () => {
  const agents = (await call('GET', '/api/agents')).body;
  assert.equal((await call('POST', '/api/clients', { name: 'Test', visa_type: 'UK Visit', total_fee: -5 })).status, 400);
  assert.equal((await call('POST', '/api/clients', { name: 'Test', visa_type: 'UK Visit', total_fee: 100, agent_id: 9999 })).status, 400);
  const c = await call('POST', '/api/clients', { name: 'Test Client', phone: '0300', visa_type: 'UK Visit', total_fee: 300000, agent_id: agents[0].id });
  assert.equal(c.status, 201);
  const cid = c.body.id;

  assert.equal((await call('POST', `/api/clients/${cid}/payments`, { type: 'Bonus', amount: 5, due_date: '2026-12-01' })).status, 400);
  assert.equal((await call('POST', `/api/clients/${cid}/payments`, { type: 'Initial', amount: 5, due_date: '01-12-2026' })).status, 400);
  const p1 = await call('POST', `/api/clients/${cid}/payments`, { type: 'Initial', amount: 100000, due_date: '2026-12-01', status: 'Received', received_date: '2026-12-01' });
  const p2 = await call('POST', `/api/clients/${cid}/payments`, { type: 'Remaining', amount: 180000, due_date: '2026-12-20' });
  assert.equal(p1.status, 201);
  assert.equal(p2.body.status, 'Pending');

  let d = (await call('GET', `/api/clients/${cid}`)).body;
  assert.equal(d.received, 100000);
  assert.equal(d.pending, 180000);
  assert.equal(d.balance, 200000);
  assert.equal(d.payments.length, 2);

  const rec = await call('PATCH', `/api/payments/${p2.body.id}/receive`, { received_date: '2026-12-02' });
  assert.equal(rec.body.status, 'Received');
  d = (await call('GET', `/api/clients/${cid}`)).body;
  assert.equal(d.balance, 20000);

  assert.ok((await call('GET', '/api/clients?search=test client')).body.some((x) => x.id === cid));
  assert.equal((await call('DELETE', `/api/agents/${agents[0].id}`)).status, 409);
  assert.equal((await call('DELETE', `/api/clients/${cid}`)).status, 204);
  assert.equal((await call('GET', `/api/clients/${cid}`)).status, 404);
});

test('expenses by month and dashboard profit = received - expenses', async () => {
  assert.equal((await call('GET', '/api/expenses?month=2026-13')).status, 400);
  const e = await call('POST', '/api/expenses', { title: 'Printer ink', category: 'Other', amount: 2500, expense_date: '2026-12-02' });
  assert.equal(e.status, 201);
  const list = (await call('GET', '/api/expenses?month=2026-12')).body;
  assert.ok(list.some((x) => x.id === e.body.id));

  const dash = (await call('GET', '/api/dashboard?month=2026-12')).body;
  assert.equal(dash.profit, dash.received - dash.expenses);
  const sumTypes = Object.values(dash.received_by_type).reduce((a, b) => a + b, 0);
  assert.equal(sumTypes, dash.received);
  assert.ok(Array.isArray(dash.payments_due));
  assert.ok(Array.isArray(dash.sales_by_agent));
  assert.equal((await call('DELETE', `/api/expenses/${e.body.id}`)).status, 204);
});

test('due payments are pending and sorted', async () => {
  const r = (await call('GET', '/api/payments/due')).body;
  assert.ok(r.length > 0);
  assert.ok(r.every((p) => p.due_date));
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].due_date <= r[i].due_date);
});

test('unknown route 404 and bad id 400', async () => {
  assert.equal((await call('GET', '/api/nothing')).status, 404);
  assert.equal((await call('GET', '/api/clients/abc')).status, 400);
});
