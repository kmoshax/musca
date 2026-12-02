import type { Chrome } from "../chrome";
import { esc, type Ui } from "../render";
import { REAL } from "../real";
import { pick, type Rng, shuffle } from "../site";
import type { Session } from "../state";
import { ACTIONS, PLACEHOLDERS } from "../vocab";
import { type ContentSite, type Entry, homeOrder, type SiteAction } from "./site";

const IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='90'/%3E";
const LOREM = [
	"Researchers spent years documenting the details.",
	"Local residents were divided on the outcome.",
	"The project began as a small experiment.",
	"Critics argue the numbers do not add up.",
	"Records from the period are incomplete.",
	"A second phase is planned for next year.",
];

export function contentPages(site: ContentSite, r: Rng, u: Ui, c: Chrome) {
	const b = u.base;
	const action = (a: SiteAction, e: Entry, done: boolean) =>
		u.button(done ? `✓ ${a.label}` : a.label, {
			"data-act": "act",
			"data-action": a.name,
			"data-id": String(e.id),
			"data-oracle": `act-${a.name}-${e.id}`,
		});
	const titleLink = (e: Entry) => u.link(e.title, `${b}/e/${e.id}`, { "data-oracle": `entry-${e.id}` });
	const commentsLink = (e: Entry, label = `${e.comments.length} ${site.comments}`) =>
		u.link(label, `${b}/e/${e.id}/comments`, { "data-oracle": `comments-${e.id}` });
	const acted = (sess: Session, name: string, e: Entry) => sess.acts.includes(`${name}:${e.id}`);

	const row = (e: Entry, i: number, sess: Session) => {
		if (site.kind === "forum") {
			const up = site.actions.find((a) => a.name === "upvote");
			const hide = site.actions.find((a) => a.name === "hide");
			return u.block(
				"li",
				`<span>${i + 1}.</span>${up ? action(up, e, acted(sess, "upvote", e)) : ""}${titleLink(e)}<small>${e.score} points by ${esc(e.author)}</small>${commentsLink(e)}${hide ? action(hide, e, false) : ""}`,
			);
		}
		if (site.kind === "video")
			return u.block(
				"article",
				`<img src="${IMG}" alt="${esc(e.title)}" width="160" height="90">${titleLink(e)}<small>${esc(e.author)} · ${e.score}K views</small>`,
				{
					style: "display:inline-block;width:180px;margin:6px;vertical-align:top",
				},
			);
		if (site.kind === "wiki") return u.block("li", titleLink(e));
		const section = site.sections.find((s) => s.slug === e.section)?.label ?? "";
		return u.block("article", `<small>${esc(section)}</small>${titleLink(e)}${commentsLink(e)}`, {
			style: "margin:8px 0",
		});
	};

	const feed = (list: Entry[], sess: Session) =>
		list.length
			? u.block(
					site.kind === "forum" || site.kind === "wiki" ? "ol" : "div",
					list.map((e, i) => row(e, i, sess)).join(""),
				)
			: "<p>Nothing here yet.</p>";

	const page = (title: string, body: string, sess: Session, trail: string[] = []) =>
		c.page(title, `${u.block("h1", esc(title))}${body}`, sess, trail);

	const entryBody = (e: Entry, sess: Session, tab: string | null) => {
		const paragraphs = shuffle(r, LOREM)
			.slice(0, 3)
			.map((p) => `<p>${p}</p>`)
			.join("");
		const actions = site.actions
			.filter((a) => a.name !== "upvote" || site.kind === "forum")
			.map((a) => action(a, e, acted(sess, a.name, e)))
			.join("");
		if (site.kind === "wiki") {
			const tabs = u.block(
				"nav",
				[
					`<span>Article</span>`,
					...site.tabs.map((t) =>
						t.slug === tab
							? `<span>${esc(t.label)}</span>`
							: u.link(t.label, `${b}/e/${e.id}?tab=${t.slug}`, { "data-oracle": `tab-${t.slug}` }),
					),
				].join(" "),
				{ "aria-label": "Page tools" },
			);
			const toc = u.block(
				"nav",
				["History", "Description", "See also"].map((h) => u.link(h, `#${h.toLowerCase().replace(/ /g, "-")}`)).join(""),
				{ "aria-label": "Contents" },
			);
			const content =
				tab === "history"
					? `<h2>Revision history</h2>${[3, 2, 1].map((n) => `<p>Revision ${n} by ${esc(pick(r, ["ada", "ken", "grace"]))}</p>`).join("")}`
					: tab === "talk"
						? `<h2>Talk</h2><p>Discussion about improving this page.</p>`
						: tab === "edit"
							? `<h2>Editing</h2><textarea aria-label="Page source">${esc(e.title)}</textarea>`
							: `${toc}${paragraphs}`;
			return `${tabs}${content}`;
		}
		if (site.kind === "video") {
			const play = site.actions.find((a) => a.name === "play");
			const player = u.block(
				"div",
				`<img src="${IMG}" alt="Video player" width="480" height="270">${play ? action(play, e, acted(sess, "play", e)) : ""}`,
				{
					"aria-label": "Video player",
				},
			);
			const upNext = shuffle(
				r,
				site.entries.filter((x) => x.id !== e.id),
			).slice(0, 6);
			return `${player}<p>${esc(e.author)} · ${e.score}K views</p>${site.actions
				.filter((a) => a.name !== "play")
				.map((a) => action(a, e, acted(sess, a.name, e)))
				.join("")}${commentsLink(e, site.comments)}${u.block("h2", "Up next")}${feed(upNext, sess)}`;
		}
		const decoys = REAL.buttons.length ? shuffle(r, REAL.buttons).slice(0, 3).map((d) => u.button(d, {})).join("") : "";
		return `<p>By ${esc(e.author)}</p>${paragraphs}${actions}${decoys}${commentsLink(e, site.comments)}`;
	};

	return {
		home: (sess: Session) => {
			const list = homeOrder(site);
			const heading =
				site.kind === "wiki"
					? `<p>Welcome to ${esc(site.name)}, the free encyclopedia.</p>${u.block("h2", "From today's featured articles")}`
					: "";
			return page(site.frame.home, `${heading}${feed(list.slice(0, site.layout.pageSize), sess)}`, sess);
		},
		section: (sess: Session, slug: string) => {
			const s = site.sections.find((x) => x.slug === slug);
			if (!s) return null;
			return page(
				s.label,
				feed(
					site.entries.filter((e) => e.section === slug),
					sess,
				),
				sess,
				[s.label],
			);
		},
		list: (sess: Session, slug: string) => {
			const l = site.lists.find((x) => x.slug === slug);
			if (!l) return null;
			const list =
				slug === "new" || slug === "recent" || slug === "latest"
					? [...site.entries].sort((a, b2) => b2.id - a.id)
					: slug === "top"
						? [...site.entries].sort((a, b2) => b2.score - a.score)
						: slug === "ask"
							? site.entries.filter((e) => e.title.startsWith("Ask"))
							: shuffle(r, site.entries);
			return page(l.label, feed(list.slice(0, site.layout.pageSize * 2), sess), sess, [l.label]);
		},
		search: (sess: Session, q: string) => {
			const words = q.toLowerCase().split(/\s+/).filter(Boolean);
			const hits = site.entries.filter((e) => words.length && words.every((w) => e.title.toLowerCase().includes(w)));
			return page(`Search results`, `<p>${hits.length} results for “${esc(q)}”</p>${feed(hits, sess)}`, sess, [
				"Search",
			]);
		},
		entry: (sess: Session, id: number, tab: string | null) => {
			const e = site.entries.find((x) => x.id === id);
			if (!e) return null;
			const section = site.sections.find((s) => s.slug === e.section);
			return page(e.title, entryBody(e, sess, tab), sess, section ? [section.label] : []);
		},
		comments: (sess: Session, id: number) => {
			const e = site.entries.find((x) => x.id === id);
			if (!e) return null;
			const list = e.comments.map((t) => `<p>${esc(t)}</p>`).join("") || "<p>No comments yet.</p>";
			const box = `<textarea aria-label="Add a comment" placeholder="Add a comment"></textarea>${u.button(pick(r, ["Post", "Reply", "Comment"]), {})}`;
			return page(`${site.comments}: ${e.title}`, `${titleLink(e)}${list}${box}`, sess, [site.comments]);
		},
		login: (sess: Session, next: string, error: string | null) => {
			const user = pick(r, PLACEHOLDERS.user);
			const pass = pick(r, PLACEHOLDERS.pass);
			const fields = shuffle(r, [
				u.wrap(
					`<input${u.attrs({ name: "user", placeholder: user, "aria-label": user, "data-oracle": "login-user" })}>`,
				),
				u.wrap(
					`<input${u.attrs({ name: "pass", type: "password", placeholder: pass, "aria-label": pass, "data-oracle": "login-pass" })}>`,
				),
			]).join("");
			const alert = error ? `<p role="alert">${esc(error)}</p>` : "";
			const form = `<form method="post" action="${esc(`${b}/login?next=${encodeURIComponent(next)}`)}">${fields}${u.button(pick(r, ACTIONS.login), { "data-act": "login", "data-oracle": "login-go" })}</form>`;
			return page(site.frame.signin.label, `${alert}${form}`, sess, [site.frame.signin.label]);
		},
	};
}
