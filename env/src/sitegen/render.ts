import { iconSvg } from "./icons";
import { type ClickStyle, type Layout, pick, type Rng, rng } from "./site";

export const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export type Attrs = Record<string, string | boolean | undefined>;

export const attrs = (a: Attrs) =>
	Object.entries(a)
		.map(([k, v]) => (v === true ? ` ${k}` : typeof v === "string" ? ` ${k}="${esc(v)}"` : ""))
		.join("");

export type Ui = ReturnType<typeof ui>;

export function ui(site: { seed: number; layout: Layout }, r: Rng) {
	const base = `/s/${site.seed}`;
	const look = rng(site.seed ^ 0x1c0);
	const iconStyle = { stroke: 1.5 + look() * 1.5, size: 16 + Math.floor(look() * 9), filled: look() < 0.3 };
	const cls = () => `c${site.layout.salt}${Math.floor(r() * 1e6).toString(36)}`;
	const style = (): ClickStyle => (r() < 0.8 ? site.layout.clickStyle : pick(r, ["native", "role", "bare"] as const));

	const wrap = (html: string) => {
		let out = html;
		for (let i = Math.floor(r() * (site.layout.depth + 1)); i > 0; i--) out = `<div class="${cls()}">${out}</div>`;
		return out;
	};

	const clickable = (tag: "a" | "button", inner: string, a: Attrs) => {
		const s = style();
		if (s === "native") {
			const native = tag === "button" ? { type: "button" } : {};
			return wrap(`<${tag}${attrs({ class: cls(), ...native, ...a })}>${inner}</${tag}>`);
		}
		const role = s === "role" ? { role: tag === "a" ? "link" : "button", tabindex: "0" } : { style: "cursor:pointer" };
		const { href, ...rest } = a;
		const go = typeof href === "string" ? { "data-act": "go", "data-href": href } : {};
		return wrap(`<div${attrs({ class: cls(), ...role, ...go, ...rest })}>${inner}</div>`);
	};

	const link = (label: string, href: string, a: Attrs = {}) => clickable("a", esc(label), { href, ...a });
	const button = (label: string, a: Attrs) => clickable("button", esc(label), a);
	const icon = (label: string, a: Attrs) =>
		clickable(a.href ? "a" : "button", iconSvg(label, iconStyle, r), {
			...a,
			"aria-label": r() < site.layout.iconLabels ? label : undefined,
		});
	const block = (tag: string, html: string, a: Attrs = {}) =>
		`<${tag}${attrs({ class: cls(), ...a })}>${html}</${tag}>`;

	return { base, wrap, link, button, icon, block, attrs, cls };
}
