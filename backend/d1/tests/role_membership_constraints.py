#!/usr/bin/env python3
"""Local SQLite regression tests for LDV Creator Network role constraints.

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
        self.db.executescript((MIGRATIONS / "0001_initial_schema.sql").read_text())
        self.db.executescript((MIGRATIONS / "0002_role_membership_integrity.sql").read_text())
        self.db.execute(
            "INSERT INTO users (id, email, account_status) VALUES ('u1', 'u1@example.test', 'active')"
        )
        self.db.execute(
            "INSERT INTO users (id, email, account_status) VALUES ('u2', 'u2@example.test', 'active')"
        )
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

    def test_foreign_key_check_is_clean(self):
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])


if __name__ == "__main__":
    unittest.main()
