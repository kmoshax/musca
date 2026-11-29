import { type ClickStyle, pick, type Rng, type Site, shuffle } from "./site";

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const cls = (site: Site, r: Rng) => `c${site.layout.salt}${Math.floor(r() * 1e6).toString(36)}`;

export function wrap(site: Site, r: Rng, html: string): string {
  let out = html;
  const depth = Math.floor(r() * (site.layout.depth + 1));
  for (let i = 0; i < depth; i++) out = `<div class="${cls(site, r)}">${out}</div>`;
  return out;
}

function style(site: Site, r: Rng): ClickStyle {
  return r() < 0.8 ? site.layout.clickStyle : pick(r, ["native", "role", "bare"] as const);
}

export function link(site: Site, r: Rng, label: string, href: string): string {
  const s = style(site, r);
  const go = `location.href='${href}'`;
  if (s === "native") return wrap(site, r, `<a class="${cls(site, r)}" href="${href}">${esc(label)}</a>`);
  if (s === "role")
    return wrap(site, r, `<span role="link" tabindex="0" class="${cls(site, r)}" onclick="${go}">${esc(label)}</span>`);
  return wrap(site, r, `<div class="${cls(site, r)}" style="cursor:pointer" onclick="${go}">${esc(label)}</div>`);
}

export function button(site: Site, r: Rng, label: string, attrs: string): string {
  const s = style(site, r);
  if (s === "native") return wrap(site, r, `<button class="${cls(site, r)}" ${attrs}>${esc(label)}</button>`);
  if (s === "role")
    return wrap(site, r, `<div role="button" tabindex="0" class="${cls(site, r)}" ${attrs}>${esc(label)}</div>`);
  return wrap(site, r, `<div class="${cls(site, r)}" style="cursor:pointer" ${attrs}>${esc(label)}</div>`);
}

export function page(site: Site, r: Rng, title: string, body: string, authed: boolean): string {
  const base = `/s/${site.seed}`;
  const links = shuffle(r, [
    link(site, r, site.nav.home, `${base}/`),
    link(site, r, site.nav.items, `${base}/items`),
    link(site, r, site.nav.create, `${base}/new`),
    link(site, r, site.nav.settings, `${base}/settings`),
    authed ? link(site, r, site.nav.logout, `${base}/logout`) : "",
  ]).join("");
  const nav = `<nav class="${cls(site, r)}" style="display:flex;gap:12px;padding:8px;${
    site.layout.nav === "side" ? "flex-direction:column;float:left;width:160px" : ""
  }">${link(site, r, site.name, `${base}/`)}${links}</nav>`;
  const main = `<main class="${cls(site, r)}" style="padding:12px">${wrap(site, r, body)}</main>`;
  const parts = site.layout.nav === "bottom" ? main + nav : nav + main;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} · ${esc(site.name)}</title></head><body>${parts}</body></html>`;
}
