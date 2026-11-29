import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { type Action, act, type Outcome } from "./browser/act";
import { type Observation, observe } from "./browser/observe";
import { evaluate, openView, settle, type View } from "./browser/view";
import { PORT, startServer } from "./sitegen/server";
import { makeSite, pick, type Rng, rng, type Site } from "./sitegen/site";
import type { Session } from "./sitegen/state";
import { ADJECTIVES, NOUNS } from "./sitegen/vocab";

const { values } = parseArgs({
	options: {
		sites: { type: "string", default: "20" },
		steps: { type: "string", default: "30" },
		seed: { type: "string", default: "1" },
		out: { type: "string", default: "../data/episodes.jsonl" },
	},
});

type Step = { obs: Observation; state: Session; action: Action; outcome: Outcome };

const CLICKABLE = new Set(["link", "button", "clickable", "checkbox", "switch"]);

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

function textFor(r: Rng, site: Site): string {
	return pick(r, [
		site.creds.user,
		site.creds.pass,
		pick(r, ADJECTIVES),
		pick(r, NOUNS),
		`${pick(r, ADJECTIVES)} ${pick(r, NOUNS)}`,
		String(5 + Math.floor(r() * 500)),
	]);
}

function randomAction(r: Rng, site: Site, obs: Observation): Action {
	const clicks = obs.nodes.filter((n) => CLICKABLE.has(n.role) && !n.disabled);
	const fields = obs.nodes.filter((n) => n.role === "textbox" || n.role === "searchbox");
	const selects = obs.nodes.filter((n) => n.role === "combobox" && n.options && n.options.length > 1);
	const roll = r();
	if (roll < 0.3 && fields.length) return { kind: "type", node: pick(r, fields).id, text: textFor(r, site) };
	if (roll < 0.42 && selects.length) {
		const sel = pick(r, selects);
		return { kind: "select", node: sel.id, option: pick(r, (sel.options ?? []).slice(1)) };
	}
	if (roll < 0.5 && obs.requests.length) return { kind: "request", index: Math.floor(r() * obs.requests.length) };
	if (roll < 0.54 || !clicks.length) return { kind: "back" };
	return { kind: "click", node: pick(r, clicks).id };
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

async function episode(v: View, seed: number, steps: number) {
	const site = makeSite(seed);
	const r = rng(seed ^ 0x9e3779b9);
	const starts = ["/", "/items", "/new", "/settings", "/login", `/items/${pick(r, site.items).id}`];
	const start = pick(r, starts);
	await v.view.cdp("Network.clearBrowserCookies");
	await open(v, `http://localhost:${PORT}/s/${seed}${start}`, `/s/${seed}/`);
	const record: Step[] = [];
	for (let i = 0; i < steps; i++) {
		const obs = await observe(v);
		const state = await sessionState(v, site);
		const action = randomAction(r, site, obs);
		const outcome = await act(v, action);
		record.push({ obs, state, action, outcome });
	}
	return { seed, start, site, steps: record, final: { obs: await observe(v), state: await sessionState(v, site) } };
}

const server = startServer();
const out = Bun.file(values.out);
mkdirSync(dirname(values.out), { recursive: true });
const writer = out.writer();
const first = Number(values.seed);
const count = Number(values.sites);
const t0 = performance.now();
for (let seed = first; seed < first + count; seed++) {
	const v = await openView();
	const ep = await episode(v, seed, Number(values.steps)).finally(() => v.view.close());
	writer.write(`${JSON.stringify(ep)}\n`);
	const reached = ep.final.state;
	console.log(
		`site ${seed} start ${ep.start}: authed=${reached.authed} expired=${reached.expired} saved=${reached.saved.length} created=${reached.created.length} query=${reached.lastQuery ?? "-"} errors=${ep.steps.filter((s) => s.outcome.error).length}`,
	);
}
await writer.end();
console.log(`${count} episodes in ${((performance.now() - t0) / 1000).toFixed(1)}s → ${values.out}`);
server.stop(true);
