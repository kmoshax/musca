import type { Chrome } from "./chrome";
import { esc, type Ui } from "./render";
import { type Field, type Item, pick, type Rng, rng, type Site, shuffle } from "./site";
import type { Session } from "./state";
import { DECOYS } from "./vocab";

export type Pages = ReturnType<typeof pages>;

const IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='60'/%3E";

export function pages(site: Site, r: Rng, u: Ui, c: Chrome) {
	const b = u.base;
	const input = (a: Record<string, string | boolean>) => u.wrap(`<input${u.attrs(a)}>`);

	const card = (it: Item) =>
		u.block(
			pick(r, ["article", "div", "li"]),
			[
				`<img src="${IMG}" alt="${esc(it.name)}" width="80" height="60">`,
				u.link(it.name, `${b}/items/${it.id}`, { "data-oracle": `item-${it.id}` }),
				`<span>$${it.price}</span>`,
				`<span>★ ${it.rating} (${it.reviews} reviews)</span>`,
				u.button(site.actions.save, { "data-act": "save", "data-id": String(it.id), "data-oracle": `save-${it.id}` }),
				r() < 0.6 ? u.icon("Quick view", { href: `${b}/items/${it.id}` }) : "",
				r() < 0.3 ? `<label><input type="checkbox"> Compare</label>` : "",
			].join(""),
			{ style: "display:inline-block;width:160px;margin:6px;vertical-align:top" },
		);

	const sponsored = () =>
		u.block(
			"div",
			`<span>${esc(pick(r, DECOYS.sponsored))}</span>${u.link(`${pick(r, ["Premium", "Pro", "Ultra"])} ${pick(r, ["blender", "sofa", "phone", "bike"])}`, `${b}/`)}${u.button(pick(r, DECOYS.cta), {})}`,
			{ style: "display:inline-block;width:160px;margin:6px;background:#fffbe6" },
		);

	const cards = (list: Item[]) => {
		const out: string[] = [];
		list.forEach((it, i) => {
			out.push(card(it));
			if (i % 4 === 3 && r() < 0.6) out.push(sponsored());
		});
		return out.join("");
	};

	const section = (title: string, list: Item[]) => `${u.block("h2", esc(title))}${u.block("div", cards(list))}`;

	const field = (f: Field) => {
		const id = `f_${f.key}`;
		const common = { id, name: f.key, required: f.required, "data-oracle": `field-${f.key}` };
		const control =
			f.kind === "select"
				? `<select${u.attrs(common)}><option value="">—</option>${(f.options ?? []).map((o) => `<option>${esc(o)}</option>`).join("")}</select>`
				: f.kind === "textarea"
					? `<textarea${u.attrs(common)}></textarea>`
					: `<input${u.attrs({ ...common, type: f.kind === "number" ? "number" : "text" })}>`;
		return u.wrap(`<label for="${id}">${esc(f.label)}${f.required ? " *" : ""}</label>${control}`);
	};

	const checkbox = (label: string, a: Record<string, string | boolean> = {}) =>
		u.wrap(`<label><input${u.attrs({ type: "checkbox", ...a })}> ${esc(label)}</label>`);

	const filters = () =>
		u.block(
			"aside",
			[
				u.block("h3", "Filters"),
				...["Under $50", "$50 – $200", "Over $200"].map((p) => checkbox(p)),
				...shuffle(r, ["Acme", "Nordic", "Zenith", "Orbit"])
					.slice(0, 3)
					.map((p) => checkbox(p)),
				u.button(pick(r, ["Apply filters", "Filter", "Show results"]), {}),
			].join(""),
			{ style: "width:170px", "aria-label": "Filters" },
		);

	return {
		home: (sess: Session) => {
			const hero = u.block(
				"div",
				`${u.block("h1", esc(pick(r, DECOYS.hero)))}${u.button(pick(r, DECOYS.cta), { "data-act": "go", "data-href": `${b}/items` })}`,
			);
			const pool = shuffle(rng(site.seed + sess.views), site.items);
			return c.page(
				site.nav.home,
				`${hero}${section(pick(r, DECOYS.sections), pool.slice(0, 6))}${section(pick(r, DECOYS.sections), pool.slice(6, 12))}${section(pick(r, DECOYS.sections), pool.slice(12, 18))}`,
				sess,
			);
		},

		login: (sess: Session, next: string, error: string | null) => {
			const fields = shuffle(r, [
				input({
					name: "user",
					placeholder: site.placeholders.user,
					"aria-label": site.placeholders.user,
					"data-oracle": "login-user",
				}),
				input({
					name: "pass",
					type: "password",
					placeholder: site.placeholders.pass,
					"aria-label": site.placeholders.pass,
					"data-oracle": "login-pass",
				}),
			]).join("");
			const alert = error ? `<p role="alert">${esc(error)}</p>` : "";
			const action = `${b}/login?next=${encodeURIComponent(next)}`;
			const extras = [
				checkbox("Remember me"),
				u.link("Forgot password?", `${b}/login`),
				u.link("Create account", `${b}/login`),
			];
			const body = `${u.block("h1", esc(site.nav.signin))}${alert}<form method="post" action="${esc(action)}">${fields}${extras[0]}${u.button(site.actions.login, { "data-act": "login", "data-oracle": "login-go" })}</form>${extras[1]}${extras[2]}${u.button("Continue with Google", {})}`;
			return c.page(site.nav.signin, body, sess, [site.nav.signin]);
		},

		items: (sess: Session, q: string) => {
			const box = input({
				id: "q",
				value: q,
				placeholder: site.placeholders.search,
				"aria-label": site.placeholders.search,
				"data-oracle": "search",
			});
			const body = `${u.block("h1", esc(site.nav.items))}${box}${u.button(site.actions.search, { "data-act": "search", "data-oracle": "search-go" })}<div id="results" aria-live="polite"></div>`;
			return c.page(site.nav.items, body, sess, [site.nav.items], filters());
		},

		results: (list: Item[], page: number, pageSize: number) => {
			const pages = Math.max(1, Math.ceil(list.length / pageSize));
			const shown = list.slice((page - 1) * pageSize, page * pageSize);
			const pager = [
				page > 1
					? u.link("‹ Prev", "#", {
							"data-act": "page",
							"data-page": String(page - 1),
							"data-oracle": `page-${page - 1}`,
						})
					: "",
				...Array.from({ length: pages }, (_, i) =>
					i + 1 === page
						? `<span>${i + 1}</span>`
						: u.link(String(i + 1), "#", {
								"data-act": "page",
								"data-page": String(i + 1),
								"data-oracle": `page-${i + 1}`,
							}),
				),
				page < pages
					? u.link("Next ›", "#", {
							"data-act": "page",
							"data-page": String(page + 1),
							"data-oracle": `page-${page + 1}`,
						})
					: "",
			].join(" ");
			const count = `<p>${list.length} results</p>`;
			return shown.length
				? `${count}${u.block("div", cards(shown))}${u.block("nav", pager, { "aria-label": "Pagination" })}`
				: "<p>0 results</p>";
		},

		item: (sess: Session, id: number) => {
			const it = site.items.find((x) => x.id === id);
			if (!it) return null;
			const label = sess.saved.includes(id) ? `✓ ${site.actions.save}` : site.actions.save;
			const qty = `<label>Quantity <select>${[1, 2, 3, 4].map((n) => `<option>${n}</option>`).join("")}</select></label>`;
			const decoys = shuffle(r, DECOYS.item)
				.slice(0, 3)
				.map((d) => u.button(d, {}))
				.join("");
			const reviews = Array.from(
				{ length: 2 + Math.floor(r() * 2) },
				() =>
					`<p>${pick(r, ["Great value.", "Works as described.", "Arrived late but fine.", "Would buy again."])}</p>`,
			).join("");
			const similar = shuffle(
				r,
				site.items.filter((x) => x.id !== id),
			).slice(0, 4);
			const main = `${u.block("h1", esc(it.name))}<p>$${it.price}</p><p>★ ${it.rating} · ${it.reviews} reviews</p><p>${esc(pick(r, ["Lightly used, from a smoke-free home.", "Brand new in box.", "Comes with the original charger."]))}</p>${qty}${u.button(label, { "data-act": "save", "data-id": String(id), "data-oracle": `save-${id}` })}${decoys}`;
			return c.page(
				it.name,
				`${main}${u.block("h2", "Reviews")}${reviews}${section(pick(r, DECOYS.sections), similar)}`,
				sess,
				[site.nav.items, it.name],
			);
		},

		create: (sess: Session) => {
			const submit = `<span id="submitbox">${u.button(site.actions.submit, { "data-act": "submit", "data-oracle": "submit" })}</span>`;
			const extras = `${input({ name: "tags", placeholder: "Tags (optional)", "aria-label": "Tags" })}${u.button("Save draft", {})}${u.link("Cancel", `${b}/`)}`;
			const body = `${u.block("h1", esc(site.nav.create))}<form id="form">${site.fields.map(field).join("")}${extras}<p id="err" role="alert"></p>${submit}</form>`;
			return c.page(site.nav.create, body, sess, [site.nav.create]);
		},

		settings: (sess: Session) => {
			const profile = `${u.block("h2", "Profile")}${input({ placeholder: "Display name", "aria-label": "Display name" })}${input({ placeholder: "Email", "aria-label": "Email", type: "email" })}`;
			const toggles = site.toggles
				.map((t, i) =>
					checkbox(t, {
						role: "switch",
						"data-k": `t${i}`,
						checked: !!sess.toggles[`t${i}`],
						"data-oracle": `toggle-${i}`,
					}),
				)
				.join("");
			const actions = `${u.button(site.actions.apply, { "data-act": "apply", "data-oracle": "apply" })}${u.link("Cancel", `${b}/`)}${u.button("Delete account", {})}`;
			return c.page(
				site.nav.settings,
				`${u.block("h1", esc(site.nav.settings))}${profile}${u.block("h2", "Notifications")}${toggles}${actions}`,
				sess,
				[site.nav.settings],
			);
		},
	};
}
