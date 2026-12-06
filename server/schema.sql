-- Visa Accounts Demo: tables (PostgreSQL)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agents (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  phone      VARCHAR(30),
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clients (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  phone      VARCHAR(30),
  visa_type  VARCHAR(60) NOT NULL,
  agent_id   INTEGER REFERENCES agents(id) ON DELETE SET NULL,
  total_fee  NUMERIC(12,2) NOT NULL CHECK (total_fee >= 0),
  sale_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  notes      VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id            SERIAL PRIMARY KEY,
  client_id     INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  type          VARCHAR(20) NOT NULL CHECK (type IN ('Initial','Remaining','Insurance')),
  amount        NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  due_date      DATE NOT NULL,
  status        VARCHAR(10) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Received')),
  received_date DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((status = 'Received' AND received_date IS NOT NULL) OR (status = 'Pending' AND received_date IS NULL))
);

CREATE TABLE IF NOT EXISTS expenses (
  id           SERIAL PRIMARY KEY,
  title        VARCHAR(100) NOT NULL,
  category     VARCHAR(40) NOT NULL,
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clients_agent ON clients(agent_id);
CREATE INDEX IF NOT EXISTS idx_payments_client ON payments(client_id);
CREATE INDEX IF NOT EXISTS idx_payments_received ON payments(status, received_date);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
