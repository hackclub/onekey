export const CASE_COLORS = ['black', 'white', 'red'] as const;
export const KEYCAP_COLORS = [
	'black',
	'white',
	'red',
	'blue',
	'pink',
	'orange',
	'purple',
	'green'
] as const;

export type OnekeyBuild = {
	bottomCase: string;
	topCase: string;
	keycap: string;
	keySwitch: string | null;
};


export const DEFAULT_BUILD: OnekeyBuild = {
	bottomCase: 'red',
	topCase: 'white',
	keycap: 'red',
	keySwitch: null
};

const pick = (value: unknown, allowed: readonly string[], fallback: string) =>
	typeof value === 'string' && allowed.includes(value) ? value : fallback;


export function parseBuild(selectedOptions: string): OnekeyBuild {
	let opts: Record<string, unknown> = {};
	try {
		const parsed = JSON.parse(selectedOptions);
		if (parsed && typeof parsed === 'object') opts = parsed;
	} catch {
		
	}
	return {
		bottomCase: pick(opts['bottom case color'], CASE_COLORS, DEFAULT_BUILD.bottomCase),
		topCase: pick(opts['top case color'], CASE_COLORS, DEFAULT_BUILD.topCase),
		keycap: pick(opts['keycap'], KEYCAP_COLORS, DEFAULT_BUILD.keycap),
		keySwitch: typeof opts['key switch'] === 'string' ? opts['key switch'] : null
	};
}
