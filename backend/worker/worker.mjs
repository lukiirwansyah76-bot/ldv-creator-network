const SITE_ORIGIN = "https://lukiirwansyah76-bot.github.io";
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

function json(data, status = 200, origin = null) {
  const headers = new Headers(JSON_HEADERS);
  if (origin === SITE_ORIGIN) {
    headers.set("access-control-allow-origin", SITE_ORIGIN);
    headers.set("vary", "Origin");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function validOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === SITE_ORIGIN;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (!validOrigin(request)) return json({ error: "origin_not_allowed" }, 403);

    if (request.method === "OPTIONS") {
      const headers = new Headers({
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "Content-Type",
        "access-control-max-age": "600",
        "vary": "Origin",
      });
      if (origin === SITE_ORIGIN) headers.set("access-control-allow-origin", SITE_ORIGIN);
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== "GET") {
      return json({ error: "method_not_allowed" }, 405, origin);
    }

    if (!env || !env.DB) {
      return json({ error: "service_unavailable" }, 503, origin);
    }

    if (url.pathname === "/api/health") {
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ status: "ok", service: "ldv-creator-network-api" }, 200, origin);
      } catch {
        return json({ error: "service_unavailable" }, 503, origin);
      }
    }

    if (url.pathname === "/api/public/projects") {
      const rawLimit = Number(url.searchParams.get("limit") || "20");
      const rawOffset = Number(url.searchParams.get("offset") || "0");
      if (!Number.isInteger(rawLimit) || !Number.isInteger(rawOffset) || rawOffset < 0) {
        return json({ error: "invalid_pagination" }, 400, origin);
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

        return json({
          items: result.results || [],
          pagination: { limit, offset, hasMore: (result.results || []).length === limit },
        }, 200, origin);
      } catch {
        return json({ error: "service_unavailable" }, 503, origin);
      }
    }

    return json({ error: "not_found" }, 404, origin);
  },
};
