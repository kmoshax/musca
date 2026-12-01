export const NAV = {
	home: ["Home", "Start", "Dashboard", "Overview", "Main page"],
	items: ["Products", "Catalog", "Items", "Browse", "Shop", "Listings", "All products", "Marketplace"],
	create: ["New listing", "Create", "Add item", "Sell something", "List an item", "Sell", "Post an ad"],
	settings: ["Settings", "Preferences", "Account settings", "My account", "Profile settings"],
	logout: ["Log out", "Sign out", "Logout"],
	signin: ["Sign in", "Log in", "Login", "Sign in / Register"],
} as const;

export const ACTIONS = {
	login: ["Log in", "Sign in", "Continue", "Submit", "Enter"],
	search: ["Search", "Find", "Go", "Look up"],
	save: ["Save", "Add to cart", "Bookmark", "Keep", "Add to list", "Add to wishlist"],
	submit: ["Next", "Publish", "Submit", "Continue", "Post", "Done", "List it"],
	apply: ["Apply", "Update", "Save changes", "Confirm"],
} as const;

export const PLACEHOLDERS = {
	search: ["Search", "Search products", "What are you looking for?", "Find items", "Search the store"],
	user: ["Username", "Email or phone", "User", "Email address", "Login"],
	pass: ["Password", "Your password", "Enter password"],
} as const;

export type FieldKind = "text" | "number" | "select" | "textarea";

export const FIELDS: { key: string; kind: FieldKind; labels: string[]; options?: string[] }[] = [
	{ key: "title", kind: "text", labels: ["Title", "Name", "What are you selling?", "Listing title", "Item name"] },
	{ key: "price", kind: "number", labels: ["Price", "Amount", "Cost", "Asking price"] },
	{
		key: "category",
		kind: "select",
		labels: ["Category", "Type", "Section", "Department"],
		options: ["Electronics", "Home", "Clothing", "Toys", "Books"],
	},
	{
		key: "condition",
		kind: "select",
		labels: ["Condition", "State", "Item condition"],
		options: ["New", "Used - like new", "Used - good", "Used - fair"],
	},
	{ key: "description", kind: "textarea", labels: ["Description", "Details", "About this item", "Tell buyers more"] },
	{ key: "location", kind: "text", labels: ["Location", "City", "Where", "Pickup location"] },
];

export const ADJECTIVES = [
	"red",
	"small",
	"wireless",
	"vintage",
	"smart",
	"wooden",
	"leather",
	"portable",
	"silver",
	"classic",
];
export const NOUNS = [
	"lamp",
	"headphones",
	"chair",
	"watch",
	"backpack",
	"camera",
	"kettle",
	"jacket",
	"speaker",
	"desk",
];

export const TOGGLES = ["Email notifications", "Dark mode", "Private profile", "Two-factor login", "Weekly digest"];

export const CATEGORIES = ["Electronics", "Home & Garden", "Fashion", "Toys", "Books", "Sports", "Beauty", "Deals"];

export const FOOTER = [
	["About us", "Careers", "Press", "Blog", "Investors"],
	["Help center", "Returns", "Shipping", "Track order", "Contact us"],
	["Privacy", "Terms of use", "Cookie policy", "Accessibility", "Sitemap"],
	["Sell on the site", "Affiliates", "Gift cards", "Student discount", "Mobile app", "Store locator"],
];

export const SOCIAL = ["Facebook", "Instagram", "X", "YouTube", "TikTok"];

export const COOKIE = {
	text: [
		"We use cookies to improve your experience.",
		"This site uses cookies. By continuing you agree to our use of cookies.",
		"We and our partners use cookies to personalise content and ads.",
	],
	accept: ["Accept all", "Accept", "I agree", "Allow all", "OK"],
	reject: ["Reject all", "Decline", "Only necessary", "Reject"],
	manage: ["Manage preferences", "Customize", "Cookie settings"],
};

export const POPUP = {
	title: ["Get 10% off your first order", "Join our newsletter", "Don't miss our deals"],
	close: ["Close", "Dismiss", "×"],
	decline: ["No thanks", "Maybe later", "Not now"],
	subscribe: ["Subscribe", "Sign me up", "Get the deal"],
};

export const DECOYS = {
	hero: ["Big winter sale", "New arrivals are here", "Free shipping on orders over $50"],
	cta: ["Shop now", "Learn more", "See offers", "Discover"],
	sections: ["Recommended for you", "Trending now", "Customers also viewed", "Top picks"],
	item: ["Buy now", "Share", "Report listing", "Ask a question", "Compare"],
	sponsored: ["Sponsored", "Ad", "Promoted"],
};
