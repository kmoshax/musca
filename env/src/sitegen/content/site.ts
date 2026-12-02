import type { Frame } from "../chrome";
import { type Layout, makeLayout, pick, type Rng, rng, shuffle } from "../site";
import { ACTIONS, NAV, PLACEHOLDERS } from "../vocab";
import { REAL } from "../real";
import { KINDS, type Kind } from "./vocab";

export type Entry = {
	id: number;
	title: string;
	section: string | null;
	score: number;
	comments: string[];
	author: string;
};
export type Labelled = { slug: string; label: string };
export type SiteAction = { name: string; label: string; login: boolean };

export type ContentSite = {
	seed: number;
	kind: Kind;
	name: string;
	layout: Layout;
	entries: Entry[];
	sections: Labelled[];
	lists: Labelled[];
	tabs: Labelled[];
	actions: SiteAction[];
	comments: string;
	expiresAfter: number | null;
	creds: { user: string; pass: string };
	frame: Frame;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function entries(r: Rng, kind: Kind, sections: Labelled[]): Entry[] {
	const seen = new Set<string>();
	const out: Entry[] = [];
	const p = <T>(xs: readonly T[]) => pick(r, xs);
	for (let i = 0; out.length < 18 + Math.floor(r() * 30) && i < 400; i++) {
		const title = REAL.titles.length && r() < 0.5 ? pick(r, REAL.titles) : KINDS[kind].titles(p);
		if (seen.has(title)) continue;
		seen.add(title);
		out.push({
			id: 1000 + out.length * 7 + Math.floor(r() * 7),
			title,
			section: sections.length ? (pick(r, sections).slug as string) : null,
			score: Math.floor(r() * 900),
			comments: Array.from({ length: Math.floor(r() * 5) }, () =>
				p(["Great point.", "I disagree.", "Source?", "This is fascinating.", "Old news."]),
			),
			author: p(["ada", "linus", "grace", "ken", "barbara", "dennis"]),
		});
	}
	return out;
}

export function makeContentSite(seed: number, kind: Kind): ContentSite {
	const r = rng(seed ^ 0xc0de);
	const v = KINDS[kind];
	const labels = [...new Set(shuffle(r, v.sections).map((l) => (REAL.sections.length && r() < 0.4 ? pick(r, REAL.sections) : l)))];
	const sections = labels.slice(0, 4 + Math.floor(r() * 3)).map((label) => ({ slug: slug(label), label }));
	const lists = v.lists.map((l) => ({ slug: l.slug, label: pick(r, l.labels) }));
	const tabs = v.tabs.map((t) => ({ slug: t.slug, label: pick(r, t.labels) }));
	const name = `${pick(r, v.names)} ${seed % 97}`;
	const layout = makeLayout(r, seed);
	const home = pick(r, kind === "wiki" ? ["Main page", "Home"] : NAV.home);
	const signin = pick(r, NAV.signin);
	const frame: Frame = {
		seed,
		name,
		layout,
		gate: "hidden",
		search: {
			placeholder: pick(r, [...PLACEHOLDERS.search.slice(0, 1), `Search ${name}`, "Search"]),
			button: pick(r, ACTIONS.search),
			path: "/search",
		},
		links: [
			{ label: home, path: "/", hint: "nav-home" },
			...sections.map((s) => ({ label: s.label, path: `/section/${s.slug}`, hint: `nav-section-${s.slug}` })),
			...lists.map((l) => ({ label: l.label, path: `/list/${l.slug}`, hint: `nav-list-${l.slug}` })),
		],
		signin: { label: signin, path: "/login", hint: "nav-signin" },
		account: [{ label: pick(r, NAV.logout), path: "/logout", hint: "nav-logout" }],
		categories: [],
		icons:
			kind === "video" ? [{ label: "Notifications" }, { label: "Menu" }] : [{ label: "Help", path: "/", text: true }],
		home,
	};
	return {
		seed,
		kind,
		name,
		layout,
		entries: entries(r, kind, sections),
		sections,
		lists,
		tabs,
		actions: v.actions.map((a) => ({ name: a.name, label: pick(r, a.labels), login: a.login })),
		comments: pick(r, v.comments.length ? v.comments : ["Comments"]),
		expiresAfter: r() < 0.2 ? 6 + Math.floor(r() * 12) : null,
		creds: { user: `user${seed % 1000}`, pass: `pw${(seed * 7919) % 100000}` },
		frame,
	};
}

export const homeOrder = (site: ContentSite): Entry[] =>
	site.kind === "video" ? shuffle(rng(site.seed ^ 0x40e), site.entries) : site.entries;
