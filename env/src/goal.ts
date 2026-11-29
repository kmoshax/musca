export function goalTexts(goal: string): string[] {
	const quoted = [...goal.matchAll(/"([^"]+)"/g)].map((m) => m[1] as string);
	const words = goal.split(/[\s,.:"]+/).filter((w) => w.length > 1);
	return [...new Set([...quoted, ...words])];
}
