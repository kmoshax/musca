import { parseArgs } from "node:util";
import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import { jsonlWriter } from "../jsonl";
import { describe, sameAction } from "../policy/describe";
import { encodeStep, historyEntry } from "./encode";

const { values } = parseArgs({
	options: {
		in: { type: "string", default: "../data/oracle.jsonl" },
		out: { type: "string", default: "../data/train.jsonl" },
		history: { type: "string", default: "3" },
	},
});

type Recorded = { obs: Observation; expert: Action[]; taken: Action; outcome: { error: string | null } };
type Episode = { seed: number; goal: { text: string; kind: string; task: string }; steps: Recorded[] };

const writer = jsonlWriter(values.out);
let kept = 0;
let unlabelled = 0;
const lines = (await Bun.file(values.in).text()).trim().split("\n");
for (const line of lines) {
	const ep = JSON.parse(line) as Episode;
	const done: string[] = [];
	for (const [at, step] of ep.steps.entries()) {
		const history = done.slice(-Number(values.history));
		const { actions, ...row } = encodeStep(step.obs, ep.goal.text, history);
		const valid = actions.flatMap((a, i) => (step.expert.some((e) => sameAction(e, a)) ? [i] : []));
		const next = ep.steps[at + 1]?.obs ?? null;
		done.push(historyEntry(describe(step.obs, step.taken), !!step.outcome.error, step.obs, next));
		if (!valid.length) {
			unlabelled++;
			continue;
		}
		writer.write({ seed: ep.seed, task: `${ep.goal.kind}:${ep.goal.task}`, ...row, valid });
		kept++;
	}
}
await writer.end();
console.log(`${kept} labelled steps, ${unlabelled} whose expert actions are not among the candidates → ${values.out}`);
