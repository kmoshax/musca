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
};

export type Request = { method: string; path: string; keys: string[]; body: string | null; status: number | null };

export type Observation = { url: string; title: string; nodes: Node[]; requests: Request[] };

function extract(): Omit<Observation, "requests"> {
	const ROLES: Record<string, string> = {
		A: "link",
		BUTTON: "button",
		SELECT: "combobox",
		TEXTAREA: "textbox",
		H1: "heading",
		H2: "heading",
		H3: "heading",
		LABEL: "label",
	};
	const INTERACTIVE = new Set(["link", "button", "textbox", "combobox", "checkbox", "switch", "searchbox", "radio"]);
	const vw = innerWidth || 1;
	const vh = innerHeight || 1;
	const nodes: Node[] = [];
	const index = new Map<Element, number>();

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
		const byTag = ROLES[el.tagName];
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

	for (const el of document.body.querySelectorAll("*")) {
		if (["SCRIPT", "STYLE", "NOSCRIPT", "OPTION"].includes(el.tagName)) continue;
		const rect = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		if (rect.width === 0 || rect.height === 0 || style.visibility === "hidden" || style.display === "none") continue;
		let role = roleOf(el);
		if (role === "clickable" && el.parentElement && index.has(el.parentElement)) {
			const p = nodes[index.get(el.parentElement) as number];
			if (p && (INTERACTIVE.has(p.role) || p.role === "clickable")) continue;
		}
		const name = nameOf(el, role);
		if (role === "text" && !name) continue;
		if (role === "label" && el.querySelector("input,select,textarea")) role = "text";
		let anc = el.parentElement;
		while (anc && !index.has(anc)) anc = anc.parentElement;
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
		};
		el.setAttribute("data-musca", String(node.id));
		index.set(el, node.id);
		nodes.push(node);
		if (nodes.length >= 400) break;
	}
	return { url: location.href, title: document.title, nodes };
}

export async function observe(v: View): Promise<Observation> {
	const obs = await evaluate<Omit<Observation, "requests">>(v, `(${extract.toString()})()`);
	return { ...obs, requests: v.requests.map((r) => ({ ...r })) };
}
