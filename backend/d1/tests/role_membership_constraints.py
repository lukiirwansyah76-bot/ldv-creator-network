#!/usr/bin/env python3
"""Local SQLite regression tests for LDV Creator Network database constraints.

Run from the repository root:
  python3 -m unittest backend/d1/tests/role_membership_constraints.py
No remote D1 database is accessed.
"""
from pathlib import Path
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[3]
MIGRATIONS = ROOT / "backend" / "d1" / "migrations"


class RoleMembershipConstraintsTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        for migration in sorted(MIGRATIONS.glob("*.sql")):
            self.db.executescript(migration.read_text())
        self.db.execute(
            "INSERT INTO users (id, email, account_status) VALUES ('u1', 'u1@example.test', 'active')"
        )
        self.db.execute(
            "INSERT INTO users (id, email, account_status) VALUES ('u2', 'u2@example.test', 'active')"
        )
        self.db.execute(
            "INSERT INTO users (id, email, account_status) VALUES ('u3', 'u3@example.test', 'active')"
        )
        self.insert_role("reviewer1", "u3", "reviewer")
        self.db.execute(
            "INSERT INTO organizations (id, name, organization_type, status, created_by) "
            "VALUES ('org1', 'Brand One', 'brand', 'verified', 'u1')"
        )
        self.db.execute(
            "INSERT INTO organizations (id, name, organization_type, status, created_by) "
            "VALUES ('org2', 'Brand Two', 'brand', 'verified', 'u2')"
        )

    def tearDown(self):
        self.db.close()

    def insert_role(self, role_id, user_id, role, organization_id=None):
        self.db.execute(
            "INSERT INTO role_memberships (id, user_id, organization_id, role, status) "
            "VALUES (?, ?, ?, ?, 'active')",
            (role_id, user_id, organization_id, role),
        )

    def add_project(self, project_id="p1", organization_id="org1", created_by="u1",
                    status="published", closes_at=None):
        self.db.execute(
            """INSERT INTO project_briefs
               (id, organization_id, created_by, title, summary, status, published_at, closes_at,
                reviewed_by, reviewed_at)
               VALUES (?, ?, ?, 'Project', 'Brief', ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'), ?,
                       'u3', strftime('%Y-%m-%dT%H:%M:%fZ','now'))""",
            (project_id, organization_id, created_by, status, closes_at),
        )

    def add_creator_profile(self, profile_id="cp1", owner="u1", status="approved"):
        self.db.execute(
            "INSERT INTO creator_profiles (id, owner_user_id, public_name, profile_status) "
            "VALUES (?, ?, ?, ?)",
            (profile_id, owner, profile_id, status),
        )

    def test_duplicate_global_role_is_rejected(self):
        self.insert_role("r1", "u1", "creator")
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_role("r2", "u1", "creator")

    def test_duplicate_organization_role_is_rejected(self):
        self.insert_role("r1", "u1", "brand", "org1")
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert_role("r2", "u1", "brand", "org1")

    def test_same_role_in_two_organizations_is_allowed(self):
        self.insert_role("r1", "u1", "brand", "org1")
        self.insert_role("r2", "u1", "brand", "org2")
        count = self.db.execute(
            "SELECT COUNT(*) FROM role_memberships WHERE user_id='u1' AND role='brand'"
        ).fetchone()[0]
        self.assertEqual(count, 2)

    def test_global_role_cannot_be_organization_scoped(self):
        with self.assertRaisesRegex(sqlite3.IntegrityError, "invalid_role_scope"):
            self.insert_role("r1", "u1", "administrator", "org1")

    def test_organization_role_cannot_be_global(self):
        with self.assertRaisesRegex(sqlite3.IntegrityError, "invalid_role_scope"):
            self.insert_role("r1", "u1", "brand")

    def test_finance_operator_is_reserved_in_phase_one(self):
        with self.assertRaisesRegex(sqlite3.IntegrityError, "invalid_role_scope"):
            self.insert_role("r1", "u1", "finance_operator")

    def test_role_scope_cannot_be_changed_to_invalid_state(self):
        self.insert_role("r1", "u1", "creator")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "invalid_role_scope"):
            self.db.execute(
                "UPDATE role_memberships SET organization_id='org1' WHERE id='r1'"
            )

    def test_brand_cannot_publish_without_reviewer_approval(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "project_publication_requires_active_reviewer"):
            self.db.execute(
                """INSERT INTO project_briefs
                   (id,organization_id,created_by,title,summary,status,published_at)
                   VALUES ('p-no-review','org1','u1','Project','Brief','published',
                           strftime('%Y-%m-%dT%H:%M:%fZ','now'))"""
            )

    def test_active_reviewer_can_publish_for_verified_organization(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.add_project()
        status = self.db.execute(
            "SELECT status FROM project_briefs WHERE id='p1'"
        ).fetchone()[0]
        self.assertEqual(status, "published")

    def test_published_project_content_change_requires_review(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.add_project()
        with self.assertRaisesRegex(sqlite3.IntegrityError, "published_project_content_change_requires_review"):
            self.db.execute(
                "UPDATE project_briefs SET title='Changed title' WHERE id='p1'"
            )

    def test_published_project_can_be_sent_back_to_review_before_edit(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.add_project()
        self.db.execute(
            "UPDATE project_briefs SET status='review', reviewed_by=NULL, reviewed_at=NULL "
            "WHERE id='p1'"
        )
        self.db.execute(
            "UPDATE project_briefs SET title='Revised title' WHERE id='p1'"
        )
        row = self.db.execute(
            "SELECT title,status FROM project_briefs WHERE id='p1'"
        ).fetchone()
        self.assertEqual(row, ("Revised title", "review"))

    def test_project_owner_update_requires_active_brand_role(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("brand2", "u2", "brand", "org2")
        self.add_project()
        with self.assertRaisesRegex(sqlite3.IntegrityError, "project_creator_not_authorized"):
            self.db.execute(
                "UPDATE project_briefs SET organization_id='org2', created_by='u1' WHERE id='p1'"
            )

    def test_project_creator_cannot_self_review_even_with_reviewer_role(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("reviewer-u1", "u1", "reviewer")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "project_self_review_not_allowed"):
            self.db.execute(
                """INSERT INTO project_briefs
                   (id,organization_id,created_by,title,summary,status,published_at,
                    reviewed_by,reviewed_at)
                   VALUES ('p-self','org1','u1','Project','Brief','published',
                           strftime('%Y-%m-%dT%H:%M:%fZ','now'),'u1',
                           strftime('%Y-%m-%dT%H:%M:%fZ','now'))"""
            )

    def test_project_creator_cannot_be_set_as_reviewer_on_update(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("reviewer-u1", "u1", "reviewer")
        self.add_project()
        with self.assertRaisesRegex(sqlite3.IntegrityError, "project_self_review_not_allowed"):
            self.db.execute(
                "UPDATE project_briefs SET reviewed_by='u1' WHERE id='p1'"
            )

    def test_project_creator_must_be_active_member_of_own_organization(self):
        self.insert_role("r1", "u1", "brand", "org1")
        self.add_project()
        with self.assertRaisesRegex(sqlite3.IntegrityError, "project_creator_not_authorized"):
            self.add_project("p2", "org2", "u1")

    def test_project_creator_membership_must_be_active(self):
        self.db.execute(
            "INSERT INTO role_memberships (id,user_id,organization_id,role,status) "
            "VALUES ('r1','u1','org1','brand','revoked')"
        )
        with self.assertRaisesRegex(sqlite3.IntegrityError, "project_creator_not_authorized"):
            self.add_project()

    def test_application_requires_active_creator_and_approved_profile(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("creator1", "u2", "creator")
        self.add_project()
        self.add_creator_profile("cp2", "u2")
        self.db.execute(
            "INSERT INTO project_applications (id,project_id,creator_profile_id) "
            "VALUES ('app1','p1','cp2')"
        )

    def test_application_rejects_unpublished_project(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("creator1", "u2", "creator")
        self.add_project(status="draft")
        self.add_creator_profile("cp2", "u2")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "creator_or_project_not_eligible"):
            self.db.execute(
                "INSERT INTO project_applications (id,project_id,creator_profile_id) "
                "VALUES ('app1','p1','cp2')"
            )

    def test_application_rejects_expired_project(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("creator1", "u2", "creator")
        self.add_project(closes_at="2000-01-01T00:00:00.000Z")
        self.add_creator_profile("cp2", "u2")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "creator_or_project_not_eligible"):
            self.db.execute(
                "INSERT INTO project_applications (id,project_id,creator_profile_id) "
                "VALUES ('app1','p1','cp2')"
            )

    def test_application_rejects_unapproved_profile(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("creator1", "u2", "creator")
        self.add_project()
        self.add_creator_profile("cp2", "u2", "submitted")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "creator_or_project_not_eligible"):
            self.db.execute(
                "INSERT INTO project_applications (id,project_id,creator_profile_id) "
                "VALUES ('app1','p1','cp2')"
            )

    def test_application_rejects_creator_without_active_creator_role(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.add_project()
        self.add_creator_profile("cp2", "u2")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "creator_or_project_not_eligible"):
            self.db.execute(
                "INSERT INTO project_applications (id,project_id,creator_profile_id) "
                "VALUES ('app1','p1','cp2')"
            )

    def test_application_update_rechecks_creator_and_project_eligibility(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("creator1", "u2", "creator")
        self.add_project("p1")
        self.add_project("p2", status="draft")
        self.add_creator_profile("cp2", "u2")
        self.db.execute(
            "INSERT INTO project_applications (id,project_id,creator_profile_id) "
            "VALUES ('app1','p1','cp2')"
        )
        with self.assertRaisesRegex(sqlite3.IntegrityError, "creator_or_project_not_eligible"):
            self.db.execute(
                "UPDATE project_applications SET project_id='p2' WHERE id='app1'"
            )

    def test_campaign_member_must_be_an_approved_active_creator(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.add_project()
        self.db.execute(
            "INSERT INTO campaigns (id,organization_id,project_id,title) "
            "VALUES ('c1','org1','p1','Campaign')"
        )
        self.add_creator_profile("cp2", "u2")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "campaign_member_creator_not_eligible"):
            self.db.execute(
                "INSERT INTO campaign_members (id,campaign_id,creator_profile_id,status) "
                "VALUES ('cm-bad','c1','cp2','invited')"
            )

    def test_campaign_project_must_belong_to_same_organization(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("brand2", "u2", "brand", "org2")
        self.add_project()
        with self.assertRaisesRegex(sqlite3.IntegrityError, "campaign_project_organization_mismatch"):
            self.db.execute(
                "INSERT INTO campaigns (id,organization_id,project_id,title) "
                "VALUES ('c1','org2','p1','Campaign')"
            )

    def test_deliverable_requires_campaign_membership(self):
        self.insert_role("brand1", "u1", "brand", "org1")
        self.insert_role("creator1", "u2", "creator")
        self.add_project()
        self.add_creator_profile("cp2", "u2")
        self.db.execute(
            "INSERT INTO campaigns (id,organization_id,project_id,title) "
            "VALUES ('c1','org1','p1','Campaign')"
        )
        with self.assertRaisesRegex(sqlite3.IntegrityError, "deliverable_creator_not_campaign_member"):
            self.db.execute(
                "INSERT INTO deliverables (id,campaign_id,creator_profile_id,title) "
                "VALUES ('d1','c1','cp2','Draft deliverable')"
            )
        self.db.execute(
            "INSERT INTO campaign_members (id,campaign_id,creator_profile_id,status) "
            "VALUES ('cm1','c1','cp2','accepted')"
        )
        self.db.execute(
            "INSERT INTO deliverables (id,campaign_id,creator_profile_id,title) "
            "VALUES ('d2','c1','cp2','Valid deliverable')"
        )

    def test_foreign_key_check_is_clean(self):
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])


if __name__ == "__main__":
    unittest.main()
