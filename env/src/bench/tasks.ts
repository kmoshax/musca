export type RealTask = { id: string; start: string; goal: string; done: (url: URL) => boolean };

const wiki = "https://en.wikipedia.org";
const path = (p: string) => (u: URL) => decodeURIComponent(u.pathname) === p;

export const REAL_TASKS: RealTask[] = [
	{
		id: "wiki-search",
		start: `${wiki}/wiki/Main_Page`,
		goal: "Search for Drosophila melanogaster",
		done: path("/wiki/Drosophila_melanogaster"),
	},
	{
		id: "wiki-article",
		start: `${wiki}/wiki/Main_Page`,
		goal: "Open the article about the Eiffel Tower",
		done: path("/wiki/Eiffel_Tower"),
	},
	{
		id: "wiki-history",
		start: `${wiki}/wiki/Fruit_fly`,
		goal: "View the history of this page",
		done: (u) => u.searchParams.get("action") === "history",
	},
	{
		id: "wiki-talk",
		start: `${wiki}/wiki/Fruit_fly`,
		goal: "Open the talk page",
		done: (u) => u.pathname.startsWith("/wiki/Talk:"),
	},
	{
		id: "wiki-random",
		start: `${wiki}/wiki/Main_Page`,
		goal: "Open a random article",
		done: (u) =>
			u.pathname.startsWith("/wiki/") && !/^\/wiki\/(Main_Page|Special:|Wikipedia:|Help:|Portal:)/.test(u.pathname),
	},
	{
		id: "wiki-main",
		start: `${wiki}/wiki/Fruit_fly`,
		goal: "Go to the main page",
		done: path("/wiki/Main_Page"),
	},
	{
		id: "github-issues",
		start: "https://github.com/Farama-Foundation/miniwob-plusplus",
		goal: "Open the issues",
		done: (u) => u.pathname.endsWith("/issues"),
	},
	{
		id: "github-pulls",
		start: "https://github.com/Farama-Foundation/miniwob-plusplus",
		goal: "Open the pull requests",
		done: (u) => u.pathname.endsWith("/pulls"),
	},
	{
		id: "hn-newest",
		start: "https://news.ycombinator.com/",
		goal: "Show the newest stories",
		done: (u) => u.pathname === "/newest",
	},
	{
		id: "hn-comments",
		start: "https://news.ycombinator.com/",
		goal: "Open the comments of the top story",
		done: (u) => u.pathname === "/item" && u.searchParams.has("id"),
	},
	{
		id: "mdn-search",
		start: "https://developer.mozilla.org/en-US/",
		goal: "Search for fetch",
		done: (u) => /fetch/i.test(u.pathname + u.search),
	},
];
