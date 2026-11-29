import { readdirSync } from "node:fs";
import { join, normalize } from "node:path";

export const MINIWOB_ROOT = join(import.meta.dir, "../../../vendor/miniwob/miniwob/html");

export function miniwobTasks(): string[] {
	return readdirSync(join(MINIWOB_ROOT, "miniwob"))
		.filter((f) => f.endsWith(".html"))
		.map((f) => f.slice(0, -".html".length))
		.sort();
}

export function serveMiniwob(port: number) {
	return Bun.serve({
		port,
		async fetch(req) {
			const path = normalize(decodeURIComponent(new URL(req.url).pathname));
			if (path.includes("..")) return new Response("bad path", { status: 400 });
			const file = Bun.file(join(MINIWOB_ROOT, path));
			return (await file.exists()) ? new Response(file) : new Response("not found", { status: 404 });
		},
	});
}
