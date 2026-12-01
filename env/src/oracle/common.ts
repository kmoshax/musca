import type { Action } from "../browser/act";
import type { Node, Observation } from "../browser/observe";

export const by = (obs: Observation, ...hints: string[]) =>
	obs.nodes.filter((n) => n.hint !== null && hints.includes(n.hint) && !n.disabled);
export const one = (obs: Observation, hint: string): Node | undefined => by(obs, hint)[0];
export const clicks = (nodes: Node[]): Action[] => nodes.map((n) => ({ kind: "click", node: n.id }));
export const type = (n: Node | undefined, text: string): Action[] => (n ? [{ kind: "type", node: n.id, text }] : []);
export const enter = (n: Node | undefined): Action[] => (n ? [{ kind: "press", node: n.id, key: "Enter" }] : []);

export function blockers(obs: Observation): Action[] {
	const popup = clicks(by(obs, "popup-close", "popup-decline", "popup-subscribe"));
	return popup.length ? popup : clicks(by(obs, "cookie-accept", "cookie-reject"));
}

export function signIn(obs: Observation, creds: { user: string; pass: string }): Action[] {
	const user = one(obs, "login-user");
	const pass = one(obs, "login-pass");
	const todo = [
		...(user?.value === creds.user ? [] : type(user, creds.user)),
		...(pass?.value === creds.pass ? [] : type(pass, creds.pass)),
	];
	return todo.length ? todo : [...clicks(by(obs, "login-go")), ...enter(pass)];
}

export function search(obs: Observation, query: string): Action[] {
	const fields = [one(obs, "search"), one(obs, "header-search")].filter((n): n is Node => !!n);
	const ready = fields.find((f) => f.value === query);
	if (ready) {
		const go = ready.hint === "search" ? "search-go" : "header-search-go";
		return [...clicks(by(obs, go)), ...enter(ready)];
	}
	return fields.flatMap((f) => type(f, query));
}

export function navigate(obs: Observation, ...hints: string[]): Action[] {
	const direct = clicks(by(obs, ...hints));
	if (direct.length) return direct;
	const menuOpen = obs.nodes.some((n) => n.hint?.startsWith("nav-") && n.hint !== "nav-logo");
	return menuOpen ? [] : clicks(by(obs, "menu"));
}

export function sitePath(obs: Observation, seed: number): string | null {
	const base = `/s/${seed}`;
	const url = new URL(obs.url);
	return url.pathname.startsWith(`${base}/`) ? url.pathname.slice(base.length) : null;
}
