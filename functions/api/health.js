import { json, unavailable } from "../_shared/json.js";

export async function onRequestGet({ env }) {
  if (!env?.DB) return unavailable();

  try {
    await env.DB.prepare("SELECT 1 AS ok").first();
    return json({ status: "ok", service: "ldv-creator-network-api" });
  } catch {
    return unavailable();
  }
}
