import { type Item, pick, type Rng, type Site, shuffle } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { ADJECTIVES, NOUNS, TOGGLES } from "../sitegen/vocab";

export type Task =
	| { kind: "signin" }
	| { kind: "search"; query: string }
	| { kind: "save"; item: Item }
	| { kind: "create"; values: Record<string, string> }
	| { kind: "toggle"; index: number };

export type Goal = { task: Task; text: string; start: string };

const START = ["/", "/items", "/new", "/settings", "/login"];

const FIELD_WORDS: Record<string, [string, string]> = {
	title: ["title", "العنوان"],
	price: ["price", "السعر"],
	category: ["category", "الفئة"],
	condition: ["condition", "الحالة"],
	description: ["description", "الوصف"],
	location: ["location", "المدينة"],
};

function fieldValue(r: Rng, site: Site, key: string): string {
	const field = site.fields.find((f) => f.key === key);
	if (field?.options) return pick(r, field.options);
	if (key === "price") return String(5 + Math.floor(r() * 500));
	if (key === "description") return `${pick(r, ADJECTIVES)} and ${pick(r, ADJECTIVES)}`;
	if (key === "location") return pick(r, ["Cairo", "Giza", "Alexandria", "Tanta"]);
	return `${pick(r, ADJECTIVES)} ${pick(r, NOUNS)}`;
}

function sample(r: Rng, site: Site): Task {
	const unique = site.items.filter((it) => site.items.filter((x) => x.name === it.name).length === 1);
	const kind = pick(r, ["signin", "search", "save", "create", "toggle"] as const);
	if (kind === "search") return { kind, query: pick(r, [...ADJECTIVES, ...NOUNS]) };
	if (kind === "save" && unique.length) return { kind, item: pick(r, unique) };
	if (kind === "create") {
		const keys = site.fields.filter((f) => f.required || r() < 0.4).map((f) => f.key);
		return { kind, values: Object.fromEntries(keys.map((k) => [k, fieldValue(r, site, k)])) };
	}
	if (kind === "toggle") return { kind, index: Math.floor(r() * TOGGLES.length) };
	return { kind: "signin" };
}

function phrase(r: Rng, task: Task): string {
	const ar = r() < 0.3;
	switch (task.kind) {
		case "signin":
			return ar ? "سجل الدخول" : pick(r, ["Sign in", "Log in to your account"]);
		case "search":
			return ar ? `ابحث عن ${task.query}` : pick(r, [`Search for ${task.query}`, `Find ${task.query}`]);
		case "save":
			return ar
				? `احفظ ${task.item.name}`
				: pick(r, [`Save the ${task.item.name}`, `Add the ${task.item.name} to your list`]);
		case "create": {
			const parts = Object.entries(task.values).map(([k, v]) => `${FIELD_WORDS[k]?.[ar ? 1 : 0] ?? k} ${v}`);
			return ar
				? `اعمل إعلان: ${parts.join("، ")}`
				: `${pick(r, ["Create a listing", "List an item"])}: ${parts.join(", ")}`;
		}
		case "toggle": {
			const name = TOGGLES[task.index]?.[ar ? 1 : 0] ?? "";
			return ar ? `فعّل ${name}` : pick(r, [`Turn on ${name}`, `Enable ${name}`]);
		}
	}
}

export function makeGoal(r: Rng, site: Site): Goal {
	const task = sample(r, site);
	const creds = `(username ${site.creds.user}, password ${site.creds.pass})`;
	return { task, text: `${phrase(r, task)} ${creds}`, start: pick(r, shuffle(r, START)) };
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
