const APP_ORIGIN = "https://suprayogideo.github.io";
const CATALOG_URL = "https://raw.githubusercontent.com/SuprayogiDeo/My-Lagu-Gweh/main/video.json";
const DRIVE_DOWNLOAD = id => "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(id);
const DRIVE_ID = /^[A-Za-z0-9_-]{10,200}$/;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": APP_ORIGIN,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Range, If-Range",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Range, Content-Length",
    "Access-Control-Max-Age": "86400",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Timing-Allow-Origin": APP_ORIGIN,
    "Vary": "Origin"
  };
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extra
    }
  });
}

async function loadCatalog(ctx) {
  const cache = caches.default;
  const key = new Request(CATALOG_URL);
  const cached = await cache.match(key);
  if (cached) return cached.json();

  const response = await fetch(CATALOG_URL, {
    headers: { "Accept": "application/json" }
  });
  if (!response.ok) throw new Error("Katalog video tidak dapat dibaca.");

  const body = await response.text();
  const parsed = JSON.parse(body);
  if (!Array.isArray(parsed)) throw new Error("Format katalog video tidak valid.");

  const cachedResponse = new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }
  });
  ctx?.waitUntil?.(cache.put(key, cachedResponse));
  return parsed;
}

export default {
  async fetch(request, env, ctx) {
    const requestOrigin = request.headers.get("Origin");
    if (requestOrigin && requestOrigin !== APP_ORIGIN) {
      return json({ error: "Origin tidak diizinkan." }, 403);
    }

    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "wavera-cutube-stream", version: "1.0.0" });
    }

    if (url.pathname !== "/video") {
      return json({ error: "Endpoint tidak ditemukan." }, 404);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Metode tidak didukung." }, 405, { "Allow": "GET, HEAD, OPTIONS" });
    }

    const id = url.searchParams.get("id") || "";
    if (!DRIVE_ID.test(id)) {
      return json({ error: "ID video tidak valid." }, 400);
    }

    let catalog;
    try {
      catalog = await loadCatalog(ctx);
    } catch {
      return json({ error: "Katalog video sedang tidak tersedia." }, 503);
    }

    const song = catalog.find(item => item && String(item.gdrive_id || "") === id);
    if (!song) {
      return json({ error: "Video tidak ditemukan dalam katalog WAVERA." }, 404);
    }

    const range = request.headers.get("Range");
    if (range && !/^bytes=\d*-\d*$/.test(range.trim())) {
      return json({ error: "Format Range tidak didukung." }, 416);
    }

    const upstreamHeaders = new Headers();
    if (range) upstreamHeaders.set("Range", range);
    const ifRange = request.headers.get("If-Range");
    if (ifRange) upstreamHeaders.set("If-Range", ifRange);

    let upstream;
    try {
      upstream = await fetch(DRIVE_DOWNLOAD(id), {
        method: "GET",
        headers: upstreamHeaders,
        redirect: "follow"
      });
    } catch {
      return json({ error: "Google Drive tidak dapat dijangkau." }, 502);
    }

    const upstreamType = upstream.headers.get("Content-Type") || "";
    const validStatus = upstream.status === 200 || upstream.status === 206 || upstream.status === 416;
    const validType = /^video\/mp4(?:\s*;|$)/i.test(upstreamType)
      || /^application\/octet-stream(?:\s*;|$)/i.test(upstreamType);
    if (!validStatus || (upstream.status !== 416 && !validType)) {
      try { await upstream.body?.cancel(); } catch {}
      return json({
        error: "Drive tidak mengirim file MP4. Pastikan file dapat diakses dengan tautan."
      }, 502);
    }
    if (range && upstream.status === 200) {
      try { await upstream.body?.cancel(); } catch {}
      return json({ error: "Drive tidak memenuhi permintaan byte-range." }, 502);
    }

    const headers = new Headers({
      ...corsHeaders(),
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      "Content-Disposition": "inline; filename=\"wavera-video.mp4\"",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    for (const name of ["Content-Range", "Content-Length"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }

    if (request.method === "HEAD") {
      try { await upstream.body?.cancel(); } catch {}
      headers.delete("Content-Length");
      return new Response(null, { status: upstream.status === 206 ? 200 : upstream.status, headers });
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers
    });
  }
};
