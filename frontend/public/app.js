// LionTech Finance Corp web app. Every request goes to /api, which Nginx forwards to the backend tier.
const money = (value) => Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const $ = (selector) => document.querySelector(selector);
let accounts = [];
let selected = null;

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

function banner(message, kind = 'ok') {
  const el = $('#banner');
  el.textContent = message;
  el.className = `banner ${kind}`;
  el.hidden = false;
  clearTimeout(banner.timer);
  banner.timer = setTimeout(() => { el.hidden = true; }, 6000);
}

function setTier(id, up) {
  $(id).className = up ? 'up' : 'down';
}

async function checkHealth() {
  try {
    const health = await api('/health');
    setTier('#tier-api', true);
    setTier('#tier-db', health.database === 'up');
    $('#container').textContent = health.container;
  } catch (error) {
    setTier('#tier-api', false);
    setTier('#tier-db', false);
  }
}

async function loadSummary() {
  const s = await api('/summary');
  $('#sum-deposits').textContent = money(s.total_deposits);
  $('#sum-accounts').textContent = s.accounts;
  $('#sum-customers').textContent = s.customers;
  $('#sum-today').textContent = s.transactions_today;
}

function cell(text, className) {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

async function loadAccounts() {
  accounts = await api('/accounts');
  const body = $('#accounts');
  body.replaceChildren();
  for (const account of accounts) {
    const tr = document.createElement('tr');
    tr.tabIndex = 0;
    if (account.id === selected) tr.classList.add('selected');
    const type = cell('');
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = account.account_type;
    type.append(tag);
    tr.append(cell(account.account_number), cell(account.customer_name), type, cell(money(account.balance), 'num'));
    tr.addEventListener('click', () => showAccount(account.id));
    tr.addEventListener('keydown', (event) => { if (event.key === 'Enter') showAccount(account.id); });
    body.append(tr);
  }
  for (const select of document.querySelectorAll('.account-select')) {
    const current = select.value;
    select.replaceChildren(...accounts.map((a) => new Option(`${a.account_number} · ${a.customer_name} (${money(a.balance)})`, a.account_number)));
    if (current) select.value = current;
  }
  const to = document.querySelector('#transfer-form [name=to_account]');
  if (!to.dataset.touched && accounts[1]) to.value = accounts[1].account_number;
}

async function showAccount(id) {
  selected = id;
  const account = accounts.find((a) => a.id === id);
  const history = await api(`/accounts/${id}/transactions`);
  $('#detail').hidden = false;
  $('#detail-title').textContent = `${account.account_number} · ${account.customer_name} · ${money(account.balance)}`;
  $('#history').replaceChildren(...history.map((t) => {
    const li = document.createElement('li');
    const left = document.createElement('div');
    left.textContent = t.description || t.type;
    const meta = document.createElement('small');
    meta.textContent = `${new Date(t.created_at).toLocaleString()} · ${t.reference || ''}`;
    left.append(meta);
    const credit = t.type === 'deposit' || t.type === 'transfer_in';
    const right = document.createElement('div');
    right.className = `num ${credit ? 'credit' : 'debit'}`;
    right.textContent = `${credit ? '+' : '−'}${money(t.amount)}`;
    const after = document.createElement('small');
    after.textContent = `Balance ${money(t.balance_after)}`;
    right.append(after);
    li.append(left, right);
    return li;
  }));
  document.querySelectorAll('#accounts tr').forEach((tr, i) => tr.classList.toggle('selected', accounts[i]?.id === id));
}

async function refresh() {
  try {
    await Promise.all([checkHealth(), loadSummary(), loadAccounts()]);
    if (selected) await showAccount(selected);
  } catch (error) {
    banner(`Could not reach the API: ${error.message}`, 'error');
  }
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

document.querySelector('#transfer-form [name=to_account]').addEventListener('change', (e) => { e.target.dataset.touched = '1'; });

$('#transfer-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await api('/transfers', { method: 'POST', body: JSON.stringify(formData(event.target)) });
    banner(`Transfer ${result.reference}: ${money(result.amount)} sent from ${result.from.account_number} to ${result.to.account_number}.`);
    event.target.amount.value = '';
    event.target.description.value = '';
    await refresh();
  } catch (error) { banner(error.message, 'error'); }
});

$('#cash-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const action = event.submitter?.value || 'deposit';
  const data = formData(event.target);
  try {
    const result = await api(`/accounts/${encodeURIComponent(data.account)}/${action}`, { method: 'POST', body: JSON.stringify({ amount: data.amount }) });
    banner(`${action === 'deposit' ? 'Deposited' : 'Withdrew'} ${money(result.amount)}. New balance: ${money(result.balance)}.`);
    event.target.amount.value = '';
    await refresh();
  } catch (error) { banner(error.message, 'error'); }
});

$('#open-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const account = await api('/accounts', { method: 'POST', body: JSON.stringify(formData(event.target)) });
    banner(`Account ${account.account_number} opened for ${account.customer_name}.`);
    event.target.reset();
    await refresh();
  } catch (error) { banner(error.message, 'error'); }
});

$('#refresh').addEventListener('click', refresh);
refresh();
setInterval(checkHealth, 10000);
