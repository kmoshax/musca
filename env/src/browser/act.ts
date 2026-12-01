import { evaluate, settle, type View } from "./view";

export type Action =
	| { kind: "click"; node: number }
	| { kind: "type"; node: number; text: string }
	| { kind: "select"; node: number; option: string }
	| { kind: "press"; node: number; key: "Enter" }
	| { kind: "back" }
	| { kind: "request"; index: number; params?: Record<string, string> };

export type Outcome = { error: string | null; status: number | null; navigated: boolean };

const target = (node: number) => `[data-musca="${node}"]`;
const js = (fn: (...args: never[]) => unknown, ...args: unknown[]) =>
	`(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})`;

function clearField(selector: string) {
	const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
	if (!el || !("value" in el)) return `${selector} takes no text`;
	el.select();
	return null;
}

function chooseOption(selector: string, option: string) {
	const el = document.querySelector(selector);
	if (!(el instanceof HTMLSelectElement)) return `${selector} is not a select`;
	const opt = [...el.options].find((o) => o.text === option);
	if (!opt) return `${selector} has no option ${option}`;
	el.value = opt.value;
	el.dispatchEvent(new Event("input", { bubbles: true }));
	el.dispatchEvent(new Event("change", { bubbles: true }));
	return null;
}

function replay(method: string, path: string, body: string | null, params: Record<string, string>) {
	const url = new URL(path, location.href);
	for (const [k, val] of Object.entries(params)) url.searchParams.set(k, val);
	return fetch(url, {
		method,
		headers: body ? { "content-type": "application/json" } : undefined,
		body: body ?? undefined,
	})
		.then((r) => r.status)
		.catch((err: Error) => `request failed: ${err.message}`);
}

const failure = (err: unknown) => (err instanceof Error ? err.message : String(err));

function reachablePoint(selector: string): [number, number] | null {
	const el = document.querySelector(selector);
	if (!el) return null;
	for (const r of [el.getBoundingClientRect(), ...el.getClientRects()]) {
		const x = r.x + r.width / 2;
		const y = r.y + r.height / 2;
		const hit = document.elementFromPoint(x, y);
		if (hit && (hit === el || el.contains(hit))) return [x, y];
	}
	return null;
}

async function press(v: View, node: number): Promise<string | null> {
	const selector = target(node);
	const scrolled = await v.view.scrollTo(selector, { timeout: 1500 }).catch((err) => failure(err));
	if (typeof scrolled === "string") return scrolled;
	const point = await evaluate<[number, number] | null>(v, js(reachablePoint, selector));
	if (!point) return `nothing at ${selector} can be reached: it is covered or off screen`;
	return v.view
		.click(point[0], point[1])
		.then(() => null)
		.catch((err) => failure(err));
}

async function perform(v: View, action: Action): Promise<{ error: string | null; status: number | null }> {
	switch (action.kind) {
		case "click": {
			const error = await press(v, action.node);
			return { error: error && `click: ${error}`, status: null };
		}
		case "type": {
			const click = await press(v, action.node);
			if (click) return { error: `type: ${click}`, status: null };
			const cleared = await evaluate<string | null>(v, js(clearField, target(action.node)));
			if (cleared) return { error: cleared, status: null };
			await v.view.type(action.text);
			return { error: null, status: null };
		}
		case "press": {
			const focus = await press(v, action.node);
			if (focus) return { error: `press: ${focus}`, status: null };
			await v.view.press(action.key);
			return { error: null, status: null };
		}
		case "select":
			return {
				error: await evaluate<string | null>(v, js(chooseOption, target(action.node), action.option)),
				status: null,
			};
		case "back":
			await evaluate(v, "history.back()");
			return { error: null, status: null };
		case "request": {
			const req = v.requests[action.index];
			if (!req) return { error: `no request ${action.index}`, status: null };
			const status = await evaluate<number | string>(
				v,
				js(replay, req.method, req.path, req.body, action.params ?? {}),
			);
			return typeof status === "string" ? { error: status, status: null } : { error: null, status };
		}
	}
}

export async function act(v: View, action: Action): Promise<Outcome> {
	const before = v.view.url;
	const result = await perform(v, action);
	await settle(v);
	return { ...result, navigated: v.view.url !== before };
}
