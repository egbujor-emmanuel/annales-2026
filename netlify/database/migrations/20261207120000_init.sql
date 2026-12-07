CREATE TABLE cohort_entries (
  account_hash TEXT NOT NULL,
  year INTEGER NOT NULL,
  total INTEGER NOT NULL,
  production INTEGER NOT NULL,
  failed INTEGER NOT NULL,
  active_days INTEGER NOT NULL,
  longest_day_streak INTEGER NOT NULL,
  night_deploys INTEGER NOT NULL,
  sites INTEGER NOT NULL,
  redesigns INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (account_hash, year)
);

CREATE TABLE ai_cache (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  value JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shares (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE spend_ledger (
  id SERIAL PRIMARY KEY,
  kind TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  micro_usd INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX spend_ledger_created_at ON spend_ledger (created_at);
