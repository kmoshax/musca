import { parseArgs } from "node:util";
import { type Action, act } from "../browser/act";
import type { Observation } from "../browser/observe";
import { observe } from "../browser/observe";
import { openView, type View } from "../browser/view";
import { cosine, embed } from "../embed";
import { goalSpans } from "../goal";
import { expert } from "../oracle/expert";
import { achieved, makeGoal } from "../oracle/tasks";
import { describe } from "../policy/describe";
import { candidates } from "../policy/novelty";
import { startServer } from "../sitegen/server";
import { makeSite, pick, rng, type Site } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { openSite, sessionState } from "../sites";
import { encodeStep, historyEntry } from "./encode";

const { values } = parseArgs({
	options: {
		policies: { type: "string", default: "musca,cosine,random,oracle" },
		sites: { type: "string", default: "40" },
		seed: { type: "string", default: "1000" },
		steps: { type: "string", default: "25" },
		parallel: { type: "string", default: "4" },
		model: { type: "string", default: "http://127.0.0.1:4930" },
		trace: { type: "boolean", default: false },
	},
});

type Ctx = { obs: Observation; goal: string; history: string[]; site: Site; state: Session; seed: number };
type Policy = (c: Ctx) => Promise<Action | null>;

const POLICIES: Record<string, Policy> = {
	musca: async (c) => {
		const step = encodeStep(c.obs, c.goal, c.history.slice(-3));
		if (!step.actions.length) return null;
		const res = await fetch(values.model, { method: "POST", body: JSON.stringify(step) });
		if (!res.ok) throw new Error(`model server ${res.status}: ${await res.text()}`);
		const { index } = (await res.json()) as { index: number };
		return step.actions[index] ?? null;
	},
	cosine: async (c) => {
		const all = candidates(c.obs, goalSpans(c.goal)).filter((x) => x.action.kind !== "back");
		if (!all.length) return null;
		const [goal, ...vs] = await embed([`query: ${c.goal}`, ...all.map((x) => `passage: ${describe(c.obs, x.action)}`)]);
		const scores = vs.map((v) => cosine(goal as Float32Array, v));
		return all[scores.indexOf(Math.max(...scores))]?.action ?? null;
	},
	random: async (c) => {
		const all = candidates(c.obs, goalSpans(c.goal));
		return all.length ? pick(rng(c.seed * 31 + c.history.length), all).action : null;
	},
	oracle: async (c) => {
		const options = expert(c.obs, c.site, makeGoal(rng(c.seed), c.site).task, c.state);
		return options?.[0] ?? null;
	},
};

async function run(v: View, name: string, seed: number) {
	const site = makeSite(seed);
	const goal = makeGoal(rng(seed), site);
	await openSite(v, seed, goal.start);
	const history: string[] = [];
	let last: { text: string; failed: boolean; obs: Observation } | null = null;
	for (let i = 0; i < Number(values.steps); i++) {
		const state = await sessionState(v, site);
		if (achieved(goal.task, state)) return { success: true, steps: i, kind: goal.task.kind };
		const obs = await observe(v);
		if (last) {
			history.push(historyEntry(last.text, last.failed, last.obs, obs));
			if (values.trace) console.log(`  ${seed} ${new URL(last.obs.url).pathname} → ${history.at(-1)}`);
		}
		const action = await (POLICIES[name] as Policy)({ obs, goal: goal.text, history, site, state, seed });
		if (!action) break;
		const outcome = await act(v, action);
		last = { text: describe(obs, action), failed: !!outcome.error, obs };
	}
	return { success: achieved(goal.task, await sessionState(v, site)), steps: history.length, kind: goal.task.kind };
}

const server = startServer();
const seeds = Array.from({ length: Number(values.sites) }, (_, i) => Number(values.seed) + i);
const table: Record<string, Record<string, string>> = {};
for (const name of values.policies.split(",")) {
	if (!POLICIES[name]) throw new Error(`unknown policy ${name}`);
	const byKind: Record<string, { n: number; ok: number }> = {};
	const queue = [...seeds];
	const t0 = performance.now();
	await Promise.all(
		Array.from({ length: Number(values.parallel) }, async () => {
			for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) {
				const v = await openView();
				const res = await run(v, name, seed).finally(() => v.view.close());
				const k = (byKind[res.kind] ??= { n: 0, ok: 0 });
				k.n++;
				k.ok += res.success ? 1 : 0;
			}
		}),
	);
	const all = Object.values(byKind).reduce((a, k) => ({ n: a.n + k.n, ok: a.ok + k.ok }), { n: 0, ok: 0 });
	table[name] = Object.fromEntries([
		["all", `${all.ok}/${all.n}`],
		...Object.entries(byKind).map(([k, x]) => [k, `${x.ok}/${x.n}`]),
	]);
	console.log(`${name}: ${all.ok}/${all.n} in ${((performance.now() - t0) / 1000).toFixed(0)}s`);
}
console.table(table);
server.stop(true);
