import { type ClickStyle, pick, type Rng, type Site, shuffle } from "./site";

export const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

type Attrs = Record<string, string | boolean | undefined>;

const attrs = (a: Attrs) =>
	Object.entries(a)
		.map(([k, v]) => (v === true ? ` ${k}` : typeof v === "string" ? ` ${k}="${esc(v)}"` : ""))
		.join("");

export type Ui = ReturnType<typeof ui>;

export function ui(site: Site, r: Rng) {
	const base = `/s/${site.seed}`;
	const cls = () => `c${site.layout.salt}${Math.floor(r() * 1e6).toString(36)}`;
	const style = (): ClickStyle => (r() < 0.8 ? site.layout.clickStyle : pick(r, ["native", "role", "bare"] as const));

	const wrap = (html: string) => {
		let out = html;
		for (let i = Math.floor(r() * (site.layout.depth + 1)); i > 0; i--) out = `<div class="${cls()}">${out}</div>`;
		return out;
	};

	const clickable = (tag: "a" | "button", label: string, a: Attrs) => {
		const s = style();
		if (s === "native") {
			const native = tag === "button" ? { type: "button" } : {};
			return wrap(`<${tag}${attrs({ class: cls(), ...native, ...a })}>${esc(label)}</${tag}>`);
		}
		const role = s === "role" ? { role: tag === "a" ? "link" : "button", tabindex: "0" } : { style: "cursor:pointer" };
		const { href, ...rest } = a;
		const go = typeof href === "string" ? { "data-act": "go", "data-href": href } : {};
		return wrap(`<div${attrs({ class: cls(), ...role, ...go, ...rest })}>${esc(label)}</div>`);
	};

	const link = (label: string, href: string) => clickable("a", label, { href });
	const button = (label: string, a: Attrs) => clickable("button", label, a);

	const page = (title: string, body: string, authed: boolean) => {
		const links = shuffle(r, [
			link(site.nav.home, `${base}/`),
			link(site.nav.items, `${base}/items`),
			link(site.nav.create, `${base}/new`),
			link(site.nav.settings, `${base}/settings`),
			authed ? link(site.nav.logout, `${base}/logout`) : "",
		]).join("");
		const side = site.layout.nav === "side" ? ";flex-direction:column;float:left;width:160px" : "";
		const nav = `<nav class="${cls()}" style="display:flex;gap:12px;padding:8px${side}">${link(site.name, `${base}/`)}${links}</nav>`;
		const main = `<main class="${cls()}" style="padding:12px">${wrap(body)}</main>`;
		const layout = site.layout.nav === "bottom" ? main + nav : nav + main;
		return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} · ${esc(site.name)}</title></head><body${attrs(
			{ "data-base": base, "data-gate": site.gate },
		)}>${layout}<script src="${base}/app.js"></script></body></html>`;
	};

	return { base, wrap, link, button, page, attrs };
}
