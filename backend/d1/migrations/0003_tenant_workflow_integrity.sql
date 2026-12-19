-- LDV Creator Network — tenant and workflow integrity
-- Applies after 0001_initial_schema.sql and 0002_role_membership_integrity.sql.
-- Defense-in-depth constraints; server-side authorization is still mandatory.

-- A project creator must hold an active organization-scoped brand or
-- campaign_manager membership in the same organization.
CREATE TRIGGER IF NOT EXISTS project_briefs_owner_insert
BEFORE INSERT ON project_briefs
WHEN NOT EXISTS (
  SELECT 1
  FROM role_memberships rm
  JOIN users u ON u.id = rm.user_id
  JOIN organizations o ON o.id = rm.organization_id
  WHERE rm.user_id = NEW.created_by
    AND rm.organization_id = NEW.organization_id
    AND rm.role IN ('brand', 'campaign_manager')
    AND rm.status = 'active'
    AND u.account_status = 'active'
    AND o.status = 'verified'
)
BEGIN
  SELECT RAISE(ABORT, 'project_creator_not_authorized_for_organization');
END;

CREATE TRIGGER IF NOT EXISTS project_briefs_owner_update
BEFORE UPDATE OF organization_id, created_by ON project_briefs
WHEN NOT EXISTS (
  SELECT 1
  FROM role_memberships rm
  JOIN users u ON u.id = rm.user_id
  JOIN organizations o ON o.id = rm.organization_id
  WHERE rm.user_id = NEW.created_by
    AND rm.organization_id = NEW.organization_id
    AND rm.role IN ('brand', 'campaign_manager')
    AND rm.status = 'active'
    AND u.account_status = 'active'
    AND o.status = 'verified'
)
BEGIN
  SELECT RAISE(ABORT, 'project_creator_not_authorized_for_organization');
END;

-- A creator may apply only with an approved profile, an active account,
-- an active global creator role, and a currently open published project.
CREATE TRIGGER IF NOT EXISTS project_applications_eligibility_insert
BEFORE INSERT ON project_applications
WHEN NOT EXISTS (
  SELECT 1
  FROM project_briefs p
  JOIN creator_profiles cp ON cp.id = NEW.creator_profile_id
  JOIN users u ON u.id = cp.owner_user_id
  JOIN role_memberships rm ON rm.user_id = u.id
  WHERE p.id = NEW.project_id
    AND p.status = 'published'
    AND p.published_at IS NOT NULL
    AND p.published_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')
    AND (p.closes_at IS NULL OR p.closes_at > strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    AND cp.profile_status = 'approved'
    AND u.account_status = 'active'
    AND rm.role = 'creator'
    AND rm.organization_id IS NULL
    AND rm.status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'creator_or_project_not_eligible');
END;

-- A campaign linked to a project must belong to the same organization.
CREATE TRIGGER IF NOT EXISTS campaigns_project_organization_insert
BEFORE INSERT ON campaigns
WHEN NEW.project_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM project_briefs p
   WHERE p.id = NEW.project_id
     AND p.organization_id = NEW.organization_id
 )
BEGIN
  SELECT RAISE(ABORT, 'campaign_project_organization_mismatch');
END;

CREATE TRIGGER IF NOT EXISTS campaigns_project_organization_update
BEFORE UPDATE OF project_id, organization_id ON campaigns
WHEN NEW.project_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM project_briefs p
   WHERE p.id = NEW.project_id
     AND p.organization_id = NEW.organization_id
 )
BEGIN
  SELECT RAISE(ABORT, 'campaign_project_organization_mismatch');
END;

-- A deliverable can only be created for a creator who is an accepted/active
-- member of the same campaign.
CREATE TRIGGER IF NOT EXISTS deliverables_campaign_member_insert
BEFORE INSERT ON deliverables
WHEN NOT EXISTS (
  SELECT 1 FROM campaign_members cm
  WHERE cm.campaign_id = NEW.campaign_id
    AND cm.creator_profile_id = NEW.creator_profile_id
    AND cm.status IN ('accepted', 'active')
)
BEGIN
  SELECT RAISE(ABORT, 'deliverable_creator_not_campaign_member');
END;

CREATE TRIGGER IF NOT EXISTS deliverables_campaign_member_update
BEFORE UPDATE OF campaign_id, creator_profile_id ON deliverables
WHEN NOT EXISTS (
  SELECT 1 FROM campaign_members cm
  WHERE cm.campaign_id = NEW.campaign_id
    AND cm.creator_profile_id = NEW.creator_profile_id
    AND cm.status IN ('accepted', 'active')
)
BEGIN
  SELECT RAISE(ABORT, 'deliverable_creator_not_campaign_member');
END;
