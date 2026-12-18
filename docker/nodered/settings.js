// Node-RED-Einstellungen für ViuCore (wird nach /data/settings.js eingebunden).
// Sicher voreingestellt: Ohne Passwort ist der Editor nur LESBAR. Passwort setzen:
//   docker run --rm -it nodered/node-red:4.1.18-22 npx node-red admin hash-pw
//   → Ergebnis in .env eintragen:  NODERED_PASSWORD_HASH='$2b$08$…'   (einfache Anführungszeichen!)
//   → docker compose --profile nodered up -d
const hash = process.env.NODERED_PASSWORD_HASH || '';
module.exports = {
	flowFile: 'flows.json',
	credentialSecret: process.env.NODE_RED_CREDENTIAL_SECRET || false,
	uiPort: 1880,
	adminAuth: {
		type: 'credentials',
		users: hash ? [{ username: process.env.NODERED_USER || 'admin', password: hash, permissions: '*' }] : [],
		default: hash ? undefined : { permissions: 'read' }
	},
	diagnostics: { enabled: false, ui: false },
	telemetry: { enabled: false, updateNotification: true },
	externalModules: { autoInstall: false, palette: { allowInstall: true } },
	functionExternalModules: true,
	exportGlobalContextKeys: false,
	logging: { console: { level: 'info', metrics: false, audit: false } },
	editorTheme: { projects: { enabled: false }, tours: false, page: { title: 'Node-RED · ViuCore' }, header: { title: 'Node-RED · ViuCore' } }
};
