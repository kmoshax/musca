import type { Action } from "../browser/act";
import type { Node, Observation } from "../browser/observe";
import type { Site } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { achieved, type Task } from "./tasks";

const CLICK = ["link", "button", "clickable"];

function find(obs: Observation, roles: string[], match: (name: string) => boolean): Node | undefined {
	return obs.nodes.find((n) => roles.includes(n.role) && match(n.name) && !n.disabled);
}

function need(obs: Observation, roles: string[], what: string, match: (name: string) => boolean): Node {
	const node = find(obs, roles, match);
	if (!node) throw new Error(`no ${what} on ${obs.url}`);
	return node;
}

const click = (n: Node): Action => ({ kind: "click", node: n.id });
const navTo = (obs: Observation, label: string) => click(need(obs, CLICK, `link "${label}"`, (n) => n === label));

function needsAuth(task: Task, site: Site) {
	return task.kind !== "search" || site.loginEverywhere;
}

function signIn(obs: Observation, site: Site): Action {
	const user = need(obs, ["textbox"], "username field", (n) => n === site.placeholders.user);
	if (user.value !== site.creds.user) return { kind: "type", node: user.id, text: site.creds.user };
	const pass = need(obs, ["textbox"], "password field", (n) => n === site.placeholders.pass);
	if (pass.value !== site.creds.pass) return { kind: "type", node: pass.id, text: site.creds.pass };
	return click(need(obs, CLICK, "sign-in button", (n) => n === site.actions.login));
}

function fillListing(obs: Observation, site: Site, values: Record<string, string>): Action {
	for (const field of site.fields) {
		const want = values[field.key];
		if (want === undefined) continue;
		const role = field.kind === "select" ? "combobox" : "textbox";
		const node = need(obs, [role], `field "${field.label}"`, (n) => n.replace(/\s*\*$/, "") === field.label);
		if (node.value === want) continue;
		return field.kind === "select"
			? { kind: "select", node: node.id, option: want }
			: { kind: "type", node: node.id, text: want };
	}
	return click(need(obs, CLICK, "submit button", (n) => n === site.actions.submit));
}

export function expert(obs: Observation, site: Site, task: Task, state: Session): Action | null {
	if (achieved(task, state)) return null;
	const base = `/s/${site.seed}`;
	const url = new URL(obs.url);
	if (!url.pathname.startsWith(`${base}/`)) return { kind: "back" };
	const path = url.pathname.slice(base.length);

	if (path === "/login") return signIn(obs, site);
	if (needsAuth(task, site) && !state.authed) return navTo(obs, site.nav.settings);

	switch (task.kind) {
		case "signin":
			throw new Error("signed in but the goal is not met");
		case "search": {
			if (path !== "/items") return navTo(obs, site.nav.items);
			const box = need(obs, ["textbox"], "search box", (n) => n === site.placeholders.search);
			if (box.value !== task.query) return { kind: "type", node: box.id, text: task.query };
			return click(need(obs, CLICK, "search button", (n) => n === site.actions.search));
		}
		case "save": {
			if (path === `/items/${task.item.id}`)
				return click(need(obs, CLICK, "save button", (n) => n === site.actions.save));
			if (path === "/items") return click(need(obs, ["link"], `item "${task.item.name}"`, (n) => n === task.item.name));
			return navTo(obs, site.nav.items);
		}
		case "create":
			return path === "/new" ? fillListing(obs, site, task.values) : navTo(obs, site.nav.create);
		case "toggle": {
			if (path !== "/settings") return navTo(obs, site.nav.settings);
			const label = site.toggles[task.index] ?? "";
			const box = need(obs, ["checkbox", "switch"], `toggle "${label}"`, (n) => n === label);
			return box.checked ? click(need(obs, CLICK, "apply button", (n) => n === site.actions.apply)) : click(box);
		}
	}
}
