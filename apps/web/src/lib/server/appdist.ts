// Tablet-App (APK): liegt im Image unter app-dist/ oder – neuer – im Datenordner unter app/
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { VIUCORE_DATA } from '$app/env/private';

export const APK_NAME = 'viucore-display.apk';

export interface AppDist {
	path: string;
	size: number;
	versionCode: number;
	versionName: string;
	built: string;
}

/** Neueste verfügbare App-Version (oder null, wenn noch keine gebaut wurde) */
export function appDist(): AppDist | null {
	let best: AppDist | null = null;
	for (const dir of [join(VIUCORE_DATA, 'app'), join(process.cwd(), 'app-dist')]) {
		const path = join(dir, APK_NAME);
		if (!existsSync(path)) continue;
		let v = { versionCode: 0, versionName: '', built: '' };
		try {
			v = { ...v, ...(JSON.parse(readFileSync(join(dir, 'version.json'), 'utf8')) as Partial<typeof v>) };
		} catch {}
		const d = { path, size: statSync(path).size, ...v };
		if (!best || d.versionCode > best.versionCode) best = d;
	}
	return best;
}

/** Für Browser/Seiten: ohne Dateipfad */
export function appInfo() {
	const d = appDist();
	return d ? { versionCode: d.versionCode, versionName: d.versionName, size: d.size, built: d.built } : null;
}
