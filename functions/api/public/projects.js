import { json, unavailable } from "../../_shared/json.js";

export async function onRequestGet({ request, env }) {
  if (!env?.DB) return unavailable();

  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get("limit") || "20");
  const rawOffset = Number(url.searchParams.get("offset") || "0");

  if (!Number.isInteger(rawLimit) || !Number.isInteger(rawOffset) || rawOffset < 0) {
    return json({ error: "invalid_pagination" }, 400);
  }

  const limit = Math.min(Math.max(rawLimit, 1), 50);
  const offset = Math.min(rawOffset, 10000);

  try {
    const result = await env.DB.prepare(
      `SELECT id, title, summary, eligibility, deliverables,
              budget_min_minor, budget_max_minor, currency_code,
              published_at, closes_at
       FROM project_briefs
       WHERE status = 'published'
         AND published_at IS NOT NULL
         AND published_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')
         AND (closes_at IS NULL OR closes_at > strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ORDER BY published_at DESC, id ASC
       LIMIT ?1 OFFSET ?2`
    ).bind(limit, offset).all();

    const items = result.results || [];
    return json({
      items,
      pagination: { limit, offset, hasMore: items.length === limit },
    });
  } catch {
    return unavailable();
  }
}
