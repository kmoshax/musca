import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { openView } from "../browser/view";
import { goalTexts } from "../goal";
import { cosinePolicy } from "../policy/cosine";
import { candidates } from "../policy/novelty";
import { pick, rng } from "../sitegen/site";
import { type Policy, runTask } from "./episode";
import { miniwobTasks, serveMiniwob } from "./serve";

const { values } = parseArgs({
	options: {
		tasks: { type: "string", default: "all" },
		policy: { type: "string", default: "random" },
		episodes: { type: "string", default: "5" },
		steps: { type: "string", default: "10" },
		parallel: { type: "string", default: "4" },
		port: { type: "string", default: "4918" },
		out: { type: "string" },
	},
});

const POLICIES: Record<string, (seed: number) => Policy> = {
	random: (seed) => randomPolicy(seed),
	cosine: () => cosinePolicy(goalTexts),
};

function randomPolicy(seed: number): Policy {
	const r = rng(seed);
	return (obs, goal) => {
		const all = candidates(obs, goalTexts(goal)).filter((c) => c.action.kind !== "back");
		return all.length ? pick(r, all).action : null;
	};
}

function policyFor(name: string) {
	const make = POLICIES[name];
	if (!make) throw new Error(`unknown policy ${name}; one of ${Object.keys(POLICIES).join(", ")}`);
	return make;
}

const makePolicy = policyFor(values.policy);
const out = values.out ?? `../data/miniwob-${values.policy}.jsonl`;
const server = serveMiniwob(Number(values.port));
const tasks = values.tasks === "all" ? miniwobTasks() : values.tasks.split(",");
const episodes = Number(values.episodes);
mkdirSync(dirname(out), { recursive: true });
const writer = Bun.file(out).writer();
const results = new Map<string, { success: number; reward: number; errors: number }>();

async function runOne(task: string) {
	const totals = { success: 0, reward: 0, errors: 0 };
	for (let ep = 0; ep < episodes; ep++) {
		const v = await openView();
		const url = `http://localhost:${server.port}/miniwob/${task}.html`;
		const result = await runTask(v, url, ep, makePolicy(ep * 7919 + task.length), Number(values.steps))
			.catch((err: Error) => {
				console.warn(`${task} #${ep}: ${err.message}`);
				totals.errors++;
				return null;
			})
			.finally(() => v.view.close());
		if (!result) continue;
		if (result.status.raw > 0) totals.success++;
		totals.reward += result.status.raw;
		writer.write(`${JSON.stringify({ task, episode: ep, ...result })}\n`);
	}
	results.set(task, totals);
}

const queue = [...tasks];
const t0 = performance.now();
await Promise.all(
	Array.from({ length: Number(values.parallel) }, async () => {
		for (let task = queue.shift(); task !== undefined; task = queue.shift()) await runOne(task);
	}),
);
await writer.end();
server.stop(true);

const rows = [...results.entries()]
	.map(([task, t]) => ({ task, success: t.success / episodes, reward: t.reward / episodes, errors: t.errors }))
	.sort((a, b) => b.success - a.success);
console.table(rows.map((r) => ({ ...r, success: `${Math.round(r.success * 100)}%`, reward: r.reward.toFixed(2) })));
const mean = rows.reduce((a, r) => a + r.success, 0) / Math.max(rows.length, 1);
console.log(
	`${rows.length} tasks × ${episodes} episodes in ${((performance.now() - t0) / 1000).toFixed(0)}s — mean success ${(mean * 100).toFixed(1)}%`,
);
