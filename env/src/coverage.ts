import { parseArgs } from "node:util";
import type { Session } from "./sitegen/state";

const { values } = parseArgs({ options: { in: { type: "string", default: "../data/episodes.jsonl" } } });

type Episode = { seed: number; steps: { state: Session; action: { kind: string } }[]; final: { state: Session } };

const episodes = (await Bun.file(values.in).text())
	.trim()
	.split("\n")
	.map((line) => JSON.parse(line) as Episode);

const reached = {
	"signed in": (s: Session) => s.authed,
	"listing page": (s: Session) => s.path === "/new",
	"listing created": (s: Session) => s.created.length > 0,
	"settings page": (s: Session) => s.path === "/settings",
	"setting changed": (s: Session) => Object.values(s.toggles).some(Boolean),
	"item saved": (s: Session) => s.saved.length > 0,
	searched: (s: Session) => s.lastQuery !== null,
	"session expired": (s: Session) => s.expired,
};

const rows = Object.entries(reached).map(([name, test]) => {
	const hit = episodes.filter((ep) => [...ep.steps.map((s) => s.state), ep.final.state].some(test)).length;
	return {
		reached: name,
		episodes: `${hit}/${episodes.length}`,
		share: `${Math.round((100 * hit) / episodes.length)}%`,
	};
});
console.table(rows);

const kinds: Record<string, number> = {};
for (const ep of episodes) for (const s of ep.steps) kinds[s.action.kind] = (kinds[s.action.kind] ?? 0) + 1;
console.log("actions", kinds);
