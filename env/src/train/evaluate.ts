import { parseArgs } from "node:util";
import { openView, type View } from "../browser/view";
import { expert } from "../oracle/expert";
import { achieved, makeGoal } from "../oracle/tasks";
import { startServer } from "../sitegen/server";
import { makeSite, rng, type Site } from "../sitegen/site";
import { openSite, sessionState } from "../sites";
import { cosinePolicy, muscaPolicy, type Policy, randomPolicy } from "./policies";
import { rollout } from "./rollout";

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

type Run = { v: View; seed: number; site: Site };

const POLICIES: Record<string, (run: Run) => Policy> = {
	musca: () => muscaPolicy(values.model),
	cosine: () => cosinePolicy,
	random: () => randomPolicy,
	oracle:
		({ v, seed, site }) =>
		async (c) =>
			expert(c.obs, site, makeGoal(rng(seed), site).task, await sessionState(v, site))?.[0] ?? null,
};

async function run(v: View, name: string, seed: number) {
	const site = makeSite(seed);
	const goal = makeGoal(rng(seed), site);
	await openSite(v, seed, goal.start);
	const policy = (POLICIES[name] as (run: Run) => Policy)({ v, seed, site });
	const done = async () => achieved(goal.task, await sessionState(v, site));
	const trace = values.trace ? (line: string) => console.log(`  ${seed} ${line}`) : undefined;
	const res = await rollout(v, policy, goal.text, seed, done, Number(values.steps), trace);
	return { ...res, kind: goal.task.kind };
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
