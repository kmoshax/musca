import { readdirSync } from "node:fs";
import { join } from "node:path";

type Result = {
	taskSet: string;
	date: string;
	commit: string;
	policy: string;
	model: string;
	trials: number;
	maxSteps: number;
	success: number;
	stdErr: number;
	solved: number;
	episodes: number;
	errors: number;
	avgSteps: number;
	byKind: Record<string, { solved: number; total: number }>;
};

const pct = (x: number) => `${(x * 100).toFixed(1)}`;

export async function writeLeaderboard(dir: string): Promise<string> {
	const results = await Promise.all(
		readdirSync(dir)
			.filter((f) => f.endsWith(".json"))
			.map(async (f) => (await Bun.file(join(dir, f)).json()) as Result),
	);
	const sets = [...new Set(results.map((r) => r.taskSet))].sort().reverse();
	const sections = sets.map((set) => {
		const rows = results
			.filter((r) => r.taskSet === set)
			.sort((a, b) => b.success - a.success || b.date.localeCompare(a.date));
		const kinds = [...new Set(rows.flatMap((r) => Object.keys(r.byKind)))].sort();
		const head = `| # | Policy | Model | Success % | Solved | ${kinds.join(" | ")} | Avg steps | Errors | Date | Commit |`;
		const rule = `|${" --- |".repeat(10 + kinds.length)}`;
		const body = rows.map((r, i) => {
			const perKind = kinds.map((k) => (r.byKind[k] ? `${r.byKind[k].solved}/${r.byKind[k].total}` : "–"));
			return `| ${i + 1} | ${r.policy} | ${r.model} | **${pct(r.success)}** ± ${pct(r.stdErr)} | ${r.solved}/${r.episodes} | ${perKind.join(" | ")} | ${r.avgSteps.toFixed(1)} | ${r.errors} | ${r.date.slice(0, 10)} | ${r.commit} |`;
		});
		return `## Task set ${set}\n\n${head}\n${rule}\n${body.join("\n")}`;
	});
	const out = join(dir, "LEADERBOARD.md");
	await Bun.write(
		out,
		`# Who Moved My Button? (WMMB) leaderboard\n\nGenerated from the result files next to this one. Success is the share of episodes whose final page passes the task's check, ± standard error √(p(1−p)/N); an episode that errors counts as a failure. Live sites change, so compare rows within one task set and read the date.\n\n${sections.join("\n\n")}\n`,
	);
	return out;
}

if (import.meta.main) console.log(await writeLeaderboard(process.argv[2] ?? "../results/wmmb"));
