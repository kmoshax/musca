import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import { cosine, embed } from "../embed";
import { type Candidate, candidates } from "./novelty";

const describe = (obs: Observation, c: Candidate): string => {
	const a = c.action;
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
};

export function cosinePolicy(texts: (goal: string) => string[]) {
	const taken = new Set<string>();
	return async (obs: Observation, goal: string): Promise<Action | null> => {
		const all = candidates(obs, texts(goal)).filter((c) => c.action.kind !== "back" && !taken.has(c.key));
		if (!all.length) return null;
		const descriptions = all.map((c) => `passage: ${describe(obs, c)}`);
		const [query, ...vectors] = await embed([`query: ${goal}`, ...descriptions]);
		const scores = vectors.map((v) => cosine(query as Float32Array, v));
		const best = scores.indexOf(Math.max(...scores));
		const chosen = all[best] as Candidate;
		taken.add(chosen.key);
		return chosen.action;
	};
}
