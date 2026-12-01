import { chrome, shopFrame } from "./chrome";
import { contentRoute } from "./content/routes";
import { type ContentSite, makeContentSite } from "./content/site";
import type { Kind } from "./content/vocab";
import { pages } from "./pages";
import { ui } from "./render";
import { makeSite, pick, rng, type Site } from "./site";
import { newSession, type Session } from "./state";

export const PORT = Number(process.env.MUSCA_PORT ?? 4917);

const built = await Bun.build({ entrypoints: [`${import.meta.dir}/client.ts`], target: "browser", minify: true });
if (!built.success) throw new AggregateError(built.logs, "client build failed");
const clientJs = await (built.outputs[0] as Blob).text();

export type AnySite = { kind: "shop"; site: Site } | { kind: Kind; site: ContentSite };

const KINDS = ["shop", "news", "video", "forum", "wiki"] as const;
export const siteKind = (seed: number) => pick(rng(seed ^ 0x4b1d), KINDS);

export function anySite(seed: number): AnySite {
	const kind = siteKind(seed);
	return kind === "shop" ? { kind, site: makeSite(seed) } : { kind, site: makeContentSite(seed, kind) };
}

const sites = new Map<number, AnySite>();
const sessions = new Map<string, Session>();

function siteFor(seed: number) {
	const known = sites.get(seed);
	if (known) return known;
	const site = anySite(seed);
	sites.set(seed, site);
	return site;
}

const html = (body: string, status = 200) =>
	new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
const redirect = (location: string) => new Response(null, { status: 303, headers: { location } });
const unauthenticated = () => Response.json({ error: "unauthenticated" }, { status: 401 });
const notFound = () => html("<h1>Not found</h1>", 404);

function sessionFor(req: Request, seed: number) {
	const sid = new RegExp(`sid${seed}=([a-z0-9]+)`).exec(req.headers.get("cookie") ?? "")?.[1];
	const existing = sid && sessions.get(`${seed}:${sid}`);
	if (sid && existing) return { sid, sess: existing, fresh: false };
	const id = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
	const sess = newSession();
	sessions.set(`${seed}:${id}`, sess);
	return { sid: id, sess, fresh: true };
}

const isProtected = (site: Site, path: string) =>
	["/new", "/settings", "/api/create", "/api/settings"].some((p) => path.startsWith(p)) ||
	path.endsWith("/save") ||
	(site.loginEverywhere && (path.startsWith("/items") || path.startsWith("/api/items")));

type Ctx = { req: Request; url: URL; site: Site; sess: Session; path: string };

async function shopRoute({ req, url, site, sess, path }: Ctx): Promise<Response> {
	const base = `/s/${site.seed}`;
	const r = rng(site.seed * 31 + sess.requests);
	const u = ui(site, r);
	const p = pages(site, r, u, chrome(shopFrame(site), u));
	const next = url.searchParams.get("next") ?? `${base}/`;

	if (path === "/login" && req.method === "POST") {
		const form = await req.formData();
		if (form.get("user") !== site.creds.user || form.get("pass") !== site.creds.pass)
			return html(p.login(sess, next, "Wrong username or password"), 401);
		sess.authed = true;
		sess.requests = 0;
		return redirect(next.startsWith(base) ? next : `${base}/`);
	}
	if (path === "/login") return html(p.login(sess, next, null));
	if (path === "/logout") {
		sess.authed = false;
		return redirect(`${base}/`);
	}

	if (isProtected(site, path) && !sess.authed)
		return path.startsWith("/api/")
			? unauthenticated()
			: redirect(`${base}/login?next=${encodeURIComponent(base + path)}`);

	if (path === "/") return html(p.home(sess));
	if (path === "/items") return html(p.items(sess, url.searchParams.get("q") ?? ""));
	if (path === "/new") return html(p.create(sess));
	if (path === "/settings") return html(p.settings(sess));
	const item = /^\/items\/(\d+)$/.exec(path);
	if (item) {
		const out = p.item(sess, Number(item[1]));
		return out ? html(out) : notFound();
	}

	if (path === "/api/items") {
		const q = (url.searchParams.get("q") ?? "").toLowerCase().trim();
		const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
		if (q) sess.lastQuery = q;
		return html(
			p.results(
				site.items.filter((it) => it.name.includes(q)),
				page,
				site.layout.pageSize,
			),
		);
	}
	const save = /^\/api\/items\/(\d+)\/save$/.exec(path);
	if (save && req.method === "POST") {
		const id = Number(save[1]);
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
	return notFound();
}

function state(url: URL) {
	const seed = Number(url.searchParams.get("seed"));
	const sess = sessions.get(`${seed}:${url.searchParams.get("sid")}`);
	return sess
		? Response.json({ ...sess, site: siteFor(seed) })
		: Response.json({ error: "no such session" }, { status: 404 });
}

async function route(req: Request, url: URL, any: AnySite, sess: Session, path: string): Promise<Response> {
	if (path === "/app.js") return new Response(clientJs, { headers: { "content-type": "text/javascript" } });
	if (path === "/api/consent" && req.method === "POST") {
		sess.consent = true;
		return Response.json({ consent: true });
	}
	if (path === "/api/popup" && req.method === "POST") {
		sess.popupDismissed = true;
		return Response.json({ dismissed: true });
	}
	if (any.kind === "shop") return shopRoute({ req, url, site: any.site, sess, path });
	return contentRoute({ req, url, site: any.site, sess, path }, { html, redirect, notFound });
}

export function startServer() {
	return Bun.serve({
		port: PORT,
		async fetch(req) {
			const url = new URL(req.url);
			if (url.pathname === "/__musca/state") return state(url);
			const m = /^\/s\/(\d+)(\/.*)?$/.exec(url.pathname);
			if (!m) return notFound();
			const any = siteFor(Number(m[1]));
			const { seed, expiresAfter } = any.site;
			const path = m[2] ?? "/";
			const { sid, sess, fresh } = sessionFor(req, seed);
			if (path !== "/app.js") sess.requests++;
			if (expiresAfter && sess.authed && !sess.expired && sess.requests >= expiresAfter) {
				sess.authed = false;
				sess.expired = true;
			}
			if (!path.startsWith("/api/") && path !== "/app.js") {
				if (path !== "/random" && sess.path !== "/random") sess.viaRandom = false;
				sess.path = path;
				sess.url = path + url.search;
				sess.views++;
			}
			const res = await route(req, url, any, sess, path);
			if (fresh) res.headers.append("set-cookie", `sid${seed}=${sid}; Path=/s/${seed}; HttpOnly`);
			return res;
		},
	});
}

if (import.meta.main) console.log(`musca sites on http://localhost:${startServer().port}/s/<seed>/`);
