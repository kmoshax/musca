export type Kind = "news" | "video" | "forum" | "wiki";

export type ActionSpec = { name: string; labels: string[]; login: boolean };

export type KindVocab = {
	names: string[];
	sections: string[];
	lists: { slug: string; labels: string[] }[];
	tabs: { slug: string; labels: string[] }[];
	actions: ActionSpec[];
	comments: string[];
	noun: string[];
	titles: (pick: <T>(xs: readonly T[]) => T) => string;
};

const TOPICS = [
	"volcano",
	"river",
	"comet",
	"falcon",
	"glacier",
	"orchid",
	"desert",
	"harbor",
	"violin",
	"lantern",
	"meadow",
	"satellite",
];
const PLACES = ["Lisbon", "Nairobi", "Kyoto", "Lima", "Oslo", "Tunis", "Hanoi", "Quito"];
const PEOPLE = ["mayor", "startup", "orchestra", "research team", "museum", "city council", "football club"];
const VERBS = ["unveils", "rethinks", "delays", "celebrates", "tests", "expands", "cancels"];
const ADJ = ["ancient", "electric", "tiny", "hidden", "floating", "silver", "northern", "quiet"];

export const KINDS: Record<Kind, KindVocab> = {
	news: {
		names: ["Morning Ledger", "Metro Times", "Daily Dispatch", "The Northern Post"],
		sections: ["World", "Sport", "Business", "Tech", "Science", "Culture", "Health", "Travel"],
		lists: [{ slug: "latest", labels: ["Latest", "Live", "Just in"] }],
		tabs: [],
		actions: [
			{ name: "save", labels: ["Save", "Save for later", "Bookmark"], login: true },
			{ name: "share", labels: ["Share", "Share article"], login: false },
		],
		comments: ["Comments", "Join the conversation", "View comments"],
		noun: ["article", "story"],
		titles: (p) => `${p(PLACES)} ${p(PEOPLE)} ${p(VERBS)} ${p(ADJ)} ${p(TOPICS)} plan`,
	},
	video: {
		names: ["ViewTube", "Clipster", "Streamly", "Vidora"],
		sections: ["Music", "Gaming", "News", "Sports", "Learning", "Comedy"],
		lists: [
			{ slug: "shorts", labels: ["Shorts", "Clips"] },
			{ slug: "subscriptions", labels: ["Subscriptions", "Following"] },
			{ slug: "library", labels: ["Library", "You"] },
		],
		tabs: [],
		actions: [
			{ name: "play", labels: ["Play", "▶ Play", "Play video"], login: false },
			{ name: "like", labels: ["Like", "👍 Like", "I like this"], login: true },
			{ name: "subscribe", labels: ["Subscribe", "Follow"], login: true },
		],
		comments: ["Comments", "Show comments"],
		noun: ["video"],
		titles: (p) =>
			p([
				`${p(ADJ)} ${p(TOPICS)} in 100 seconds`,
				`lofi ${p(TOPICS)} beats to study`,
				`I built a ${p(ADJ)} ${p(TOPICS)}`,
				`${p(PLACES)} ${p(TOPICS)} tour`,
			]),
	},
	forum: {
		names: ["Threadly", "Hackerish News", "Agora", "The Board"],
		sections: [],
		lists: [
			{ slug: "new", labels: ["new", "Newest", "New"] },
			{ slug: "top", labels: ["top", "Best", "Top"] },
			{ slug: "ask", labels: ["ask", "Ask"] },
		],
		tabs: [],
		actions: [
			{ name: "upvote", labels: ["▲", "Upvote", "+1"], login: true },
			{ name: "hide", labels: ["hide", "Hide"], login: false },
		],
		comments: ["comments", "discuss", "replies"],
		noun: ["post", "story", "thread"],
		titles: (p) =>
			p([
				`Show: a ${p(ADJ)} ${p(TOPICS)} simulator`,
				`Ask: why is the ${p(TOPICS)} so ${p(ADJ)}?`,
				`The ${p(ADJ)} history of the ${p(TOPICS)}`,
				`${p(PLACES)} ${p(PEOPLE)} ${p(VERBS)} a ${p(TOPICS)}`,
			]),
	},
	wiki: {
		names: ["Wikipedium", "OpenPedia", "Knowlex", "Encyclopod"],
		sections: [],
		lists: [
			{ slug: "random", labels: ["Random article", "Random page", "Surprise me"] },
			{ slug: "contents", labels: ["Contents", "Index"] },
			{ slug: "recent", labels: ["Recent changes", "Recently edited"] },
		],
		tabs: [
			{ slug: "talk", labels: ["Talk", "Discussion"] },
			{ slug: "history", labels: ["View history", "History", "Revisions"] },
			{ slug: "edit", labels: ["Edit", "Edit source"] },
		],
		actions: [],
		comments: [],
		noun: ["article", "page"],
		titles: (p) =>
			p([`${p(ADJ)} ${p(TOPICS)}`, `${p(TOPICS)} of ${p(PLACES)}`, `${p(PLACES)}`]).replace(/^./, (c) =>
				c.toUpperCase(),
			),
	},
};
