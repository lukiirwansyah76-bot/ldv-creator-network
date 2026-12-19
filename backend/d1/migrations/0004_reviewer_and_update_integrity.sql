-- LDV Creator Network — reviewer publication gate and update-path integrity
-- Applies after migrations 0001 through 0003.
-- Defense in depth only; server-side authentication/authorization remains mandatory.

ALTER TABLE project_briefs ADD COLUMN reviewed_by TEXT REFERENCES users(id);
ALTER TABLE project_briefs ADD COLUMN reviewed_at TEXT;

-- A project may enter the published state only when an active LDV reviewer
-- or administrator is recorded as the reviewer.
CREATE TRIGGER IF NOT EXISTS project_publication_reviewer_insert
BEFORE INSERT ON project_briefs
WHEN NEW.status = 'published'
 AND (
   NEW.reviewed_by IS NULL
   OR NEW.reviewed_at IS NULL
   OR NOT EXISTS (
     SELECT 1 FROM role_memberships rm
     JOIN users u ON u.id = rm.user_id
     WHERE rm.user_id = NEW.reviewed_by
       AND rm.organization_id IS NULL
       AND rm.role IN ('reviewer', 'administrator')
       AND rm.status = 'active'
       AND u.account_status = 'active'
   )
 )
BEGIN
  SELECT RAISE(ABORT, 'project_publication_requires_active_reviewer');
END;

CREATE TRIGGER IF NOT EXISTS project_publication_reviewer_update
BEFORE UPDATE OF status, reviewed_by, reviewed_at ON project_briefs
WHEN NEW.status = 'published'
 AND (
   NEW.reviewed_by IS NULL
   OR NEW.reviewed_at IS NULL
   OR NOT EXISTS (
     SELECT 1 FROM role_memberships rm
     JOIN users u ON u.id = rm.user_id
     WHERE rm.user_id = NEW.reviewed_by
       AND rm.organization_id IS NULL
       AND rm.role IN ('reviewer', 'administrator')
       AND rm.status = 'active'
       AND u.account_status = 'active'
   )
 )
BEGIN
  SELECT RAISE(ABORT, 'project_publication_requires_active_reviewer');
END;

-- Re-check eligibility when an existing application is reassigned.
CREATE TRIGGER IF NOT EXISTS project_applications_eligibility_update
BEFORE UPDATE OF project_id, creator_profile_id ON project_applications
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

-- Only an eligible creator can be added as a campaign member.
CREATE TRIGGER IF NOT EXISTS campaign_members_creator_eligibility_insert
BEFORE INSERT ON campaign_members
WHEN NOT EXISTS (
  SELECT 1 FROM creator_profiles cp
  JOIN users u ON u.id = cp.owner_user_id
  JOIN role_memberships rm ON rm.user_id = u.id
  WHERE cp.id = NEW.creator_profile_id
    AND cp.profile_status = 'approved'
    AND u.account_status = 'active'
    AND rm.role = 'creator'
    AND rm.organization_id IS NULL
    AND rm.status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'campaign_member_creator_not_eligible');
END;

CREATE TRIGGER IF NOT EXISTS campaign_members_creator_eligibility_update
BEFORE UPDATE OF creator_profile_id ON campaign_members
WHEN NOT EXISTS (
  SELECT 1 FROM creator_profiles cp
  JOIN users u ON u.id = cp.owner_user_id
  JOIN role_memberships rm ON rm.user_id = u.id
  WHERE cp.id = NEW.creator_profile_id
    AND cp.profile_status = 'approved'
    AND u.account_status = 'active'
    AND rm.role = 'creator'
    AND rm.organization_id IS NULL
    AND rm.status = 'active'
)
BEGIN
  SELECT RAISE(ABORT, 'campaign_member_creator_not_eligible');
END;
