// Hintergrundaufgaben: Schriften nachladen, tägliche Sicherung (weitere: Benachrichtigungen)
import { ensureFonts } from './design';
import { alteSicherungenVerschluesseln, autoBackupIfDue } from './backup';
import { uploadCloud } from './cloudbackup';
import { checkAlerts } from './alerts';
import { checkIfDue } from './updates';
import { statistikWennFaellig } from './statistik';
import { pruefeWennFaellig } from './komponenten';
import { httpsPflege } from './https';
import { tickUhrwerk } from './uhrwerk';
import { tickWecker } from './wecker';
import { tickGlutwarnung } from './glutwarnung';
import { tickGlut } from './glutrand';
import { zaehleGegrillt } from './glutwerk';
import { startEreignisse } from './ereignisse';
import { startGruppen } from './gruppen';
import { startSzenen } from './szenen';
import { einrichtungsCode } from './einrichtung';
import { userCount } from './auth';
import { startHardware } from './hardware';
import { akkuJob, haSensorJob } from './tabletjobs';
import { startGeraete } from './geraete';
import { startRegeln } from './regeln';
import { wgFilesReady, writeAgentFiles } from './wireguard';
import { startSysteme } from './systeme';
import { IS_DEV } from './instanz';

const g = globalThis as unknown as { __viucoreJobs?: boolean };

function safe(fn: () => unknown) {
	try {
		const r = fn();
		if (r instanceof Promise) r.catch((e) => console.error('[ViuCore] Hintergrundaufgabe:', e));
	} catch (e) {
		console.error('[ViuCore] Hintergrundaufgabe:', e);
	}
}

/** Tägliche Sicherung, danach zusätzlich in die eingeschalteten Cloud-Ziele */
async function backupJob() {
	if (autoBackupIfDue()) await uploadCloud();
}

export function startBackgroundJobs() {
	if (g.__viucoreJobs) return;
	g.__viucoreJobs = true;
	if (IS_DEV) console.log('[ViuCore] DEV-Instanz: Zeitpläne, Akku-Schonung, HA-Sensoren, E-Mails, Cloud-Sicherung und Update-Prüfung sind aus');
	setTimeout(() => safe(ensureFonts), 2_000);
	// Dev-Instanz: keine Sicherungen (Daten sind eine Kopie), keine E-Mails, keine Update-Prüfung
	if (!IS_DEV) {
		setTimeout(() => safe(backupJob), 60_000);
		setInterval(() => safe(backupJob), 3600_000);
		setInterval(() => safe(checkAlerts), 60_000);
		setTimeout(() => safe(checkIfDue), 30_000);
		setInterval(() => safe(checkIfDue), 3600_000);
		// Versionsabfrage (alle, anonym) und – nur mit Einwilligung – Nutzungsbericht, je einmal am Tag
		setTimeout(() => safe(statistikWennFaellig), 120_000);
		setInterval(() => safe(statistikWennFaellig), 3600_000);
		// Komponenten (three.js, Svelte, Node …): neue Versionen und Sicherheitshinweise, täglich
		setTimeout(() => safe(pruefeWennFaellig), 90_000);
		setInterval(() => safe(pruefeWennFaellig), 3600_000);
	}
	// Ältere Sicherungsdateien im Klartext verschlüsseln (M11)
	safe(alteSicherungenVerschluesseln);
	// HTTPS: Serverzertifikat rechtzeitig erneuern, Dateien nach Wiederherstellung neu schreiben
	safe(httpsPflege);
	setInterval(() => safe(httpsPflege), 6 * 3600_000);
	// Ersteinrichtung: Einmal-Code bereitlegen (Log + data/einrichtungscode.txt), solange es kein Konto gibt
	safe(() => userCount() === 0 && einrichtungsCode());
	// Fernzugriff (vorübergehend deaktiviert): vorhandene Helfer-Dateien mit ENABLED=0 neu schreiben → Tunnel aus
	safe(() => wgFilesReady() && writeAgentFiles());
	// Wächter-Regeln: Wenn … dann … (nicht in der Test-Instanz)
	safe(startRegeln);
	// Ereignisse: HA-Zustände beobachten → Popups/Hinweise auf den Tablets
	safe(startGruppen);
	safe(startSzenen);
	safe(startEreignisse);
	// Hardware: CPU, RAM, Platte, Netz alle 5 s messen (Verlauf 1 h / 24 h)
	safe(startHardware);
	// Geräte-Wächter: Waschmaschine & Co. an Mess-Steckdosen (läuft / fertig, Restzeit)
	safe(startGeraete);
	// Weitere Systeme (HA-Host, NAS, FRITZ!Box …) für die Hardware-Überwachung
	safe(startSysteme);
	// Tablets: Akku-Schonung (Ladegerät-Steckdose) und Zustand als Sensoren in HA
	if (!IS_DEV) {
		setInterval(() => safe(akkuJob), 60_000);
		setInterval(() => safe(haSensorJob), 60_000);
	}
	// Uhrwerk: Zeitpläne prüfen (fällige Schritte ausführen)
	if (!IS_DEV) setInterval(() => safe(tickUhrwerk), 30_000);
	// Familien-Wecker: Echo der Person klingeln lassen (nicht in der Test-Instanz – sonst doppelt)
	if (!IS_DEV) setInterval(() => safe(tickWecker), 30_000);
	// Glutwerk: Temperaturwarnungen aufs Handy
	if (!IS_DEV) setInterval(() => safe(tickGlutwarnung), 30_000);
	setInterval(() => safe(tickGlut), 10_000);
	setInterval(() => safe(zaehleGegrillt), 60_000);
}
