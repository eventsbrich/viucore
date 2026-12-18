import { fail } from '@sveltejs/kit';
import { connect } from 'node:tls';
import type { Actions, PageServerLoad } from './$types';
import { caErneuern, httpsSpeichern, httpsStatus, serverErneuern } from '#lib/server/https.ts';
import { log } from '#lib/server/log.ts';

/** Läuft der HTTPS-Server im Container – und mit welchem Zertifikat? */
function pruefeListener(): Promise<string | null> {
	return new Promise((ok) => {
		const s = connect({ host: '127.0.0.1', port: Number(process.env.HTTPS_PORT || 8443), rejectUnauthorized: false, servername: 'localhost' }, () => {
			const fp = s.getPeerCertificate()?.fingerprint256 ?? null;
			s.end();
			ok(fp);
		});
		s.setTimeout(1500, () => {
			s.destroy();
			ok(null);
		});
		s.on('error', () => ok(null));
	});
}

export const load: PageServerLoad = async ({ url }) => {
	const st = httpsStatus();
	const fp = await pruefeListener();
	return {
		st,
		laeuft: !!fp,
		aktuell: !!fp && fp === st.server?.fingerabdruck,
		vorschlag: url.hostname,
		protokoll: url.protocol
	};
};

const namenAus = (s: string) => s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);

export const actions: Actions = {
	speichern: async ({ request, locals }) => {
		const f = await request.formData();
		try {
			const e = httpsSpeichern({
				an: f.get('an') === 'ja',
				namen: namenAus(String(f.get('namen') ?? '')),
				umleiten: f.get('umleiten') === 'ja',
				port: Number(f.get('port') || 8443)
			});
			log.info('https', `HTTPS ${e.an ? 'an' : 'aus'} (${e.namen.join(', ') || '–'}), Umleitung ${e.umleiten ? 'an' : 'aus'} – ${locals.user!.name}`);
			return { ok: e.an ? 'Gespeichert. HTTPS startet in wenigen Sekunden.' : 'Gespeichert. HTTPS ist aus.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	erneuern: async () => {
		try {
			serverErneuern();
			return { ok: 'Neues Serverzertifikat erstellt – wird in wenigen Sekunden übernommen.' };
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	caNeu: async ({ locals }) => {
		caErneuern();
		log.warn('https', `Neue CA durch ${locals.user!.name}`);
		return { ok: 'Neue Zertifizierungsstelle erzeugt. Alle Geräte brauchen jetzt das neue CA-Zertifikat.' };
	}
};
