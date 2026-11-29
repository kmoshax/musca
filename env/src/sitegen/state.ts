export type Session = {
	authed: boolean;
	expired: boolean;
	requests: number;
	saved: number[];
	created: Record<string, string>[];
	lastQuery: string | null;
	toggles: Record<string, boolean>;
	path: string;
};

export const newSession = (): Session => ({
	authed: false,
	expired: false,
	requests: 0,
	saved: [],
	created: [],
	lastQuery: null,
	toggles: {},
	path: "/",
});
