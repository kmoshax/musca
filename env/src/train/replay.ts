import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import { evaluate, type View } from "../browser/view";

type Frame = { image: string; caption: string; url: string };

export function mark(node: number | null, on: boolean) {
	const el = node === null ? null : document.querySelector<HTMLElement>(`[data-musca="${node}"]`);
	if (!el) return false;
	if (on) {
		el.scrollIntoView({ block: "center" });
		el.dataset.muscaOutline = el.style.outline;
		el.style.outline = "4px solid #e11d48";
		el.style.outlineOffset = "2px";
	} else {
		el.style.outline = el.dataset.muscaOutline ?? "";
		delete el.dataset.muscaOutline;
	}
	return true;
}

export function recorder(v: View, dir: string, title: string) {
	mkdirSync(dir, { recursive: true });
	const frames: Frame[] = [];
	const shot = async (caption: string, url: string) => {
		const image = await v.view.screenshot({ encoding: "base64", format: "jpeg", quality: 70 });
		frames.push({ image, caption, url });
	};
	return {
		beforeAct: async (obs: Observation, action: Action, text: string) => {
			const node = "node" in action ? action.node : null;
			await evaluate(v, `(${mark.toString()})(${node}, true)`);
			await shot(text, obs.url);
			await evaluate(v, `(${mark.toString()})(${node}, false)`);
		},
		finish: async (success: boolean) => {
			await shot(success ? "✓ done" : "✗ gave up", v.view.url);
			const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
			const items = frames
				.map(
					(f, i) =>
						`<figure data-i="${i}"><img src="data:image/jpeg;base64,${f.image}"><figcaption><b>${i + 1}.</b> ${esc(f.caption)}<small>${esc(f.url)}</small></figcaption></figure>`,
				)
				.join("");
			await Bun.write(
				join(dir, "index.html"),
				`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:15px system-ui;margin:0;background:#111;color:#eee}header{padding:12px 16px;display:flex;gap:12px;align-items:center}
figure{display:none;margin:0 16px}figure.on{display:block}img{max-width:100%;border:1px solid #333}
figcaption{padding:8px 0;font-size:17px}small{display:block;color:#888;font-size:12px}button{font:inherit;padding:4px 12px}
</style><header><b>${esc(title)}</b><button id=p>⏮</button><button id=t>⏸</button><button id=n>⏭</button><span id=c></span></header>${items}
<script>const f=[...document.querySelectorAll('figure')];let i=0,run=true;const show=()=>{f.forEach((x,j)=>x.classList.toggle('on',j===i));c.textContent=(i+1)+' / '+f.length};
show();setInterval(()=>{if(run&&i<f.length-1){i++;show()}},1600);p.onclick=()=>{i=Math.max(0,i-1);show()};n.onclick=()=>{i=Math.min(f.length-1,i+1);show()};t.onclick=()=>{run=!run;t.textContent=run?'⏸':'▶'};</script>`,
			);
			return join(dir, "index.html");
		},
	};
}
