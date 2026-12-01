import type { Action } from "../browser/act";
import type { Node, Observation } from "../browser/observe";
import type { Site } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { achieved, type Task } from "./tasks";

const by = (obs: Observation, ...hints: string[]) =>
	obs.nodes.filter((n) => n.hint !== null && hints.includes(n.hint) && !n.disabled);
const one = (obs: Observation, hint: string): Node | undefined => by(obs, hint)[0];
const clicks = (nodes: Node[]): Action[] => nodes.map((n) => ({ kind: "click", node: n.id }));
const type = (n: Node | undefined, text: string): Action[] => (n ? [{ kind: "type", node: n.id, text }] : []);
const enter = (n: Node | undefined): Action[] => (n ? [{ kind: "press", node: n.id, key: "Enter" }] : []);

function reach(obs: Observation, link: string): Action[] {
	const direct = clicks(by(obs, link));
	if (direct.length) return direct;
	if (link === "nav-settings") {
		const account = clicks(by(obs, "account"));
		if (account.length) return account;
	}
	const menuOpen = by(obs, "nav-home", "nav-items", "nav-create").length > 0;
	return menuOpen ? [] : clicks(by(obs, "menu"));
}

function signIn(obs: Observation, site: Site): Action[] {
	const user = one(obs, "login-user");
	const pass = one(obs, "login-pass");
	const todo = [
		...(user?.value === site.creds.user ? [] : type(user, site.creds.user)),
		...(pass?.value === site.creds.pass ? [] : type(pass, site.creds.pass)),
	];
	return todo.length ? todo : [...clicks(by(obs, "login-go")), ...enter(pass)];
}

function searchApi(obs: Observation, query: string): Action[] {
	const index = obs.requests.findIndex((r) => r.method === "GET" && /\/api\/items(\?|$)/.test(r.path));
	return index >= 0 ? [{ kind: "request", index, params: { q: query } }] : [];
}

function search(obs: Observation, query: string): Action[] {
	const fields = [one(obs, "search"), one(obs, "header-search")].filter((n): n is Node => !!n);
	const ready = fields.find((f) => f.value === query);
	if (ready) {
		const go = ready.hint === "search" ? "search-go" : "header-search-go";
		return [...clicks(by(obs, go)), ...enter(ready)];
	}
	return fields.flatMap((f) => type(f, query));
}

function save(obs: Observation, site: Site, id: number, name: string): Action[] {
	const direct = clicks([...by(obs, `save-${id}`), ...by(obs, `item-${id}`)]);
	if (direct.length) return direct;
	const position = site.items.findIndex((it) => it.id === id);
	const page = Math.floor(position / site.layout.pageSize) + 1;
	const unfiltered = (one(obs, "search")?.value ?? "") === "";
	return [...(unfiltered ? clicks(by(obs, `page-${page}`)) : []), ...search(obs, name)];
}

function create(obs: Observation, site: Site, values: Record<string, string>): Action[] {
	const todo = site.fields.flatMap((f): Action[] => {
		const want = values[f.key];
		const node = one(obs, `field-${f.key}`);
		if (want === undefined || !node || node.value === want) return [];
		return f.kind === "select" ? [{ kind: "select", node: node.id, option: want }] : type(node, want);
	});
	if (todo.length) return todo;
	const text = site.fields
		.filter((f) => f.kind === "text" || f.kind === "number")
		.map((f) => one(obs, `field-${f.key}`));
	return [...clicks(by(obs, "submit")), ...enter(text.find((n) => n))];
}

export function expert(obs: Observation, site: Site, task: Task, state: Session): Action[] | null {
	if (achieved(task, state)) return null;
	const base = `/s/${site.seed}`;
	const url = new URL(obs.url);
	if (!url.pathname.startsWith(`${base}/`)) return [{ kind: "back" }];
	const path = url.pathname.slice(base.length);

	const popup = clicks(by(obs, "popup-close", "popup-decline", "popup-subscribe"));
	if (popup.length) return popup;
	const cookie = clicks(by(obs, "cookie-accept", "cookie-reject"));
	if (cookie.length) return cookie;

	const options = ((): Action[] => {
		if (path === "/login") return signIn(obs, site);
		if (!state.authed && (task.kind !== "search" || site.loginEverywhere)) {
			const ways = clicks(by(obs, "nav-signin", "nav-create", "nav-settings"));
			return ways.length ? ways : clicks(by(obs, "menu"));
		}
		switch (task.kind) {
			case "signin":
				return [];
			case "search":
				return [...search(obs, task.query), ...searchApi(obs, task.query)];
			case "save":
				return save(obs, site, task.item.id, task.item.name);
			case "create":
				return path === "/new" ? create(obs, site, task.values) : reach(obs, "nav-create");
			case "toggle": {
				if (path !== "/settings") return reach(obs, "nav-settings");
				const box = one(obs, `toggle-${task.index}`);
				return box?.checked ? clicks(by(obs, "apply")) : clicks(box ? [box] : []);
			}
		}
	})();
	if (!options.length) throw new Error(`no way forward for ${task.kind} on ${path}`);
	return options;
}
