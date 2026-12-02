export function goalTexts(goal: string): string[] {
	const quoted = [...goal.matchAll(/"([^"]+)"/g)].map((m) => m[1] as string);
	const words = goal.split(/[\s,.:"]+/).filter((w) => w.length > 1);
	return [...new Set([...quoted, ...words])];
}

export function goalSpans(goal: string, longest = 6): string[] {
	const words = goal.split(/[\s,()"“”]+/).filter(Boolean);
	const spans = new Set<string>();
	for (let i = 0; i < words.length; i++)
		for (let n = 1; n <= longest && i + n <= words.length; n++) spans.add(words.slice(i, i + n).join(" "));
	return [...spans];
}
