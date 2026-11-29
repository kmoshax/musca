import { create, home, item, items, login, type Session, settings } from "./pages";
import { makeSite, rng, type Site } from "./site";

export const PORT = Number(process.env.MUSCA_PORT ?? 4917);

const sites = new Map<number, Site>();
const sessions = new Map<string, Session & { expired: boolean }>();

const siteFor = (seed: number) => {
  let s = sites.get(seed);
  if (!s) {
    s = makeSite(seed);
    sites.set(seed, s);
  }
  return s;
};

function sessionFor(req: Request, seed: number) {
  const cookie = req.headers.get("cookie") ?? "";
  const sid = new RegExp(`sid${seed}=([a-z0-9]+)`).exec(cookie)?.[1];
  const existing = sid ? sessions.get(`${seed}:${sid}`) : undefined;
  if (sid && existing) return { sid, sess: existing, fresh: false };
  const id = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const sess = { authed: false, requests: 0, saved: [], created: [], lastQuery: null, toggles: {}, path: "/", expired: false };
  sessions.set(`${seed}:${id}`, sess);
  return { sid: id, sess, fresh: true };
}

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });

const redirect = (location: string) => new Response(null, { status: 303, headers: { location } });

const isProtected = (site: Site, path: string) =>
  path.startsWith("/new") ||
  path.startsWith("/settings") ||
  path.startsWith("/api/create") ||
  path.startsWith("/api/settings") ||
  path.endsWith("/save") ||
  (site.loginEverywhere && (path.startsWith("/items") || path.startsWith("/api/items")));

async function route(req: Request, site: Site, sess: Session & { expired: boolean }, path: string, url: URL) {
  const r = rng(site.seed * 31 + path.length * 7 + sess.requests);
  const b = `/s/${site.seed}`;

  if (path === "/login" && req.method === "POST") {
    const form = await req.formData();
    const ok = form.get("user") === site.creds.user && form.get("pass") === site.creds.pass;
    if (!ok) return html(login(site, r, url.searchParams.get("next") ?? "/").replace("<form", "<p role=\"alert\">Wrong username or password</p><form"), 401);
    sess.authed = true;
    sess.requests = 0;
    const next = url.searchParams.get("next") ?? `${b}/`;
    return redirect(`http://localhost:${PORT}${next.startsWith(b) ? next : b + next}`);
  }
  if (path === "/login") return html(login(site, r, url.searchParams.get("next") ?? `${b}/`));
  if (path === "/logout") {
    sess.authed = false;
    return redirect(`http://localhost:${PORT}${b}/`);
  }

  if (isProtected(site, path) && !sess.authed) {
    if (path.startsWith("/api/")) return Response.json({ error: "unauthenticated" }, { status: 401 });
    return redirect(`http://localhost:${PORT}${b}/login?next=${encodeURIComponent(b + path)}`);
  }

  if (path === "/") return html(home(site, r, sess));
  if (path === "/items") return html(items(site, r, sess, url.searchParams.get("q") ?? ""));
  const itemMatch = /^\/items\/(\d+)$/.exec(path);
  if (itemMatch) {
    const out = item(site, r, sess, Number(itemMatch[1]));
    return out ? html(out) : html("<h1>Not found</h1>", 404);
  }
  if (path === "/new") return html(create(site, r, sess));
  if (path === "/settings") return html(settings(site, r, sess));

  if (path === "/api/items") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase().trim();
    sess.lastQuery = q || null;
    return Response.json(site.items.filter((it) => it.name.includes(q)));
  }
  const saveMatch = /^\/api\/items\/(\d+)\/save$/.exec(path);
  if (saveMatch && req.method === "POST") {
    const id = Number(saveMatch[1]);
    if (!site.items.some((it) => it.id === id)) return Response.json({ error: "no such item" }, { status: 404 });
    if (!sess.saved.includes(id)) sess.saved.push(id);
    return Response.json({ saved: sess.saved });
  }
  if (path === "/api/create" && req.method === "POST") {
    const body = (await req.json()) as Record<string, string>;
    const missing = site.fields.filter((f) => f.required && !String(body[f.key] ?? "").trim()).map((f) => f.key);
    if (missing.length) return Response.json({ error: "missing", missing }, { status: 422 });
    sess.created.push(body);
    return Response.json({ id: sess.created.length });
  }
  if (path === "/api/settings" && req.method === "POST") {
    sess.toggles = (await req.json()) as Record<string, boolean>;
    return Response.json({ toggles: sess.toggles });
  }
  return html("<h1>Not found</h1>", 404);
}

export function startServer() {
  return Bun.serve({
    port: PORT,
    async fetch(req) {
      const url = new URL(req.url);
      const m = /^\/s\/(\d+)(\/.*)?$/.exec(url.pathname);
      if (url.pathname === "/__musca/state") {
        const seed = Number(url.searchParams.get("seed"));
        const sess = sessions.get(`${seed}:${url.searchParams.get("sid")}`);
        if (!sess) return Response.json({ error: "no such session" }, { status: 404 });
        return Response.json({ ...sess, site: siteFor(seed) });
      }
      if (!m) return html("<h1>Musca procedural sites</h1><p>Open /s/&lt;seed&gt;/</p>", 404);
      const site = siteFor(Number(m[1]));
      const path = m[2] ?? "/";
      const { sid, sess, fresh } = sessionFor(req, site.seed);
      sess.requests++;
      if (site.expiresAfter && sess.authed && !sess.expired && sess.requests >= site.expiresAfter) {
        sess.authed = false;
        sess.expired = true;
      }
      if (!path.startsWith("/api/")) sess.path = path;
      const res = await route(req, site, sess, path, url);
      if (fresh) res.headers.append("set-cookie", `sid${site.seed}=${sid}; Path=/s/${site.seed}; HttpOnly`);
      return res;
    },
  });
}

if (import.meta.main) {
  const server = startServer();
  console.log(`musca sites on http://localhost:${server.port}/s/<seed>/`);
}
