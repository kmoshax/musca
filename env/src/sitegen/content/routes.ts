import { chrome } from "../chrome";
import { ui } from "../render";
import { rng } from "../site";
import type { Session } from "../state";
import { contentPages } from "./pages";
import type { ContentSite } from "./site";

type Ctx = { req: Request; url: URL; site: ContentSite; sess: Session; path: string };
type Reply = {
	html: (body: string, status?: number) => Response;
	redirect: (to: string) => Response;
	notFound: () => Response;
};

export async function contentRoute({ req, url, site, sess, path }: Ctx, out: Reply): Promise<Response> {
	const base = `/s/${site.seed}`;
	const r = rng(site.seed * 31 + sess.requests);
	const u = ui(site, r);
	const p = contentPages(site, r, u, chrome(site.frame, u));
	const next = url.searchParams.get("next") ?? `${base}/`;
	const page = (body: string | null) => (body ? out.html(body) : out.notFound());

	if (path === "/login" && req.method === "POST") {
		const form = await req.formData();
		if (form.get("user") !== site.creds.user || form.get("pass") !== site.creds.pass)
			return out.html(p.login(sess, next, "Wrong username or password"), 401);
		sess.authed = true;
		sess.requests = 0;
		return out.redirect(next.startsWith(base) ? next : `${base}/`);
	}
	if (path === "/login") return out.html(p.login(sess, next, null));
	if (path === "/logout") {
		sess.authed = false;
		return out.redirect(`${base}/`);
	}
	if (path === "/api/act" && req.method === "POST") {
		const { action, id } = (await req.json()) as { action: string; id: number };
		const spec = site.actions.find((a) => a.name === action);
		if (!spec || !site.entries.some((e) => e.id === Number(id)))
			return Response.json({ error: "no such action" }, { status: 404 });
		if (spec.login && !sess.authed) return Response.json({ error: "unauthenticated" }, { status: 401 });
		const key = `${action}:${id}`;
		if (!sess.acts.includes(key)) sess.acts.push(key);
		return Response.json({ acts: sess.acts });
	}
	if (path === "/random") {
		const pick = site.entries[Math.floor(rng(site.seed + sess.requests)() * site.entries.length)];
		sess.viaRandom = true;
		return out.redirect(`${base}/e/${pick?.id ?? ""}`);
	}
	if (path === "/") return out.html(p.home(sess));
	if (path === "/search") {
		const q = (url.searchParams.get("q") ?? "").trim();
		if (q) sess.lastQuery = q.toLowerCase();
		return out.html(p.search(sess, q));
	}
	const section = /^\/section\/([a-z0-9-]+)$/.exec(path);
	if (section) return page(p.section(sess, section[1] as string));
	const list = /^\/list\/([a-z0-9-]+)$/.exec(path);
	if (list) return list[1] === "random" ? out.redirect(`${base}/random`) : page(p.list(sess, list[1] as string));
	const comments = /^\/e\/(\d+)\/comments$/.exec(path);
	if (comments) return page(p.comments(sess, Number(comments[1])));
	const entry = /^\/e\/(\d+)$/.exec(path);
	if (entry) return page(p.entry(sess, Number(entry[1]), url.searchParams.get("tab")));
	return out.notFound();
}
