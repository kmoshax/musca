import { button, esc, page, wrap } from "./render";
import { type Rng, type Site, shuffle } from "./site";

export type Session = {
  authed: boolean;
  requests: number;
  saved: number[];
  created: Record<string, string>[];
  lastQuery: string | null;
  toggles: Record<string, boolean>;
  path: string;
};

const base = (s: Site) => `/s/${s.seed}`;

export function home(site: Site, r: Rng, sess: Session) {
  const featured = shuffle(r, site.items).slice(0, 3);
  const cards = featured
    .map((it) => wrap(site, r, `<a href="${base(site)}/items/${it.id}">${esc(it.name)}</a> <span>$${it.price}</span>`))
    .join("");
  return page(site, r, site.nav.home, `<h1>${esc(site.name)}</h1>${cards}`, sess.authed);
}

export function login(site: Site, r: Rng, next: string) {
  const fields = shuffle(r, [
    `<input name="user" placeholder="${esc(site.placeholders.user)}" aria-label="${esc(site.placeholders.user)}">`,
    `<input name="pass" type="password" placeholder="${esc(site.placeholders.pass)}" aria-label="${esc(site.placeholders.pass)}">`,
  ]).map((f) => wrap(site, r, f));
  const body = `<form method="post" action="${base(site)}/login?next=${encodeURIComponent(next)}">${fields.join("")}${button(
    site,
    r,
    site.actions.login,
    `onclick="this.closest('form').submit()"`,
  )}</form>`;
  return page(site, r, site.actions.login, body, false);
}

export function items(site: Site, r: Rng, sess: Session, q: string) {
  const search = wrap(
    site,
    r,
    `<input id="q" value="${esc(q)}" placeholder="${esc(site.placeholders.search)}" aria-label="${esc(site.placeholders.search)}">`,
  );
  const go = button(site, r, site.actions.search, `onclick="run(document.getElementById('q').value)"`);
  const script = `<script>
async function run(q){
  const res = await fetch('${base(site)}/api/items?q='+encodeURIComponent(q));
  if(!res.ok){ location.href='${base(site)}/login?next='+encodeURIComponent(location.pathname); return; }
  const list = await res.json();
  document.getElementById('results').innerHTML = list.map(it =>
    '<div><a href="${base(site)}/items/'+it.id+'">'+it.name+'</a> <span>$'+it.price+'</span></div>').join('') || '<p>0 results</p>';
}
run(${JSON.stringify(q)});
</script>`;
  return page(site, r, site.nav.items, `${search}${go}<div id="results"></div>${script}`, sess.authed);
}

export function item(site: Site, r: Rng, sess: Session, id: number) {
  const it = site.items.find((x) => x.id === id);
  if (!it) return null;
  const saved = sess.saved.includes(id);
  const save = button(
    site,
    r,
    saved ? `✓ ${site.actions.save}` : site.actions.save,
    `onclick="fetch('${base(site)}/api/items/${id}/save',{method:'POST'}).then(r=>r.ok?location.reload():location.href='${base(site)}/login?next='+encodeURIComponent(location.pathname))"`,
  );
  return page(site, r, it.name, `<h1>${esc(it.name)}</h1><p>$${it.price}</p>${save}`, sess.authed);
}

export function create(site: Site, r: Rng, sess: Session) {
  const inputs = site.fields.map((f) => {
    const req = f.required ? " required" : "";
    const label = `<label for="f_${f.key}">${esc(f.label)}${f.required ? " *" : ""}</label>`;
    const control =
      f.kind === "select"
        ? `<select id="f_${f.key}" name="${f.key}"${req}><option value="">—</option>${(f.options ?? [])
            .map((o) => `<option>${esc(o)}</option>`)
            .join("")}</select>`
        : f.kind === "textarea"
          ? `<textarea id="f_${f.key}" name="${f.key}"${req}></textarea>`
          : `<input id="f_${f.key}" name="${f.key}" type="${f.kind === "number" ? "number" : "text"}"${req}>`;
    return wrap(site, r, `${label}${control}`);
  });
  const submit = button(site, r, site.actions.submit, `id="submit" onclick="send()"`);
  const script = `<script>
const gate = ${JSON.stringify(site.gate)};
const form = document.getElementById('form');
const submit = document.getElementById('submit');
function complete(){ return [...form.querySelectorAll('[required]')].every(e => e.value.trim() !== ''); }
function sync(){
  if(gate==='hidden') document.getElementById('submitbox').style.display = complete() ? '' : 'none';
  if(gate==='disabled'){ submit.setAttribute('aria-disabled', String(!complete())); if(submit.tagName==='BUTTON') submit.disabled = !complete(); }
}
form.addEventListener('input', sync); form.addEventListener('change', sync); sync();
async function send(){
  if(!complete()){
    if(gate==='error') document.getElementById('err').textContent = 'Please fill in all required fields';
    return;
  }
  const body = Object.fromEntries(new FormData(form));
  const res = await fetch('${base(site)}/api/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(!res.ok){ location.href='${base(site)}/login?next='+encodeURIComponent(location.pathname); return; }
  document.getElementById('err').textContent = '';
  form.outerHTML = '<p role="status">Your listing is live</p>';
}
</script>`;
  const body = `<form id="form" onsubmit="return false">${inputs.join("")}<p id="err" role="alert"></p><span id="submitbox">${submit}</span></form>${script}`;
  return page(site, r, site.nav.create, body, sess.authed);
}

export function settings(site: Site, r: Rng, sess: Session) {
  const toggles = site.toggles.map((t, i) =>
    wrap(
      site,
      r,
      `<label><input type="checkbox" role="switch" data-k="t${i}"${sess.toggles[`t${i}`] ? " checked" : ""}> ${esc(t)}</label>`,
    ),
  );
  const apply = button(
    site,
    r,
    site.actions.apply,
    `onclick="fetch('${base(site)}/api/settings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries([...document.querySelectorAll('[data-k]')].map(e=>[e.dataset.k,e.checked])))}).then(r=>r.ok?location.reload():location.href='${base(site)}/login?next='+encodeURIComponent(location.pathname))"`,
  );
  return page(site, r, site.nav.settings, `${toggles.join("")}${apply}`, sess.authed);
}
