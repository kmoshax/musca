import { parseArgs } from "node:util";
import { evaluate, openView, settle } from "../browser/view";
import { achieved, makeGoal } from "../oracle/tasks";
import { startServer } from "../sitegen/server";
import { makeSite, rng } from "../sitegen/site";
import { openSite, sessionState } from "../sites";
import { cosinePolicy, muscaPolicy, type Policy, randomPolicy } from "../train/policies";
import { recorder } from "../train/replay";
import { rollout } from "../train/rollout";
import { HMMB } from "./tasks";

const { values } = parseArgs({
	options: {
		task: { type: "string" },
		site: { type: "string" },
		policy: { type: "string", default: "musca" },
		steps: { type: "string", default: "12" },
		model: { type: "string", default: "http://127.0.0.1:4930" },
		out: { type: "string", default: "../data/replays" },
	},
});

const POLICIES: Record<string, Policy> = {
	musca: muscaPolicy(values.model),
	cosine: cosinePolicy,
	random: randomPolicy,
};
const policy = POLICIES[values.policy];
if (!policy) throw new Error(`unknown policy ${values.policy}`);

const v = await openView();
await v.view.resize(1280, 800);
let goal: string;
let done: (obs: { url: string }) => Promise<boolean>;
let name: string;
const server = values.site ? startServer() : null;
if (values.site) {
	const seed = Number(values.site);
	const site = makeSite(seed);
	const g = makeGoal(rng(seed), site);
	await openSite(v, seed, g.start);
	goal = g.text;
	done = async () => achieved(g.task, await sessionState(v, site));
	name = `site-${seed}`;
} else {
	const task = HMMB.find((t) => t.id === values.task);
	if (!task) throw new Error(`no task ${values.task}; one of ${HMMB.map((t) => t.id).join(", ")}`);
	await v.view.navigate(task.start);
	await settle(v, 8000);
	await v.view.cdp("Page.resetNavigationHistory");
	goal = task.goal;
	done = async (obs) => task.done({ url: new URL(obs.url), js: (script) => evaluate(v, script) });
	name = task.id;
}
const rec = recorder(v, `${values.out}/${name}-${values.policy}`, `${values.policy}: ${goal}`);
const res = await rollout(v, policy, goal, 7, done, Number(values.steps), undefined, rec.beforeAct);
const page = await rec.finish(res.success);
console.log(`${res.success ? "✓" : "✗"} ${goal} in ${res.steps} steps → ${page}`);
v.view.close();
server?.stop(true);
