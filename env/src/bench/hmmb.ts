import { parseArgs } from "node:util";
import { evaluate, openView, settle } from "../browser/view";
import { jsonlWriter } from "../jsonl";
import { cosinePolicy, muscaPolicy, type Policy, randomPolicy } from "../train/policies";
import { rollout } from "../train/rollout";
import { HMMB, type RealTask } from "./tasks";

const { values } = parseArgs({
	options: {
		policies: { type: "string", default: "musca,cosine,random" },
		tasks: { type: "string", default: "all" },
		steps: { type: "string", default: "12" },
		model: { type: "string", default: "http://127.0.0.1:4930" },
		out: { type: "string", default: "../data/hmmb.jsonl" },
		parallel: { type: "string", default: "3" },
	},
});

const POLICIES: Record<string, Policy> = {
	musca: muscaPolicy(values.model),
	cosine: cosinePolicy,
	random: randomPolicy,
};

async function runTask(task: RealTask, name: string, policy: Policy) {
	const v = await openView();
	try {
		await v.view.resize(1280, 800);
		await v.view.navigate(task.start);
		await settle(v, 8000);
		await v.view.cdp("Page.resetNavigationHistory");
		const lines: string[] = [];
		const done = async (obs: { url: string }) =>
			task.done({ url: new URL(obs.url), js: (script) => evaluate(v, script) });
		const res = await rollout(v, policy, task.goal, 7, done, Number(values.steps), (l) => lines.push(l));
		return { ...res, error: null as string | null, trace: lines };
	} catch (err) {
		return { success: false, steps: 0, history: [], error: (err as Error).message, trace: [] };
	} finally {
		v.view.close();
	}
}

const tasks = values.tasks === "all" ? HMMB : HMMB.filter((t) => values.tasks.split(",").includes(t.id));
const writer = jsonlWriter(values.out);
const table: Record<string, Record<string, string>> = Object.fromEntries(tasks.map((t) => [t.id, {}]));
const jobs = tasks.flatMap((task) => values.policies.split(",").map((name) => ({ task, name })));
for (const { name } of jobs) if (!POLICIES[name]) throw new Error(`unknown policy ${name}`);
const t0 = performance.now();
await Promise.all(
	Array.from({ length: Number(values.parallel) }, async () => {
		for (let job = jobs.shift(); job; job = jobs.shift()) {
			const { task, name } = job;
			const res = await runTask(task, name, POLICIES[name] as Policy);
			writer.write({ task: task.id, kind: task.kind, goal: task.goal, policy: name, ...res });
			(table[task.id] as Record<string, string>)[name] = res.error ? "error" : res.success ? `✓ ${res.steps}` : "✗";
			if (res.error) console.warn(`${task.id} ${name}: ${res.error}`);
		}
	}),
);
console.log(`${((performance.now() - t0) / 1000).toFixed(0)}s`);
await writer.end();
const totals = Object.fromEntries(
	values.policies
		.split(",")
		.map((p) => [p, `${Object.values(table).filter((r) => r[p]?.startsWith("✓")).length}/${tasks.length}`]),
);
console.table(table);
console.log("Hold My Mouse Benchmark, solved:", totals);
