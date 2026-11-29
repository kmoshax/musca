import { evaluate, settle, type View } from "./browser/view";
import { PORT } from "./sitegen/server";
import type { Site } from "./sitegen/site";
import type { Session } from "./sitegen/state";

export const siteUrl = (seed: number, path = "/") => `http://localhost:${PORT}/s/${seed}${path}`;

export async function sessionState(v: View, site: Site): Promise<Session> {
	const { cookies } = await v.view.cdp<{ cookies: { name: string; value: string }[] }>("Network.getCookies", {
		urls: [siteUrl(site.seed)],
	});
	const sid = cookies.find((c) => c.name === `sid${site.seed}`)?.value;
	if (!sid) throw new Error(`no session cookie for site ${site.seed} (page ${v.view.url})`);
	const res = await fetch(`http://localhost:${PORT}/__musca/state?seed=${site.seed}&sid=${sid}`);
	if (!res.ok) throw new Error(`state for site ${site.seed}: ${res.status} ${await res.text()}`);
	const { site: _site, ...state } = (await res.json()) as Session & { site: Site };
	return state;
}

export async function openSite(v: View, seed: number, path: string) {
	await v.view.cdp("Network.deleteCookies", { name: `sid${seed}`, url: siteUrl(seed) });
	const url = siteUrl(seed, path);
	for (let attempt = 1; attempt <= 3; attempt++) {
		await v.view.navigate(url);
		await settle(v);
		const at = await evaluate<string>(v, "location.href");
		if (new URL(at).pathname.startsWith(`/s/${seed}/`)) {
			await v.view.cdp("Page.resetNavigationHistory");
			return;
		}
		console.warn(`navigate ${url} landed on ${at} (attempt ${attempt})`);
	}
	throw new Error(`could not open ${url}`);
}
