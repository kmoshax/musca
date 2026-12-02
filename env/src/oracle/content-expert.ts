import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import type { ContentSite, Entry } from "../sitegen/content/site";
import { type ContentTask, contentAchieved } from "../sitegen/content/tasks";
import type { Session } from "../sitegen/state";
import { blockers, by, clicks, navigate, search, signIn, sitePath } from "./common";

function openEntry(obs: Observation, site: ContentSite, e: Entry, path: string): Action[] {
	const direct = clicks(by(obs, `entry-${e.id}`));
	if (direct.length) return direct;
	const section = e.section && path !== `/section/${e.section}` ? clicks(by(obs, `nav-section-${e.section}`)) : [];
	return [...section, ...search(obs, e.title)];
}

export function contentExpert(obs: Observation, site: ContentSite, task: ContentTask, state: Session): Action[] | null {
	if (contentAchieved(task, state)) return null;
	const path = sitePath(obs, site.seed);
	if (path === null) return [{ kind: "back" }];
	const blocked = blockers(obs);
	if (blocked.length) return blocked;
	if (path === "/login") return signIn(obs, site.creds);

	const entry = "id" in task ? site.entries.find((e) => e.id === task.id) : undefined;
	const options = ((): Action[] => {
		switch (task.kind) {
			case "home":
				return navigate(obs, "nav-home", "nav-logo");
			case "section":
				return navigate(obs, `nav-section-${task.slug}`);
			case "list":
				return navigate(obs, `nav-list-${task.slug}`);
			case "random":
				return navigate(obs, "nav-list-random");
			case "search":
				return search(obs, task.query);
			case "entry":
				return entry ? openEntry(obs, site, entry, path) : [];
			case "first":
				return path === "/" ? clicks(by(obs, `entry-${task.id}`)) : navigate(obs, "nav-home", "nav-logo");
			case "find": {
				const direct = clicks(by(obs, `entry-${task.id}`));
				return direct.length ? direct : search(obs, task.query);
			}
			case "comments": {
				const direct = clicks(by(obs, `comments-${task.id}`));
				if (direct.length) return direct;
				if (task.top && path !== "/") return navigate(obs, "nav-home", "nav-logo");
				return entry ? openEntry(obs, site, entry, path) : [];
			}
			case "tab": {
				if (path === `/e/${task.id}`) return clicks(by(obs, `tab-${task.slug}`));
				return entry ? openEntry(obs, site, entry, path) : [];
			}
			case "act": {
				const button = clicks(by(obs, `act-${task.action}-${task.id}`));
				if (task.login && !state.authed)
					return [...clicks(by(obs, "nav-signin")), ...button, ...(button.length ? [] : navigate(obs, "nav-signin"))];
				if (button.length) return button;
				return entry ? openEntry(obs, site, entry, path) : [];
			}
		}
	})();
	if (!options.length) throw new Error(`no way forward for ${task.kind} on ${path}`);
	return options;
}
