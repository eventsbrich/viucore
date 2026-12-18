// Welche Instanz läuft? „dev“ = Test-Umgebung neben der echten ViuCore (z. B. auf dem Pi unter Port 8090).
// Die Dev-Instanz arbeitet mit einer Kopie der Daten am echten Home Assistant – sie darf deshalb nichts
// VON SELBST tun, was die echte Instanz schon tut: keine Zeitpläne, keine Akku-Schonung, keine Sensoren in HA,
// keine E-Mails, keine Cloud-Sicherung, keine Update-Prüfung. Was man im Browser bedient, schaltet aber echt.
import { VIUCORE_INSTANZ } from '$app/env/private';

export const IS_DEV = VIUCORE_INSTANZ === 'dev';
export const INSTANZ = IS_DEV ? 'dev' : 'prod';
