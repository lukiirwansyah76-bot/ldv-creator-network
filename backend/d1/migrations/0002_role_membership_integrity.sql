-- LDV Creator Network — role membership integrity
-- Applies after 0001_initial_schema.sql.
-- Design/staging candidate only; do not apply to production.
--
-- Phase 1 role scope contract:
--   Global: creator, reviewer, administrator
--   Organization-scoped: brand, campaign_manager
--   finance_operator: reserved; not enabled in Phase 1.

CREATE UNIQUE INDEX IF NOT EXISTS uq_role_memberships_global
ON role_memberships(user_id, role)
WHERE organization_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_role_memberships_organization
ON role_memberships(user_id, organization_id, role)
WHERE organization_id IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS role_memberships_scope_insert
BEFORE INSERT ON role_memberships
WHEN
  (NEW.role IN ('creator', 'reviewer', 'administrator') AND NEW.organization_id IS NOT NULL)
  OR
  (NEW.role IN ('brand', 'campaign_manager') AND NEW.organization_id IS NULL)
  OR
  (NEW.role = 'finance_operator')
BEGIN
  SELECT RAISE(ABORT, 'invalid_role_scope');
END;

CREATE TRIGGER IF NOT EXISTS role_memberships_scope_update
BEFORE UPDATE OF role, organization_id ON role_memberships
WHEN
  (NEW.role IN ('creator', 'reviewer', 'administrator') AND NEW.organization_id IS NOT NULL)
  OR
  (NEW.role IN ('brand', 'campaign_manager') AND NEW.organization_id IS NULL)
  OR
  (NEW.role = 'finance_operator')
BEGIN
  SELECT RAISE(ABORT, 'invalid_role_scope');
END;
