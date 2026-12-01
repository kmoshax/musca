import { ACTIONS, ADJECTIVES, FIELDS, type FieldKind, NAV, NOUNS, PLACEHOLDERS, TOGGLES } from "./vocab";

export type Rng = () => number;

export function rng(seed: number): Rng {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T;

export function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
	const out = [...xs];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(r() * (i + 1));
		[out[i], out[j]] = [out[j] as T, out[i] as T];
	}
	return out;
}

export type Field = { key: string; kind: FieldKind; label: string; required: boolean; options?: string[] };
export type Item = { id: number; name: string; price: number; rating: number; reviews: number };
export type Gate = "hidden" | "disabled" | "error";
export type ClickStyle = "native" | "role" | "bare";

export type Layout = {
	nav: "top" | "side" | "bottom";
	depth: number;
	clickStyle: ClickStyle;
	salt: string;
	menu: "flat" | "collapsed";
	cookie: "none" | "bar" | "modal";
	popup: boolean;
	iconLabels: number;
	pageSize: number;
};

export function makeLayout(r: Rng, seed: number): Layout {
	return {
		nav: pick(r, ["top", "side", "bottom"] as const),
		depth: Math.floor(r() * 4),
		clickStyle: pick(r, ["native", "role", "bare"] as const),
		salt: (seed * 2654435761).toString(36).slice(-4),
		menu: r() < 0.35 ? "collapsed" : "flat",
		cookie: pick(r, ["none", "bar", "bar", "modal"] as const),
		popup: r() < 0.4,
		iconLabels: r(),
		pageSize: pick(r, [8, 12, 24]),
	};
}

export type Site = {
	seed: number;
	name: string;
	nav: { [K in keyof typeof NAV]: string };
	actions: { [K in keyof typeof ACTIONS]: string };
	placeholders: { [K in keyof typeof PLACEHOLDERS]: string };
	fields: Field[];
	items: Item[];
	toggles: string[];
	gate: Gate;
	loginEverywhere: boolean;
	expiresAfter: number | null;
	creds: { user: string; pass: string };
	layout: Layout;
};

const choose = <T extends Record<string, readonly string[]>>(r: Rng, table: T) =>
	Object.fromEntries(Object.entries(table).map(([k, v]) => [k, pick(r, v)])) as { [K in keyof T]: string };

export function makeSite(seed: number): Site {
	const r = rng(seed);
	const fieldCount = 2 + Math.floor(r() * 4);
	const fields = shuffle(r, FIELDS)
		.slice(0, fieldCount)
		.map((f, i) => ({
			key: f.key,
			kind: f.kind,
			label: pick(r, f.labels),
			required: i === 0 || r() < 0.5,
			options: f.options ? shuffle(r, f.options) : undefined,
		}));
	const items = Array.from({ length: 16 + Math.floor(r() * 40) }, (_, i) => ({
		id: 100 + Math.floor(r() * 900) * 10 + i,
		name: `${pick(r, ADJECTIVES)} ${pick(r, NOUNS)}`,
		price: 5 + Math.floor(r() * 495),
		rating: Math.round((2.5 + r() * 2.5) * 10) / 10,
		reviews: Math.floor(r() * 900),
	}));
	return {
		seed,
		name: `${pick(r, ["Nest", "Bazaar", "Corner", "Hub", "Souk", "Market"])} ${seed % 97}`,
		nav: choose(r, NAV),
		actions: choose(r, ACTIONS),
		placeholders: choose(r, PLACEHOLDERS),
		fields,
		items,
		toggles: shuffle(r, TOGGLES).slice(0, 3),
		gate: pick(r, ["hidden", "disabled", "error"] as const),
		loginEverywhere: r() < 0.5,
		expiresAfter: r() < 0.4 ? 4 + Math.floor(r() * 12) : null,
		creds: { user: `user${seed % 1000}`, pass: `pw${(seed * 7919) % 100000}` },
		layout: makeLayout(r, seed),
	};
}
