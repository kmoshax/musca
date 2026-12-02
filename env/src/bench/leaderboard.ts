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
	tasks: { task: string; success: boolean; error: string | null }[];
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
		const columns = ["#", "Policy", "Model", "Success %", "Solved", ...kinds, "Avg steps", "Errors", "Date", "Commit"];
		const table = (cols: string[], rows: string[][]) =>
			[
				`| ${cols.join(" | ")} |`,
				`|${cols.map(() => " --- ").join("|")}|`,
				...rows.map((r) => `| ${r.join(" | ")} |`),
			].join("\n");
		const summary = table(
			columns,
			rows.map((r, i) => [
				String(i + 1),
				r.policy,
				r.model,
				`**${pct(r.success)}** ± ${pct(r.stdErr)}`,
				`${r.solved}/${r.episodes}`,
				...kinds.map((k) => (r.byKind[k] ? `${r.byKind[k].solved}/${r.byKind[k].total}` : "–")),
				r.avgSteps.toFixed(1),
				String(r.errors),
				r.date.slice(0, 10),
				`\`${r.commit}\``,
			]),
		);
		const latest = [...new Map(rows.map((r) => [r.model, r])).values()];
		const taskIds = [...new Set(latest.flatMap((r) => r.tasks.map((t) => t.task)))].sort();
		const mark = (r: Result, id: string) => {
			const t = r.tasks.find((x) => x.task === id);
			return !t ? "–" : t.success ? "✓" : t.error ? "!" : "✗";
		};
		const perTask = table(
			["Task", ...latest.map((r) => `${r.policy} (${r.model.split("@")[0]})`)],
			taskIds.map((id) => [`\`${id}\``, ...latest.map((r) => mark(r, id))]),
		);
		return `## Task set ${set}\n\n${summary}\n\n### Per task\n\n✓ solved · ✗ failed · ! error\n\n${perTask}`;
	});
	const out = join(dir, "LEADERBOARD.md");
	await Bun.write(
		out,
		`# Who Moved My Button? (WMMB) leaderboard\n\nGenerated from the result files next to this one. Success is the share of episodes whose final page passes the task's check, ± standard error √(p(1−p)/N); an episode that errors counts as a failure. Live sites change, so compare rows within one task set and read the date.\n\n${sections.join("\n\n")}\n`,
	);
	return out;
}

if (import.meta.main) console.log(await writeLeaderboard(process.argv[2] ?? "../results/wmmb"));
