import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	checkBackup,
	createBackup,
	deleteBackupFile,
	listBackupFiles,
	readBackupFile,
	restoreBackup,
	summary,
	writeBackupFile
} from '#lib/server/backup.ts';
import { listDevices, sendToDevice } from '#lib/server/devices.ts';
import { ago } from '#lib/server/status.ts';
import { clearBackupPassword, cloudStatus, connected, decrypt, disconnect, getCloud, isEncrypted, pollDeviceLogin, saveCloud, startDeviceLogin, uploadCloud } from '#lib/server/cloudbackup.ts';

export const load: PageServerLoad = async ({ url }) => {
	const check = url.searchParams.get('pruefen') ?? '';
	const pending = check ? readBackupFile(check) : null;
	return {
		files: listBackupFiles().map((f) => ({ ...f, when: ago(f.at) })),
		check: pending ? { name: check, ...summary(pending) } : null,
		cloud: getCloud(),
		cloudConnected: connected(),
		cloudStatus: cloudStatus()
	};
};

const jsonOf = async (request: Request) => JSON.parse(String((await request.formData()).get('json')));

export const actions: Actions = {
	cloud: async ({ request }) => {
		const { cfg, synologyPass, googleSecret, backupPass } = await jsonOf(request);
		try {
			saveCloud(cfg, { synologyPass, googleSecret, backupPass });
			return { ok: 'Cloud-Sicherung gespeichert.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	cloudLogin: async ({ request }) => {
		const z = String(await jsonOf(request)) === 'google' ? 'google' : 'onedrive';
		try {
			return await startDeviceLogin(z);
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	cloudPoll: async ({ request }) => {
		const z = String(await jsonOf(request)) === 'google' ? 'google' : 'onedrive';
		return { result: await pollDeviceLogin(z) };
	},
	cloudOff: async ({ request }) => {
		disconnect(String(await jsonOf(request)) === 'google' ? 'google' : 'onedrive');
		return { ok: 'Verbindung getrennt.' };
	},
	cloudNoPass: async () => {
		clearBackupPassword();
		return { ok: 'Sicherungs-Passwort entfernt.' };
	},
	cloudNow: async () => {
		const r = await uploadCloud();
		const bad = Object.entries(r).filter(([, s]) => !s?.ok);
		if (!Object.keys(r).length) return fail(400, { error: 'Kein Cloud-Ziel eingeschaltet.' });
		return bad.length ? fail(502, { error: bad.map(([z, s]) => `${z}: ${s?.text}`).join(' · ') }) : { ok: `In ${Object.keys(r).length} Ziel(e) gesichert.` };
	},
	now: async () => {
		const name = writeBackupFile('manuell', createBackup(true));
		return { ok: `Sicherung „${name}“ angelegt.` };
	},
	upload: async ({ request }) => {
		const fd = await request.formData();
		const file = fd.get('datei');
		if (!(file instanceof File) || !file.size) return fail(400, { error: 'Bitte eine Sicherungsdatei auswählen.' });
		if (file.size > 50 * 1024 * 1024) return fail(400, { error: 'Die Datei ist zu groß.' });
		let parsed: unknown;
		try {
			parsed = JSON.parse(await file.text());
		} catch {
			return fail(400, { error: 'Die Datei ist kein gültiges JSON.' });
		}
		if (isEncrypted(parsed)) {
			const pass = String(fd.get('pass') ?? '');
			if (!pass) return fail(400, { error: 'Diese Sicherung ist verschlüsselt – bitte das Sicherungs-Passwort eingeben.' });
			try {
				parsed = decrypt(parsed, pass);
			} catch (e) {
				return fail(400, { error: (e as Error).message });
			}
		}
		const c = checkBackup(parsed);
		if (!c.ok) return fail(400, { error: c.error });
		const name = writeBackupFile('hochgeladen', c.b);
		redirect(303, `/admin/sicherung?pruefen=${encodeURIComponent(name)}`);
	},
	restore: async ({ request }) => {
		const name = String((await request.formData()).get('name') ?? '');
		const b = readBackupFile(name);
		if (!b) return fail(404, { error: 'Sicherung nicht gefunden.' });
		// vorher den jetzigen Stand sichern – falls man zurück will
		writeBackupFile('vorher', createBackup(true));
		try {
			restoreBackup(b);
		} catch (e) {
			return fail(500, { error: 'Wiederherstellen fehlgeschlagen: ' + (e as Error).message });
		}
		for (const d of listDevices()) if (d.status === 'active') sendToDevice(d.id, { type: 'reload' });
		redirect(303, '/admin/sicherung?wiederhergestellt=1');
	},
	remove: async ({ request }) => {
		deleteBackupFile(String((await request.formData()).get('name') ?? ''));
		return { ok: 'Sicherung gelöscht.' };
	}
};
