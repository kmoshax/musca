import { parseArgs } from "node:util";
import { type Action, act, type Outcome } from "../browser/act";
import { type Observation, observe } from "../browser/observe";
import { openView, type View } from "../browser/view";
import { goalTexts } from "../goal";
import { jsonlWriter } from "../jsonl";
import { candidates } from "../policy/novelty";
import { startServer } from "../sitegen/server";
import { pick, rng } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { openSite, sessionState } from "../sites";
import { type Scenario, scenario } from "./scenario";

const { values } = parseArgs({
	options: {
		sites: { type: "string", default: "20" },
		episodes: { type: "string", default: "5" },
		seed: { type: "string", default: "1" },
		noise: { type: "string", default: "0.2" },
		steps: { type: "string", default: "40" },
		parallel: { type: "string", default: "4" },
		out: { type: "string", default: "../data/oracle.jsonl" },
	},
});

type Step = { obs: Observation; state: Session; expert: Action[]; taken: Action; noise: boolean; outcome: Outcome };
type Result = {
	goal: { text: string; start: string; kind: string; task: string };
	steps: Step[];
	success: boolean;
	stuck: string | null;
};

const noise = Number(values.noise);

async function episode(v: View, seed: number, n: number): Promise<Result> {
	const r = rng(seed * 7919 + n);
	const sc: Scenario = scenario(seed, r);
	const goal = { text: sc.goal, start: sc.start, kind: sc.kind, task: sc.task };
	await openSite(v, seed, sc.start);
	const steps: Step[] = [];
	for (let i = 0; i < Number(values.steps); i++) {
		const obs = await observe(v, { crops: true });
		const state = await sessionState(v, { seed });
		let wanted: Action[] | null;
		try {
			wanted = sc.expert(obs, state);
		} catch (err) {
			return { goal, steps, success: false, stuck: (err as Error).message };
		}
		if (!wanted) return { goal, steps, success: true, stuck: null };
		const forced = r() < noise;
		const options = forced ? candidates(obs, goalTexts(sc.goal)) : [];
		const noisy = forced && options.length > 0;
		const taken = noisy ? pick(r, options).action : pick(r, wanted);
		const outcome = await act(v, taken);
		steps.push({ obs, state, expert: wanted, taken, noise: noisy, outcome });
	}
	const success = sc.achieved(await sessionState(v, { seed }));
	return { goal, steps, success, stuck: success ? null : "out of steps" };
}

const server = startServer();
const writer = jsonlWriter(values.out);
const seeds = Array.from({ length: Number(values.sites) }, (_, i) => Number(values.seed) + i);
const tally = new Map<string, { runs: number; success: number; steps: number; noisy: number }>();
const expiry = { runs: 0, success: 0 };
const stuck = new Map<string, number>();

async function collectSite(seed: number) {
	for (let n = 0; n < Number(values.episodes); n++) {
		const v = await openView();
		const res = await episode(v, seed, n).finally(() => v.view.close());
		writer.write({ seed, episode: n, ...res });
		const t = tally.get(`${res.goal.kind}:${res.goal.task}`) ?? { runs: 0, success: 0, steps: 0, noisy: 0 };
		t.runs++;
		t.success += res.success ? 1 : 0;
		t.steps += res.steps.length;
		t.noisy += res.steps.filter((s) => s.noise).length;
		tally.set(`${res.goal.kind}:${res.goal.task}`, t);
		if (res.steps.some((s) => s.state.expired)) {
			expiry.runs++;
			expiry.success += res.success ? 1 : 0;
		}
		if (res.stuck) {
			const reason = res.stuck.replace(/https?:\/\/\S+/g, "<url>").replace(/"[^"]*"/g, '"…"');
			stuck.set(reason, (stuck.get(reason) ?? 0) + 1);
		}
	}
}

const t0 = performance.now();
const queue = [...seeds];
await Promise.all(
	Array.from({ length: Number(values.parallel) }, async () => {
		for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) await collectSite(seed);
	}),
);
await writer.end();
server.stop(true);

console.table(
	[...tally.entries()].map(([task, t]) => ({
		task,
		runs: t.runs,
		success: `${Math.round((100 * t.success) / t.runs)}%`,
		"avg steps": (t.steps / t.runs).toFixed(1),
		"forced mistakes": t.noisy,
	})),
);
console.log(`session expired mid-task in ${expiry.runs} episodes, ${expiry.success} still succeeded`);
if (stuck.size) console.log("stuck:", Object.fromEntries(stuck));
console.log(
	`noise ${noise}, ${seeds.length} sites in ${((performance.now() - t0) / 1000).toFixed(0)}s → ${values.out}`,
);
