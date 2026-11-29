import { sleep } from "bun";
import { type Action, act, type Outcome } from "../browser/act";
import { type Observation, observe } from "../browser/observe";
import { evaluate, settle, type View } from "../browser/view";

export type Status = { done: boolean; reward: number; raw: number; reason: string | null };

const STATUS = `({ done: WOB_DONE_GLOBAL, reward: WOB_REWARD_GLOBAL, raw: WOB_RAW_REWARD_GLOBAL, reason: WOB_REWARD_REASON })`;

export async function startTask(v: View, url: string, seed: number): Promise<string> {
	await v.view.navigate(url);
	await settle(v);
	for (let i = 0; i < 40; i++) {
		if (await evaluate<boolean>(v, "typeof core !== 'undefined' && typeof genProblem === 'function'")) break;
		await sleep(25);
	}
	return evaluate<string>(
		v,
		`(() => { Math.seedrandom(${JSON.stringify(String(seed))}); core.EPISODE_MAX_TIME = 600000; core.startEpisodeReal(); const u = core.getUtterance(); return typeof u === 'string' ? u : u.utterance; })()`,
	);
}

export const taskStatus = (v: View) => evaluate<Status>(v, STATUS);

export type TaskStep = { obs: Observation; action: Action; outcome: Outcome };

export type Policy = (obs: Observation, goal: string) => Action | null | Promise<Action | null>;

export function goalTexts(goal: string): string[] {
	const quoted = [...goal.matchAll(/"([^"]+)"/g)].map((m) => m[1] as string);
	const words = goal.split(/[\s,.:"]+/).filter((w) => w.length > 1);
	return [...new Set([...quoted, ...words])];
}

export async function runTask(v: View, url: string, seed: number, policy: Policy, maxSteps: number) {
	const goal = await startTask(v, url, seed);
	const steps: TaskStep[] = [];
	for (let i = 0; i < maxSteps; i++) {
		const obs = await observe(v);
		const action = await policy(obs, goal);
		if (!action) break;
		const outcome = await act(v, action);
		steps.push({ obs, action, outcome });
		if ((await taskStatus(v)).done) break;
	}
	return { goal, steps, status: await taskStatus(v) };
}
