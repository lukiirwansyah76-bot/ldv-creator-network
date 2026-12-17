import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";

function request(path, options = {}) {
  return new Request("https://api.example.test" + path, options);
}
function mockEnv(rows = []) {
  const calls = [];
  return {
    calls,
    DB: {
      prepare(sql) {
        calls.push({ sql, values: [] });
        return {
          bind(...values) { calls[calls.length - 1].values = values; return this; },
          async first() { return { ok: 1 }; },
          async all() { return { results: rows }; },
        };
      },
    },
  };
}

test("health endpoint confirms database binding", async () => {
  const env = mockEnv();
  const response = await worker.fetch(request("/api/health"), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok", service: "ldv-creator-network-api" });
});

test("public projects returns only selected published-project fields", async () => {
  const rows = [{ id: "p1", title: "Sample", summary: "Public brief" }];
  const env = mockEnv(rows);
  const response = await worker.fetch(request("/api/public/projects?limit=10&offset=0"), env);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).items, rows);
  assert.match(env.calls[0].sql, /status = 'published'/);
  assert.match(env.calls[0].sql, /SELECT id, title, summary/);
  assert.doesNotMatch(env.calls[0].sql, /email|password|private_notes/i);
  assert.deepEqual(env.calls[0].values, [10, 0]);
});

test("pagination rejects invalid offset", async () => {
  const response = await worker.fetch(request("/api/public/projects?offset=-1"), mockEnv());
  assert.equal(response.status, 400);
});

test("foreign origins are rejected", async () => {
  const response = await worker.fetch(request("/api/health", {
    headers: { Origin: "https://attacker.example" },
  }), mockEnv());
  assert.equal(response.status, 403);
});

test("write methods are not enabled", async () => {
  const response = await worker.fetch(request("/api/public/projects", { method: "POST" }), mockEnv());
  assert.equal(response.status, 405);
});

test("unknown routes are not exposed", async () => {
  const response = await worker.fetch(request("/api/admin/users"), mockEnv());
  assert.equal(response.status, 404);
});

test("missing D1 binding fails closed", async () => {
  const response = await worker.fetch(request("/api/health"), {});
  assert.equal(response.status, 503);
});
