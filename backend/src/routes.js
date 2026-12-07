// The banking API: accounts, deposits, withdrawals and transfers.
const express = require('express');
const { pool, withTransaction } = require('./db');

const router = express.Router();

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Amounts are kept as strings so no money is lost to floating-point rounding.
function parseAmount(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text) || Number(text) <= 0) {
    throw new ApiError(400, 'Amount must be a positive number with up to 2 decimals.');
  }
  if (Number(text) > 1000000) {
    throw new ApiError(400, 'Amount cannot be more than 1,000,000.');
  }
  return text;
}

function reference(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase()}`;
}

const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

const ACCOUNT_FIELDS = `
  a.id, a.account_number, a.account_type, a.currency, a.balance, a.status, a.created_at,
  c.id AS customer_id, c.full_name AS customer_name, c.email AS customer_email`;

async function findAccount(client, id, lock = false) {
  const column = /^\d+$/.test(String(id)) ? 'a.id' : 'a.account_number';
  const { rows } = await client.query(
    `SELECT ${ACCOUNT_FIELDS} FROM accounts a JOIN customers c ON c.id = a.customer_id
     WHERE ${column} = $1 ${lock ? 'FOR UPDATE OF a' : ''}`,
    [String(id).trim()],
  );
  if (!rows[0]) throw new ApiError(404, `Account ${id} was not found.`);
  return rows[0];
}

// Summary for the dashboard cards.
router.get('/summary', wrap(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM customers)::int AS customers,
      (SELECT COUNT(*) FROM accounts)::int AS accounts,
      (SELECT COALESCE(SUM(balance), 0) FROM accounts) AS total_deposits,
      (SELECT COUNT(*) FROM transactions WHERE created_at >= CURRENT_DATE)::int AS transactions_today`);
  res.json(rows[0]);
}));

router.get('/customers', wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM customers ORDER BY id');
  res.json(rows);
}));

router.get('/accounts', wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${ACCOUNT_FIELDS} FROM accounts a JOIN customers c ON c.id = a.customer_id ORDER BY a.id`,
  );
  res.json(rows);
}));

router.get('/accounts/:id', wrap(async (req, res) => {
  res.json(await findAccount(pool, req.params.id));
}));

router.get('/accounts/:id/transactions', wrap(async (req, res) => {
  const account = await findAccount(pool, req.params.id);
  const { rows } = await pool.query(
    'SELECT * FROM transactions WHERE account_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50',
    [account.id],
  );
  res.json(rows);
}));

// Open a new account (and the customer, if this email is new).
router.post('/accounts', wrap(async (req, res) => {
  const fullName = String(req.body.full_name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim() || null;
  const type = String(req.body.account_type || 'checking');
  const opening = req.body.opening_deposit ? parseAmount(req.body.opening_deposit) : null;
  if (fullName.length < 2) throw new ApiError(400, 'Full name is required.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError(400, 'A valid email is required.');
  if (!['checking', 'savings', 'business'].includes(type)) throw new ApiError(400, 'Account type must be checking, savings or business.');

  const account = await withTransaction(async (client) => {
    const customer = await client.query(
      `INSERT INTO customers (full_name, email, phone) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
       RETURNING id`,
      [fullName, email, phone],
    );
    const created = await client.query(
      `INSERT INTO accounts (account_number, customer_id, account_type, balance)
       VALUES ('TMP-' || LEFT(md5(random()::text), 12), $1, $2, COALESCE($3::numeric, 0)) RETURNING id`,
      [customer.rows[0].id, type, opening],
    );
    const id = created.rows[0].id;
    await client.query(
      `UPDATE accounts SET account_number = 'LTF-1000-' || LPAD(id::text, 4, '0') WHERE id = $1`,
      [id],
    );
    if (opening) {
      await client.query(
        `INSERT INTO transactions (account_id, type, amount, balance_after, description, reference)
         VALUES ($1, 'deposit', $2, $2, 'Opening deposit', $3)`,
        [id, opening, reference('OPEN')],
      );
    }
    return findAccount(client, id);
  });
  res.status(201).json(account);
}));

async function move(req, res, kind) {
  const amount = parseAmount(req.body.amount);
  const description = String(req.body.description || '').trim().slice(0, 200)
    || (kind === 'deposit' ? 'Cash deposit' : 'Cash withdrawal');
  const result = await withTransaction(async (client) => {
    const account = await findAccount(client, req.params.id, true);
    const sign = kind === 'deposit' ? '+' : '-';
    if (kind === 'withdrawal') {
      const { rows } = await client.query('SELECT $1::numeric > $2::numeric AS short', [amount, account.balance]);
      if (rows[0].short) throw new ApiError(400, 'Insufficient funds.');
    }
    const updated = await client.query(
      `UPDATE accounts SET balance = balance ${sign} $1::numeric WHERE id = $2 RETURNING balance`,
      [amount, account.id],
    );
    const ref = reference(kind === 'deposit' ? 'DEP' : 'WDR');
    await client.query(
      `INSERT INTO transactions (account_id, type, amount, balance_after, description, reference)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [account.id, kind, amount, updated.rows[0].balance, description, ref],
    );
    return { account_number: account.account_number, type: kind, amount, balance: updated.rows[0].balance, reference: ref };
  });
  res.status(201).json(result);
}

router.post('/accounts/:id/deposit', wrap((req, res) => move(req, res, 'deposit')));
router.post('/accounts/:id/withdraw', wrap((req, res) => move(req, res, 'withdrawal')));

// Transfer money between two accounts in one database transaction.
router.post('/transfers', wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount);
  const from = String(req.body.from_account || '').trim();
  const to = String(req.body.to_account || '').trim();
  const description = String(req.body.description || '').trim().slice(0, 200) || 'Transfer';
  if (!from || !to) throw new ApiError(400, 'Both from_account and to_account are required.');

  const result = await withTransaction(async (client) => {
    const source = await findAccount(client, from, true);
    const target = await findAccount(client, to, true);
    if (source.id === target.id) throw new ApiError(400, 'You cannot transfer to the same account.');
    const { rows } = await client.query('SELECT $1::numeric > $2::numeric AS short', [amount, source.balance]);
    if (rows[0].short) throw new ApiError(400, 'Insufficient funds.');

    const ref = reference('TRF');
    const debit = await client.query(
      'UPDATE accounts SET balance = balance - $1::numeric WHERE id = $2 RETURNING balance', [amount, source.id]);
    const credit = await client.query(
      'UPDATE accounts SET balance = balance + $1::numeric WHERE id = $2 RETURNING balance', [amount, target.id]);
    await client.query(
      `INSERT INTO transactions (account_id, type, amount, balance_after, description, reference) VALUES
       ($1, 'transfer_out', $3, $4, $7, $8), ($2, 'transfer_in', $3, $5, $6, $8)`,
      [source.id, target.id, amount, debit.rows[0].balance, credit.rows[0].balance,
        `${description} from ${source.account_number}`, `${description} to ${target.account_number}`, ref],
    );
    return {
      reference: ref,
      amount,
      from: { account_number: source.account_number, balance: debit.rows[0].balance },
      to: { account_number: target.account_number, balance: credit.rows[0].balance },
    };
  });
  res.status(201).json(result);
}));

module.exports = { router, ApiError };
