// Visa Accounts Demo - API server (Node.js + Express + PostgreSQL)
require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query, today } = require('./db');
const { setupDatabase } = require('./seed');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('JWT_SECRET is missing. Put it in server/.env or in the Render environment.');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '100kb' }));

// Make sure the tables (and demo data) exist before the first request is handled.
let dbReady = null;
app.use(async (req, res, next) => {
  if (!dbReady) dbReady = setupDatabase().catch((err) => { dbReady = null; throw err; });
  try {
    await dbReady;
    next();
  } catch (err) {
    console.error('Database setup failed:', err.message);
    res.status(503).json({ error: 'The database is not ready. Please try again in a moment.' });
  }
});

// ---------- helpers ----------
class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => new ApiError(400, msg);
const notFound = (what) => new ApiError(404, `${what} not found`);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const PAYMENT_TYPES = ['Initial', 'Remaining', 'Insurance'];
const PAYMENT_STATUS = ['Pending', 'Received'];

function text(body, field, { required = true, max = 100 } = {}) {
  const v = body[field];
  if (v === undefined || v === null || String(v).trim() === '') {
    if (required) throw bad(`${field} is required`);
    return null;
  }
  const s = String(v).trim();
  if (s.length > max) throw bad(`${field} must be at most ${max} characters`);
  return s;
}
function money(body, field, { allowZero = false } = {}) {
  const n = Number(body[field]);
  if (body[field] === undefined || body[field] === '' || !Number.isFinite(n)) throw bad(`${field} must be a number`);
  if (allowZero ? n < 0 : n <= 0) throw bad(`${field} must be ${allowZero ? 'zero or more' : 'more than zero'}`);
  if (n > 1e10) throw bad(`${field} is too large`);
  return Math.round(n * 100) / 100;
}
function date(body, field, { required = true } = {}) {
  const v = body[field];
  if (v === undefined || v === null || v === '') {
    if (required) throw bad(`${field} is required (YYYY-MM-DD)`);
    return null;
  }
  if (!DATE_RE.test(v) || isNaN(new Date(v + 'T00:00:00Z'))) throw bad(`${field} must be a date like 2026-12-04`);
  return v;
}
function id(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw bad('Invalid id');
  return n;
}
function month(value) {
  const m = value || today().slice(0, 7);
  if (!MONTH_RE.test(m)) throw bad('month must look like 2026-12');
  const [y, mm] = m.split('-').map(Number);
  const start = `${m}-01`;
  const end = new Date(Date.UTC(y, mm, 1)).toISOString().slice(0, 10); // first day of next month
  return { month: m, start, end };
}

// ---------- login ----------
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Session expired, please log in again' });
  }
}

app.get('/', (req, res) => res.json({ app: 'Visa Accounts Demo API', health: '/api/health' }));

app.get('/api/health', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ ok: true, database: 'connected', time: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ ok: false, database: 'not connected' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const email = text(req.body, 'email', { max: 150 }).toLowerCase();
  const password = text(req.body, 'password', { max: 200 });
  const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.get('/api/auth/me', auth, (req, res) => res.json({ user: req.user }));

// Everything below needs login
app.use('/api', auth);

// ---------- agents ----------
const AGENT_SQL = `
  SELECT a.id, a.name, a.phone, a.active,
         COUNT(c.id)::int AS clients_count,
         COALESCE(SUM(c.total_fee), 0) AS total_sales
  FROM agents a LEFT JOIN clients c ON c.agent_id = a.id`;

app.get('/api/agents', async (req, res) => {
  const { rows } = await query(`${AGENT_SQL} GROUP BY a.id ORDER BY total_sales DESC, a.name`);
  res.json(rows);
});

app.post('/api/agents', async (req, res) => {
  const name = text(req.body, 'name');
  const phone = text(req.body, 'phone', { required: false, max: 30 });
  const { rows } = await query('INSERT INTO agents (name, phone) VALUES ($1, $2) RETURNING *', [name, phone]);
  res.status(201).json(rows[0]);
});

app.put('/api/agents/:id', async (req, res) => {
  const name = text(req.body, 'name');
  const phone = text(req.body, 'phone', { required: false, max: 30 });
  const active = req.body.active === undefined ? true : Boolean(req.body.active);
  const { rows } = await query('UPDATE agents SET name=$1, phone=$2, active=$3 WHERE id=$4 RETURNING *',
    [name, phone, active, id(req.params.id)]);
  if (!rows[0]) throw notFound('Agent');
  res.json(rows[0]);
});

app.delete('/api/agents/:id', async (req, res) => {
  const agentId = id(req.params.id);
  const used = await query('SELECT COUNT(*)::int AS n FROM clients WHERE agent_id = $1', [agentId]);
  if (used.rows[0].n > 0) {
    throw new ApiError(409, `This agent has ${used.rows[0].n} client(s). Move them to another agent first.`);
  }
  const { rowCount } = await query('DELETE FROM agents WHERE id = $1', [agentId]);
  if (!rowCount) throw notFound('Agent');
  res.status(204).end();
});

// ---------- clients ----------
const CLIENT_SQL = `
  SELECT c.id, c.name, c.phone, c.visa_type, c.agent_id, a.name AS agent_name,
         c.total_fee, c.sale_date, c.notes,
         COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'Received'), 0) AS received,
         COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'Pending'), 0) AS pending
  FROM clients c
  LEFT JOIN agents a ON a.id = c.agent_id
  LEFT JOIN payments p ON p.client_id = c.id`;

function withBalance(c) {
  return { ...c, balance: Math.round((c.total_fee - c.received) * 100) / 100 };
}

function clientBody(body) {
  return [
    text(body, 'name'),
    text(body, 'phone', { required: false, max: 30 }),
    text(body, 'visa_type', { max: 60 }),
    body.agent_id ? id(body.agent_id) : null,
    money(body, 'total_fee', { allowZero: true }),
    date(body, 'sale_date', { required: false }) || today(),
    text(body, 'notes', { required: false, max: 500 }),
  ];
}

async function checkAgent(agentId) {
  if (!agentId) return;
  const { rows } = await query('SELECT id FROM agents WHERE id = $1', [agentId]);
  if (!rows[0]) throw bad('Selected agent does not exist');
}

app.get('/api/clients', async (req, res) => {
  const search = (req.query.search || '').toString().trim();
  const params = [];
  let where = '';
  if (search) {
    params.push(`%${search}%`);
    where = 'WHERE c.name ILIKE $1 OR c.phone ILIKE $1 OR c.visa_type ILIKE $1 OR a.name ILIKE $1';
  }
  const { rows } = await query(`${CLIENT_SQL} ${where} GROUP BY c.id, a.name ORDER BY c.sale_date DESC, c.id DESC`, params);
  res.json(rows.map(withBalance));
});

app.get('/api/clients/:id', async (req, res) => {
  const clientId = id(req.params.id);
  const { rows } = await query(`${CLIENT_SQL} WHERE c.id = $1 GROUP BY c.id, a.name`, [clientId]);
  if (!rows[0]) throw notFound('Client');
  const payments = await query(
    `SELECT * FROM payments WHERE client_id = $1
     ORDER BY CASE type WHEN 'Initial' THEN 1 WHEN 'Remaining' THEN 2 ELSE 3 END, due_date`, [clientId]);
  res.json({ ...withBalance(rows[0]), payments: payments.rows });
});

app.post('/api/clients', async (req, res) => {
  const values = clientBody(req.body);
  await checkAgent(values[3]);
  const { rows } = await query(
    `INSERT INTO clients (name, phone, visa_type, agent_id, total_fee, sale_date, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, values);
  res.status(201).json(rows[0]);
});

app.put('/api/clients/:id', async (req, res) => {
  const values = clientBody(req.body);
  await checkAgent(values[3]);
  const { rows } = await query(
    `UPDATE clients SET name=$1, phone=$2, visa_type=$3, agent_id=$4, total_fee=$5, sale_date=$6, notes=$7
     WHERE id=$8 RETURNING *`, [...values, id(req.params.id)]);
  if (!rows[0]) throw notFound('Client');
  res.json(rows[0]);
});

app.delete('/api/clients/:id', async (req, res) => {
  const { rowCount } = await query('DELETE FROM clients WHERE id = $1', [id(req.params.id)]);
  if (!rowCount) throw notFound('Client');
  res.status(204).end();
});

// ---------- payments ----------
function paymentBody(body) {
  const type = text(body, 'type', { max: 20 });
  if (!PAYMENT_TYPES.includes(type)) throw bad('type must be Initial, Remaining or Insurance');
  const status = body.status ? String(body.status) : 'Pending';
  if (!PAYMENT_STATUS.includes(status)) throw bad('status must be Pending or Received');
  const amount = money(body, 'amount');
  const due = date(body, 'due_date');
  const received = status === 'Received' ? (date(body, 'received_date', { required: false }) || today()) : null;
  return [type, amount, due, status, received];
}

app.post('/api/clients/:id/payments', async (req, res) => {
  const clientId = id(req.params.id);
  const exists = await query('SELECT id FROM clients WHERE id = $1', [clientId]);
  if (!exists.rows[0]) throw notFound('Client');
  const { rows } = await query(
    `INSERT INTO payments (type, amount, due_date, status, received_date, client_id)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [...paymentBody(req.body), clientId]);
  res.status(201).json(rows[0]);
});

app.put('/api/payments/:id', async (req, res) => {
  const { rows } = await query(
    `UPDATE payments SET type=$1, amount=$2, due_date=$3, status=$4, received_date=$5
     WHERE id=$6 RETURNING *`, [...paymentBody(req.body), id(req.params.id)]);
  if (!rows[0]) throw notFound('Payment');
  res.json(rows[0]);
});

// Mark a payment as received (today, or the date sent)
app.patch('/api/payments/:id/receive', async (req, res) => {
  const received = date(req.body || {}, 'received_date', { required: false }) || today();
  const { rows } = await query(
    `UPDATE payments SET status='Received', received_date=$1 WHERE id=$2 RETURNING *`, [received, id(req.params.id)]);
  if (!rows[0]) throw notFound('Payment');
  res.json(rows[0]);
});

app.delete('/api/payments/:id', async (req, res) => {
  const { rowCount } = await query('DELETE FROM payments WHERE id = $1', [id(req.params.id)]);
  if (!rowCount) throw notFound('Payment');
  res.status(204).end();
});

// Pending payments, oldest due date first. ?days=7 limits to payments due within 7 days (overdue always included).
async function duePayments(limit, days) {
  const params = [today()];
  let extra = '';
  if (days !== undefined) {
    params.push(days);
    extra = `AND p.due_date <= ($1::date + $2::int)`;
  }
  params.push(limit);
  const { rows } = await query(
    `SELECT p.id, p.client_id, c.name AS client_name, c.phone AS client_phone, p.type, p.amount, p.due_date,
            (p.due_date < $1::date) AS overdue, ($1::date - p.due_date) AS days_late
     FROM payments p JOIN clients c ON c.id = p.client_id
     WHERE p.status = 'Pending' ${extra}
     ORDER BY p.due_date, p.id LIMIT $${params.length}`, params);
  return rows;
}

app.get('/api/payments/due', async (req, res) => {
  const days = req.query.days !== undefined ? Number(req.query.days) : undefined;
  if (days !== undefined && (!Number.isInteger(days) || days < 0 || days > 365)) throw bad('days must be 0 to 365');
  res.json(await duePayments(200, days));
});

// ---------- expenses ----------
function expenseBody(body) {
  return [
    text(body, 'title'),
    text(body, 'category', { max: 40 }),
    money(body, 'amount'),
    date(body, 'expense_date', { required: false }) || today(),
  ];
}

app.get('/api/expenses', async (req, res) => {
  const { start, end } = month(req.query.month);
  const { rows } = await query(
    'SELECT * FROM expenses WHERE expense_date >= $1 AND expense_date < $2 ORDER BY expense_date DESC, id DESC',
    [start, end]);
  res.json(rows);
});

app.post('/api/expenses', async (req, res) => {
  const { rows } = await query(
    'INSERT INTO expenses (title, category, amount, expense_date) VALUES ($1,$2,$3,$4) RETURNING *', expenseBody(req.body));
  res.status(201).json(rows[0]);
});

app.put('/api/expenses/:id', async (req, res) => {
  const { rows } = await query(
    'UPDATE expenses SET title=$1, category=$2, amount=$3, expense_date=$4 WHERE id=$5 RETURNING *',
    [...expenseBody(req.body), id(req.params.id)]);
  if (!rows[0]) throw notFound('Expense');
  res.json(rows[0]);
});

app.delete('/api/expenses/:id', async (req, res) => {
  const { rowCount } = await query('DELETE FROM expenses WHERE id = $1', [id(req.params.id)]);
  if (!rowCount) throw notFound('Expense');
  res.status(204).end();
});

// ---------- dashboard ----------
// Profit for the month = money received in the month - expenses in the month
app.get('/api/dashboard', async (req, res) => {
  const { month: m, start, end } = month(req.query.month);
  const [received, byType, expenses, sales, agents, pending] = await Promise.all([
    query(`SELECT COALESCE(SUM(amount),0) AS total, COUNT(*)::int AS count FROM payments
           WHERE status='Received' AND received_date >= $1 AND received_date < $2`, [start, end]),
    query(`SELECT type, COALESCE(SUM(amount),0) AS total FROM payments
           WHERE status='Received' AND received_date >= $1 AND received_date < $2 GROUP BY type`, [start, end]),
    query(`SELECT COALESCE(SUM(amount),0) AS total, COUNT(*)::int AS count FROM expenses
           WHERE expense_date >= $1 AND expense_date < $2`, [start, end]),
    query(`SELECT COALESCE(SUM(total_fee),0) AS total, COUNT(*)::int AS count FROM clients
           WHERE sale_date >= $1 AND sale_date < $2`, [start, end]),
    query(`SELECT a.id, a.name, COUNT(c.id)::int AS clients_count, COALESCE(SUM(c.total_fee),0) AS total_sales
           FROM agents a JOIN clients c ON c.agent_id = a.id AND c.sale_date >= $1 AND c.sale_date < $2
           GROUP BY a.id ORDER BY total_sales DESC`, [start, end]),
    query(`SELECT COALESCE(SUM(amount),0) AS total, COUNT(*)::int AS count FROM payments WHERE status='Pending'`),
  ]);
  const receivedTotal = received.rows[0].total;
  const expenseTotal = expenses.rows[0].total;
  const types = { Initial: 0, Remaining: 0, Insurance: 0 };
  byType.rows.forEach((r) => { types[r.type] = r.total; });
  res.json({
    month: m,
    received: receivedTotal,
    received_count: received.rows[0].count,
    received_by_type: types,
    expenses: expenseTotal,
    expenses_count: expenses.rows[0].count,
    profit: Math.round((receivedTotal - expenseTotal) * 100) / 100,
    sales: sales.rows[0].total,
    new_clients: sales.rows[0].count,
    sales_by_agent: agents.rows,
    pending_total: pending.rows[0].total,
    pending_count: pending.rows[0].count,
    payments_due: await duePayments(10, 7),
  });
});

// ---------- errors ----------
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

app.use((err, req, res, next) => {
  if (err instanceof ApiError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// ---------- start ----------
// On Vercel the app is exported. On a laptop or Render, "npm start" runs app.listen.
const PORT = process.env.PORT || 4000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;
