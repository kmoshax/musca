import { sleep } from "bun";
import { evaluate, type View } from "./view";

export type Node = {
	id: number;
	role: string;
	name: string;
	value: string | null;
	disabled: boolean;
	required: boolean;
	invalid: boolean;
	checked: boolean | null;
	options: string[] | null;
	box: [number, number, number, number];
	parent: number;
	covered: boolean | null;
	crop: string | null;
	hint: string | null;
};

export type Request = { method: string; path: string; keys: string[]; body: string | null; status: number | null };

export type Viewport = { width: number; height: number; scrollX: number; scrollY: number };

export type Observation = { url: string; title: string; viewport: Viewport; nodes: Node[]; requests: Request[] };

type Extracted = Omit<Observation, "requests"> & { cropBoxes: Record<number, [number, number, number, number]> };

function extract(): Extracted {
	const CLICKY = new Set([
		"link",
		"button",
		"clickable",
		"checkbox",
		"switch",
		"textbox",
		"combobox",
		"searchbox",
		"radio",
	]);
	const ROLES: Record<string, string> = {
		A: "link",
		BUTTON: "button",
		SELECT: "combobox",
		TEXTAREA: "textbox",
		H1: "heading",
		H2: "heading",
		H3: "heading",
		LABEL: "label",
		IMG: "img",
	};
	const INTERACTIVE = new Set([
		"link",
		"button",
		"textbox",
		"combobox",
		"checkbox",
		"switch",
		"searchbox",
		"radio",
		"tab",
		"menuitem",
		"option",
		"treeitem",
	]);
	const vw = innerWidth || 1;
	const vh = innerHeight || 1;
	const nodes: Node[] = [];
	const index = new Map<Element, number>();
	const cropBoxes: Record<number, [number, number, number, number]> = {};

	const roleOf = (el: Element): string => {
		const aria = el.getAttribute("role");
		if (aria) return aria;
		if (el.tagName === "INPUT") {
			const t = (el as HTMLInputElement).type;
			return t === "checkbox"
				? "checkbox"
				: t === "radio"
					? "radio"
					: t === "submit" || t === "button"
						? "button"
						: "textbox";
		}
		const byTag = ROLES[el.tagName] ?? GROUP_ROLES[el.tagName];
		if (byTag) return byTag;
		if (el.hasAttribute("onclick") || getComputedStyle(el).cursor === "pointer") return "clickable";
		return "text";
	};

	const ownText = (el: Element) =>
		[...el.childNodes]
			.filter((n) => n.nodeType === 3)
			.map((n) => n.textContent ?? "")
			.join(" ")
			.replace(/\s+/g, " ")
			.trim();

	const nameOf = (el: Element, role: string): string => {
		const aria = el.getAttribute("aria-label");
		if (aria) return aria;
		if (el.id) {
			const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
			if (label?.textContent) return label.textContent.trim();
		}
		const wrapping = el.parentElement?.closest("label");
		if (wrapping && el.matches("input,select,textarea") && wrapping.textContent?.trim())
			return wrapping.textContent.replace(/\s+/g, " ").trim();
		const ph = el.getAttribute("placeholder");
		if (ph) return ph;
		const text = INTERACTIVE.has(role) || role === "clickable" ? (el.textContent ?? "") : ownText(el);
		return (text || el.getAttribute("title") || el.getAttribute("alt") || "").replace(/\s+/g, " ").trim().slice(0, 80);
	};

	const GROUP_ROLES: Record<string, string> = {
		NAV: "navigation",
		HEADER: "banner",
		FOOTER: "contentinfo",
		MAIN: "main",
		ASIDE: "complementary",
		FORM: "form",
		ARTICLE: "article",
		SECTION: "region",
		UL: "list",
		OL: "list",
		LI: "listitem",
		DIALOG: "dialog",
	};

	const blockers = [...document.querySelectorAll("body *")].filter((el) => {
		if (getComputedStyle(el).position !== "fixed") return false;
		const r = el.getBoundingClientRect();
		return r.width * r.height >= 0.8 * vw * vh;
	});

	const coveredState = (el: Element, rect: DOMRect): boolean => {
		const cx = rect.x + rect.width / 2;
		const cy = rect.y + rect.height / 2;
		if (cx >= 0 && cy >= 0 && cx < vw && cy < vh) {
			const top = document.elementFromPoint(cx, cy);
			return !(top && (top === el || el.contains(top) || top.contains(el)));
		}
		return blockers.some((b) => !b.contains(el));
	};

	const kept: { el: Element; role: string; name: string; y: number }[] = [];
	const keptBy = new Map<Element, { role: string; name: string }>();
	for (const el of document.body.querySelectorAll("*")) {
		if (["SCRIPT", "STYLE", "NOSCRIPT", "OPTION", "svg"].includes(el.tagName) || el.closest("svg")) continue;
		const rect = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		if (rect.width === 0 || rect.height === 0 || style.visibility === "hidden" || style.display === "none") continue;
		let role = roleOf(el);
		if (
			role === "clickable" &&
			el.parentElement?.closest("a,button,[role=button],[role=link],[role=tab],[role=menuitem],[onclick],[data-act]")
		)
			continue;
		const name = nameOf(el, role);
		if ((role === "text" || role === "img") && !name) continue;
		if (GROUP_ROLES[el.tagName] && !name) continue;
		if (role === "label" && el.querySelector("input,select,textarea")) role = "text";
		kept.push({ el, role, name, y: rect.y });
	}
	const acting = (k: { role: string }) => INTERACTIVE.has(k.role) || k.role === "clickable";
	const chosen = [
		...kept.filter(acting).slice(0, 800),
		...kept
			.filter((k) => !acting(k))
			.sort((a, b) => Math.abs(a.y - vh / 2) - Math.abs(b.y - vh / 2))
			.slice(0, 250),
	];
	for (const k of chosen) keptBy.set(k.el, { role: k.role, name: k.name });

	const branches = new Map<Element, Set<Element>>();
	for (const el of keptBy.keys()) {
		let child: Element = el;
		for (let anc = el.parentElement; anc && anc !== document.body; anc = anc.parentElement) {
			const set = branches.get(anc) ?? new Set<Element>();
			set.add(child);
			branches.set(anc, set);
			child = anc;
		}
	}
	const groups = new Set(
		[...branches.entries()].filter(([el, set]) => set.size >= 2 && !keptBy.has(el)).map(([el]) => el),
	);

	for (const el of document.body.querySelectorAll("*")) {
		const item = keptBy.get(el);
		if (!item && !groups.has(el)) continue;
		const role = item?.role ?? el.getAttribute("role") ?? GROUP_ROLES[el.tagName] ?? "group";
		const name = item?.name ?? el.getAttribute("aria-label") ?? "";
		let anc = el.parentElement;
		while (anc && !index.has(anc)) anc = anc.parentElement;
		const rect = el.getBoundingClientRect();
		const input = el as HTMLInputElement;
		const node: Node = {
			id: nodes.length,
			role,
			name,
			value: ["textbox", "searchbox", "combobox"].includes(role) ? input.value : null,
			disabled: input.disabled === true || el.getAttribute("aria-disabled") === "true",
			required: input.required === true || el.getAttribute("aria-required") === "true",
			invalid: el.getAttribute("aria-invalid") === "true",
			checked: role === "checkbox" || role === "switch" ? input.checked === true : null,
			options: el.tagName === "SELECT" ? [...(el as HTMLSelectElement).options].map((o) => o.text) : null,
			box: [rect.x / vw, rect.y / vh, rect.width / vw, rect.height / vh],
			parent: anc ? (index.get(anc) as number) : -1,
			covered: CLICKY.has(role) ? coveredState(el, rect) : null,
			crop: null,
			hint: el.getAttribute("data-oracle"),
		};
		if (!name && ["link", "button", "clickable", "img"].includes(role)) {
			const art = el.matches("svg,img,canvas") ? el : el.querySelector("svg,img,canvas");
			const r = (art ?? el).getBoundingClientRect();
			cropBoxes[node.id] = [r.x + scrollX, r.y + scrollY, r.width, r.height];
		}
		el.setAttribute("data-musca", String(node.id));
		index.set(el, node.id);
		nodes.push(node);
		if (nodes.length >= 1300) break;
	}
	const viewport = { width: vw, height: vh, scrollX, scrollY };
	return { url: location.href, title: document.title, viewport, nodes, cropBoxes };
}

const CROP = 32;

async function crop(
	v: View,
	id: number,
	[x, y, width, height]: [number, number, number, number],
): Promise<string | null> {
	if (width < 2 || height < 2) return null;
	const pad = Math.max(width, height) * 0.15;
	const side = Math.max(width, height) + 2 * pad;
	const clip = {
		x: x + width / 2 - side / 2,
		y: y + height / 2 - side / 2,
		width: side,
		height: side,
		scale: CROP / side,
	};
	const shot = await v.view
		.cdp<{ data: string }>("Page.captureScreenshot", { format: "webp", quality: 70, clip, captureBeyondViewport: true })
		.catch((err: Error) => {
			console.warn(`crop of node ${id} failed: ${err.message}`);
			return null;
		});
	return shot?.data ?? null;
}

async function ready(v: View): Promise<void> {
	for (let i = 0; i < 100; i++) {
		if (await evaluate<boolean>(v, "document.readyState !== 'loading' && !!document.body")) return;
		await sleep(50);
	}
	throw new Error(`page never became ready: ${v.view.url}`);
}

export async function observe(v: View, opts: { crops?: boolean } = {}): Promise<Observation> {
	await ready(v);
	const { cropBoxes, ...obs } = await evaluate<Extracted>(v, `(${extract.toString()})()`);
	if (!opts.crops) return { ...obs, requests: v.requests.map((r) => ({ ...r })) };
	for (const [id, box] of Object.entries(cropBoxes)) {
		const node = obs.nodes[Number(id)];
		if (node) node.crop = await crop(v, node.id, box);
	}
	return { ...obs, requests: v.requests.map((r) => ({ ...r })) };
}
