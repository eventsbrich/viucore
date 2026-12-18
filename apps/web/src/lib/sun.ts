// Sonnenaufgang und -untergang für einen Tag und Ort (NOAA-Näherung, genau auf ~1 Minute) – ohne Internet.

const rad = Math.PI / 180;

/** Minuten nach Mitternacht (Ortszeit des Rechners) oder null bei Polartag/-nacht */
export function sunTimes(day: Date, lat: number, lon: number): { rise: number | null; set: number | null } {
	// Mittag des Tages als Bezug
	const noon = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12);
	const jd = noon.getTime() / 86_400_000 + 2440587.5;
	const n = Math.round(jd - 2451545.0 + 0.0008);
	const jStar = n - lon / 360;
	const M = (357.5291 + 0.98560028 * jStar) % 360;
	const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
	const L = (M + C + 180 + 102.9372) % 360;
	const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
	const decl = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
	const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
	if (cosH > 1 || cosH < -1) return { rise: null, set: null };
	const H = Math.acos(cosH) / rad;
	const toLocal = (j: number) => {
		const d = new Date((j - 2440587.5) * 86_400_000);
		return d.getHours() * 60 + d.getMinutes() + Math.round(d.getSeconds() / 60);
	};
	return { rise: toLocal(jTransit - H / 360), set: toLocal(jTransit + H / 360) };
}
