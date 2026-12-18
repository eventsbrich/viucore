// ViuCore-Version: im veröffentlichten Image aus VIUCORE_VERSION (Release-Tag), sonst aus package.json
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let version = '';
export function viucoreVersion(): string {
	if (!version && process.env.VIUCORE_VERSION) version = process.env.VIUCORE_VERSION;
	if (!version) {
		try {
			version = (JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string }).version;
		} catch {
			version = '?';
		}
	}
	return version;
}

export function uptimeText(): string {
	const s = Math.floor(process.uptime());
	const d = Math.floor(s / 86400);
	const h = Math.floor((s % 86400) / 3600);
	const m = Math.floor((s % 3600) / 60);
	return d ? `${d} T ${h} Std` : h ? `${h} Std ${m} Min` : `${m} Min`;
}
