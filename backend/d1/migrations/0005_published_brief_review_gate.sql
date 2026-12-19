-- LDV Creator Network — require moderation after material published-brief edits.
-- Applies after migrations 0001 through 0004.
-- Brands must move a published brief back to review before changing its content.

CREATE TRIGGER IF NOT EXISTS published_project_content_requires_review
BEFORE UPDATE OF title, summary, eligibility, deliverables,
                 budget_min_minor, budget_max_minor, currency_code
ON project_briefs
WHEN OLD.status = 'published'
 AND NEW.status = 'published'
 AND (
   NEW.title IS NOT OLD.title
   OR NEW.summary IS NOT OLD.summary
   OR NEW.eligibility IS NOT OLD.eligibility
   OR NEW.deliverables IS NOT OLD.deliverables
   OR NEW.budget_min_minor IS NOT OLD.budget_min_minor
   OR NEW.budget_max_minor IS NOT OLD.budget_max_minor
   OR NEW.currency_code IS NOT OLD.currency_code
 )
BEGIN
  SELECT RAISE(ABORT, 'published_project_content_change_requires_review');
END;
