-- LionTech Finance Corp: database tier (PostgreSQL)
-- Scripts in /docker-entrypoint-initdb.d run once, the first time the data volume is created.

CREATE TABLE customers (
    id          SERIAL PRIMARY KEY,
    full_name   VARCHAR(120) NOT NULL,
    email       VARCHAR(160) NOT NULL UNIQUE,
    phone       VARCHAR(40),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE accounts (
    id              SERIAL PRIMARY KEY,
    account_number  VARCHAR(20) NOT NULL UNIQUE,
    customer_id     INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    account_type    VARCHAR(20) NOT NULL CHECK (account_type IN ('checking', 'savings', 'business')),
    currency        CHAR(3) NOT NULL DEFAULT 'USD',
    balance         NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    status          VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE transactions (
    id             SERIAL PRIMARY KEY,
    account_id     INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    type           VARCHAR(20) NOT NULL CHECK (type IN ('deposit', 'withdrawal', 'transfer_in', 'transfer_out')),
    amount         NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    balance_after  NUMERIC(14, 2) NOT NULL,
    description    VARCHAR(200),
    reference      VARCHAR(40),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_transactions_account ON transactions (account_id, created_at DESC);
CREATE INDEX idx_accounts_customer ON accounts (customer_id);
