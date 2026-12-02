import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

type RealVocab = { links: string[]; buttons: string[]; headings: string[]; fields: string[]; short: string[] };

const path = join(import.meta.dir, "../../../data/real-vocab.json");
const empty: RealVocab = { links: [], buttons: [], headings: [], fields: [], short: [] };
const raw: RealVocab = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : empty;
const words = (s: string) => s.split(/\s+/).length;
const plain = (s: string) => /^[A-Za-z][A-Za-z0-9 '&:,.!?-]+$/.test(s);

export const REAL = {
	titles: raw.links.filter((l) => plain(l) && words(l) >= 3 && words(l) <= 10),
	sections: raw.short.filter((l) => plain(l) && l.length >= 3),
	links: raw.links.filter(plain),
	buttons: raw.buttons.filter((b) => plain(b) && b.length >= 2),
};
