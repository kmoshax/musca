import { type Action, act } from "../browser/act";
import { type Observation, observe } from "../browser/observe";
import type { View } from "../browser/view";
import { describe } from "../policy/describe";
import { historyEntry } from "./encode";
import type { Policy } from "./policies";

export type Rollout = { success: boolean; steps: number; history: string[] };

export async function rollout(
	v: View,
	policy: Policy,
	goal: string,
	seed: number,
	done: (obs: Observation) => Promise<boolean>,
	maxSteps: number,
	trace?: (line: string) => void,
	beforeAct?: (obs: Observation, action: Action, text: string) => Promise<void>,
): Promise<Rollout> {
	const history: string[] = [];
	let last: { text: string; failed: boolean; obs: Observation } | null = null;
	for (let i = 0; i < maxSteps; i++) {
		const obs = await observe(v);
		if (last) {
			history.push(historyEntry(last.text, last.failed, last.obs, obs));
			trace?.(`${new URL(last.obs.url).pathname} → ${history.at(-1)}`);
		}
		if (await done(obs)) return { success: true, steps: i, history };
		const action = await policy({ obs, goal, history, seed });
		if (!action) break;
		await beforeAct?.(obs, action, describe(obs, action));
		const outcome = await act(v, action);
		last = { text: describe(obs, action), failed: !!outcome.error, obs };
	}
	const final = await observe(v);
	if (last) history.push(historyEntry(last.text, last.failed, last.obs, final));
	return { success: await done(final), steps: history.length, history };
}
