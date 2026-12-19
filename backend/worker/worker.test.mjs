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

test("health endpoint fails closed when the D1 query fails", async () => {
  const env = {
    DB: {
      prepare() {
        return { async first() { throw new Error("database unavailable"); } };
      },
    },
  };
  const response = await worker.fetch(request("/api/health"), env);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "service_unavailable" });
});

test("public project pagination is capped to safe bounds", async () => {
  const env = mockEnv();
  const response = await worker.fetch(
    request("/api/public/projects?limit=500&offset=999999"),
    env,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(env.calls[0].values, [50, 10000]);
});

test("public project pagination rejects non-integer values", async () => {
  const response = await worker.fetch(
    request("/api/public/projects?limit=2.5&offset=0"),
    mockEnv(),
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_pagination" });
});

test("allowed origin receives narrow CORS headers", async () => {
  const response = await worker.fetch(request("/api/health", {
    headers: { Origin: "https://lukiirwansyah76-bot.github.io" },
  }), mockEnv());
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "https://lukiirwansyah76-bot.github.io",
  );
  assert.equal(response.headers.get("vary"), "Origin");
});

test("preflight allows only the configured site origin", async () => {
  const response = await worker.fetch(request("/api/health", {
    method: "OPTIONS",
    headers: { Origin: "https://lukiirwansyah76-bot.github.io" },
  }), mockEnv());
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-methods"), "GET, OPTIONS");
  assert.equal(response.headers.get("access-control-allow-origin"), "https://lukiirwansyah76-bot.github.io");
});

test("foreign-origin preflight is rejected without CORS permission", async () => {
  const response = await worker.fetch(request("/api/health", {
    method: "OPTIONS",
    headers: { Origin: "https://attacker.example" },
  }), mockEnv());
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});
