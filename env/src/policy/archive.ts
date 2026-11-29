import { pick, type Rng } from "../sitegen/site";

export type Cell = { start: string; path: string[]; seen: number; chosen: number };

export type Archive = Map<string, Cell>;

export function remember(archive: Archive, state: string, start: string, path: string[]): void {
	const known = archive.get(state);
	if (!known) {
		archive.set(state, { start, path: [...path], seen: 1, chosen: 0 });
		return;
	}
	known.seen++;
	if (path.length < known.path.length) {
		known.start = start;
		known.path = [...path];
	}
}

const weight = (c: Cell) => 1 / Math.sqrt(c.chosen + 1) + 1 / Math.sqrt(c.seen + 1);

export function chooseCell(r: Rng, archive: Archive): Cell | null {
	const cells = [...archive.values()];
	if (!cells.length) return null;
	const weights = cells.map((c) => weight(c) ** 4);
	let roll = r() * weights.reduce((a, b) => a + b, 0);
	let chosen = pick(r, cells);
	for (const [i, w] of weights.entries()) {
		roll -= w;
		if (roll <= 0) {
			chosen = cells[i] as Cell;
			break;
		}
	}
	chosen.chosen++;
	return chosen;
}
