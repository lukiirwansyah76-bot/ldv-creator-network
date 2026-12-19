import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet as health } from "../api/health.js";
import { onRequestGet as projects } from "../api/public/projects.js";

function context({ url = "https://preview.example/api/health", db } = {}) {
  return {
    request: new Request(url),
    env: db === undefined ? {} : { DB: db },
  };
}

test("Pages health fails closed without a D1 binding", async () => {
  const response = await health(context());
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "service_unavailable" });
});

test("Pages health checks D1 and returns no-store JSON", async () => {
  let queried = false;
  const response = await health(context({
    db: { prepare(sql) {
      assert.match(sql, /SELECT 1 AS ok/);
      return { first: async () => { queried = true; return { ok: 1 }; } };
    } },
  }));
  assert.equal(response.status, 200);
  assert.equal(queried, true);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    status: "ok", service: "ldv-creator-network-api",
  });
});

test("Pages project route rejects malformed pagination", async () => {
  const response = await projects(context({
    url: "https://preview.example/api/public/projects?limit=2.5",
    db: {},
  }));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_pagination" });
});

test("Pages project route binds capped pagination and returns allowlisted rows", async () => {
  let bound;
  let sqlSeen = "";
  const rows = [{ id: "p1", title: "Sample", summary: "Public brief" }];
  const response = await projects(context({
    url: "https://preview.example/api/public/projects?limit=999&offset=12",
    db: { prepare(sql) {
      sqlSeen = sql;
      return { bind(...args) {
        bound = args;
        return { all: async () => ({ results: rows }) };
      } };
    } },
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(bound, [50, 12]);
  assert.match(sqlSeen, /status = 'published'/);
  assert.match(sqlSeen, /closes_at IS NULL OR closes_at >/);
  assert.doesNotMatch(sqlSeen, /email|organization_id|created_by/);
  assert.deepEqual(await response.json(), {
    items: rows,
    pagination: { limit: 50, offset: 12, hasMore: false },
  });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("Pages project route fails closed when D1 throws", async () => {
  const response = await projects(context({
    url: "https://preview.example/api/public/projects",
    db: { prepare() { throw new Error("private database detail"); } },
  }));
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /private database detail/);
});
