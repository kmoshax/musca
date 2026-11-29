import { esc, type Ui } from "./render";
import { type Field, type Rng, type Site, shuffle } from "./site";
import type { Session } from "./state";

export type Pages = ReturnType<typeof pages>;

export function pages(site: Site, r: Rng, u: Ui) {
	const itemLink = (it: { id: number; name: string; price: number }) =>
		u.wrap(`<a href="${u.base}/items/${it.id}">${esc(it.name)}</a> <span>$${it.price}</span>`);

	const input = (a: Record<string, string | boolean>) => u.wrap(`<input${u.attrs(a)}>`);

	const field = (f: Field) => {
		const id = `f_${f.key}`;
		const common = { id, name: f.key, required: f.required };
		const control =
			f.kind === "select"
				? `<select${u.attrs(common)}><option value="">—</option>${(f.options ?? [])
						.map((o) => `<option>${esc(o)}</option>`)
						.join("")}</select>`
				: f.kind === "textarea"
					? `<textarea${u.attrs(common)}></textarea>`
					: `<input${u.attrs({ ...common, type: f.kind === "number" ? "number" : "text" })}>`;
		return u.wrap(`<label for="${id}">${esc(f.label)}${f.required ? " *" : ""}</label>${control}`);
	};

	return {
		home: (sess: Session) =>
			u.page(
				site.nav.home,
				`<h1>${esc(site.name)}</h1>${shuffle(r, site.items).slice(0, 3).map(itemLink).join("")}`,
				sess.authed,
			),

		login: (next: string, error: string | null) => {
			const fields = shuffle(r, [
				input({ name: "user", placeholder: site.placeholders.user, "aria-label": site.placeholders.user }),
				input({
					name: "pass",
					type: "password",
					placeholder: site.placeholders.pass,
					"aria-label": site.placeholders.pass,
				}),
			]).join("");
			const alert = error ? `<p role="alert">${esc(error)}</p>` : "";
			const action = `${u.base}/login?next=${encodeURIComponent(next)}`;
			const body = `${alert}<form method="post" action="${esc(action)}">${fields}${u.button(site.actions.login, { "data-act": "login" })}</form>`;
			return u.page(site.actions.login, body, false);
		},

		items: (sess: Session, q: string) => {
			const box = input({
				id: "q",
				value: q,
				placeholder: site.placeholders.search,
				"aria-label": site.placeholders.search,
			});
			const body = `${box}${u.button(site.actions.search, { "data-act": "search" })}<div id="results"></div>`;
			return u.page(site.nav.items, body, sess.authed);
		},

		item: (sess: Session, id: number) => {
			const it = site.items.find((x) => x.id === id);
			if (!it) return null;
			const label = sess.saved.includes(id) ? `✓ ${site.actions.save}` : site.actions.save;
			const body = `<h1>${esc(it.name)}</h1><p>$${it.price}</p>${u.button(label, { "data-act": "save", "data-id": String(id) })}`;
			return u.page(it.name, body, sess.authed);
		},

		create: (sess: Session) => {
			const submit = `<span id="submitbox">${u.button(site.actions.submit, { "data-act": "submit" })}</span>`;
			const body = `<form id="form">${site.fields.map(field).join("")}<p id="err" role="alert"></p>${submit}</form>`;
			return u.page(site.nav.create, body, sess.authed);
		},

		settings: (sess: Session) => {
			const toggles = site.toggles.map((t, i) =>
				u.wrap(
					`<label><input${u.attrs({ type: "checkbox", role: "switch", "data-k": `t${i}`, checked: !!sess.toggles[`t${i}`] })}> ${esc(t)}</label>`,
				),
			);
			return u.page(
				site.nav.settings,
				`${toggles.join("")}${u.button(site.actions.apply, { "data-act": "apply" })}`,
				sess.authed,
			);
		},
	};
}
