import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export function jsonlWriter(path: string) {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, "");
	const sink = Bun.file(path).writer();
	return {
		write: (row: unknown) => sink.write(`${JSON.stringify(row)}\n`),
		end: () => sink.end(),
	};
}
