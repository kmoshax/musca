export type Session = {
	authed: boolean;
	expired: boolean;
	requests: number;
	views: number;
	consent: boolean;
	popupDismissed: boolean;
	saved: number[];
	created: Record<string, string>[];
	lastQuery: string | null;
	toggles: Record<string, boolean>;
	path: string;
	url: string;
	acts: string[];
	viaRandom: boolean;
};

export const newSession = (): Session => ({
	authed: false,
	expired: false,
	requests: 0,
	views: 0,
	consent: false,
	popupDismissed: false,
	saved: [],
	created: [],
	lastQuery: null,
	toggles: {},
	path: "/",
	url: "/",
	acts: [],
	viaRandom: false,
});
