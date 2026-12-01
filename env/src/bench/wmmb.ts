import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { evaluate, openView, settle } from "../browser/view";
import { jsonlWriter } from "../jsonl";
import { cosinePolicy, muscaPolicy, type Policy, randomPolicy } from "../train/policies";
import { rollout } from "../train/rollout";
import { writeLeaderboard } from "./leaderboard";
import { type RealTask, suite, WMMB, wmmbVersion } from "./tasks";

const { values } = parseArgs({
	options: {
		policies: { type: "string", default: "musca,cosine,random" },
		suite: { type: "string", default: "full" },
		tasks: { type: "string" },
		trials: { type: "string", default: "1" },
		steps: { type: "string", default: "12" },
		model: { type: "string", default: "http://127.0.0.1:4930" },
		weights: { type: "string", default: "../data/musca.pt" },
		results: { type: "string", default: "../results/wmmb" },
		traces: { type: "string", default: "../data/wmmb-traces.jsonl" },
		parallel: { type: "string", default: "3" },
		"time-limit": { type: "string", default: "150" },
	},
});

const POLICIES: Record<string, Policy> = {
	musca: muscaPolicy(values.model),
	cosine: cosinePolicy,
	random: randomPolicy,
};

async function sha(path: string) {
	const hasher = new Bun.CryptoHasher("sha256");
	hasher.update(await Bun.file(path).arrayBuffer());
	return hasher.digest("hex").slice(0, 8);
}

const commit = Bun.spawnSync(["git", "rev-parse", "--short", "HEAD"]).stdout.toString().trim();
const dirty = Bun.spawnSync(["git", "status", "--porcelain"]).stdout.toString().trim() !== "";
const modelOf: Record<string, () => Promise<string>> = {
	musca: async () => `${basename(values.weights)}@${await sha(values.weights)}`,
	cosine: async () => "multilingual-e5-small",
	random: async () => "uniform over candidates",
};

async function runTask(task: RealTask, policy: Policy, trial: number) {
	const v = await openView();
	try {
		await v.view.resize(1280, 800);
		await v.view.navigate(task.start);
		await settle(v, 8000);
		await v.view.cdp("Page.resetNavigationHistory");
		const lines: string[] = [];
		const done = async (obs: { url: string }) =>
			task.done({ url: new URL(obs.url), js: (script) => evaluate(v, script) });
		const limit = Number(values["time-limit"]) * 1000;
		const timeout = new Promise<never>((_, reject) =>
			setTimeout(() => reject(new Error(`no result within ${limit / 1000}s`)), limit),
		);
		const res = await Promise.race([
			rollout(v, policy, task.goal, 7 + trial, done, Number(values.steps), (l) => lines.push(l)),
			timeout,
		]);
		return { success: res.success, steps: res.steps, error: null as string | null, trace: lines };
	} catch (err) {
		return { success: false, steps: 0, error: (err as Error).message, trace: [] as string[] };
	} finally {
		v.view.close();
	}
}

type Outcome = { task: string; kind: string; trial: number; success: boolean; steps: number; error: string | null };

const tasks = values.tasks ? WMMB.filter((t) => values.tasks?.split(",").includes(t.id)) : suite(values.suite);
const policies = values.policies.split(",");
for (const p of policies) if (!POLICIES[p]) throw new Error(`unknown policy ${p}`);
const trials = Number(values.trials);
const traces = jsonlWriter(values.traces);
const outcomes: Record<string, Outcome[]> = Object.fromEntries(policies.map((p) => [p, []]));
const jobs = policies.flatMap((name) =>
	tasks.flatMap((task) => Array.from({ length: trials }, (_, trial) => ({ task, name, trial }))),
);
const started = new Date();
const t0 = performance.now();
await Promise.all(
	Array.from({ length: Number(values.parallel) }, async () => {
		for (let job = jobs.shift(); job; job = jobs.shift()) {
			const { task, name, trial } = job;
			const res = await runTask(task, POLICIES[name] as Policy, trial);
			traces.write({ task: task.id, policy: name, trial, goal: task.goal, ...res });
			outcomes[name]?.push({
				task: task.id,
				kind: task.kind,
				trial,
				success: res.success,
				steps: res.steps,
				error: res.error,
			});
			console.log(`${res.success ? "✓" : res.error ? "!" : "✗"} ${name} ${task.id}${trials > 1 ? ` #${trial}` : ""}`);
		}
	}),
);
await traces.end();

mkdirSync(values.results, { recursive: true });
const stamp = started.toISOString().replace(/[:.]/g, "-").slice(0, 19);
for (const name of policies) {
	const runs = outcomes[name] as Outcome[];
	const n = runs.length;
	const p = runs.filter((r) => r.success).length / Math.max(1, n);
	const byKind = Object.fromEntries(
		[...new Set(runs.map((r) => r.kind))].map((k) => {
			const of = runs.filter((r) => r.kind === k);
			return [k, { solved: of.filter((r) => r.success).length, total: of.length }];
		}),
	);
	const result = {
		benchmark: "WMMB",
		taskSet: wmmbVersion(values.tasks ? "custom" : values.suite, tasks),
		date: started.toISOString(),
		commit: dirty ? `${commit}-dirty` : commit,
		policy: name,
		model: await modelOf[name]?.(),
		trials,
		maxSteps: Number(values.steps),
		success: p,
		stdErr: Math.sqrt((p * (1 - p)) / Math.max(1, n)),
		solved: runs.filter((r) => r.success).length,
		episodes: n,
		errors: runs.filter((r) => r.error).length,
		avgSteps:
			runs.filter((r) => r.success).reduce((a, r) => a + r.steps, 0) /
			Math.max(1, runs.filter((r) => r.success).length),
		byKind,
		tasks: runs.sort((a, b) => a.task.localeCompare(b.task) || a.trial - b.trial),
	};
	await Bun.write(join(values.results, `${stamp}-${name}.json`), `${JSON.stringify(result, null, 2)}\n`);
	console.log(`${name}: ${result.solved}/${n} = ${(p * 100).toFixed(1)}% ± ${(result.stdErr * 100).toFixed(1)}`);
}
console.log(`${((performance.now() - t0) / 1000).toFixed(0)}s → ${await writeLeaderboard(values.results)}`);
