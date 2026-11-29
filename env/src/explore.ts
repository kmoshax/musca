import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { type Action, act, type Outcome } from "./browser/act";
import { type Observation, observe } from "./browser/observe";
import { evaluate, openView, settle, type View } from "./browser/view";
import { type Archive, type Cell, chooseCell, remember } from "./policy/archive";
import { candidates, chooseNovel, type Novelty, novelty, stateKey } from "./policy/novelty";
import { PORT, startServer } from "./sitegen/server";
import { makeSite, pick, type Rng, rng, type Site } from "./sitegen/site";
import type { Session } from "./sitegen/state";
import { ADJECTIVES, NOUNS } from "./sitegen/vocab";

const { values } = parseArgs({
	options: {
		sites: { type: "string", default: "20" },
		episodes: { type: "string", default: "8" },
		steps: { type: "string", default: "15" },
		seed: { type: "string", default: "1" },
		parallel: { type: "string", default: "4" },
		out: { type: "string", default: "../data/episodes.jsonl" },
	},
});

type Step = { obs: Observation; state: Session; action: Action; key: string; outcome: Outcome };

type Explorer = {
	site: Site;
	r: Rng;
	hints: string[];
	texts: string[];
	memory: Novelty;
	archive: Archive;
	replayMisses: number;
};

function explorer(seed: number): Explorer {
	const site = makeSite(seed);
	const r = rng(seed ^ 0x9e3779b9);
	const hints = [site.creds.user, site.creds.pass];
	const texts = [...hints, pick(r, ADJECTIVES), pick(r, NOUNS), String(5 + Math.floor(r() * 500))];
	return { site, r, hints, texts, memory: novelty(), archive: new Map(), replayMisses: 0 };
}

async function sessionState(v: View, site: Site): Promise<Session> {
	const { cookies } = await v.view.cdp<{ cookies: { name: string; value: string }[] }>("Network.getCookies", {
		urls: [`http://localhost:${PORT}/s/${site.seed}/`],
	});
	const sid = cookies.find((c) => c.name === `sid${site.seed}`)?.value;
	if (!sid) throw new Error(`no session cookie for site ${site.seed} (page ${v.view.url})`);
	const res = await fetch(`http://localhost:${PORT}/__musca/state?seed=${site.seed}&sid=${sid}`);
	if (!res.ok) throw new Error(`state for site ${site.seed}: ${res.status} ${await res.text()}`);
	const { site: _site, ...state } = (await res.json()) as Session & { site: Site };
	return state;
}

async function open(v: View, url: string, expect: string) {
	for (let attempt = 1; attempt <= 3; attempt++) {
		await v.view.navigate(url);
		await settle(v);
		const at = await evaluate<string>(v, "location.href");
		if (new URL(at).pathname.startsWith(expect)) {
			await v.view.cdp("Page.resetNavigationHistory");
			return;
		}
		console.warn(`navigate ${url} landed on ${at} (attempt ${attempt})`);
	}
	throw new Error(`could not open ${url}`);
}

async function replay(v: View, ex: Explorer, cell: Cell): Promise<string[]> {
	const done: string[] = [];
	for (const key of cell.path) {
		const obs = await observe(v);
		const found = candidates(obs, ex.texts).find((c) => c.key === key);
		if (!found) {
			ex.replayMisses++;
			break;
		}
		await act(v, found.action);
		done.push(key);
	}
	return done;
}

async function episode(v: View, ex: Explorer, n: number, steps: number) {
	const { site, r, hints, texts, memory, archive } = ex;
	const cell = chooseCell(r, archive);
	const start = cell?.start ?? pick(r, ["/", "/items", "/new", "/settings", "/login"]);
	await v.view.cdp("Network.deleteCookies", {
		name: `sid${site.seed}`,
		url: `http://localhost:${PORT}/s/${site.seed}/`,
	});
	await open(v, `http://localhost:${PORT}/s/${site.seed}${start}`, `/s/${site.seed}/`);
	const path = cell ? await replay(v, ex, cell) : [];
	const replayed = path.length;
	const record: Step[] = [];
	for (let i = 0; i < steps; i++) {
		const obs = await observe(v);
		const state = await sessionState(v, site);
		const key = stateKey(obs, hints);
		remember(archive, key, start, path);
		const chosen = chooseNovel(r, memory, key, candidates(obs, texts));
		const outcome = await act(v, chosen.action);
		path.push(chosen.key);
		record.push({ obs, state, action: chosen.action, key: chosen.key, outcome });
	}
	const final = { obs: await observe(v), state: await sessionState(v, site) };
	remember(archive, stateKey(final.obs, hints), start, path);
	return { seed: site.seed, episode: n, start, replayed, site, steps: record, final };
}

const server = startServer();
mkdirSync(dirname(values.out), { recursive: true });
const writer = Bun.file(values.out).writer();
const seeds = Array.from({ length: Number(values.sites) }, (_, i) => Number(values.seed) + i);
const t0 = performance.now();

async function exploreSite(seed: number) {
	const ex = explorer(seed);
	for (let n = 0; n < Number(values.episodes); n++) {
		const v = await openView();
		const ep = await episode(v, ex, n, Number(values.steps)).finally(() => v.view.close());
		writer.write(`${JSON.stringify(ep)}\n`);
	}
	console.log(`site ${seed}: ${ex.archive.size} states, ${ex.replayMisses} replays cut short`);
}

const queue = [...seeds];
await Promise.all(
	Array.from({ length: Number(values.parallel) }, async () => {
		for (let seed = queue.shift(); seed !== undefined; seed = queue.shift()) await exploreSite(seed);
	}),
);
await writer.end();
console.log(`${seeds.length} sites in ${((performance.now() - t0) / 1000).toFixed(1)}s → ${values.out}`);
server.stop(true);
