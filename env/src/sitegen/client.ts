const { base, gate } = document.body.dataset as { base: string; gate: string };

const toLogin = () => {
	location.href = `${base}/login?next=${encodeURIComponent(location.pathname)}`;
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

async function search(q: string) {
	const results = $("#results");
	if (!results) return;
	const res = await call(`/api/items?q=${encodeURIComponent(q)}`);
	if (!res.ok) return;
	const list = (await res.json()) as { id: number; name: string; price: number }[];
	results.innerHTML = list.length
		? list.map((it) => `<div><a href="${base}/items/${it.id}">${it.name}</a> <span>$${it.price}</span></div>`).join("")
		: "<p>0 results</p>";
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

const handlers: Record<string, (el: HTMLElement) => void> = {
	go: (el) => {
		location.href = el.dataset.href ?? base;
	},
	login: (el) => el.closest("form")?.submit(),
	search: () => search($<HTMLInputElement>("#q")?.value ?? ""),
	save: (el) => save(el.dataset.id ?? ""),
	submit: () => submit(),
	apply: () => apply(),
};

document.addEventListener("click", (e) => {
	const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
	const act = el?.dataset.act;
	if (el && act) handlers[act]?.(el);
});

form?.addEventListener("submit", (e) => {
	e.preventDefault();
	submit();
});
form?.addEventListener("input", syncGate);
form?.addEventListener("change", syncGate);
syncGate();
const q = $<HTMLInputElement>("#q");
if (q) search(q.value);
