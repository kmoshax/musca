import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import type { Site } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { blockers, by, clicks, enter, navigate, one, search, signIn, sitePath, type } from "./common";
import { achieved, type Task } from "./tasks";

function reach(obs: Observation, link: string): Action[] {
	const direct = clicks(by(obs, link));
	if (direct.length) return direct;
	if (link === "nav-settings") {
		const account = clicks(by(obs, "account"));
		if (account.length) return account;
	}
	return navigate(obs, link);
}

function searchApi(obs: Observation, query: string): Action[] {
	const index = obs.requests.findIndex((r) => r.method === "GET" && /\/api\/items(\?|$)/.test(r.path));
	return index >= 0 ? [{ kind: "request", index, params: { q: query } }] : [];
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
	const path = sitePath(obs, site.seed);
	if (path === null) return [{ kind: "back" }];
	const blocked = blockers(obs);
	if (blocked.length) return blocked;

	const options = ((): Action[] => {
		if (path === "/login") return signIn(obs, site.creds);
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
