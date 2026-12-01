import { parseArgs } from "node:util";
import { openView, settle } from "../browser/view";
import { jsonlWriter } from "../jsonl";
import { cosinePolicy, muscaPolicy, type Policy, randomPolicy } from "../train/policies";
import { rollout } from "../train/rollout";
import { REAL_TASKS, type RealTask } from "./tasks";

const { values } = parseArgs({
	options: {
		policies: { type: "string", default: "musca,cosine,random" },
		tasks: { type: "string", default: "all" },
		steps: { type: "string", default: "12" },
		model: { type: "string", default: "http://127.0.0.1:4930" },
		out: { type: "string", default: "../data/bench-real.jsonl" },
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
		const done = async (obs: { url: string }) => task.done(new URL(obs.url));
		const res = await rollout(v, policy, task.goal, 7, done, Number(values.steps), (l) => lines.push(l));
		return { ...res, error: null as string | null, trace: lines };
	} catch (err) {
		return { success: false, steps: 0, history: [], error: (err as Error).message, trace: [] };
	} finally {
		v.view.close();
	}
}

const tasks = values.tasks === "all" ? REAL_TASKS : REAL_TASKS.filter((t) => values.tasks.split(",").includes(t.id));
const writer = jsonlWriter(values.out);
const table: Record<string, Record<string, string>> = {};
for (const task of tasks) {
	table[task.id] = {};
	for (const name of values.policies.split(",")) {
		const policy = POLICIES[name];
		if (!policy) throw new Error(`unknown policy ${name}`);
		const res = await runTask(task, name, policy);
		writer.write({ task: task.id, goal: task.goal, policy: name, ...res });
		(table[task.id] as Record<string, string>)[name] = res.error ? "error" : res.success ? `✓ ${res.steps}` : "✗";
		if (res.error) console.warn(`${task.id} ${name}: ${res.error}`);
	}
}
await writer.end();
const totals = Object.fromEntries(
	values.policies
		.split(",")
		.map((p) => [p, `${Object.values(table).filter((r) => r[p]?.startsWith("✓")).length}/${tasks.length}`]),
);
console.table(table);
console.log("solved:", totals);
