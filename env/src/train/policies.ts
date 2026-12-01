import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import { cosine, embed } from "../embed";
import { goalSpans } from "../goal";
import { describe } from "../policy/describe";
import { candidates } from "../policy/novelty";
import { pick, rng } from "../sitegen/site";
import { encodeStep } from "./encode";

export type Ctx = { obs: Observation; goal: string; history: string[]; seed: number };
export type Policy = (c: Ctx) => Promise<Action | null>;

export const muscaPolicy =
	(server: string): Policy =>
	async (c) => {
		const step = encodeStep(c.obs, c.goal, c.history.slice(-3));
		if (!step.actions.length) return null;
		const res = await fetch(server, { method: "POST", body: JSON.stringify(step) });
		if (!res.ok) throw new Error(`model server ${res.status}: ${await res.text()}`);
		const { index } = (await res.json()) as { index: number };
		return step.actions[index] ?? null;
	};

export const cosinePolicy: Policy = async (c) => {
	const all = candidates(c.obs, goalSpans(c.goal)).filter((x) => x.action.kind !== "back");
	if (!all.length) return null;
	const [goal, ...vs] = await embed([`query: ${c.goal}`, ...all.map((x) => `passage: ${describe(c.obs, x.action)}`)]);
	const scores = vs.map((v) => cosine(goal as Float32Array, v));
	return all[scores.indexOf(Math.max(...scores))]?.action ?? null;
};

export const randomPolicy: Policy = async (c) => {
	const all = candidates(c.obs, goalSpans(c.goal));
	return all.length ? pick(rng(c.seed * 31 + c.history.length), all).action : null;
};
