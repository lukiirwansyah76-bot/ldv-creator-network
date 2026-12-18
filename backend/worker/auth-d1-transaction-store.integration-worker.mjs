import { D1OAuthTransactionStore } from "./auth-d1-transaction-store.mjs";
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
export default {
  async fetch(request, env) {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    const url = new URL(request.url);
    const store = new D1OAuthTransactionStore(env.DB, env.OAUTH_TRANSACTION_ENCRYPTION_KEY);
    try {
      const body = await request.json();
      if (url.pathname === "/test/put") return json({ inserted: await store.putIfAbsent(body.stateHash, body.record) });
      if (url.pathname === "/test/consume") return json({ record: await store.consumeOnce(body.stateHash) });
      if (url.pathname === "/test/cleanup") return json({ deleted: await store.deleteExpired(body.now, body.limit) });
      if (url.pathname === "/test/inspect") {
        const row = await env.DB.prepare("SELECT ciphertext FROM oauth_transactions WHERE state_hash = ?").bind(body.stateHash).first();
        return json({ exists: row !== null, containsPlaintext: row?.ciphertext?.includes(body.needle) ?? false });
      }
      return json({ error: "not_found" }, 404);
    } catch { return json({ error: "test_operation_failed" }, 400); }
  }
};
