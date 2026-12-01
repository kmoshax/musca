import type { Action } from "../browser/act";
import type { Observation } from "../browser/observe";
import { contentAchieved, makeContentGoal } from "../sitegen/content/tasks";
import { anySite } from "../sitegen/server";
import type { Rng } from "../sitegen/site";
import type { Session } from "../sitegen/state";
import { contentExpert } from "./content-expert";
import { expert } from "./expert";
import { achieved, makeGoal } from "./tasks";

export type Scenario = {
	seed: number;
	kind: string;
	task: string;
	goal: string;
	start: string;
	expert: (obs: Observation, state: Session) => Action[] | null;
	achieved: (state: Session) => boolean;
};

export function scenario(seed: number, r: Rng): Scenario {
	const any = anySite(seed);
	if (any.kind === "shop") {
		const g = makeGoal(r, any.site);
		return {
			seed,
			kind: "shop",
			task: g.task.kind,
			goal: g.text,
			start: g.start,
			expert: (obs, state) => expert(obs, any.site, g.task, state),
			achieved: (state) => achieved(g.task, state),
		};
	}
	const site = any.site;
	const g = makeContentGoal(r, site);
	return {
		seed,
		kind: any.kind,
		task: g.task.kind,
		goal: g.text,
		start: g.start,
		expert: (obs, state) => contentExpert(obs, site, g.task, state),
		achieved: (state) => contentAchieved(g.task, state),
	};
}
