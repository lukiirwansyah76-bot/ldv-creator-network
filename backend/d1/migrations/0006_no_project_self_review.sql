-- LDV Creator Network — prohibit self-review of project briefs.
-- Applies after migrations 0001 through 0005.
-- A reviewer/admin cannot approve a project they personally created.

CREATE TRIGGER IF NOT EXISTS project_publication_no_self_review_insert
BEFORE INSERT ON project_briefs
WHEN NEW.status = 'published'
 AND NEW.reviewed_by IS NOT NULL
 AND NEW.reviewed_by = NEW.created_by
BEGIN
  SELECT RAISE(ABORT, 'project_self_review_not_allowed');
END;

CREATE TRIGGER IF NOT EXISTS project_publication_no_self_review_update
BEFORE UPDATE OF status, reviewed_by, reviewed_at, created_by ON project_briefs
WHEN NEW.status = 'published'
 AND NEW.reviewed_by IS NOT NULL
 AND NEW.reviewed_by = NEW.created_by
BEGIN
  SELECT RAISE(ABORT, 'project_self_review_not_allowed');
END;
