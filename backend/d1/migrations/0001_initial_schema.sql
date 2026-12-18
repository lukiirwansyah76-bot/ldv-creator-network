-- LDV Creator Network — initial D1 schema
-- DESIGN/MIGRATION FILE ONLY. Do not execute against production until security review,
-- authentication design, privacy terms, backups, and role-isolation tests are complete.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT,
  account_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (account_status IN ('pending','active','suspended','closed')),
  email_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  organization_type TEXT NOT NULL
    CHECK (organization_type IN ('brand','agency','commerce_partner','other')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','verified','suspended','closed')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS role_memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  organization_id TEXT REFERENCES organizations(id),
  role TEXT NOT NULL
    CHECK (role IN ('creator','brand','campaign_manager','reviewer','finance_operator','administrator')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','active','revoked')),
  granted_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(user_id, organization_id, role)
);

CREATE TABLE IF NOT EXISTS creator_profiles (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  public_name TEXT NOT NULL,
  country_code TEXT,
  bio TEXT,
  primary_language TEXT,
  profile_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (profile_status IN ('draft','submitted','approved','rejected','hidden')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS portfolio_items (
  id TEXT PRIMARY KEY,
  creator_profile_id TEXT NOT NULL REFERENCES creator_profiles(id),
  title TEXT NOT NULL,
  description TEXT,
  asset_url TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('image','video','document','external_link')),
  rights_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (rights_confirmed IN (0,1)),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public','removed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS project_briefs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  eligibility TEXT,
  deliverables TEXT,
  budget_min_minor INTEGER CHECK (budget_min_minor IS NULL OR budget_min_minor >= 0),
  budget_max_minor INTEGER CHECK (budget_max_minor IS NULL OR budget_max_minor >= 0),
  currency_code TEXT,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','review','published','paused','closed')),
  published_at TEXT,
  closes_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (budget_min_minor IS NULL OR budget_max_minor IS NULL OR budget_max_minor >= budget_min_minor),
  UNIQUE(id, organization_id)
);

CREATE TABLE IF NOT EXISTS project_applications (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES project_briefs(id),
  creator_profile_id TEXT NOT NULL REFERENCES creator_profiles(id),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','screening','shortlisted','rejected','withdrawn','selected')),
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(project_id, creator_profile_id)
);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  project_id TEXT REFERENCES project_briefs(id),
  manager_id TEXT REFERENCES users(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed','awaiting_agreement','confirmed','in_progress','review','completed','cancelled')),
  start_at TEXT,
  end_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(id, organization_id),
  FOREIGN KEY (project_id, organization_id)
    REFERENCES project_briefs(id, organization_id)
);

CREATE TABLE IF NOT EXISTS campaign_members (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  creator_profile_id TEXT NOT NULL REFERENCES creator_profiles(id),
  responsibility TEXT,
  status TEXT NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited','accepted','active','completed','removed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(campaign_id, creator_profile_id)
);

CREATE TABLE IF NOT EXISTS deliverables (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id),
  creator_profile_id TEXT NOT NULL REFERENCES creator_profiles(id),
  title TEXT NOT NULL,
  submission_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','submitted','revision_requested','approved','archived')),
  feedback TEXT,
  usage_rights TEXT,
  submitted_at TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (campaign_id, creator_profile_id)
    REFERENCES campaign_members(campaign_id, creator_profile_id)
);

CREATE TABLE IF NOT EXISTS agreements (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES project_briefs(id),
  campaign_id TEXT REFERENCES campaigns(id),
  version INTEGER NOT NULL CHECK (version > 0),
  document_url TEXT NOT NULL,
  terms_hash TEXT NOT NULL,
  accepted_by TEXT REFERENCES users(id),
  accepted_at TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','superseded','cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK ((project_id IS NOT NULL) <> (campaign_id IS NOT NULL)),
  UNIQUE(project_id, version),
  UNIQUE(campaign_id, version)
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  campaign_id TEXT REFERENCES campaigns(id),
  invoice_number TEXT NOT NULL UNIQUE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','issued','partially_paid','paid','void','overdue')),
  due_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (campaign_id, organization_id)
    REFERENCES campaigns(id, organization_id)
);

CREATE TABLE IF NOT EXISTS payout_records (
  id TEXT PRIMARY KEY,
  creator_profile_id TEXT NOT NULL REFERENCES creator_profiles(id),
  invoice_id TEXT REFERENCES invoices(id),
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
  currency_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','processing','paid','failed','cancelled')),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  notice_version TEXT NOT NULL,
  purpose TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('granted','withdrawn','declined')),
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  event_type TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  previous_state TEXT,
  new_state TEXT,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- SQLite treats NULL values as distinct in UNIQUE constraints; global roles need their own guard.
CREATE UNIQUE INDEX IF NOT EXISTS uq_role_memberships_global
  ON role_memberships(user_id, role)
  WHERE organization_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_role_memberships_user_status ON role_memberships(user_id, status);
CREATE INDEX IF NOT EXISTS idx_role_memberships_org_role ON role_memberships(organization_id, role, status);
CREATE INDEX IF NOT EXISTS idx_creator_profiles_status ON creator_profiles(profile_status);
CREATE INDEX IF NOT EXISTS idx_portfolio_creator_visibility ON portfolio_items(creator_profile_id, visibility);
CREATE INDEX IF NOT EXISTS idx_projects_status_publish ON project_briefs(status, published_at);
CREATE INDEX IF NOT EXISTS idx_projects_org_status ON project_briefs(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_project_status ON project_applications(project_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_creator_created ON project_applications(creator_profile_id, created_at);
CREATE INDEX IF NOT EXISTS idx_campaigns_org_status ON campaigns(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_members_creator ON campaign_members(creator_profile_id, status);
CREATE INDEX IF NOT EXISTS idx_deliverables_campaign_status ON deliverables(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_org_status ON invoices(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_payout_creator_status ON payout_records(creator_profile_id, status);
CREATE INDEX IF NOT EXISTS idx_consent_user_time ON consent_records(user_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_audit_target_time ON audit_events(target_type, target_id, created_at);

-- Keep invoice-linked payouts internally consistent. An invoice may fund multiple
-- creator payouts; these checks validate each payout, not the aggregate invoice total.
CREATE TRIGGER IF NOT EXISTS payout_invoice_consistency_insert
BEFORE INSERT ON payout_records
WHEN NEW.invoice_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM invoices i
    WHERE i.id = NEW.invoice_id
      AND i.currency_code = NEW.currency_code
      AND (i.campaign_id IS NULL OR EXISTS (
        SELECT 1 FROM campaign_members cm
        WHERE cm.campaign_id = i.campaign_id
          AND cm.creator_profile_id = NEW.creator_profile_id
      ))
  ) THEN RAISE(ABORT, 'payout invoice currency or campaign membership mismatch') END;
END;

CREATE TRIGGER IF NOT EXISTS payout_invoice_consistency_update
BEFORE UPDATE OF invoice_id, creator_profile_id, currency_code ON payout_records
WHEN NEW.invoice_id IS NOT NULL
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM invoices i
    WHERE i.id = NEW.invoice_id
      AND i.currency_code = NEW.currency_code
      AND (i.campaign_id IS NULL OR EXISTS (
        SELECT 1 FROM campaign_members cm
        WHERE cm.campaign_id = i.campaign_id
          AND cm.creator_profile_id = NEW.creator_profile_id
      ))
  ) THEN RAISE(ABORT, 'payout invoice currency or campaign membership mismatch') END;
END;

CREATE TRIGGER IF NOT EXISTS invoice_update_preserves_payout_consistency
BEFORE UPDATE OF campaign_id, organization_id, currency_code ON invoices
WHEN EXISTS (
  SELECT 1 FROM payout_records p
  WHERE p.invoice_id = OLD.id
    AND (
      p.currency_code <> NEW.currency_code
      OR (NEW.campaign_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM campaign_members cm
        WHERE cm.campaign_id = NEW.campaign_id
          AND cm.creator_profile_id = p.creator_profile_id
      ))
    )
)
BEGIN
  SELECT RAISE(ABORT, 'invoice update conflicts with existing payouts');
END;

-- Prevent mutation of audit history through ordinary SQL paths.
CREATE TRIGGER IF NOT EXISTS audit_events_no_update
BEFORE UPDATE ON audit_events BEGIN
  SELECT RAISE(ABORT, 'audit_events are append-only');
END;
CREATE TRIGGER IF NOT EXISTS audit_events_no_delete
BEFORE DELETE ON audit_events BEGIN
  SELECT RAISE(ABORT, 'audit_events are append-only');
END;
