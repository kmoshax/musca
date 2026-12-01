import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";

export function describe(obs: Observation, a: Action): string {
	if (a.kind === "click") {
		const n = obs.nodes[a.node];
		return `click ${n?.role ?? ""} ${n?.name ?? ""}`;
	}
	if (a.kind === "type") return `type "${a.text}" into ${obs.nodes[a.node]?.name ?? "field"}`;
	if (a.kind === "press") return `press Enter in ${obs.nodes[a.node]?.name ?? "field"}`;
	if (a.kind === "select") return `select ${a.option} in ${obs.nodes[a.node]?.name ?? "list"}`;
	if (a.kind === "request") {
		const params = Object.entries(a.params ?? {})
			.map(([k, v]) => `${k}=${v}`)
			.join(" ");
		return `send ${obs.requests[a.index]?.method ?? ""} ${obs.requests[a.index]?.path ?? ""} ${params}`;
	}
	return "go back";
}

export const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
