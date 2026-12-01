import type { Rng } from "./site";

const SHAPES: Record<string, string> = {
	close: '<path d="M5 5l14 14M19 5L5 19"/>',
	search: '<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5"/>',
	cart: '<path d="M3 4h3l2 11h11l2-8H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
	bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
	menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
	account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
	eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
	letter: '<circle cx="12" cy="12" r="10"/>',
};

const CONCEPT: Record<string, string> = {
	Close: "close",
	Dismiss: "close",
	"×": "close",
	Search: "search",
	Find: "search",
	Go: "search",
	"Look up": "search",
	Cart: "cart",
	Notifications: "bell",
	Menu: "menu",
	"☰": "menu",
	More: "menu",
	Account: "account",
	"Your account": "account",
	Profile: "account",
	"Quick view": "eye",
};

export function iconSvg(label: string, style: { stroke: number; size: number; filled: boolean }, r: Rng): string {
	const concept = CONCEPT[label] ?? "letter";
	const glyph =
		concept === "letter"
			? `${SHAPES.letter}<text x="12" y="16" font-size="11" text-anchor="middle" stroke="none" fill="currentColor">${label.slice(0, 1)}</text>`
			: (SHAPES[concept] as string);
	const fill = style.filled && concept !== "close" && concept !== "menu" ? "currentColor" : "none";
	const tilt = r() < 0.1 ? ' transform="rotate(4 12 12)"' : "";
	return `<svg width="${style.size}" height="${style.size}" viewBox="0 0 24 24" aria-hidden="true" fill="${fill}" stroke="currentColor" stroke-width="${style.stroke}" stroke-linecap="round"><g${tilt}>${glyph}</g></svg>`;
}
