import { type Item, pick, type Rng, type Site } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { ADJECTIVES, NOUNS } from "../sitegen/vocab";

export type Task =
	| { kind: "signin" }
	| { kind: "search"; query: string }
	| { kind: "save"; item: Item }
	| { kind: "create"; values: Record<string, string> }
	| { kind: "toggle"; index: number; name: string };

export type Goal = { task: Task; text: string; start: string };

const START = ["/", "/items", "/new", "/settings", "/login", "/items?q="];

const FIELD_WORDS: Record<string, string[]> = {
	title: ["title", "name"],
	price: ["price", "cost"],
	category: ["category", "type"],
	condition: ["condition", "state"],
	description: ["description", "details"],
	location: ["location", "city"],
};

function fieldValue(r: Rng, site: Site, key: string): string {
	const field = site.fields.find((f) => f.key === key);
	if (field?.options) return pick(r, field.options);
	if (key === "price") return String(5 + Math.floor(r() * 500));
	if (key === "description") return `${pick(r, ADJECTIVES)} and ${pick(r, ADJECTIVES)}`;
	if (key === "location") return pick(r, ["Cairo", "Giza", "Alexandria", "Boston", "Lyon"]);
	return `${pick(r, ADJECTIVES)} ${pick(r, NOUNS)}`;
}

function sample(r: Rng, site: Site): Task {
	const unique = site.items.filter((it) => site.items.filter((x) => x.name === it.name).length === 1);
	const kind = pick(r, ["signin", "search", "save", "create", "toggle"] as const);
	if (kind === "search") return { kind, query: r() < 0.5 ? pick(r, site.items).name : pick(r, [...ADJECTIVES, ...NOUNS]) };
	if (kind === "save" && unique.length) return { kind, item: pick(r, unique) };
	if (kind === "create") {
		const keys = site.fields.filter((f) => f.required || r() < 0.4).map((f) => f.key);
		return { kind, values: Object.fromEntries(keys.map((k) => [k, fieldValue(r, site, k)])) };
	}
	if (kind === "toggle") {
		const index = Math.floor(r() * site.toggles.length);
		return { kind, index, name: site.toggles[index] ?? "" };
	}
	return { kind: "signin" };
}

function phrase(r: Rng, task: Task): string {
	switch (task.kind) {
		case "signin":
			return pick(r, ["Sign in", "Log in to your account", "Log into the site", "Sign into your account"]);
		case "search": {
			const q = task.query;
			return pick(r, [
				`Search for ${q}`,
				`Find ${q}`,
				`Look up ${q}`,
				`Search the store for ${q}`,
				`Show me results for ${q}`,
			]);
		}
		case "save": {
			const n = task.item.name;
			return pick(r, [
				`Save the ${n}`,
				`Add the ${n} to your list`,
				`Add ${n} to the cart`,
				`Bookmark the ${n}`,
				`Keep the ${n} for later`,
			]);
		}
		case "create": {
			const parts = Object.entries(task.values).map(([k, v]) => `${pick(r, FIELD_WORDS[k] ?? [k])} ${v}`);
			return `${pick(r, ["Create a listing", "List an item", "Post an ad", "Sell an item"])} with ${parts.join(", ")}`;
		}
		case "toggle":
			return pick(r, [
				`Turn on ${task.name}`,
				`Enable ${task.name}`,
				`Switch on ${task.name}`,
				`Activate ${task.name}`,
			]);
	}
}

export function makeGoal(r: Rng, site: Site): Goal {
	const task = sample(r, site);
	const creds = `(username ${site.creds.user}, password ${site.creds.pass})`;
	return { task, text: `${phrase(r, task)} ${creds}`, start: pick(r, START) };
}

export function achieved(task: Task, s: Session): boolean {
	switch (task.kind) {
		case "signin":
			return s.authed;
		case "search":
			return s.lastQuery === task.query.toLowerCase();
		case "save":
			return s.saved.includes(task.item.id);
		case "create":
			return s.created.some((row) => Object.entries(task.values).every(([k, v]) => row[k] === v));
		case "toggle":
			return s.toggles[`t${task.index}`] === true;
	}
}
