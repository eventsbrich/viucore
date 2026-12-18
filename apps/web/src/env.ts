import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	VIUCORE_DATA: {
		description: 'Ordner für Datenbank und Einstellungen (im Docker-Image: /data).',
		schema: (value) => value || './data'
	},
	VIUCORE_HA_URL: {
		description: 'Optional: Home-Assistant-Adresse für Installationen ohne Assistent (zusammen mit VIUCORE_HA_TOKEN).',
		schema: (value) => value || undefined
	},
	VIUCORE_INSTANZ: {
		description: 'Optional: „dev“ für eine Test-Instanz neben der echten (keine Zeitpläne, keine Akku-Schonung, keine HA-Sensoren, keine E-Mails/Cloud-Sicherung, eigene Cookies).',
		schema: (value) => value || undefined
	},
	VIUCORE_HA_TOKEN: {
		description: 'Optional: Long-Lived-Token von Home Assistant. Wird nur aus der Umgebung gelesen, nie gespeichert.',
		schema: (value) => value || undefined
	}
});
