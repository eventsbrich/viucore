// Wetter-Hilfen: deutsche Texte, Symbole, Farben, Himmel-Parameter
export const WX_TEXT: Record<string, string> = {
	sunny: 'Sonnig',
	'clear-night': 'Klar',
	partlycloudy: 'Teils bewölkt',
	cloudy: 'Bewölkt',
	rainy: 'Regen',
	pouring: 'Starkregen',
	snowy: 'Schnee',
	'snowy-rainy': 'Schneeregen',
	fog: 'Nebel',
	windy: 'Windig',
	'windy-variant': 'Windig',
	lightning: 'Gewitter',
	'lightning-rainy': 'Gewitter',
	hail: 'Hagel',
	exceptional: 'Unwetter'
};

const SUN = 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41';
const MOON = 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z';
const CLOUD = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z';
const RAIN = 'M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24M16 14v6M8 14v6M12 16v6';
const SNOW = 'M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01';
const BOLT = 'M6 16.33A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.97M13 11l-4 6h6l-4 6';

export function wxIcon(c: string): { d: string; color: string } {
	switch (c) {
		case 'sunny':
			return { d: SUN, color: 'var(--wx-sun)' };
		case 'clear-night':
			return { d: MOON, color: 'var(--wx-moon)' };
		case 'rainy':
		case 'pouring':
			return { d: RAIN, color: 'var(--wx-rain)' };
		case 'snowy':
		case 'snowy-rainy':
		case 'hail':
			return { d: SNOW, color: 'var(--wx-snow)' };
		case 'lightning':
		case 'lightning-rainy':
			return { d: BOLT, color: 'var(--wx-bolt)' };
		default:
			return { d: CLOUD, color: 'var(--wx-cloud)' };
	}
}

/** Bewölkung/Regen für den Himmel */
export function skyWeather(c: string | undefined): { cloud: number; rain: number } {
	switch (c) {
		case 'sunny':
		case 'clear-night':
			return { cloud: 0.12, rain: 0 };
		case 'partlycloudy':
		case 'windy':
		case 'windy-variant':
			return { cloud: 0.55, rain: 0 };
		case 'rainy':
		case 'pouring':
		case 'lightning-rainy':
			return { cloud: 0.95, rain: 1 };
		case 'snowy':
		case 'snowy-rainy':
		case 'hail':
			return { cloud: 0.9, rain: 0 };
		case 'cloudy':
		case 'fog':
		case 'lightning':
			return { cloud: 0.85, rain: 0 };
		default:
			return { cloud: 0.5, rain: 0 };
	}
}
