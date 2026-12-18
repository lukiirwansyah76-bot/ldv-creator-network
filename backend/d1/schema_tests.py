#!/usr/bin/env python3
"""Apply the initial D1-compatible schema to in-memory SQLite and test integrity rules."""
import sqlite3
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / "backend/d1/migrations/0001_initial_schema.sql"


class SchemaIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(MIGRATION.read_text(encoding="utf-8"))
        self.db.executemany(
            "INSERT INTO users(id,email) VALUES (?,?)",
            [("u1", "one@example.test"), ("u2", "two@example.test")],
        )
        self.db.executemany(
            "INSERT INTO organizations(id,name,organization_type,created_by) VALUES (?,?,?,?)",
            [("o1", "Org One", "brand", "u1"), ("o2", "Org Two", "agency", "u2")],
        )
        self.db.executemany(
            "INSERT INTO creator_profiles(id,owner_user_id,public_name) VALUES (?,?,?)",
            [("cp1", "u1", "Creator One"), ("cp2", "u2", "Creator Two")],
        )
        self.db.executemany(
            "INSERT INTO project_briefs(id,organization_id,created_by,title,summary) VALUES (?,?,?,?,?)",
            [("p1", "o1", "u1", "Project One", "Brief"),
             ("p2", "o2", "u2", "Project Two", "Brief")],
        )
        self.db.executemany(
            "INSERT INTO campaigns(id,organization_id,project_id,title) VALUES (?,?,?,?)",
            [("c1", "o1", "p1", "Campaign One"),
             ("c2", "o2", "p2", "Campaign Two")],
        )
        self.db.execute(
            "INSERT INTO campaign_members(id,campaign_id,creator_profile_id,status) VALUES (?,?,?,?)",
            ("cm1", "c1", "cp1", "active"),
        )

    def tearDown(self):
        self.db.close()

    def rejects(self, sql, params):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(sql, params)

    def test_duplicate_global_role_is_rejected(self):
        sql = "INSERT INTO role_memberships(id,user_id,organization_id,role) VALUES (?,?,NULL,?)"
        self.db.execute(sql, ("r1", "u1", "creator"))
        self.rejects(sql, ("r2", "u1", "creator"))

    def test_campaign_cannot_reference_another_organizations_project(self):
        self.rejects(
            "INSERT INTO campaigns(id,organization_id,project_id,title) VALUES (?,?,?,?)",
            ("c-cross", "o1", "p2", "Cross Org"),
        )

    def test_invoice_cannot_reference_another_organizations_campaign(self):
        self.rejects(
            "INSERT INTO invoices(id,organization_id,campaign_id,invoice_number,amount_minor,currency_code) VALUES (?,?,?,?,?,?)",
            ("i-cross", "o1", "c2", "INV-CROSS", 1000, "USD"),
        )

    def test_deliverable_requires_campaign_membership(self):
        self.db.execute(
            "INSERT INTO deliverables(id,campaign_id,creator_profile_id,title) VALUES (?,?,?,?)",
            ("d-valid", "c1", "cp1", "Valid deliverable"),
        )
        self.rejects(
            "INSERT INTO deliverables(id,campaign_id,creator_profile_id,title) VALUES (?,?,?,?)",
            ("d-invalid", "c1", "cp2", "Non-member deliverable"),
        )

    def test_invoice_linked_payout_requires_matching_currency(self):
        self.db.execute(
            "INSERT INTO invoices(id,organization_id,campaign_id,invoice_number,amount_minor,currency_code) VALUES (?,?,?,?,?,?)",
            ("i1", "o1", "c1", "INV-1", 50000, "USD"),
        )
        self.rejects(
            "INSERT INTO payout_records(id,creator_profile_id,invoice_id,amount_minor,currency_code) VALUES (?,?,?,?,?)",
            ("pay-bad-currency", "cp1", "i1", 1000, "EUR"),
        )

    def test_campaign_invoice_payout_requires_member_and_allows_multiple_payouts(self):
        self.db.execute(
            "INSERT INTO invoices(id,organization_id,campaign_id,invoice_number,amount_minor,currency_code) VALUES (?,?,?,?,?,?)",
            ("i1", "o1", "c1", "INV-1", 50000, "USD"),
        )
        payout = "INSERT INTO payout_records(id,creator_profile_id,invoice_id,amount_minor,currency_code) VALUES (?,?,?,?,?)"
        self.rejects(payout, ("pay-nonmember", "cp2", "i1", 1000, "USD"))
        self.db.execute(payout, ("pay-1", "cp1", "i1", 1000, "USD"))
        self.db.execute(payout, ("pay-2", "cp1", "i1", 2000, "USD"))
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM payout_records WHERE invoice_id='i1'").fetchone()[0],
            2,
        )

    def test_invoice_update_cannot_invalidate_existing_payout(self):
        self.db.execute(
            "INSERT INTO invoices(id,organization_id,campaign_id,invoice_number,amount_minor,currency_code) VALUES (?,?,?,?,?,?)",
            ("i1", "o1", "c1", "INV-1", 50000, "USD"),
        )
        self.db.execute(
            "INSERT INTO payout_records(id,creator_profile_id,invoice_id,amount_minor,currency_code) VALUES (?,?,?,?,?)",
            ("pay-1", "cp1", "i1", 1000, "USD"),
        )
        self.rejects("UPDATE invoices SET currency_code='EUR' WHERE id='i1'", ())
        self.rejects("UPDATE invoices SET campaign_id='c2' WHERE id='i1'", ())


if __name__ == "__main__":
    unittest.main(verbosity=2)
