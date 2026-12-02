import { esc, type Ui } from "./render";
import { type Layout, pick, rng, type Site, shuffle } from "./site";
import type { Session } from "./state";
import { REAL } from "./real";
import { CATEGORIES, COOKIE, FOOTER, POPUP, SOCIAL } from "./vocab";

export type Chrome = ReturnType<typeof chrome>;

const BACKDROP =
	"position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:50";
const PANEL = "background:#fff;padding:20px;max-width:420px;border-radius:8px";

export type NavLink = { label: string; path: string; hint: string };

export type Frame = {
	seed: number;
	name: string;
	layout: Layout;
	gate: string;
	search: { placeholder: string; button: string; path: string };
	links: NavLink[];
	signin: NavLink;
	account: NavLink[];
	categories: { label: string; path: string }[];
	icons: { label: string; path?: string; text?: boolean }[];
	home: string;
};

export function shopFrame(site: Site): Frame {
	const settingsInNav = rng(site.seed ^ 0x5e7)() < 0.5;
	const link = (label: string, path: string, hint: string) => ({ label, path, hint });
	return {
		seed: site.seed,
		name: site.name,
		layout: site.layout,
		gate: site.gate,
		search: { placeholder: site.placeholders.search, button: site.actions.search, path: "/items" },
		links: [
			link(site.nav.home, "/", "nav-home"),
			link(site.nav.items, "/items", "nav-items"),
			link(site.nav.create, "/new", "nav-create"),
			...(settingsInNav ? [link(site.nav.settings, "/settings", "nav-settings")] : []),
		],
		signin: link(site.nav.signin, "/login", "nav-signin"),
		account: [link(site.nav.settings, "/settings", "nav-settings"), link(site.nav.logout, "/logout", "nav-logout")],
		categories: shuffle(rng(site.seed ^ 0x77), CATEGORIES)
			.slice(0, 6 + (site.seed % 3))
			.map((c) => ({ label: c, path: `/items?q=${encodeURIComponent(c.toLowerCase())}` })),
		icons: [{ label: "Cart", path: "/items" }, { label: "Notifications" }, { label: "Help", path: "/", text: true }],
		home: site.nav.home,
	};
}

export function chrome(site: Frame, u: Ui) {
	const fixed = rng(site.seed ^ 0x51ed);
	const words = {
		cookie: pick(fixed, COOKIE.text),
		accept: pick(fixed, COOKIE.accept),
		reject: pick(fixed, COOKIE.reject),
		manage: pick(fixed, COOKIE.manage),
		popupTitle: pick(fixed, POPUP.title),
		close: pick(fixed, POPUP.close),
		decline: pick(fixed, POPUP.decline),
		subscribe: pick(fixed, POPUP.subscribe),
		menu: pick(fixed, ["Menu", "☰", "More"]),
		account: pick(fixed, ["Account", "Your account", "Profile"]),
	};
	const b = u.base;
	const steady = () => rng(site.seed ^ 0x77);
	const linkTo = (l: NavLink) => u.link(l.label, `${b}${l.path}`, { "data-oracle": l.hint });

	const navLinks = (authed: boolean) =>
		shuffle(steady(), [...site.links.map(linkTo), authed ? "" : linkTo(site.signin)]).join("");

	const nav = (authed: boolean) => {
		const flow = site.layout.nav === "side" ? "flex-direction:column;gap:6px" : "flex-wrap:wrap;gap:12px";
		if (site.layout.menu === "flat") return u.block("nav", navLinks(authed), { style: `display:flex;${flow}` });
		const toggle = u.button(words.menu, { "data-act": "toggle", "data-target": "navlist", "data-oracle": "menu" });
		const list = `<div id="navlist" data-display="flex" style="display:none;${flow}">${navLinks(authed)}</div>`;
		return u.block("nav", `${toggle}${list}`);
	};

	const account = (authed: boolean) => {
		if (!authed) return "";
		const items = site.account.map(linkTo).join("");
		return `${u.icon(words.account, { "data-act": "toggle", "data-target": "acctmenu", "data-oracle": "account" })}<div id="acctmenu" style="display:none">${items}</div>`;
	};

	const header = (authed: boolean) => {
		const field = `<input${u.attrs({ name: "q", placeholder: site.search.placeholder, "aria-label": site.search.placeholder, "data-oracle": "header-search" })}>`;
		const go = (fixed() < 0.5 ? u.icon : u.button)(site.search.button, {
			"data-act": "submitform",
			"data-oracle": "header-search-go",
		});
		const search = `<form role="search" data-search data-action="${b}${site.search.path}">${u.wrap(field)}${go}</form>`;
		const icons = shuffle(
			steady(),
			site.icons.map((i) =>
				i.text ? u.link(i.label, `${b}${i.path ?? "/"}`) : u.icon(i.label, i.path ? { href: `${b}${i.path}` } : {}),
			),
		).join("");
		const parts = [
			u.link(site.name, `${b}/`, { "data-oracle": "nav-logo" }),
			search,
			site.layout.nav === "top" ? nav(authed) : "",
			icons,
			account(authed),
		];
		return u.block("header", parts.join(""), { style: "display:flex;gap:12px;align-items:center;padding:8px" });
	};

	const categories = () =>
		u.block("div", site.categories.map((c) => u.link(c.label, `${b}${c.path}`)).join(""), {
			style: "display:flex;gap:10px;padding:4px 8px;font-size:13px",
		});

	const footer = () => {
		const keep = steady();
		const cols = FOOTER.map((col) =>
			u.block(
				"div",
				col
					.filter(() => keep() < 0.8)
					.map((l) => u.link(l, `${b}/`))
					.join(""),
			),
		).join("");
		const extra = REAL.links.length
			? u.block("div", Array.from({ length: 6 }, () => u.link(pick(keep, REAL.links), `${b}/`)).join(""))
			: "";
		const social = SOCIAL.filter(() => keep() < 0.7)
			.map((s) => u.icon(s, { href: "#" }))
			.join("");
		const news = `<div><input${u.attrs({ placeholder: "Your email", "aria-label": "Newsletter email" })}>${u.button(words.subscribe, {})}</div>`;
		return u.block("footer", `${cols}${extra}${social}${news}<p>© 2026 ${esc(site.name)}. All rights reserved.</p>`, {
			style: "display:flex;flex-wrap:wrap;gap:16px;padding:16px;margin-top:24px;border-top:1px solid #ddd",
		});
	};

	const cookie = (sess: Session) => {
		if (site.layout.cookie === "none" || sess.consent) return "";
		const buttons = shuffle(steady(), [
			u.button(words.accept, { "data-act": "consent", "data-oracle": "cookie-accept" }),
			u.button(words.reject, { "data-act": "consent", "data-oracle": "cookie-reject" }),
			u.button(words.manage, {}),
		]).join("");
		const inner = `<p>${esc(words.cookie)}</p>${buttons}`;
		if (site.layout.cookie === "bar")
			return `<div id="cookie" role="region" aria-label="Cookie consent" style="position:fixed;left:0;right:0;bottom:0;background:#fff;padding:12px;border-top:1px solid #ccc;z-index:40">${inner}</div>`;
		return `<div id="cookie" style="${BACKDROP}"><div role="dialog" aria-modal="true" style="${PANEL}">${inner}</div></div>`;
	};

	const popup = (sess: Session) => {
		if (!site.layout.popup || sess.popupDismissed || sess.views < 2) return "";
		const inner = [
			u.icon(words.close, { "data-act": "dismiss", "data-oracle": "popup-close" }),
			`<h2>${esc(words.popupTitle)}</h2>`,
			`<input${u.attrs({ placeholder: "Email", "aria-label": "Email" })}>`,
			u.button(words.subscribe, { "data-act": "dismiss", "data-oracle": "popup-subscribe" }),
			u.link(words.decline, "#", { "data-act": "dismiss", "data-oracle": "popup-decline" }),
		].join("");
		return `<div id="popup" style="${BACKDROP}"><div role="dialog" aria-modal="true" style="${PANEL}">${inner}</div></div>`;
	};

	const crumbs = (trail: string[]) =>
		trail.length
			? u.block("nav", [u.link(site.home, `${b}/`), ...trail.map((t) => `<span>${esc(t)}</span>`)].join(" › "), {
					"aria-label": "Breadcrumb",
				})
			: "";

	const page = (title: string, body: string, sess: Session, trail: string[] = [], aside = "") => {
		const side = site.layout.nav === "side" ? u.block("aside", nav(sess.authed), { style: "width:180px" }) : "";
		const bottom = site.layout.nav === "bottom" ? nav(sess.authed) : "";
		const main = u.block("main", `${crumbs(trail)}${u.wrap(body)}`, { style: "flex:1;padding:12px" });
		const layout = u.block("div", `${side}${aside}${main}`, { style: "display:flex;gap:16px" });
		return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} · ${esc(site.name)}</title></head><body${u.attrs(
			{
				"data-base": b,
				"data-gate": site.gate,
			},
		)}>${header(sess.authed)}${categories()}${layout}${bottom}${footer()}${cookie(sess)}${popup(sess)}<script src="${b}/app.js"></script></body></html>`;
	};

	return { page };
}
