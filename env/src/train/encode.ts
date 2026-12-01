import type { Node, Observation } from "../browser/observe";
import { goalSpans } from "../goal";
import { describe } from "../policy/describe";
import { candidates } from "../policy/novelty";

const KINDS = ["click", "type", "press", "select", "request", "back"] as const;

const flag = (b: boolean | null) => (b === null ? -1 : b ? 1 : 0);

export function encodeNode(n: Node) {
	return {
		role: n.role,
		name: n.name,
		value: n.value ?? "",
		flags: [flag(n.disabled), flag(n.required), flag(n.invalid), flag(n.checked), flag(n.covered)],
		box: n.box.map((x) => Math.round(x * 1000) / 1000),
		parent: n.parent,
	};
}

export function encodeStep(obs: Observation, goal: string, history: string[]) {
	const cands = candidates(obs, goalSpans(goal)).map((c) => c.action);
	const texts: string[] = [];
	const textId = (t: string) => {
		const at = texts.indexOf(t);
		return at >= 0 ? at : texts.push(t) - 1;
	};
	const encoded = cands.map((a) => {
		const kind = KINDS.indexOf(a.kind);
		const node = "node" in a ? a.node : -1;
		const request = a.kind === "request" ? a.index : -1;
		const text =
			a.kind === "type"
				? a.text
				: a.kind === "select"
					? a.option
					: a.kind === "request"
						? Object.values(a.params ?? {}).join(" ")
						: "";
		const said = describe(obs, a);
		const repeats = history.filter((h) => h.startsWith(said) && /\((no change|failed)\)$/.test(h)).length;
		return [kind, node, request, text ? textId(text) : -1, Math.min(repeats, 3)];
	});
	const words = goal.split(/[\s,()]+/).filter(Boolean);
	const context = texts.map((t) => {
		const first = t.split(" ")[0];
		const at = words.indexOf(first ?? "");
		return at > 0
			? words
					.slice(Math.max(0, at - 2), at)
					.join(" ")
					.toLowerCase()
			: "";
	});
	return {
		goal,
		history,
		context,
		nodes: obs.nodes.map(encodeNode),
		requests: obs.requests.map((r) => `${r.method} ${r.path.split("?")[0]} ${r.keys.join(" ")}`),
		texts,
		cands: encoded,
		actions: cands,
	};
}

export const pageSignature = (obs: Observation) =>
	`${obs.url}|${obs.nodes.length}|${obs.nodes.map((n) => n.value ?? "").join("\u0001")}|${obs.nodes.filter((n) => n.checked).length}`;

export function historyEntry(text: string, failed: boolean, before: Observation, after: Observation | null): string {
	if (failed) return `${text} (failed)`;
	return after && pageSignature(before) === pageSignature(after) ? `${text} (no change)` : text;
}
