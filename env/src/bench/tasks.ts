export type Page = { url: URL; js: <T>(script: string) => Promise<T> };
export type RealTask = {
	id: string;
	kind: string;
	start: string;
	goal: string;
	done: (p: Page) => Promise<boolean> | boolean;
};

const wiki = "https://en.wikipedia.org";
const path =
	(p: string) =>
	({ url }: Page) =>
		decodeURIComponent(url.pathname) === p;
const videoPlaying = async ({ url, js }: Page) =>
	url.pathname === "/watch" &&
	(await js<boolean>("!!document.querySelector('video') && !document.querySelector('video').paused"));

export const WMMB: RealTask[] = [
	{
		id: "wiki-search",
		kind: "encyclopedia",
		start: `${wiki}/wiki/Main_Page`,
		goal: "Search for Drosophila melanogaster",
		done: path("/wiki/Drosophila_melanogaster"),
	},
	{
		id: "wiki-article",
		kind: "encyclopedia",
		start: `${wiki}/wiki/Main_Page`,
		goal: "Open the article about the Eiffel Tower",
		done: path("/wiki/Eiffel_Tower"),
	},
	{
		id: "wiki-history",
		kind: "encyclopedia",
		start: `${wiki}/wiki/Fruit_fly`,
		goal: "View the history of this page",
		done: ({ url }) => url.searchParams.get("action") === "history",
	},
	{
		id: "wiki-talk",
		kind: "encyclopedia",
		start: `${wiki}/wiki/Fruit_fly`,
		goal: "Open the talk page",
		done: ({ url }) => url.pathname.startsWith("/wiki/Talk:"),
	},
	{
		id: "wiki-random",
		kind: "encyclopedia",
		start: `${wiki}/wiki/Main_Page`,
		goal: "Open a random article",
		done: ({ url }) =>
			url.pathname.startsWith("/wiki/") && !/^\/wiki\/(Main_Page|Special:|Wikipedia:|Help:|Portal:)/.test(url.pathname),
	},
	{
		id: "wiki-main",
		kind: "encyclopedia",
		start: `${wiki}/wiki/Fruit_fly`,
		goal: "Go to the main page",
		done: path("/wiki/Main_Page"),
	},

	{
		id: "yt-search",
		kind: "video",
		start: "https://www.youtube.com/",
		goal: "Search for lofi hip hop",
		done: ({ url }) => url.pathname === "/results" && /lofi/i.test(url.searchParams.get("search_query") ?? ""),
	},
	{
		id: "yt-open",
		kind: "video",
		start: "https://www.youtube.com/results?search_query=fireship",
		goal: "Open the first video",
		done: ({ url }) => url.pathname === "/watch",
	},
	{
		id: "yt-play",
		kind: "video",
		start: "https://www.youtube.com/results?search_query=fireship+100+seconds",
		goal: "Play a video",
		done: videoPlaying,
	},
	{
		id: "yt-shorts",
		kind: "video",
		start: "https://www.youtube.com/",
		goal: "Open Shorts",
		done: ({ url }) => url.pathname.startsWith("/shorts"),
	},

	{
		id: "shop-category",
		kind: "shop",
		start: "https://books.toscrape.com/",
		goal: "Open the Travel category",
		done: ({ url }) => url.pathname.includes("/travel_"),
	},
	{
		id: "shop-product",
		kind: "shop",
		start: "https://books.toscrape.com/",
		goal: "Open the book A Light in the Attic",
		done: ({ url }) => url.pathname.includes("a-light-in-the-attic"),
	},
	{
		id: "shop-next",
		kind: "shop",
		start: "https://books.toscrape.com/",
		goal: "Go to the next page",
		done: ({ url }) => url.pathname.endsWith("page-2.html"),
	},

	{
		id: "news-section",
		kind: "news",
		start: "https://www.bbc.com/news",
		goal: "Open the Sport section",
		done: ({ url }) => url.pathname.startsWith("/sport"),
	},
	{
		id: "news-business",
		kind: "news",
		start: "https://www.bbc.com/news",
		goal: "Open the Business section",
		done: ({ url }) => url.pathname.startsWith("/business") || url.pathname.startsWith("/news/business"),
	},

	{
		id: "hn-newest",
		kind: "forum",
		start: "https://news.ycombinator.com/",
		goal: "Show the newest stories",
		done: path("/newest"),
	},
	{
		id: "hn-comments",
		kind: "forum",
		start: "https://news.ycombinator.com/",
		goal: "Open the comments of the top story",
		done: ({ url }) => url.pathname === "/item" && url.searchParams.has("id"),
	},
	{
		id: "lobsters-recent",
		kind: "forum",
		start: "https://lobste.rs/",
		goal: "Show recent stories",
		done: path("/recent"),
	},

	{
		id: "github-issues",
		kind: "code",
		start: "https://github.com/Farama-Foundation/miniwob-plusplus",
		goal: "Open the issues",
		done: ({ url }) => url.pathname.endsWith("/issues"),
	},
	{
		id: "github-pulls",
		kind: "code",
		start: "https://github.com/Farama-Foundation/miniwob-plusplus",
		goal: "Open the pull requests",
		done: ({ url }) => url.pathname.endsWith("/pulls"),
	},

	{
		id: "mdn-search",
		kind: "docs",
		start: "https://developer.mozilla.org/en-US/",
		goal: "Search for fetch",
		done: ({ url }) => /fetch/i.test(url.pathname + url.search),
	},
	{
		id: "python-tutorial",
		kind: "docs",
		start: "https://docs.python.org/3/",
		goal: "Open the tutorial",
		done: ({ url }) => url.pathname.startsWith("/3/tutorial"),
	},

	{
		id: "ddg-search",
		kind: "search",
		start: "https://html.duckduckgo.com/html/",
		goal: "Search for bun runtime",
		done: ({ url }) => /bun/i.test(url.search + url.pathname),
	},
];

export const SUITES: Record<string, string[] | "all"> = {
	quick: ["wiki-search", "yt-open", "shop-category", "news-section", "hn-comments", "github-issues", "python-tutorial"],
	full: "all",
};

export function suite(name: string): RealTask[] {
	const ids = SUITES[name];
	if (!ids) throw new Error(`unknown suite ${name}; one of ${Object.keys(SUITES).join(", ")}`);
	return ids === "all" ? WMMB : WMMB.filter((t) => ids.includes(t.id));
}

export function wmmbVersion(name: string, tasks: RealTask[]): string {
	const hasher = new Bun.CryptoHasher("sha256");
	for (const t of tasks) hasher.update(`${t.id}|${t.start}|${t.goal}|${t.done.toString()}\n`);
	return `${name}-${tasks.length}t-${hasher.digest("hex").slice(0, 6)}`;
}
