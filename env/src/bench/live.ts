import { parseArgs } from "node:util";
import { sleep } from "bun";
import type { Observation } from "../browser/observe";
import { evaluate, openView, settle, type View } from "../browser/view";
import { achieved, makeGoal } from "../oracle/tasks";
import { startServer } from "../sitegen/server";
import { makeSite, rng } from "../sitegen/site";
import { openSite, sessionState } from "../sites";
import { cosinePolicy, muscaPolicy, type Policy, randomPolicy } from "../train/policies";
import { mark } from "../train/replay";
import { rollout } from "../train/rollout";
import { HMMB } from "./tasks";

const { values } = parseArgs({
	options: {
		port: { type: "string", default: "4940" },
		steps: { type: "string", default: "12" },
		slow: { type: "string", default: "700" },
		model: { type: "string", default: "http://127.0.0.1:4930" },
	},
});

const POLICIES: Record<string, Policy> = {
	musca: muscaPolicy(values.model),
	cosine: cosinePolicy,
	random: randomPolicy,
};
const sites = startServer();
const clients = new Set<{ send: (data: string) => void }>();
const send = (msg: unknown) => {
	const data = JSON.stringify(msg);
	for (const c of clients) c.send(data);
};
let running = false;

type Job = { goal: string; open: (v: View) => Promise<void>; done: (v: View, obs: Observation) => Promise<boolean> };

function job(task: string): Job {
	if (task.startsWith("site-")) {
		const seed = Number(task.slice(5));
		const site = makeSite(seed);
		const g = makeGoal(rng(seed), site);
		return {
			goal: g.text,
			open: (v) => openSite(v, seed, g.start),
			done: async (v) => achieved(g.task, await sessionState(v, site)),
		};
	}
	const t = HMMB.find((x) => x.id === task);
	if (!t) throw new Error(`no task ${task}`);
	return {
		goal: t.goal,
		open: async (v) => {
			await v.view.navigate(t.start);
			await settle(v, 8000);
			await v.view.cdp("Page.resetNavigationHistory");
		},
		done: async (v, obs) => t.done({ url: new URL(obs.url), js: (script) => evaluate(v, script) }),
	};
}

async function run(task: string, policyName: string) {
	const policy = POLICIES[policyName];
	if (!policy) throw new Error(`unknown policy ${policyName}`);
	const j = job(task);
	const v = await openView();
	try {
		await v.view.resize(1280, 800);
		await v.view.cdp("Page.enable");
		v.view.addEventListener("Page.screencastFrame", (e) => {
			const { data, sessionId } = (e as MessageEvent<{ data: string; sessionId: number }>).data;
			send({ type: "frame", data });
			v.view
				.cdp("Page.screencastFrameAck", { sessionId })
				.catch((err: Error) => console.warn(`frame ack: ${err.message}`));
		});
		await v.view.cdp("Page.startScreencast", { format: "jpeg", quality: 60, maxWidth: 1280, maxHeight: 800 });
		send({ type: "start", goal: j.goal, policy: policyName });
		await j.open(v);
		const slow = Number(values.slow);
		const res = await rollout(
			v,
			policy,
			j.goal,
			7,
			(obs) => j.done(v, obs),
			Number(values.steps),
			undefined,
			async (obs, action, text) => {
				const node = "node" in action ? action.node : null;
				await evaluate(v, `(${mark.toString()})(${node}, true)`);
				send({ type: "step", text, url: obs.url });
				await sleep(slow);
				await evaluate(v, `(${mark.toString()})(${node}, false)`);
			},
		);
		send({ type: "done", success: res.success, steps: res.steps });
		await sleep(1500);
	} finally {
		v.view.close();
	}
}

const tasks = [...HMMB.map((t) => t.id), ...[1003, 1007, 1012, 1020].map((s) => `site-${s}`)];
const page = `<!doctype html><meta charset="utf-8"><title>Musca live</title><style>
body{margin:0;font:14px system-ui;background:#0b0b0c;color:#e7e7e7;display:grid;grid-template-columns:1fr 340px;height:100vh}
#screen{display:flex;align-items:center;justify-content:center;background:#000}#screen img{max-width:100%;max-height:100vh}
aside{padding:14px;border-left:1px solid #222;overflow:auto}select,button{font:inherit;margin:2px 0;padding:4px 8px;background:#1c1c1f;color:#eee;border:1px solid #333;border-radius:6px}
#goal{font-size:16px;margin:12px 0}ol{padding-left:20px}li{margin:6px 0}li:last-child{color:#fb7185}#status{margin-top:10px;font-weight:600}
</style><div id=screen><img id=img></div><aside><div><select id=task>${tasks.map((t) => `<option>${t}</option>`).join("")}</select>
<select id=pol><option>musca</option><option>cosine</option><option>random</option></select> <button id=go>Run ▶</button></div>
<div id=goal></div><ol id=steps></ol><div id=status></div></aside><script>
const ws=new WebSocket("ws://"+location.host+"/ws");
ws.onmessage=e=>{const m=JSON.parse(e.data);
if(m.type==="frame")img.src="data:image/jpeg;base64,"+m.data;
if(m.type==="start"){goal.textContent=m.policy+": "+m.goal;steps.innerHTML="";status.textContent="running…"}
if(m.type==="step"){const li=document.createElement("li");li.textContent=m.text;steps.append(li);li.scrollIntoView()}
if(m.type==="done")status.textContent=m.success?"✓ done in "+m.steps+" steps":"✗ gave up";
if(m.type==="error")status.textContent="error: "+m.message;};
go.onclick=()=>ws.send(JSON.stringify({task:task.value,policy:pol.value}));
</script>`;

const server = Bun.serve({
	port: Number(values.port),
	fetch(req, srv) {
		if (new URL(req.url).pathname === "/ws")
			return srv.upgrade(req) ? undefined : new Response("upgrade failed", { status: 400 });
		return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
	},
	websocket: {
		open: (ws) => {
			clients.add(ws);
		},
		close: (ws) => {
			clients.delete(ws);
		},
		message: (_ws, raw) => {
			if (running) return send({ type: "error", message: "a run is already going" });
			const { task, policy } = JSON.parse(String(raw)) as { task: string; policy: string };
			running = true;
			run(task, policy)
				.catch((err: Error) => {
					console.warn(`live run ${task} ${policy}: ${err.message}`);
					send({ type: "error", message: err.message });
				})
				.finally(() => {
					running = false;
				});
		},
	},
});
console.log(`Musca live on http://localhost:${server.port} (sites on ${sites.port})`);
