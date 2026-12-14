CREATE TABLE IF NOT EXISTS policy (
  id INTEGER PRIMARY KEY CHECK (id=1),
  paused INTEGER NOT NULL CHECK(paused IN(0,1)),
  credit_limit INTEGER NOT NULL CHECK(credit_limit BETWEEN 0 AND 100000),
  gas_limit_gwei INTEGER NOT NULL CHECK(gas_limit_gwei BETWEEN 0 AND 10000000000)
) STRICT;
INSERT OR IGNORE INTO policy VALUES(1,1,0,0);
CREATE TABLE IF NOT EXISTS usage (
  day INTEGER PRIMARY KEY,
  sessions INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  credits INTEGER NOT NULL DEFAULT 0 CHECK(credits>=0),
  gas_gwei INTEGER NOT NULL DEFAULT 0 CHECK(gas_gwei>=0)
) STRICT;
CREATE TABLE IF NOT EXISTS throttle (
  bucket TEXT PRIMARY KEY,
  start INTEGER NOT NULL,
  hits INTEGER NOT NULL CHECK(hits>0),
  expensive INTEGER NOT NULL CHECK(expensive>=0)
) WITHOUT ROWID, STRICT;
CREATE TABLE IF NOT EXISTS signatures (
  ref TEXT PRIMARY KEY REFERENCES holds(ref),
  digest TEXT NOT NULL CHECK(length(digest)=64),
  audio BLOB NOT NULL CHECK(length(audio) BETWEEN 1 AND 32768)
) WITHOUT ROWID, STRICT;
CREATE INDEX IF NOT EXISTS signatures_digest ON signatures(digest);
CREATE TABLE IF NOT EXISTS holds (
  ref TEXT PRIMARY KEY,
  day INTEGER NOT NULL,
  credits INTEGER NOT NULL CHECK(credits>=0),
  gas_gwei INTEGER NOT NULL CHECK(gas_gwei>=0)
) WITHOUT ROWID, STRICT;
CREATE TRIGGER IF NOT EXISTS take_hold BEFORE INSERT ON holds BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM policy, usage
    WHERE policy.id=1 AND policy.paused=0 AND usage.day=NEW.day
      AND NEW.credits+NEW.gas_gwei>0
      AND usage.credits+NEW.credits<=policy.credit_limit
      AND usage.gas_gwei+NEW.gas_gwei<=policy.gas_limit_gwei
  ) THEN RAISE(ABORT,'budget') END;
END;
CREATE TRIGGER IF NOT EXISTS charge_hold AFTER INSERT ON holds BEGIN
  UPDATE usage SET credits=credits+NEW.credits, gas_gwei=gas_gwei+NEW.gas_gwei WHERE day=NEW.day;
END;
CREATE TABLE IF NOT EXISTS etch_approvals (
  contract TEXT NOT NULL,
  dna TEXT NOT NULL,
  guest TEXT NOT NULL,
  recipe TEXT NOT NULL,
  expires_ms INTEGER NOT NULL,
  signer TEXT,
  nonce INTEGER,
  tx_hash TEXT,
  PRIMARY KEY(contract,dna),
  UNIQUE(signer,nonce)
) WITHOUT ROWID, STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS find_etch_hash ON etch_approvals(tx_hash) WHERE tx_hash IS NOT NULL;
