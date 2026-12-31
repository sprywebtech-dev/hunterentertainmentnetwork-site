-- Creates the table where every form message is saved (D1 database "hunterentertainmentnetwork-leads").
-- Apply with: npm run db:migrate   (not by pasting into the dashboard console, which leaves the migration unrecorded)
CREATE TABLE IF NOT EXISTS leads (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at   INTEGER NOT NULL,          -- Unix timestamp (seconds)
  form_name    TEXT,
  name         TEXT,
  email        TEXT NOT NULL,
  message      TEXT,
  manuscript   TEXT,                      -- file key in the R2 bucket hunterentertainmentnetwork-manuscripts
  page_url     TEXT,
  ip           TEXT,
  email_sent   INTEGER NOT NULL DEFAULT 0 -- 1 = Brevo accepted the email
);
CREATE INDEX IF NOT EXISTS idx_leads_ip_created ON leads (ip, created_at);
