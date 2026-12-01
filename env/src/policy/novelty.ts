import type { Action } from "../browser/act";
import type { Node, Observation } from "../browser/observe";
import { templatePath } from "../browser/view";
import { pick, type Rng } from "../sitegen/site";

const CLICKABLE = new Set([
	"link",
	"button",
	"clickable",
	"checkbox",
	"switch",
	"tab",
	"menuitem",
	"option",
	"treeitem",
	"radio",
	"textbox",
	"searchbox",
	"combobox",
]);
const TEXT = new Set(["textbox", "searchbox"]);

export type Candidate = { action: Action; key: string };
export type Novelty = { tried: Map<string, number> };

export const novelty = (): Novelty => ({ tried: new Map() });

const valueClass = (node: Node, hints: string[]) => {
	if (!node.value) return "empty";
	const at = hints.indexOf(node.value);
	return at >= 0 ? `hint${at}` : "other";
};

export function stateKey(obs: Observation, hints: string[]): string {
	const path = templatePath(new URL(obs.url).pathname);
	const controls = obs.nodes
		.filter((n) => CLICKABLE.has(n.role) || TEXT.has(n.role) || n.role === "combobox")
		.map((n) => {
			const filled = TEXT.has(n.role) || n.role === "combobox" ? valueClass(n, hints) : "";
			return `${n.role}:${n.name}:${n.disabled ? "off" : "on"}:${filled}`;
		})
		.sort();
	return `${path}|${controls.join(",")}`;
}

export function candidates(obs: Observation, texts: string[]): Candidate[] {
	const out: Candidate[] = [{ action: { kind: "back" }, key: "back" }];
	for (const n of obs.nodes) {
		if (n.disabled) continue;
		if (CLICKABLE.has(n.role)) out.push({ action: { kind: "click", node: n.id }, key: `click:${n.role}:${n.name}` });
		if (TEXT.has(n.role)) {
			for (const text of texts) out.push({ action: { kind: "type", node: n.id, text }, key: `type:${n.name}:${text}` });
			out.push({ action: { kind: "press", node: n.id, key: "Enter" }, key: `press:${n.name}:Enter` });
		}
		if (n.role === "combobox")
			for (const option of (n.options ?? []).slice(1))
				out.push({ action: { kind: "select", node: n.id, option }, key: `select:${n.name}:${option}` });
	}
	obs.requests.forEach((req, index) => {
		const key = `request:${req.method}:${templatePath(req.path)}`;
		out.push({ action: { kind: "request", index }, key });
		if (req.method !== "GET") return;
		for (const param of new URLSearchParams(req.path.split("?")[1] ?? "").keys())
			for (const text of texts)
				out.push({ action: { kind: "request", index, params: { [param]: text } }, key: `${key}?${param}=${text}` });
	});
	return out;
}

export function chooseNovel(r: Rng, memory: Novelty, state: string, all: Candidate[]): Candidate {
	const tries = (c: Candidate) => memory.tried.get(`${state}#${c.key}`) ?? 0;
	const least = Math.min(...all.map(tries));
	const chosen =
		r() < 0.1
			? pick(r, all)
			: pick(
					r,
					all.filter((c) => tries(c) === least),
				);
	memory.tried.set(`${state}#${chosen.key}`, tries(chosen) + 1);
	return chosen;
}
