import { readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { sleep } from "bun";
import type { Request } from "./observe";

process.env.PATH = `${join(import.meta.dir, "../../bin")}:${process.env.PATH ?? ""}`;
process.env.DBUS_SESSION_BUS_ADDRESS = "disabled:";
for (const key of ["DISPLAY", "WAYLAND_DISPLAY"]) delete process.env[key];

const STAY_ON_THE_WEB = `document.addEventListener("click", (e) => {
	const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
	if (a && !["http:", "https:", "about:", "javascript:"].includes(new URL(a.href, location.href).protocol)) e.preventDefault();
}, true);`;

function chromePath(): string | undefined {
	if (process.env.BUN_CHROME_PATH) return process.env.BUN_CHROME_PATH;
	const dir = `${homedir()}/.cache/puppeteer/chrome`;
	const found = readdirSync(dir, { withFileTypes: true }).find((d) => d.isDirectory());
	return found ? `${dir}/${found.name}/chrome-linux64/chrome` : undefined;
}

type CdpEvent<T> = MessageEvent<T> & { data: T };

export type View = {
	view: Bun.WebView;
	requests: Request[];
	inflight: () => number;
};

export async function openView(): Promise<View> {
	const path = chromePath();
	const view = new Bun.WebView({
		width: 1280,
		height: 800,
		headless: true,
		dataStore: "ephemeral",
		backend: path ? { type: "chrome", url: false, path } : { type: "chrome", url: false },
	});
	await view.navigate("about:blank");
	await view.cdp("Page.addScriptToEvaluateOnNewDocument", { source: STAY_ON_THE_WEB });
	await view.cdp("Network.enable");
	const requests: Request[] = [];
	const pending = new Map<string, Request>();
	view.addEventListener("Network.requestWillBeSent", (e) => {
		const { requestId, request, type } = (
			e as CdpEvent<{
				requestId: string;
				type?: string;
				request: { url: string; method: string; postData?: string };
			}>
		).data;
		if (type !== "Fetch" && type !== "XHR") return;
		const url = new URL(request.url);
		const body = request.postData ?? null;
		pending.set(requestId, {
			method: request.method,
			path: url.pathname + url.search,
			keys: bodyKeys(body),
			body,
			status: null,
		});
	});
	view.addEventListener("Network.responseReceived", (e) => {
		const { requestId, response } = (e as CdpEvent<{ requestId: string; response: { status: number } }>).data;
		const req = pending.get(requestId);
		if (req) req.status = response.status;
	});
	const finish = (e: Event) => {
		const { requestId } = (e as CdpEvent<{ requestId: string }>).data;
		const req = pending.get(requestId);
		pending.delete(requestId);
		if (req) remember(requests, req);
	};
	view.addEventListener("Network.loadingFinished", finish);
	view.addEventListener("Network.loadingFailed", finish);
	return { view, requests, inflight: () => pending.size };
}

function bodyKeys(body: string | null): string[] {
	if (!body) return [];
	try {
		return Object.keys(JSON.parse(body) as object);
	} catch (err) {
		return [`<unparsed: ${(err as Error).message.slice(0, 40)}>`];
	}
}

export const templatePath = (path: string) =>
	(path.split("?")[0] ?? path)
		.split("/")
		.map((seg) => (/^\d+$/.test(seg) || /^[0-9a-f-]{16,}$/i.test(seg) ? ":id" : seg))
		.join("/");

function remember(seen: Request[], entry: Request) {
	const at = seen.findIndex((s) => s.method === entry.method && templatePath(s.path) === templatePath(entry.path));
	if (at >= 0) seen.splice(at, 1);
	seen.push(entry);
	if (seen.length > 20) seen.shift();
}

export async function settle(v: View, timeoutMs = 2500): Promise<void> {
	const start = performance.now();
	let quietSince = performance.now();
	await sleep(30);
	while (performance.now() - start < timeoutMs) {
		await sleep(25);
		if (v.view.loading || v.inflight() > 0) quietSince = performance.now();
		else if (performance.now() - quietSince >= 80) return;
	}
}

const NAVIGATED = /navigated or closed|Execution context was destroyed|Cannot find context/;

export async function evaluate<T>(v: View, script: string): Promise<T> {
	for (let attempt = 1; ; attempt++) {
		try {
			return await v.view.evaluate<T>(script);
		} catch (err) {
			if (attempt >= 4 || !NAVIGATED.test(String(err))) throw err;
			await settle(v);
		}
	}
}
