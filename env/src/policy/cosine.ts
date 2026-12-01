import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import { cosine, embed } from "../embed";
import { describe } from "./describe";
import { type Candidate, candidates } from "./novelty";

export function cosinePolicy(texts: (goal: string) => string[]) {
	const taken = new Set<string>();
	return async (obs: Observation, goal: string): Promise<Action | null> => {
		const all = candidates(obs, texts(goal)).filter((c) => c.action.kind !== "back" && !taken.has(c.key));
		if (!all.length) return null;
		const descriptions = all.map((c) => `passage: ${describe(obs, c.action)}`);
		const [query, ...vectors] = await embed([`query: ${goal}`, ...descriptions]);
		const scores = vectors.map((v) => cosine(query as Float32Array, v));
		const best = scores.indexOf(Math.max(...scores));
		const chosen = all[best] as Candidate;
		taken.add(chosen.key);
		return chosen.action;
	};
}
