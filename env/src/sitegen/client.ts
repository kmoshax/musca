const { base, gate } = document.body.dataset as { base: string; gate: string };

const toLogin = () => {
	location.href = `${base}/login?next=${encodeURIComponent(location.pathname + location.search)}`;
};

async function call(path: string, init?: RequestInit) {
	const res = await fetch(`${base}${path}`, init);
	if (res.status === 401) toLogin();
	return res;
}

const json = (body: unknown): RequestInit => ({
	method: "POST",
	headers: { "content-type": "application/json" },
	body: JSON.stringify(body),
});

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel);

let query = "";

async function results(q: string, page: number) {
	const box = $("#results");
	if (!box) return;
	query = q;
	const res = await call(`/api/items?q=${encodeURIComponent(q)}&page=${page}`);
	if (res.ok) box.innerHTML = await res.text();
}

const form = $<HTMLFormElement>("#form");
const complete = () =>
	[...(form?.querySelectorAll<HTMLInputElement>("[required]") ?? [])].every((e) => e.value.trim() !== "");

function syncGate() {
	const box = $("#submitbox");
	const submit = box?.querySelector<HTMLElement>("[data-act=submit]");
	if (!box || !submit) return;
	if (gate === "hidden") box.style.display = complete() ? "" : "none";
	if (gate === "disabled") {
		submit.setAttribute("aria-disabled", String(!complete()));
		if (submit instanceof HTMLButtonElement) submit.disabled = !complete();
	}
}

async function submit() {
	const err = $("#err");
	if (!form || !err) return;
	if (!complete()) {
		if (gate === "error") err.textContent = "Please fill in all required fields";
		return;
	}
	const res = await call("/api/create", json(Object.fromEntries(new FormData(form))));
	if (res.ok) form.outerHTML = '<p role="status">Your listing is live</p>';
}

async function apply() {
	const toggles = [...document.querySelectorAll<HTMLInputElement>("[data-k]")].map((e) => [e.dataset.k, e.checked]);
	const res = await call("/api/settings", json(Object.fromEntries(toggles)));
	if (res.ok) location.reload();
}

async function save(id: string) {
	const res = await call(`/api/items/${id}/save`, { method: "POST" });
	if (res.ok) location.reload();
}

async function perform(el: HTMLElement) {
	const res = await call("/api/act", json({ action: el.dataset.action, id: Number(el.dataset.id) }));
	if (res.ok) location.reload();
}

async function dismiss(id: string, path: string) {
	const res = await call(path, { method: "POST" });
	if (res.ok) $(`#${id}`)?.remove();
}

function headerSearch(el: HTMLElement) {
	const form = el.closest("form");
	const q = form?.querySelector<HTMLInputElement>("input[name=q]")?.value ?? "";
	location.href = `${form?.dataset.action ?? `${base}/items`}?q=${encodeURIComponent(q)}`;
}

function toggle(el: HTMLElement) {
	const target = document.getElementById(el.dataset.target ?? "");
	if (target) target.style.display = target.style.display === "none" ? (target.dataset.display ?? "") : "none";
}

const handlers: Record<string, (el: HTMLElement) => void> = {
	go: (el) => {
		location.href = el.dataset.href ?? base;
	},
	login: (el) => el.closest("form")?.submit(),
	search: () => results($<HTMLInputElement>("#q")?.value ?? "", 1),
	page: (el) => results(query, Number(el.dataset.page ?? 1)),
	save: (el) => save(el.dataset.id ?? ""),
	act: perform,
	submit: () => submit(),
	apply: () => apply(),
	toggle,
	submitform: headerSearch,
	consent: () => dismiss("cookie", "/api/consent"),
	dismiss: () => dismiss("popup", "/api/popup"),
};

document.addEventListener("click", (e) => {
	const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
	const act = el?.dataset.act;
	if (!el || !act) return;
	if (el.tagName === "A") e.preventDefault();
	handlers[act]?.(el);
});

document.addEventListener("submit", (e) => {
	const target = e.target as HTMLFormElement;
	if (target.matches("[data-search]")) {
		e.preventDefault();
		const input = target.querySelector<HTMLInputElement>("input[name=q]");
		if (input) headerSearch(input);
	} else if (target === form) {
		e.preventDefault();
		submit();
	}
});

document.addEventListener("keydown", (e) => {
	const input = e.target as HTMLElement;
	if (e.key !== "Enter" || !(input instanceof HTMLInputElement)) return;
	if (input.id === "q") return handlers.search?.(input);
	const owner = input.form;
	if (!owner) return;
	e.preventDefault();
	if (owner.matches("[data-search]")) headerSearch(input);
	else if (owner === form) submit();
	else if (owner.method === "post") owner.submit();
});

form?.addEventListener("input", syncGate);
form?.addEventListener("change", syncGate);
syncGate();
const q = $<HTMLInputElement>("#q");
if (q) results(q.value, 1);
