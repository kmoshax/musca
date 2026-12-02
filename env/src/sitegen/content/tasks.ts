import { pick, type Rng } from "../site";
import type { Session } from "../state";
import { type ContentSite, type Entry, homeOrder } from "./site";
import { KINDS } from "./vocab";

export type ContentTask =
	| { kind: "home" }
	| { kind: "section"; slug: string; label: string }
	| { kind: "list"; slug: string; label: string }
	| { kind: "random" }
	| { kind: "search"; query: string }
	| { kind: "entry"; id: number; title: string }
	| { kind: "first"; id: number; title: string }
	| { kind: "find"; query: string; id: number; title: string }
	| { kind: "comments"; id: number; title: string; top: boolean }
	| { kind: "tab"; id: number; title: string; slug: string; label: string }
	| { kind: "act"; id: number; title: string; action: string; label: string; login: boolean };

export type ContentGoal = { task: ContentTask; text: string; start: string };

const needsLogin = (t: ContentTask) => t.kind === "act" && t.login;

function sample(r: Rng, site: ContentSite): { task: ContentTask; start?: string } {
	const e = pick(r, site.entries);
	const words = e.title.split(" ");
	const from = Math.floor(r() * words.length);
	const query = words.slice(from, from + 1 + Math.floor(r() * 4)).join(" ");
	const first = homeOrder(site)[0] as Entry;
	const options: (() => { task: ContentTask; start?: string })[] = [
		() => ({ task: { kind: "home" }, start: `/e/${e.id}` }),
		() => ({ task: { kind: "search", query } }),
		() => ({ task: { kind: "search", query } }),
		() => ({ task: { kind: "entry", id: e.id, title: e.title } }),
		() => ({ task: { kind: "first", id: first.id, title: first.title }, start: "/" }),
		() => ({ task: { kind: "find", query: e.title, id: e.id, title: e.title } }),
	];
	if (site.sections.length) options.push(() => ({ task: { kind: "section", ...pick(r, site.sections) } }));
	const lists = site.lists.filter((l) => l.slug !== "random");
	if (lists.length) options.push(() => ({ task: { kind: "list", ...pick(r, lists) } }));
	if (site.lists.some((l) => l.slug === "random")) options.push(() => ({ task: { kind: "random" } }));
	if (site.kind !== "wiki") {
		const top = site.kind !== "video" && r() < 0.4;
		const target = top ? (site.entries[0] as Entry) : e;
		options.push(() => ({ task: { kind: "comments", id: target.id, title: target.title, top } }));
	}
	if (site.tabs.length) {
		const tab = pick(r, site.tabs);
		options.push(() => ({
			task: { kind: "tab", id: e.id, title: e.title, ...tab },
			start: r() < 0.6 ? `/e/${e.id}` : undefined,
		}));
	}
	if (site.actions.length) {
		const a = pick(r, site.actions);
		options.push(() => ({
			task: { kind: "act", id: e.id, title: e.title, action: a.name, label: a.label, login: a.login },
		}));
	}
	return pick(r, options)();
}

function phrase(r: Rng, site: ContentSite, task: ContentTask, onEntry: boolean): string {
	const noun = pick(r, KINDS[site.kind].noun);
	switch (task.kind) {
		case "home":
			return pick(r, ["Go to the main page", "Go back to the home page", "Open the front page"]);
		case "section":
			return pick(r, [`Open the ${task.label} section`, `Show ${task.label} ${noun}s`, `Go to ${task.label}`]);
		case "list":
			return pick(r, [`Show the ${task.label} ${noun}s`, `Open ${task.label}`, `Go to ${task.label}`]);
		case "random":
			return pick(r, [`Open a random ${noun}`, `Show me a random ${noun}`]);
		case "search":
			return pick(r, [`Search for ${task.query}`, `Find ${noun}s about ${task.query}`, `Look up ${task.query}`]);
		case "entry":
			return pick(r, [
				`Open the ${noun} ${task.title}`,
				`Open "${task.title}"`,
				`Read the ${noun} about ${task.title}`,
			]);
		case "first":
			return pick(r, [`Open the first ${noun}`, `Open the top ${noun}`, `Show me the first ${noun} on the page`]);
		case "find":
			return pick(r, [`Find the ${noun} about ${task.query} and open it`, `Search for ${task.query} and open the first result`, `Open the ${noun} about ${task.query}`]);
		case "comments":
			return task.top
				? pick(r, [`Open the comments of the top ${noun}`, `Show the discussion on the first ${noun}`])
				: pick(r, [`Open the comments of "${task.title}"`, `Show the comments on the ${noun} ${task.title}`]);
		case "tab":
			return onEntry
				? pick(r, [`Open the ${task.label.toLowerCase()} of this page`, `View the ${task.slug} of this ${noun}`])
				: pick(r, [
						`Open the ${task.slug} page of ${task.title}`,
						`View the ${task.label.toLowerCase()} of "${task.title}"`,
					]);
		case "act":
			return task.action === "play"
				? pick(r, [`Play the video ${task.title}`, `Watch "${task.title}"`])
				: pick(r, [
						`${task.label.replace(/^\W+\s*/, "")} the ${noun} "${task.title}"`,
						`${task.action[0]?.toUpperCase()}${task.action.slice(1)} "${task.title}"`,
					]);
	}
}

export function makeContentGoal(r: Rng, site: ContentSite): ContentGoal {
	const { task, start } = sample(r, site);
	const from = start ?? pick(r, ["/", "/", site.sections[0] ? `/section/${site.sections[0].slug}` : "/"]);
	const creds = needsLogin(task) ? ` (username ${site.creds.user}, password ${site.creds.pass})` : "";
	return { task, start: from, text: `${phrase(r, site, task, from.startsWith("/e/"))}${creds}` };
}

export function contentAchieved(task: ContentTask, s: Session): boolean {
	switch (task.kind) {
		case "home":
			return s.path === "/";
		case "section":
			return s.path === `/section/${task.slug}`;
		case "list":
			return s.path === `/list/${task.slug}`;
		case "random":
			return s.viaRandom && s.path.startsWith("/e/");
		case "search":
			return s.lastQuery === task.query.toLowerCase();
		case "entry":
		case "first":
		case "find":
			return s.path === `/e/${task.id}`;
		case "comments":
			return s.path === `/e/${task.id}/comments`;
		case "tab":
			return s.url === `/e/${task.id}?tab=${task.slug}`;
		case "act":
			return s.acts.includes(`${task.action}:${task.id}`);
	}
}
