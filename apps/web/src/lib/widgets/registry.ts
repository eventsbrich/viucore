// Widget-Baukasten: jedes Widget = Komponente + Beschreibung seiner Einstellungen.
// Der Editor baut daraus automatisch die Formulare (Entitäten-Auswahl nach Domain gefiltert).
// Konvention: Entitäts-Felder heißen `entity` oder `…Entity` (dann bekommt die Seite Live-Werte dafür).
import type { Component } from 'svelte';
import Clock from './Clock.svelte';
import Weather from './Weather.svelte';
import Toggle from './Toggle.svelte';
import Text from './Text.svelte';
import Value from './Value.svelte';
import Energy from './Energy.svelte';
import Messkonzept8 from './Messkonzept8.svelte';
import Strompreis from './Strompreis.svelte';
import Netzwerk from './Netzwerk.svelte';
import NetzKarte from './NetzKarte.svelte';
import Fotorahmen from './Fotorahmen.svelte';
import Familie from './Familie.svelte';
import MeinWecker from './MeinWecker.svelte';
import Essensplan from './Essensplan.svelte';
import Familienkalender from './Familienkalender.svelte';
import Geraete from './Geraete.svelte';
import Hardware from './Hardware.svelte';
import Battery from './Battery.svelte';
import Gauge from './Gauge.svelte';
import Gasflasche from './Gasflasche.svelte';
import Chart from './Chart.svelte';
import Notice from './Notice.svelte';
import Waste from './Waste.svelte';
import Scene from './Scene.svelte';
import Cover from './Cover.svelte';
import Climate from './Climate.svelte';
import Camera from './Camera.svelte';
import LightPlus from './LightPlus.svelte';
import DimKachel from './DimKachel.svelte';
import Select from './Select.svelte';
import Timer from './Timer.svelte';
import FanSteps from './FanSteps.svelte';
import Robot from './Robot.svelte';
import Media from './Media.svelte';
import Persons from './Persons.svelte';
import Forecast from './Forecast.svelte';
import MenuWidget from './MenuWidget.svelte';
import Vehicle from './Vehicle.svelte';
import Alexa from './Alexa.svelte';
import Multimedia from './Multimedia.svelte';
import SpotifyBibliothek from './SpotifyBibliothek.svelte';
import MedienRaeume from './MedienRaeume.svelte';
import Assist from './Assist.svelte';
import Agenda from './Agenda.svelte';
import Todo from './Todo.svelte';
import Lock from './Lock.svelte';
import Alarm from './Alarm.svelte';
import Openings from './Openings.svelte';
import Room from './Room.svelte';
import SunMoon from './SunMoon.svelte';
import Countdown from './Countdown.svelte';
import Wifi from './Wifi.svelte';
import Web from './Web.svelte';
import ValueList from './ValueList.svelte';
import Topliste from './Topliste.svelte';
import Verlassen from './Verlassen.svelte';
import House3D from './House3D.svelte';
import NetDevices from './NetDevices.svelte';
import Internet from './Internet.svelte';
import Flow from './Flow.svelte';
import GlutVerlauf from './GlutVerlauf.svelte';
import GlutKammer from './GlutKammer.svelte';
import GlutAblauf from './GlutAblauf.svelte';
import GlutRezept from './GlutRezept.svelte';
import GlutRezepte from './GlutRezepte.svelte';
import GlutManuell from './GlutManuell.svelte';
import Einkaufszettel from './Einkaufszettel.svelte';
import Seitenfenster from './Seitenfenster.svelte';
import { ACCENT_OPTIONS, ICON_OPTIONS, ICONS } from './util';
import { reihen, type Detail } from './detail';
import { ALLE_FONTS } from '#lib/fonts.ts';
import { regeln } from '#lib/textregeln.ts';
import { LOOKS } from '#lib/menu.ts';
import { LINE_STYLES } from '#lib/house/lineStyles.ts';

/** show: Feld nur anzeigen, wenn die Bedingung für die aktuellen Einstellungen zutrifft */
export type Field = { show?: (p: Record<string, unknown>) => boolean } & (
	| { key: string; label: string; kind: 'entity'; domains: string[]; optional?: boolean }
	| { key: string; label: string; kind: 'text'; placeholder?: string; multiline?: boolean }
	| { key: string; label: string; kind: 'select'; options: { value: string; label: string }[] }
	| { key: string; label: string; kind: 'menu' }
	| { key: string; label: string; kind: 'seite' }
	| { key: string; label: string; kind: 'agent' }
	| { key: string; label: string; kind: 'webhook' }
	| { key: string; label: string; kind: 'photo' }
	| { key: string; label: string; kind: 'regeln' }
	| { key: string; label: string; kind: 'hwsystem' }
	| { key: string; label: string; kind: 'range'; min: number; max: number; step: number; def: number; unit?: string }
);

export type Group = 'Basis' | 'Navigation' | 'Steuerung' | 'Energie' | 'Info' | 'Netzwerk';
export const GROUPS: Group[] = ['Basis', 'Navigation', 'Steuerung', 'Energie', 'Info', 'Netzwerk'];

export interface WidgetDef {
	type: string;
	group: Group;
	name: string;
	description: string;
	icon: string; // SVG-Pfad (24er Raster)
	size: { w: number; h: number };
	defaults: Record<string, unknown>;
	fields: Field[];
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	component: Component<any>;
	/** „Automatisch zuordnen“ im Editor: Suchbegriff (aus props.prefix) + Entitätenliste → Felder */
	autofill?: (prefix: string, list: EntityInfo[]) => Record<string, string>;
	/** Tippen öffnet die Detailansicht mit Verlauf (null = für diese Einstellungen nicht) */
	detail?: (p: Record<string, unknown>) => Detail | null;
}
export interface EntityInfo {
	id: string;
	name: string;
	state: string;
	unit: string;
}

/** Textfeld: hat selbst oder über eine Regel ein Symbol */
const mitSymbol = (p: Record<string, unknown>) => !!p.icon || regeln(p.regeln).some((r) => r.icon);

// Fahrzeug-Entitäten anhand typischer Namen von „Volkswagen Connect“ / „FordPass“ finden
function vehicleAutofill(prefix: string, all: EntityInfo[]): Record<string, string> {
	const p = prefix.trim().toLowerCase();
	const list = all.filter((e) => !p || e.id.toLowerCase().includes(p) || e.name.toLowerCase().includes(p));
	const find = (domains: string[], re: RegExp, unit?: RegExp) =>
		list.find((e) => domains.includes(e.id.split('.')[0]) && re.test(e.id + ' ' + e.name) && (!unit || unit.test(e.unit)))?.id ?? '';
	return {
		socEntity: find(['sensor'], /state_of_charge|battery_level|soc\b|_soc|elveh(?!.*range)|ladestand|akkustand|battery/i, /%/),
		rangeEntity: find(['sensor'], /range|reichweite|distance_to_empty|dte/i, /km|mi/),
		chargingEntity: find(['binary_sensor', 'sensor', 'switch'], /charging_state|charging_status|charging(?!_power|_rate|_time)|lade(zustand|status)|elveh_charging/i),
		powerEntity: find(['sensor'], /charg.*(power|rate)|ladeleistung/i, /W$/),
		timeEntity: find(['sensor'], /time_to_(full|complete)|remaining_charg|charging_time|charge_end|restzeit|ladeende/i),
		plugEntity: find(['binary_sensor', 'sensor'], /plug|connected|stecker|cable/i),
		lockEntity: find(['lock'], /./) || find(['binary_sensor'], /lock|verriegel/i),
		doorsEntity: find(['binary_sensor', 'sensor'], /door|tuer|tür/i),
		windowsEntity: find(['binary_sensor', 'sensor'], /window|fenster/i),
		climateEntity: find(['climate'], /./) || find(['switch', 'button'], /climat|precondition|remote_start|klima|heiz/i),
		tempEntity: find(['sensor'], /inside|interior|innen|cabin/i, /°/),
		odometerEntity: find(['sensor'], /odometer|mileage|kilometer|km_stand/i, /km|mi/),
		trackerEntity: find(['device_tracker'], /./)
	};
}

// Internet-Entitäten von FRITZ!Box, UniFi, MikroTik oder Speedtest finden
function internetAutofill(prefix: string, all: EntityInfo[]): Record<string, string> {
	const p = prefix.trim().toLowerCase();
	const list = all.filter((e) => !p || e.id.toLowerCase().includes(p) || e.name.toLowerCase().includes(p));
	const find = (domains: string[], re: RegExp) => list.find((e) => domains.includes(e.id.split('.')[0]) && re.test(e.id))?.id ?? '';
	return {
		statusEntity: find(['binary_sensor'], /wan_status|verbindung$|internet|wan.*connect|connectivity/),
		downEntity: find(['sensor'], /download_durchsatz|downloadgeschwindigkeit|kib_s_received|download|wan.*rx|_rx_/),
		upEntity: find(['sensor'], /upload_durchsatz|uploadgeschwindigkeit|kib_s_sent|upload|wan.*tx|_tx_/),
		ipEntity: find(['sensor'], /externe_ip$|external_ip$|wan_ip|public_ip/)
	};
}

const opt = (...pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }));
const SENSORS = ['sensor', 'number', 'input_number', 'counter'];
const GLUT_FARBEN = [...ACCENT_OPTIONS, { value: 'orange', label: 'Orange' }, { value: 'gelb', label: 'Gelb' }];
const POWER = ['sensor'];
const VERLASSEN_EXTRA = ['light', 'switch', 'fan', 'input_boolean', 'media_player', 'binary_sensor', 'cover', 'lock'];

export const WIDGETS: Record<string, WidgetDef> = {
	// ---------- Basis ----------
	clock: {
		type: 'clock', group: 'Basis', name: 'Uhr & Begrüßung', description: 'Uhr in 6 Stilen – klassisch, digital, Klappziffern, analog, Ring, Wortuhr',
		icon: 'M12 6v6l4 2M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20', size: { w: 720, h: 300 },
		defaults: { names: '', style: 'klassisch', seconds: 'nein', date: 'ja', greeting: 'ja' },
		fields: [
			{ key: 'style', label: 'Stil', kind: 'select', options: opt(['klassisch', 'Klassisch'], ['digital', 'Digital (modern)'], ['flip', 'Klappziffern'], ['analog', 'Analog'], ['ring', 'Ring'], ['wort', 'Wortuhr („Viertel nach drei“)']) },
			{ key: 'seconds', label: 'Sekunden', kind: 'select', options: opt(['nein', 'Ausblenden'], ['ja', 'Anzeigen']) },
			{ key: 'date', label: 'Datum', kind: 'select', options: opt(['ja', 'Anzeigen'], ['nein', 'Ausblenden']) },
			{ key: 'greeting', label: 'Begrüßung', kind: 'select', options: opt(['ja', 'Anzeigen'], ['nein', 'Ausblenden']) },
			{ key: 'names', label: 'Begrüßung für', kind: 'text', placeholder: 'z. B. Familie Müller' }
		],
		component: Clock
	},
	weather: {
		type: 'weather', group: 'Basis', name: 'Wetter', description: 'Jetzt und morgen, mit Höchst- und Tiefstwert',
		icon: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z', size: { w: 360, h: 170 }, defaults: {},
		fields: [{ key: 'entity', label: 'Wetter-Entität', kind: 'entity', domains: ['weather'] }],
		component: Weather
	},
	forecast: {
		type: 'forecast', group: 'Basis', name: 'Vorhersage', description: 'Mehrere Tage mit Symbol, Temperaturbalken und Regen',
		icon: 'M3 4h18v16H3zM3 9h18M8 4v16M13 4v16M18 4v16', size: { w: 520, h: 230 }, defaults: { days: '5' },
		fields: [
			{ key: 'entity', label: 'Wetter-Entität', kind: 'entity', domains: ['weather'] },
			{ key: 'days', label: 'Tage', kind: 'select', options: opt(['3', '3 Tage'], ['5', '5 Tage'], ['7', '7 Tage']) }
		],
		component: Forecast
	},
	sun: {
		type: 'sun', group: 'Basis', name: 'Sonne & Mond', description: 'Tagesbogen mit Sonnenstand, Auf-/Untergang und Mondphase',
		icon: ICONS.sonne, size: { w: 420, h: 170 }, defaults: { entity: 'sun.sun', moon: 'ja' },
		fields: [
			{ key: 'entity', label: 'Sonne', kind: 'entity', domains: ['sun'] },
			{ key: 'moon', label: 'Mondphase', kind: 'select', options: opt(['ja', 'Anzeigen'], ['nein', 'Ausblenden']) }
		],
		component: SunMoon
	},
	countdown: {
		type: 'countdown', group: 'Basis', name: 'Countdown', description: 'Tage bis Urlaub, Geburtstag oder Weihnachten – auch jährlich',
		icon: 'M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2',
		size: { w: 360, h: 150 }, defaults: { title: 'Urlaub', date: '', yearly: 'nein', icon: 'stern', color: 'lila' },
		fields: [
			{ key: 'title', label: 'Wofür?', kind: 'text', placeholder: 'z. B. Urlaub, Geburtstag Oma' },
			{ key: 'date', label: 'Datum', kind: 'text', placeholder: '24.12. oder 2027-07-01 oder 31.12.2026 18:00' },
			{ key: 'yearly', label: 'Jedes Jahr wiederholen', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja (Geburtstag, Jahrestag)']) },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: ICON_OPTIONS },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Countdown
	},
	text: {
		type: 'text', group: 'Basis', name: 'Textfeld', description: 'Überschrift oder Hinweis mit Symbol und eigener Schrift – der Text kann sich nach einer Entität richten',
		icon: 'M4 7V4h16v3M9 20h6M12 4v16', size: { w: 420, h: 80 }, defaults: { text: 'Neuer Text', size: 'm', align: 'left', weight: 'medium' },
		fields: [
			{ key: 'text', label: 'Text', kind: 'text', multiline: true },
			{ key: 'entity', label: 'Entität (optional, für {wert} und die Regeln)', kind: 'entity', domains: [], optional: true },
			{ key: 'regeln', label: 'Wenn – dann', kind: 'regeln' },
			{ key: 'font', label: 'Schriftart', kind: 'select', options: [{ value: '', label: 'Wie im Design' }, ...ALLE_FONTS.map((f) => ({ value: f, label: f }))] },
			{ key: 'size', label: 'Größe', kind: 'select', options: opt(['s', 'Klein'], ['m', 'Mittel'], ['l', 'Groß'], ['xl', 'Riesig'], ['frei', 'Eigene Größe']) },
			{ key: 'px', label: 'Schriftgröße', kind: 'range', min: 10, max: 200, step: 1, def: 28, unit: 'px', show: (p) => p.size === 'frei' },
			{ key: 'weight', label: 'Schriftstärke', kind: 'select', options: opt(['light', 'Leicht'], ['medium', 'Normal'], ['bold', 'Fett']) },
			{ key: 'align', label: 'Ausrichtung', kind: 'select', options: opt(['left', 'Links'], ['center', 'Mitte'], ['right', 'Rechts']) },
			{ key: 'farbe', label: 'Textfarbe', kind: 'select', options: [{ value: '', label: 'Wie im Design' }, ...ACCENT_OPTIONS] },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: [{ value: '', label: 'Kein Symbol' }, ...ICON_OPTIONS.filter((o) => o.value)] },
			{ key: 'iconOrt', label: 'Platz des Symbols', kind: 'select', options: opt(['links', 'Links'], ['rechts', 'Rechts'], ['oben', 'Oben']), show: mitSymbol },
			{ key: 'iconFarbe', label: 'Symbolfarbe', kind: 'select', options: [{ value: '', label: 'Wie der Text' }, ...ACCENT_OPTIONS], show: mitSymbol },
			{ key: 'iconGroesse', label: 'Symbolgröße', kind: 'range', min: 50, max: 400, step: 10, def: 120, unit: '%', show: mitSymbol },
			{ key: 'karte', label: 'Auf einer Kachel', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) }
		],
		component: Text
	},

	// ---------- Steuerung ----------
	toggle: {
		type: 'toggle', group: 'Steuerung', name: 'Licht / Schalter', description: 'Kugel, Kachel oder Schalter – leuchtet in der echten Lampenfarbe',
		icon: ICONS.licht, size: { w: 200, h: 170 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Licht, Schalter oder Gruppe', kind: 'entity', domains: ['light', 'switch', 'fan', 'input_boolean', 'gruppe'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'leer = Name aus Home Assistant' },
			{ key: 'look', label: 'Stil', kind: 'select', options: opt(['', 'Wie im Design'], ['kugel', 'Leuchtkugel'], ['flach', 'Flacher Kreis'], ['kachel', 'Kachel'], ['schalter', 'Schalter'], ['taster', 'Taster (Druckknopf)'], ['wippe', 'Wippe'], ['ring', 'Ring'], ['pille', 'Pille']) },
			{ key: 'orb', label: 'Größe (Kugel, Taster, Ring, Wippe)', kind: 'range', min: 56, max: 220, step: 4, def: 104, unit: 'px', show: (p) => !p.look || ['kugel', 'flach', 'taster', 'ring', 'wippe'].includes(String(p.look)) },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: [{ value: '', label: 'Automatisch' }, ...ICON_OPTIONS] },
			{ key: 'color', label: 'Leuchtfarbe', kind: 'select', options: [{ value: '', label: 'Automatisch – echte Lampenfarbe' }, ...ACCENT_OPTIONS] },
			{ key: 'dimmer', label: 'Dimmregler (dimmbare Lichter)', kind: 'select', options: opt(['auto', 'Lange drücken öffnet den Regler'], ['immer', 'Immer anzeigen – Kachel, Kugel ab 220 px, Schalter ab 120 px'], ['nein', 'Kein Regler']) },
			// Optional: Anzeige richtet sich nach einer zweiten Entität (z. B. Garagentor-Kontakt) – leer = wie bisher
			{ key: 'statusEntity', label: 'Status von (optional, z. B. Tor-Kontakt)', kind: 'entity', domains: ['binary_sensor', 'sensor', 'cover', 'input_boolean', 'switch'], optional: true },
			{ key: 'textOn', label: 'Text, wenn offen / aktiv', kind: 'text', placeholder: 'z. B. Garage schließen', show: (p) => !!p.statusEntity },
			{ key: 'textOff', label: 'Text, wenn geschlossen / inaktiv', kind: 'text', placeholder: 'z. B. Garage öffnen', show: (p) => !!p.statusEntity },
			{ key: 'iconOn', label: 'Symbol, wenn offen / aktiv', kind: 'select', options: [{ value: '', label: 'Wie oben' }, ...ICON_OPTIONS], show: (p) => !!p.statusEntity },
			{ key: 'iconOff', label: 'Symbol, wenn geschlossen / inaktiv', kind: 'select', options: [{ value: '', label: 'Wie oben' }, ...ICON_OPTIONS], show: (p) => !!p.statusEntity },
			{ key: 'colorOn', label: 'Hervorhebung, wenn offen / aktiv', kind: 'select', options: [{ value: '', label: 'Wie Leuchtfarbe' }, ...ACCENT_OPTIONS, { value: 'orange', label: 'Orange' }], show: (p) => !!p.statusEntity },
			{ key: 'progress', label: 'Fortschritt beim Fahren (Tor, Rollo)', kind: 'select', options: opt(['auto', 'Stellung / Fahrzeit'], ['schleife', 'Schleife bis Ziel'], ['puls', 'Pulsieren bis Ziel'], ['nein', 'Aus']), show: (p) => !!p.statusEntity },
			{ key: 'travel', label: 'Fahrzeit des Tors (Schätzung ohne Stellungsmeldung)', kind: 'range', min: 5, max: 60, step: 1, def: 15, unit: 's', show: (p) => !!p.statusEntity && !String(p.statusEntity).startsWith('cover.') && (!p.progress || p.progress === 'auto') },
			{ key: 'zielEntity', label: 'Fertig, wenn Entität (leer = Status-Entität)', kind: 'entity', domains: ['binary_sensor', 'sensor', 'cover', 'input_boolean', 'switch', 'lock', 'select', 'input_select'], optional: true, show: (p) => p.progress === 'schleife' || p.progress === 'puls' },
			{ key: 'zielZustand', label: 'Fertig bei Zustand', kind: 'text', placeholder: 'z. B. open, on, closed – mehrere mit Komma; leer = Status wechselt', show: (p) => p.progress === 'schleife' || p.progress === 'puls' },
			{ key: 'confirm', label: 'Sicherheitsabfrage', kind: 'select', options: opt(['nein', 'Nein – sofort schalten'], ['ja', 'Ja – zweimal tippen']) }
		],
		component: Toggle
	},
	scene: {
		type: 'scene', group: 'Steuerung', name: 'Szene / Skript', description: 'Ein Tipp startet Szene, Skript oder Knopf',
		icon: ICONS.stern, size: { w: 180, h: 160 }, defaults: { name: '', icon: 'stern', color: 'bernstein' },
		fields: [
			{ key: 'entity', label: 'Szene, Skript oder Knopf', kind: 'entity', domains: ['szene', 'scene', 'script', 'button', 'input_button'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'z. B. Gemütlich' },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: ICON_OPTIONS },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS },
			{ key: 'confirm', label: 'Sicherheitsabfrage', kind: 'select', options: opt(['nein', 'Nein – sofort auslösen'], ['ja', 'Ja – zweimal tippen']) }
		],
		component: Scene
	},
	dimkachel: {
		type: 'dimkachel', group: 'Steuerung', name: 'Dimm-Kachel', description: 'Dimmbares Licht: Der Farbverlauf der Kachel zeigt die Helligkeit. Ziehen dimmt, Tippen schaltet',
		icon: 'M3 5h18v14H3zM3 5h10v14H3z', size: { w: 304, h: 96 }, defaults: { name: '', icon: 'licht', color: '', richtung: '' },
		fields: [
			{ key: 'entity', label: 'Licht', kind: 'entity', domains: ['light'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'leer = Name aus Home Assistant' },
			{ key: 'richtung', label: 'Richtung zum Dimmen', kind: 'select', options: opt(['', 'Automatisch'], ['quer', 'Von links nach rechts'], ['hoch', 'Von unten nach oben']) },
			{ key: 'color', label: 'Farbe', kind: 'select', options: [{ value: '', label: 'Wie die Lampe' }, ...ACCENT_OPTIONS] },
			{ key: 'farbe2', label: 'Farbe am Anfang', kind: 'select', options: [{ value: '', label: 'Passend zur Farbe' }, { value: 'transparent', label: 'Transparent' }, ...ACCENT_OPTIONS] },
			{ key: 'staerke', label: 'Stärke des Verlaufs', kind: 'range', min: 10, max: 100, step: 5, unit: '%', def: 50 },
			{ key: 'weich', label: 'Weicher Übergang am Dimmwert', kind: 'range', min: 0, max: 100, step: 5, unit: '%', def: 70 },
			{ key: 'kanten', label: 'Weiche Kanten', kind: 'range', min: 0, max: 100, step: 5, unit: '%', def: 30, show: (p) => p.kartenRahmen === 'ohne' || p.kartenRahmen === 'frei' },
			{ key: 'linie', label: 'Helle Linie am Dimmwert', kind: 'select', options: opt(['', 'Aus'], ['ja', 'An']) },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: ICON_OPTIONS }
		],
		component: DimKachel
	},
	lightplus: {
		type: 'lightplus', group: 'Steuerung', name: 'Licht+', description: 'Licht mit Helligkeitsregler und Farbknöpfen',
		icon: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.74V17h8v-2.26A7 7 0 0 0 12 2', size: { w: 360, h: 230 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Licht', kind: 'entity', domains: ['light'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'leer = Name aus Home Assistant' }
		],
		component: LightPlus
	},
	select: {
		type: 'select', group: 'Steuerung', name: 'Auswahl', description: 'Knöpfe für die Optionen einer Auswahl, z. B. Lademodus',
		icon: 'M4 6h16M4 12h16M4 18h10', size: { w: 480, h: 130 }, defaults: { name: '', labels: '', color: 'gruen' },
		fields: [
			{ key: 'entity', label: 'Auswahl', kind: 'entity', domains: ['select', 'input_select'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'labels', label: 'Umbenennen', kind: 'text', placeholder: 'z. B. Fast=Schnell, Stopped=Aus' },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS },
			{ key: 'bild', label: 'Bild', kind: 'select', options: opt(['', 'Keins'], ['wallbox', 'Wallbox (Zeichnung)']) },
			{ key: 'photo', label: 'Eigenes Foto (statt Zeichnung)', kind: 'photo' },
			{ key: 'photoMode', label: 'Foto-Anordnung', kind: 'select', options: opt(['', 'Links neben den Knöpfen'], ['hinter', 'Groß hinter den Knöpfen']), show: (p) => !!p.photo },
			{ key: 'photoSize', label: 'Bildgröße', kind: 'range', min: 30, max: 250, step: 5, def: 100, unit: '%', show: (p) => !!p.photo || p.bild === 'wallbox' },
			{ key: 'photoX', label: 'Foto links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoY', label: 'Foto oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoOpacity', label: 'Foto-Deckkraft', kind: 'range', min: 15, max: 100, step: 5, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'knopfStil', label: 'Knöpfe', kind: 'select', options: opt(['leiste', 'Als Leiste (Umschalter)'], ['einzeln', 'Einzelne Knöpfe (wie Saugroboter)'], ['gruppe', 'Zusammengefasst: ein Knopf + Auswahl, dazu „Aus“']) },
			{ key: 'gruppeName', label: 'Name des Knopfs', kind: 'text', placeholder: 'Laden', show: (p) => p.knopfStil === 'gruppe' },
			{ key: 'standard', label: 'Startet mit (wenn noch nie gewählt)', kind: 'text', placeholder: 'z. B. Eco – leer = erste Option', show: (p) => p.knopfStil === 'gruppe' },
			{ key: 'btnCol', label: 'Knöpfe untereinander (rechts)', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnFree', label: 'Knöpfe frei anordnen', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnX', label: 'Knöpfe links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnY', label: 'Knöpfe oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnW', label: 'Knöpfe Breite', kind: 'range', min: 30, max: 100, step: 5, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' }
		],
		component: Select
	},
	timer: {
		type: 'timer', group: 'Steuerung', name: 'Timer', description: 'Ring mit Restzeit, Schnellstart-Knöpfe, Pause',
		icon: 'M12 8v5l3 2M9 2h6M12 4a9 9 0 1 0 0 18a9 9 0 1 0 0-18', size: { w: 360, h: 220 }, defaults: { name: '', presets: '5, 10, 15, 30', color: 'bernstein' },
		fields: [
			{ key: 'entity', label: 'Timer', kind: 'entity', domains: ['timer'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'presets', label: 'Schnellstart (Minuten, Stunden mit h)', kind: 'text', placeholder: '5, 15, 30, 1h, 2h, 4h' },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Timer
	},
	fan: {
		type: 'fan', group: 'Steuerung', name: 'Lüfter-Stufen', description: 'Ventilator oder Dunstabzug mit Stufen, auf Wunsch mit Betriebsart, Timer und Tastenlicht',
		icon: 'M12 12a2 2 0 1 0 0-.01M12 10c0-4 1-7 4-7s2 5-4 7M14 12c4 0 7 1 7 4s-5 2-7-4M12 14c0 4-1 7-4 7s-2-5 4-7M10 12c-4 0-7-1-7-4s5-2 7 4', size: { w: 520, h: 140 }, defaults: { name: '', steps: '', color: 'tuerkis' },
		fields: [
			{ key: 'entity', label: 'Lüfter', kind: 'entity', domains: ['fan'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'steps', label: 'Anzahl Stufen', kind: 'select', options: opt(['', 'Automatisch'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6'], ['8', '8'], ['10', '10']) },
			{ key: 'betriebEntity', label: 'Betriebsart (Aus, Ein, Automatik)', kind: 'entity', domains: ['climate'], optional: true },
			{ key: 'tempoEntity', label: 'Echte Drehzahl (%)', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'timerEntity', label: 'Timer (Minuten)', kind: 'entity', domains: ['number'], optional: true },
			{ key: 'lichtEntity', label: 'Tastenlicht', kind: 'entity', domains: ['light'], optional: true },
			{ key: 'sperreEntity', label: 'Kindersicherung (nur Anzeige)', kind: 'entity', domains: ['lock'], optional: true },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: FanSteps
	},
	vacuum: {
		type: 'vacuum', group: 'Steuerung', name: 'Saugroboter', description: 'Status, Akku, Saugen/Pause/Station',
		icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7a5 5 0 0 0-5 5M9 12h.01M15 12h.01', size: { w: 400, h: 170 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Saugroboter', kind: 'entity', domains: ['vacuum'] },
			{ key: 'batteryEntity', label: 'Akku-Sensor (falls nicht im Gerät)', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'chargingEntity', label: 'Lädt gerade (optional, z. B. binary_sensor …ladevorgang)', kind: 'entity', domains: ['binary_sensor', 'sensor'], optional: true },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'roomNames', label: 'Raumnamen (z. B. default=Flur, kitchen=Küche)', kind: 'text', placeholder: 'default=Flur' },
			{ key: 'roomChips', label: 'Raumauswahl (Knopf neben „Saugen“)', kind: 'select', options: opt(['ja', 'An'], ['nein', 'Aus']) },
			{ key: 'photo', label: 'Produktfoto (eigenes Bild, statt Zeichnung)', kind: 'photo' },
			{ key: 'photoMode', label: 'Foto-Anordnung', kind: 'select', options: opt(['', 'Statt Symbol'], ['hinter', 'Groß hinter den Knöpfen']) },
			{ key: 'photoSize', label: 'Fotogröße', kind: 'range', min: 30, max: 250, step: 5, def: 100, unit: '%', show: (p) => !!p.photo },
			{ key: 'photoX', label: 'Foto links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoY', label: 'Foto oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoOpacity', label: 'Foto-Deckkraft', kind: 'range', min: 15, max: 100, step: 5, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'btnCol', label: 'Knöpfe untereinander (rechts)', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnFree', label: 'Knöpfe frei anordnen', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnX', label: 'Knöpfe links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnY', label: 'Knöpfe oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnW', label: 'Knöpfe Breite', kind: 'range', min: 30, max: 100, step: 5, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' }
		],
		component: Robot
	},
	mower: {
		type: 'mower', group: 'Steuerung', name: 'Rasenmäher', description: 'Mähroboter: Status, Akku, Mähen/Pause/Station',
		icon: 'M3 15h14l3-4h1M5 19a2 2 0 1 0 0-4a2 2 0 1 0 0 4M17 19a2 2 0 1 0 0-4a2 2 0 1 0 0 4M7 15V9h6l2 6', size: { w: 400, h: 170 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Mähroboter', kind: 'entity', domains: ['lawn_mower'] },
			{ key: 'batteryEntity', label: 'Akku-Sensor', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'chargingEntity', label: 'Lädt gerade (optional, z. B. binary_sensor …ladevorgang)', kind: 'entity', domains: ['binary_sensor', 'sensor'], optional: true },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'photo', label: 'Produktfoto (eigenes Bild, statt Zeichnung)', kind: 'photo' },
			{ key: 'photoMode', label: 'Foto-Anordnung', kind: 'select', options: opt(['', 'Statt Symbol'], ['hinter', 'Groß hinter den Knöpfen']) },
			{ key: 'photoSize', label: 'Fotogröße', kind: 'range', min: 30, max: 250, step: 5, def: 100, unit: '%', show: (p) => !!p.photo },
			{ key: 'photoX', label: 'Foto links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoY', label: 'Foto oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoOpacity', label: 'Foto-Deckkraft', kind: 'range', min: 15, max: 100, step: 5, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'btnCol', label: 'Knöpfe untereinander (rechts)', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnFree', label: 'Knöpfe frei anordnen', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnX', label: 'Knöpfe links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnY', label: 'Knöpfe oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnW', label: 'Knöpfe Breite', kind: 'range', min: 30, max: 100, step: 5, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' }
		],
		component: Robot
	},
	media: {
		type: 'media', group: 'Steuerung', name: 'Musik / Medien', description: 'Cover, Titel, Play/Pause und Lautstärke – beim Spotify-Player auch ♥ und Bibliothek',
		icon: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0', size: { w: 480, h: 150 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Mediaplayer', kind: 'entity', domains: ['media_player'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' }
		],
		component: Media
	},
	multimedia: {
		type: 'multimedia', group: 'Steuerung', name: 'Multimedia', description: 'Mehrere Lautsprecher/Räume: Cover, Titel, Steuerung, Lautstärke, Spotify-Favoriten auf Gerät X abspielen',
		icon: 'M4 6h16v10H4zM8 20h8M12 16v4M10 9v4l3.5-2z', size: { w: 640, h: 360 },
		defaults: { name: '', favorites: 'Chillout, Weihnachtsmusik, Deutschrap, Mein Mix', source: 'Spotify', alexaLang: 'de' },
		fields: [
			{ key: 'entity', label: 'Gerät 1 (Hauptgerät)', kind: 'entity', domains: ['media_player'] },
			{ key: 'player2Entity', label: 'Gerät 2', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player3Entity', label: 'Gerät 3', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player4Entity', label: 'Gerät 4', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player5Entity', label: 'Gerät 5', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player6Entity', label: 'Gerät 6', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'labels', label: 'Eigene Namen (mit Komma, in Reihenfolge)', kind: 'text', placeholder: 'z. B. Wohnzimmer, Schlafzimmer, Überall' },
			{ key: 'name', label: 'Überschrift', kind: 'text', placeholder: 'Multimedia' },
			{ key: 'favorites', label: 'Favoriten (mit Komma; „Name=Suche“, „@TuneIn“ für andere Quelle)', kind: 'text', placeholder: 'Chillout, Radio=Radio Bob@TuneIn' },
			{ key: 'source', label: 'Musikdienst für Echo', kind: 'select', options: opt(['Spotify', 'Spotify'], ['Amazon Music', 'Amazon Music'], ['TuneIn', 'TuneIn'], ['Apple Music', 'Apple Music'], ['Deezer', 'Deezer']) },
			{ key: 'alexaLang', label: 'Sprache der Echos', kind: 'select', options: opt(['de', 'Deutsch'], ['en', 'Englisch']) },
			{ key: 'spotifyEntity', label: 'Spotify-Konto (Integration „Spotify“, optional)', kind: 'entity', domains: ['media_player'], optional: true }
		],
		component: Multimedia
	},
	spotify: {
		type: 'spotify', group: 'Steuerung', name: 'Spotify-Bibliothek', description: 'Eigene Playlists, Lieblingssongs, Hörbücher und Suche – tippen spielt auf dem gewählten Lautsprecher',
		icon: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M7 9.5c3.5-1 7-.6 10 1M7.5 12.8c3-.8 6-.4 8.5 1M8 15.8c2.4-.6 4.7-.3 6.7.8', size: { w: 640, h: 480 },
		defaults: { title: '', start: 'playlists' },
		fields: [
			{ key: 'spotifyEntity', label: 'Spotify-Konto (Integration „Spotify“)', kind: 'entity', domains: ['media_player'] },
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'Spotify' },
			{ key: 'geraet', label: 'Standard-Lautsprecher (Name wie bei Spotify, optional)', kind: 'text', placeholder: 'z. B. ECHO-SHOW8-WZ' },
			{ key: 'start', label: 'Start-Bereich', kind: 'select', options: opt(['playlists', 'Playlists'], ['lieblinge', 'Lieblingssongs'], ['hoerbuecher', 'Hörbücher'], ['weiter', 'Weiterhören'], ['suche', 'Suche']) }
		],
		component: SpotifyBibliothek
	},
	medienraeume: {
		type: 'medienraeume', group: 'Steuerung', name: 'Medien-Räume', description: 'Alle Lautsprecher und Gruppen: was läuft, Lautstärke, Stumm',
		icon: 'M4 5h16M4 12h16M4 19h16M7 3v4M15 10v4M10 17v4', size: { w: 480, h: 360 },
		defaults: { title: '', hideOffline: 'nein' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'Räume & Lautsprecher' },
			{ key: 'player1Entity', label: 'Lautsprecher 1', kind: 'entity', domains: ['media_player'] },
			{ key: 'player2Entity', label: 'Lautsprecher 2', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player3Entity', label: 'Lautsprecher 3', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player4Entity', label: 'Lautsprecher 4', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player5Entity', label: 'Lautsprecher 5', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player6Entity', label: 'Lautsprecher 6', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player7Entity', label: 'Lautsprecher 7', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'player8Entity', label: 'Lautsprecher 8', kind: 'entity', domains: ['media_player'], optional: true },
			{ key: 'labels', label: 'Eigene Namen (mit Komma, in Reihenfolge)', kind: 'text' },
			{ key: 'hideOffline', label: 'Offline-Geräte ausblenden', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) }
		],
		component: MedienRaeume
	},
	alexa: {
		type: 'alexa', group: 'Steuerung', name: 'Alexa', description: 'Echo: Durchsagen, Musik, Lautstärke, nächster Wecker und Timer',
		icon: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M8 15c1 1 2.4 1.5 4 1.5s3-.5 4-1.5', size: { w: 480, h: 230 },
		defaults: { name: '', phrases: 'Essen ist fertig, Bitte runterkommen, Gute Nacht' },
		fields: [
			{ key: 'entity', label: 'Echo (Mediaplayer)', kind: 'entity', domains: ['media_player'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'z. B. Küche' },
			{ key: 'phrases', label: 'Schnell-Durchsagen (mit Komma)', kind: 'text', placeholder: 'Essen ist fertig, Gute Nacht' },
			{ key: 'alarmEntity', label: 'Wecker-Sensor (leer = automatisch)', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'timerEntity', label: 'Timer-Sensor (leer = automatisch)', kind: 'entity', domains: ['sensor'], optional: true }
		],
		component: Alexa
	},
	assist: {
		type: 'assist', group: 'Steuerung', name: 'Sprachassistent', description: 'Fragen und Befehle an Home Assistant – mit Claude als Agent',
		icon: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3', size: { w: 480, h: 300 },
		defaults: { name: 'Assistent', agent: '', speak: 'ja', suggestions: 'Mach das Licht im Wohnzimmer an, Wie warm ist es draußen?, Schließ alle Rollos' },
		fields: [
			{ key: 'agent', label: 'Gesprächsagent', kind: 'agent' },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'suggestions', label: 'Vorschläge (mit Komma)', kind: 'text', multiline: true },
			{ key: 'speak', label: 'Antwort vorlesen', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) }
		],
		component: Assist
	},
	flow: {
		type: 'flow', group: 'Steuerung', name: 'Flow starten', description: 'Knopf, der einen Ablauf in Node-RED, n8n o. Ä. startet und die Antwort zeigt',
		icon: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z', size: { w: 200, h: 200 }, defaults: { hook: '', name: 'Flow starten', icon: 'blitz', color: 'lila', confirm: 'nein', value: '', reply: 'ja' },
		fields: [
			{ key: 'hook', label: 'Webhook (Verwaltung → Automationen)', kind: 'webhook' },
			{ key: 'name', label: 'Beschriftung', kind: 'text' },
			{ key: 'value', label: 'Mitgesendeter Wert (optional)', kind: 'text', placeholder: 'z. B. gute-nacht' },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: ICON_OPTIONS },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS },
			{ key: 'confirm', label: 'Sicherheitsabfrage', kind: 'select', options: opt(['nein', 'Nein – sofort'], ['ja', 'Ja – zweimal tippen']) },
			{ key: 'reply', label: 'Antwort des Flows anzeigen', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) }
		],
		component: Flow
	},
	lock: {
		type: 'lock', group: 'Steuerung', name: 'Schloss & Tor', description: 'Türschloss (nur Anzeige) oder Garagentor in 3D – Tor öffnen nur mit Bestätigung',
		icon: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', size: { w: 360, h: 180 }, defaults: { name: '', confirm: 'oeffnen' },
		fields: [
			{ key: 'entity', label: 'Schloss oder Tor', kind: 'entity', domains: ['lock', 'cover'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'z. B. Haustür, Garage' },
			{ key: 'confirm', label: 'Sicherheitsabfrage (nur Tore)', kind: 'select', options: opt(['oeffnen', 'Beim Öffnen'], ['immer', 'Immer'], ['nie', 'Nie']), show: (p) => !String(p.entity ?? '').startsWith('lock.') }
		],
		component: Lock
	},
	alarm: {
		type: 'alarm', group: 'Steuerung', name: 'Alarmanlage', description: 'Scharf/unscharf mit Modi und Ziffernblock, blinkt bei Alarm',
		icon: 'M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z', size: { w: 380, h: 300 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Alarmanlage', kind: 'entity', domains: ['alarm_control_panel'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' }
		],
		component: Alarm
	},
	cover: {
		type: 'cover', group: 'Steuerung', name: 'Rollo', description: 'Fenster mit fahrendem Behang, hoch/stopp/runter',
		icon: 'M3 3h18M4 3v14h16V3M4 7.5h16M4 12h16M12 17v4', size: { w: 320, h: 170 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Rollo oder Rollo-Gruppe', kind: 'entity', domains: ['cover', 'gruppe'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'look', label: 'Stil', kind: 'select', options: opt(['', 'Wie im Design'], ['fenster', 'Fenster'], ['kachel', 'Kachel'], ['kompakt', 'Kompakt'], ['ohnebild', 'Ohne Bild'], ['kompaktohne', 'Kompakt ohne Bild']) },
			{ key: 'icon', label: 'Symbol links', kind: 'select', options: [{ value: '', label: 'Kein Symbol' }, ...ICON_OPTIONS], show: (p) => p.look !== 'fenster' },
			{ key: 'btnStil', label: 'Aussehen der Knöpfe', kind: 'select', options: opt(['', 'Automatisch'], ['pfeile', 'Pfeile'], ['worte', 'Wie beim Saugroboter']) },
			{ key: 'btnCol', label: 'Knöpfe untereinander (rechts)', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']), show: (p) => p.look !== 'kachel' || p.btnFree === 'ja' },
			{ key: 'btnFree', label: 'Knöpfe frei anordnen', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnX', label: 'Knöpfe links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnY', label: 'Knöpfe oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnW', label: 'Knöpfe Breite', kind: 'range', min: 30, max: 100, step: 5, def: 50, unit: '%', show: (p) => p.btnFree === 'ja' }
		],
		component: Cover
	},
	climate: {
		type: 'climate', group: 'Steuerung', name: 'Thermostat', description: 'Ring mit Ist-/Solltemperatur, Plus/Minus',
		icon: ICONS.thermo, size: { w: 280, h: 210 }, defaults: { name: '' },
		fields: [
			{ key: 'entity', label: 'Thermostat', kind: 'entity', domains: ['climate'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' }
		],
		component: Climate
	},

	// ---------- Energie ----------
	familie: {
		type: 'familie', group: 'Info', name: 'Familien-Board', description: 'Aufgaben als Spiel: XP fair nach Alter, Level, Tages-Serien, Abzeichen und gemeinsames Team-Ziel',
		icon: 'M9 7a3 3 0 1 0 0-.01M17 9a2 2 0 1 0 0-.01M3 20a6 6 0 0 1 12 0M15 20a4 4 0 0 1 6-3.5', size: { w: 760, h: 420 }, defaults: { title: 'Heute zu tun' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }],
		component: Familie
	},
	meinwecker: {
		type: 'meinwecker', group: 'Info', name: 'Mein Wecker', description: 'Fürs Kinder-Tablet: nächster Wecker der zugeordneten Person groß, antippen zum Stellen (klingelt auf ihrem Echo)',
		icon: 'M12 21a8 8 0 1 0 0-16a8 8 0 0 0 0 16zM12 9v4l2 2M5 3 2 6M22 6l-3-3', size: { w: 360, h: 260 }, defaults: { title: 'Mein Wecker' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }],
		component: MeinWecker
	},
	essensplan: {
		type: 'essensplan', group: 'Info', name: 'Essensplan', description: 'Was es die nächsten Tage gibt – direkt am Tablet eintragen',
		icon: 'M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 2-2 6 0 8v10', size: { w: 420, h: 360 }, defaults: { title: 'Essensplan', tage: '7' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'tage', label: 'Tage', kind: 'select', options: opt(['3', '3 Tage'], ['5', '5 Tage'], ['7', '7 Tage']) }
		],
		component: Essensplan
	},
	glutverlauf: {
		type: 'glutverlauf', group: 'Info', name: 'Glutwerk: Verlauf', description: 'Grill-Zeitplan als Diagramm: Soll- und Isttemperatur beider Kammern und alle Kernfühler',
		icon: 'M3 3v18h18M7 16V9h5v3h5V8', size: { w: 900, h: 440 }, defaults: { farbeA: 'orange', farbeB: 'tuerkis', kernFarbe: 'lila', zeitraum: '0' },
		fields: [
			{ key: 'kammerAEntity', label: 'Temperatur Kammer 1', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'kammerBEntity', label: 'Temperatur Kammer 2', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'farbeA', label: 'Farbe Kammer 1', kind: 'select', options: GLUT_FARBEN },
			{ key: 'farbeB', label: 'Farbe Kammer 2', kind: 'select', options: GLUT_FARBEN },
			{ key: 'fuehler', label: 'Kernfühler als Kurven', kind: 'select', options: opt(['', 'An'], ['nein', 'Aus']) },
			{ key: 'kernFarbe', label: 'Farbe des ersten Kernfühlers', kind: 'select', options: GLUT_FARBEN, show: (p) => p.fuehler !== 'nein' },
			{ key: 'zeitraum', label: 'Zeitachse beim Start', kind: 'select', options: opt(['0', 'Ganzer Plan'], ['1', '1 Stunde'], ['3', '3 Stunden'], ['6', '6 Stunden'], ['12', '12 Stunden']) },
			{ key: 'zeitwahl', label: 'Knöpfe für die Zeitachse', kind: 'select', options: opt(['', 'An'], ['nein', 'Aus']) }
		],
		component: GlutVerlauf
	},
	glutkammer: {
		type: 'glutkammer', group: 'Info', name: 'Glutwerk: Kammer', description: 'Eine Grillkammer: Ist, Soll laut Zeitplan, Abweichung und nächster Schritt',
		icon: ICONS.flamme, size: { w: 290, h: 260 }, defaults: { kammer: 'a', toleranz: 10, color: 'orange', kernFarbe: 'lila' },
		fields: [
			{ key: 'kammer', label: 'Kammer', kind: 'select', options: opt(['a', 'Kammer 1'], ['b', 'Kammer 2']) },
			{ key: 'entity', label: 'Temperatur', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'toleranz', label: 'Erlaubte Abweichung (nur ohne Sollbereich)', kind: 'range', min: 0, max: 30, step: 1, def: 10, unit: '°' },
			{ key: 'color', label: 'Farbe', kind: 'select', options: GLUT_FARBEN },
			{ key: 'kernBogen', label: 'Kernfühler als innere Halbkreise', kind: 'select', options: opt(['', 'An'], ['nein', 'Aus']) },
			{ key: 'kernFarbe', label: 'Farbe des ersten Kernfühlers', kind: 'select', options: GLUT_FARBEN, show: (p) => p.kernBogen !== 'nein' },
			{ key: 'zahlFarbe', label: 'Farbe der Zahlen', kind: 'select', options: opt(['', 'Wie der Halbkreis'], ['nein', 'Schriftfarbe']) }
		],
		component: GlutKammer
	},
	glutablauf: {
		type: 'glutablauf', group: 'Info', name: 'Glutwerk: Ablauf', description: 'Alle Schritte des Grill-Zeitplans, der laufende hervorgehoben',
		icon: 'M10 6h11M10 12h11M10 18h11M4 6h.01M4 12h.01M4 18h.01', size: { w: 420, h: 440 }, defaults: { farbeA: 'orange', farbeB: 'tuerkis' },
		fields: [
			{ key: 'timerEntity', label: 'Timer statt Zeitplan im manuellen Modus', kind: 'entity', domains: ['timer'], optional: true },
			{ key: 'farbeA', label: 'Farbe Kammer 1', kind: 'select', options: GLUT_FARBEN },
			{ key: 'farbeB', label: 'Farbe Kammer 2', kind: 'select', options: GLUT_FARBEN }
		],
		component: GlutAblauf
	},
	glutrezept: {
		type: 'glutrezept', group: 'Info', name: 'Glutwerk: Rezept', description: 'Zutaten und Zubereitung des aktiven Grill-Plans',
		icon: 'M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM9 8h6M9 12h6M9 16h4', size: { w: 420, h: 440 }, defaults: {},
		fields: [],
		component: GlutRezept
	},
	glutrezepte: {
		type: 'glutrezepte', group: 'Steuerung', name: 'Glutwerk: Rezeptliste', description: 'Rezepte antippen und direkt starten: sofort oder passend zur Essenszeit',
		icon: 'M10 6h11M10 12h11M10 18h11M4 4l3 2-3 2zM4 10l3 2-3 2zM4 16l3 2-3 2z', size: { w: 480, h: 520 }, defaults: { auswahl: 'alle', color: 'orange' },
		fields: [
			{ key: 'auswahl', label: 'Anzeigen', kind: 'select', options: opt(['alle', 'Alle Rezepte'], ['favoriten', 'Nur Favoriten']) },
			{ key: 'color', label: 'Farbe', kind: 'select', options: GLUT_FARBEN }
		],
		component: GlutRezepte
	},
	glutmanuell: {
		type: 'glutmanuell', group: 'Steuerung', name: 'Glutwerk: Manuell', description: 'Solltemperaturen der Kammern und aktiven Kernfühler und Grill-Timer direkt am Tablet einstellen, ohne Zeitplan',
		icon: ICONS.flamme, size: { w: 604, h: 420 }, defaults: { farbeA: 'orange', farbeB: 'tuerkis' },
		fields: [
			{ key: 'kammerAEntity', label: 'Temperatur Kammer 1', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'kammerBEntity', label: 'Temperatur Kammer 2', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'timerEntity', label: 'Timer', kind: 'entity', domains: ['timer'], optional: true },
			{ key: 'farbeA', label: 'Farbe Kammer 1', kind: 'select', options: GLUT_FARBEN },
			{ key: 'farbeB', label: 'Farbe Kammer 2', kind: 'select', options: GLUT_FARBEN }
		],
		component: GlutManuell
	},
	einkaufszettel: {
		type: 'einkaufszettel', group: 'Info', name: 'Einkaufszettel', description: 'Abhaken und ergänzen – in der Android-App auch ohne Verbindung, gleicht später ab',
		icon: 'M6 6h15l-1.5 9h-12zM6 6L5 3H2M9 20a1 1 0 1 0 0-.01M18 20a1 1 0 1 0 0-.01', size: { w: 360, h: 520 }, defaults: { title: '', color: 'gruen' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'leer = Einkaufszettel' },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Einkaufszettel
	},
	topliste: {
		type: 'topliste', group: 'Info', name: 'Top-10-Liste', description: 'Automatisch: Geräte mit den niedrigsten Akkuständen oder alle anstehenden Updates',
		icon: 'M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1', size: { w: 400, h: 440 },
		defaults: { mode: 'akku', title: '', count: 10, below: 100, exclude: '' },
		fields: [
			{ key: 'mode', label: 'Liste', kind: 'select', options: opt(['akku', 'Niedrigste Akkustände'], ['updates', 'Anstehende Updates']) },
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'leer = Name der Liste' },
			{ key: 'count', label: 'Anzahl Einträge', kind: 'range', min: 3, max: 20, step: 1, def: 10 },
			{ key: 'below', label: 'Nur Akkus unter', kind: 'range', min: 5, max: 100, step: 5, def: 100, unit: '%', show: (p) => p.mode !== 'updates' },
			{ key: 'exclude', label: 'Ausblenden (Teil von Name oder Entität, mit Komma)', kind: 'text', placeholder: 'z. B. Handy, sensor.tablet' }
		],
		component: Topliste
	},
	verlassen: {
		type: 'verlassen', group: 'Steuerung', name: 'Haus verlassen', description: 'Was ist noch offen oder an? Ein Tipp schaltet aus, startet ein Skript und schärft die Alarmanlage',
		icon: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', size: { w: 420, h: 360 }, defaults: { title: '', auto: 'ja', lichter: 'alle', exclude: '' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'Haus verlassen' },
			{ key: 'auto', label: 'Fenster, Türen, Tore und Schlösser', kind: 'select', options: opt(['ja', 'Automatisch alle prüfen'], ['nein', 'Nur unten gewählte']) },
			{ key: 'lichter', label: 'Lichter', kind: 'select', options: opt(['alle', 'Alle Lichter im Haus'], ['liste', 'Nur unten gewählte']) },
			{ key: 'extra1Entity', label: 'Zusätzlich prüfen 1 (Schalter, Steckdose, Musik …)', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'extra2Entity', label: 'Zusätzlich prüfen 2', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'extra3Entity', label: 'Zusätzlich prüfen 3', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'extra4Entity', label: 'Zusätzlich prüfen 4', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'extra5Entity', label: 'Zusätzlich prüfen 5', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'extra6Entity', label: 'Zusätzlich prüfen 6', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'extra7Entity', label: 'Zusätzlich prüfen 7', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'extra8Entity', label: 'Zusätzlich prüfen 8', kind: 'entity', domains: VERLASSEN_EXTRA, optional: true },
			{ key: 'exclude', label: 'Ausblenden (Teil von Name oder Entität, mit Komma)', kind: 'text', placeholder: 'z. B. Kühlschrank, light.aquarium' },
			{ key: 'aktionEntity', label: 'Beim Gehen starten (Skript, Szene, Knopf)', kind: 'entity', domains: ['script', 'scene', 'button', 'input_button'], optional: true },
			{ key: 'alarmEntity', label: 'Alarmanlage scharf schalten (abwesend)', kind: 'entity', domains: ['alarm_control_panel'], optional: true }
		],
		component: Verlassen
	},
	geraete: {
		type: 'geraete', group: 'Info', name: 'Gerätestatus', description: 'Waschmaschine, Trockner, Spülmaschine aus dem Geräte-Wächter: läuft, Restzeit, fertig',
		icon: 'M4 3h16v18H4zM4 7h16M7 5h.01M10 5h.01M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8', size: { w: 420, h: 220 }, defaults: { title: 'Geräte', entity: '', leer: 'zeigen', farbeLaeuft: 'orange', farbeFertig: 'gruen', blinken: 'ja', farbeVerlauf: 'tuerkis' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'entity', label: 'Nur dieses Gerät (Leistungssensor aus dem Geräte-Wächter, leer = alle)', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'leer', label: 'Wenn nichts läuft', kind: 'select', options: opt(['zeigen', 'Hinweis „Alles ruhig“'], ['alle', 'Alle Geräte zeigen (auch aus)'], ['verbergen', 'Widget ausblenden']) },
			{ key: 'farbeLaeuft', label: 'Farbe, wenn es läuft', kind: 'select', options: opt(['', 'Keine'], ['orange', 'Orange'], ['bernstein', 'Bernstein'], ['gelb', 'Gelb'], ['blau', 'Blau'], ['tuerkis', 'Türkis'], ['lila', 'Lila']) },
			{ key: 'farbeFertig', label: 'Farbe, wenn fertig', kind: 'select', options: opt(['', 'Keine'], ['gruen', 'Grün'], ['tuerkis', 'Türkis'], ['blau', 'Blau'], ['gelb', 'Gelb'], ['lila', 'Lila'], ['rot', 'Rot']) },
			{ key: 'farbRand', label: 'Farbiger Rand', kind: 'select', options: opt(['', 'Wie „Rahmen“'], ['ja', 'An'], ['nein', 'Aus']) },
			{ key: 'verlaufWeich', label: 'Weiche Kanten', kind: 'range', min: 0, max: 100, step: 5, unit: '%', def: 40, show: (p) => p.farbRand === 'nein' || (p.farbRand !== 'ja' && (p.kartenRahmen === 'ohne' || p.kartenRahmen === 'frei')) },
			{ key: 'blinken', label: 'Effekt, wenn fertig', kind: 'select', options: opt(['ja', 'Blinken'], ['verlauf', 'Farbverlauf'], ['nein', 'Keiner']) },
			{ key: 'farbeVerlauf', label: 'Zweite Farbe im Verlauf', kind: 'select', options: opt(['transparent', 'Transparent'], ['tuerkis', 'Türkis'], ['gruen', 'Grün'], ['blau', 'Blau'], ['lila', 'Lila'], ['gelb', 'Gelb'], ['orange', 'Orange'], ['rot', 'Rot']), show: (p) => p.blinken === 'verlauf' },
			{ key: 'verlaufStaerke', label: 'Stärke des Verlaufs', kind: 'range', min: 10, max: 100, step: 2, unit: '%', def: 42, show: (p) => p.blinken === 'verlauf' },
			{ key: 'verlaufBreite', label: 'Breite der Farbwelle', kind: 'range', min: 50, max: 300, step: 10, unit: '%', def: 150, show: (p) => p.blinken === 'verlauf' },
			{ key: 'verlaufRichtung', label: 'Richtung des Verlaufs', kind: 'select', options: opt(['quer', 'Seitlich'], ['schraeg', 'Schräg'], ['hoch', 'Von oben']), show: (p) => p.blinken === 'verlauf' },
			{ key: 'blinkDauer', label: 'Dauer eines Durchgangs', kind: 'range', min: 1, max: 20, step: 0.5, unit: 's', def: 3, show: (p) => p.blinken !== 'nein' },
			{ key: 'blinkPause', label: 'Pause danach', kind: 'range', min: 0, max: 60, step: 1, unit: 's', def: 4, show: (p) => p.blinken !== 'nein' }
		],
		component: Geraete
	},
	hardware: {
		type: 'hardware', group: 'Info', name: 'Server-Hardware', description: 'CPU, Speicher, Platte, Netz und Temperatur – ViuCore-Rechner, Home-Assistant-Host, NAS, FRITZ!Box … einzeln oder alle als Übersicht mit Ampel',
		icon: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01', size: { w: 520, h: 300 }, defaults: { title: 'Server', anzeige: 'alles', zeitraum: '10' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'system', label: 'System', kind: 'hwsystem', show: (p) => p.anzeige !== 'uebersicht' },
			{ key: 'anzeige', label: 'Anzeige', kind: 'select', options: opt(['uebersicht', 'Alle Systeme (Übersicht)'], ['alles', 'Alles auf einen Blick'], ['cpu', 'Prozessor'], ['ram', 'Arbeitsspeicher'], ['platte', 'Festplatte'], ['queue', 'Platten-Warteschlange'], ['netz', 'Netzwerk'], ['temp', 'Temperatur']) },
			{ key: 'zeitraum', label: 'Verlauf', kind: 'select', options: opt(['10', '10 Minuten'], ['60', '1 Stunde'], ['24h', '24 Stunden']) }
		],
		component: Hardware,
		detail: (p) => (p.anzeige === 'uebersicht' ? null : { titel: String(p.title ?? ''), hardware: { system: String(p.system ?? ''), anzeige: String(p.anzeige ?? 'alles') } })
	},
	familienkalender: {
		type: 'familienkalender', group: 'Info', name: 'Familienkalender', description: 'Termine der Familie in Personenfarben – Woche, Monat oder Liste, direkt am Tablet eintragen',
		icon: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18M7 14h4M7 18h7', size: { w: 900, h: 460 }, defaults: { title: 'Familienkalender', ansicht: 'woche', tage: '14' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'ansicht', label: 'Ansicht', kind: 'select', options: opt(['woche', 'Woche'], ['monat', 'Monat'], ['liste', 'Liste']) },
			{ key: 'tage', label: 'Liste: Zeitraum', kind: 'select', options: opt(['7', '1 Woche'], ['14', '2 Wochen'], ['31', '1 Monat']) },
			{ key: 'kalender', label: 'Dazu aus Home Assistant', kind: 'entity', domains: ['calendar'], optional: true },
			{ key: 'kalender2', label: 'Dazu aus Home Assistant 2', kind: 'entity', domains: ['calendar'], optional: true }
		],
		component: Familienkalender
	},
	fotorahmen: {
		type: 'fotorahmen', group: 'Basis', name: 'Fotorahmen', description: 'Eigene Fotos, Immich, Synology Photos, Google Fotos oder OneDrive – Vollbild, Karussell, Fotostapel, Collage oder Pinnwand, ideal als Bildschirmschoner',
		icon: 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-.01M21 17l-5-5-8 7', size: { w: 1280, h: 800 }, defaults: { quelle: 'viucore', ansicht: 'vollbild', einpassen: 'ganz', hintergrund: 'unscharf', intervall: '20', effekt: 'kenburns', reihenfolge: 'zufall', uhr: 'ja', rahmen: 'nein', wand: 'kork', gross: '15', pause: '6', notizen: 'ja', karte: 'polaroid', weichGrad: '7' },
		fields: [
			{ key: 'quelle', label: 'Fotos aus', kind: 'select', options: opt(['viucore', 'ViuCore-Album (Verwaltung → Fotos)'], ['immich', 'Immich-Album'], ['synology', 'Synology Photos'], ['google', 'Google Fotos'], ['onedrive', 'OneDrive']) },
			{ key: 'ansicht', label: 'Ansicht', kind: 'select', options: opt(['vollbild', 'Vollbild'], ['karussell', 'Karussell'], ['stapel', 'Fotostapel (Sofortbilder)'], ['collage', 'Collage (3 Bilder)'], ['pinnwand', 'Pinnwand (ein Foto wird groß)']) },
			{ key: 'wand', label: 'Pinnwand', kind: 'select', options: opt(['kork', 'Kork'], ['hell', 'Hell (Stoff)'], ['dunkel', 'Dunkel (Filz)'], ['transparent', 'Durchsichtig (Seitenhintergrund)']), show: (p) => p.ansicht === 'pinnwand' },
			{ key: 'karte', label: 'Fotos als', kind: 'select', options: opt(['polaroid', 'Polaroid mit Notiz'], ['foto', 'Nur Foto (angepinnt)']), show: (p) => p.ansicht === 'pinnwand' },
			{ key: 'gross', label: 'Groß zeigen für', kind: 'select', options: opt(['8', '8 Sekunden'], ['15', '15 Sekunden'], ['30', '30 Sekunden'], ['60', '1 Minute']), show: (p) => p.ansicht === 'pinnwand' },
			{ key: 'pause', label: 'Pause dazwischen', kind: 'select', options: opt(['3', '3 Sekunden'], ['6', '6 Sekunden'], ['15', '15 Sekunden'], ['30', '30 Sekunden']), show: (p) => p.ansicht === 'pinnwand' },
			{ key: 'notizen', label: 'Notizen unter den Fotos', kind: 'select', options: opt(['ja', 'Ja (Verwaltung → Fotos → Notizen)'], ['nein', 'Nein']), show: (p) => p.ansicht === 'pinnwand' || p.ansicht === 'stapel' },
			{ key: 'einpassen', label: 'Bild', kind: 'select', options: opt(['ganz', 'Ganz zeigen (nichts abgeschnitten)'], ['fuellen', 'Bildschirm füllen (schneidet Ränder ab)']), show: (p) => !p.ansicht || p.ansicht === 'vollbild' || p.ansicht === 'collage' },
			{ key: 'hintergrund', label: 'Hintergrund', kind: 'select', options: opt(['unscharf', 'Foto unscharf dahinter'], ['dunkel', 'Dunkel']), show: (p) => p.einpassen !== 'fuellen' || p.ansicht === 'karussell' || p.ansicht === 'stapel' },
			{ key: 'intervall', label: 'Wechsel alle', kind: 'select', options: opt(['10', '10 Sekunden'], ['20', '20 Sekunden'], ['30', '30 Sekunden'], ['60', '1 Minute'], ['300', '5 Minuten']), show: (p) => p.ansicht !== 'pinnwand' },
			{ key: 'effekt', label: 'Übergang', kind: 'select', options: opt(['kenburns', 'Überblenden + langsam heranfahren'], ['zoom', 'Sanft heranzoomen'], ['gleiten', 'Hereingleiten'], ['blend', 'Nur überblenden']), show: (p) => !p.ansicht || p.ansicht === 'vollbild' },
			{ key: 'reihenfolge', label: 'Reihenfolge', kind: 'select', options: opt(['zufall', 'Zufällig'], ['reihe', 'Der Reihe nach']) },
			{ key: 'uhr', label: 'Uhrzeit einblenden', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) },
			{ key: 'wetterEntity', label: 'Wetter einblenden (optional)', kind: 'entity', domains: ['weather'] },
			{ key: 'rahmen', label: 'Kanten', kind: 'select', options: opt(['nein', 'Randlos'], ['ja', 'Runde Ecken mit Schatten'], ['weich', 'Weiche Kanten (laufen aus)']), show: (p) => !p.ansicht || p.ansicht === 'vollbild' || p.ansicht === 'pinnwand' },
			{ key: 'weichGrad', label: 'Stärke der weichen Kanten', kind: 'select', options: opt(['3', 'Leicht'], ['7', 'Mittel'], ['12', 'Stark'], ['20', 'Sehr stark']), show: (p) => p.rahmen === 'weich' && (!p.ansicht || p.ansicht === 'vollbild' || p.ansicht === 'pinnwand') }
		],
		component: Fotorahmen
	},
	strompreis: {
		type: 'strompreis', group: 'Energie', name: 'Strompreis', description: 'Preis jetzt, Verlauf der nächsten Stunden und das günstigste Zeitfenster (aWATTar, Tibber, Nordpool, EPEX)',
		icon: 'M13 2 3 14h9l-1 8 10-12h-9z', size: { w: 520, h: 260 }, defaults: { title: 'Strompreis', hours: '2', span: '24' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'hours', label: 'Günstigstes Fenster', kind: 'select', options: opt(['1', '1 Stunde'], ['2', '2 Stunden'], ['3', '3 Stunden'], ['4', '4 Stunden']) },
			{ key: 'span', label: 'Zeitraum', kind: 'select', options: opt(['12', '12 Stunden'], ['24', '24 Stunden'], ['36', '36 Stunden']) }
		],
		component: Strompreis
	},
	energy: {
		type: 'energy', group: 'Energie', name: 'Energiefluss', description: 'Lichtpunkte fließen zwischen PV, Netz, Haus, Akku und Auto',
		icon: ICONS.blitz, size: { w: 640, h: 250 },
		defaults: { title: 'Energie jetzt', gridSign: 'einspeisung', batterySign: 'laden', messkonzept: '', z2Sign: 'bezug' },
		fields: [
			{ key: 'pvEntity', label: 'PV-Leistung', kind: 'entity', domains: POWER, optional: true },
			{ key: 'gridEntity', label: 'Netz-Leistung', kind: 'entity', domains: POWER, optional: true },
			{ key: 'gridSign', label: 'Netz: positiver Wert bedeutet', kind: 'select', options: opt(['einspeisung', 'Einspeisung'], ['bezug', 'Bezug']) },
			{ key: 'batteryEntity', label: 'Akku-Leistung', kind: 'entity', domains: POWER, optional: true },
			{ key: 'batterySign', label: 'Akku: positiver Wert bedeutet', kind: 'select', options: opt(['laden', 'Laden'], ['entladen', 'Entladen']) },
			{ key: 'socEntity', label: 'Akku-Ladestand (%)', kind: 'entity', domains: POWER, optional: true },
			{ key: 'homeEntity', label: 'Hausverbrauch (leer = berechnen)', kind: 'entity', domains: POWER, optional: true },
			{ key: 'carEntity', label: 'Wallbox / Auto', kind: 'entity', domains: POWER, optional: true },
			{ key: 'messkonzept', label: 'Messkonzept', kind: 'select', options: opt(['', 'Ein Netzzähler'], ['mk8', 'Messkonzept 8 – Kaskade mit Wärmepumpe (Netz-Leistung = Z1)']) },
			{ key: 'z2Entity', label: 'Hauszähler Z2 – Leistung (leer = Haus und Wärmepumpe gemeinsam)', kind: 'entity', domains: POWER, optional: true, show: (p) => p.messkonzept === 'mk8' },
			{ key: 'z2Sign', label: 'Z2: positiver Wert bedeutet', kind: 'select', show: (p) => p.messkonzept === 'mk8', options: opt(['bezug', 'Bezug'], ['einspeisung', 'Einspeisung']) },
			{ key: 'title', label: 'Überschrift', kind: 'text' }
		],
		component: Energy
	},
	messkonzept8: {
		type: 'messkonzept8', group: 'Energie', name: 'Messkonzept 8', description: 'Kaskade mit Wärmepumpe: WP-Strom aus Netz und PV, Haushalt, Einspeisung und Kosten aus zwei Zählern',
		icon: 'M4 4h7v7H4zM13 13h7v7h-7zM11 7.5h4.5V13M7.5 11v4.5H13', size: { w: 460, h: 400 },
		defaults: { title: '', zeitraum: 'heute', z1ImportEntity: '', z1ExportEntity: '', z2ImportEntity: '', z2ExportEntity: '', pvEntity: '', preisWp: '', preisHaus: '', verguetung: '' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'Messkonzept 8' },
			{ key: 'zeitraum', label: 'Zeitraum', kind: 'select', options: opt(['heute', 'Heute'], ['gestern', 'Gestern'], ['7d', 'Letzte 7 Tage'], ['30d', 'Letzte 30 Tage'], ['jahr', 'Letzte 12 Monate']) },
			{ key: 'z1ImportEntity', label: 'Z1 Netzanschluss (Wärmepumpe) – Bezug kWh', kind: 'entity', domains: SENSORS },
			{ key: 'z1ExportEntity', label: 'Z1 Netzanschluss – Einspeisung kWh', kind: 'entity', domains: SENSORS },
			{ key: 'z2ImportEntity', label: 'Z2 Haushalt – Bezug kWh', kind: 'entity', domains: SENSORS },
			{ key: 'z2ExportEntity', label: 'Z2 Haushalt – Einspeisung kWh', kind: 'entity', domains: SENSORS },
			{ key: 'pvEntity', label: 'PV-Ertrag gesamt kWh (optional, Zähler der PV-Module – nicht Wechselrichter-Ertrag, der enthält die Akku-Entladung)', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'preisWp', label: 'Preis Wärmepumpentarif (ct/kWh, optional)', kind: 'text', placeholder: 'z. B. 24,5' },
			{ key: 'preisHaus', label: 'Preis Haushaltstarif (ct/kWh, optional)', kind: 'text', placeholder: 'z. B. 32,9' },
			{ key: 'verguetung', label: 'Einspeisevergütung (ct/kWh, optional)', kind: 'text', placeholder: 'z. B. 8,2' }
		],
		component: Messkonzept8
	},
	battery: {
		type: 'battery', group: 'Energie', name: 'Akku', description: 'Ladestand als Gefäß mit animierter Flüssigkeit',
		icon: 'M4 7h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM22 11v2', size: { w: 360, h: 230 },
		defaults: { name: 'Hausakku', powerSign: 'laden' },
		fields: [
			{ key: 'entity', label: 'Ladestand (%)', kind: 'entity', domains: SENSORS },
			{ key: 'powerEntity', label: 'Lade-/Entladeleistung', kind: 'entity', domains: POWER, optional: true },
			{ key: 'powerSign', label: 'Positiver Wert bedeutet', kind: 'select', options: opt(['laden', 'Laden'], ['entladen', 'Entladen']) },
			{ key: 'name', label: 'Name', kind: 'text' }
		],
		component: Battery,
		detail: (p) => ({ titel: String(p.name ?? ''), reihen: reihen([p.entity, 'Ladestand'], [p.powerEntity, 'Leistung']) })
	},
	gauge: {
		type: 'gauge', group: 'Energie', name: 'Anzeige', description: 'Halbkreis für einen Wert, z. B. Autarkie oder Luftfeuchte',
		icon: 'M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0', size: { w: 260, h: 190 }, defaults: { name: '', min: '0', max: '100', color: 'gruen' },
		fields: [
			{ key: 'entity', label: 'Wert', kind: 'entity', domains: SENSORS },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'min', label: 'Minimum', kind: 'text', placeholder: '0' },
			{ key: 'max', label: 'Maximum', kind: 'text', placeholder: '100' },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Gauge,
		detail: (p) => ({ titel: String(p.name ?? ''), farbe: String(p.color ?? ''), reihen: reihen([p.entity, p.name]) })
	},
	gasflasche: {
		type: 'gasflasche', group: 'Energie', name: 'Gasflasche', description: 'Füllstand mit Verlauf, Verbrauch und geschätzter Reichweite',
		icon: 'M9 8V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4M12 5v3M9 8h6a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3zM6 14h12', size: { w: 360, h: 250 }, defaults: { name: '', kg: '11', tage: '30', warn: '20', color: 'blau' },
		fields: [
			{ key: 'entity', label: 'Füllstand in %', kind: 'entity', domains: SENSORS },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'kg', label: 'Gas bei voller Flasche (kg)', kind: 'text', placeholder: '11' },
			{ key: 'tage', label: 'Zeitachse beim Start', kind: 'select', options: opt(['1', '1 Tag'], ['7', '7 Tage'], ['30', '30 Tage'], ['90', '90 Tage'], ['365', '1 Jahr']) },
			{ key: 'zeitwahl', label: 'Knöpfe für die Zeitachse', kind: 'select', options: opt(['', 'An'], ['nein', 'Aus']) },
			{ key: 'warn', label: 'Rot ab (%)', kind: 'text', placeholder: '20' },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Gasflasche,
		detail: (p) => ({ titel: String(p.name ?? ''), farbe: String(p.color ?? ''), reihen: reihen([p.entity, p.name]), stufen: true })
	},
	chart: {
		type: 'chart', group: 'Energie', name: 'Verlauf', description: 'Diagramm, das sich selbst zeichnet, mit Min/Max',
		icon: 'M3 3v18h18M7 15l4-4 3 3 5-6', size: { w: 520, h: 220 }, defaults: { name: '', hours: '24', color: 'bernstein' },
		fields: [
			{ key: 'entity', label: 'Sensor', kind: 'entity', domains: SENSORS },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'hours', label: 'Zeitraum', kind: 'select', options: opt(['6', '6 Stunden'], ['12', '12 Stunden'], ['24', '24 Stunden'], ['48', '2 Tage'], ['168', '1 Woche']) },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Chart,
		detail: (p) => ({ titel: String(p.name ?? ''), farbe: String(p.color ?? ''), reihen: reihen([p.entity, p.name]) })
	},
	valuelist: {
		type: 'valuelist', group: 'Energie', name: 'Werteliste', description: 'Bis zu 6 Werte untereinander – Spritpreise, Pollen, Zähler …',
		icon: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', size: { w: 360, h: 280 }, defaults: { title: '', decimals: '1', labels: '', bars: 'nein', color: 'tuerkis' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'z. B. Spritpreise' },
			{ key: 'value1Entity', label: 'Wert 1', kind: 'entity', domains: ['sensor', 'number', 'input_number', 'counter'] },
			{ key: 'value2Entity', label: 'Wert 2', kind: 'entity', domains: ['sensor', 'number', 'input_number', 'counter'], optional: true },
			{ key: 'value3Entity', label: 'Wert 3', kind: 'entity', domains: ['sensor', 'number', 'input_number', 'counter'], optional: true },
			{ key: 'value4Entity', label: 'Wert 4', kind: 'entity', domains: ['sensor', 'number', 'input_number', 'counter'], optional: true },
			{ key: 'value5Entity', label: 'Wert 5', kind: 'entity', domains: ['sensor', 'number', 'input_number', 'counter'], optional: true },
			{ key: 'value6Entity', label: 'Wert 6', kind: 'entity', domains: ['sensor', 'number', 'input_number', 'counter'], optional: true },
			{ key: 'labels', label: 'Eigene Namen (mit Komma, in Reihenfolge)', kind: 'text', placeholder: 'z. B. Diesel, Super, E10' },
			{ key: 'decimals', label: 'Nachkommastellen', kind: 'select', options: opt(['0', 'keine'], ['1', '1'], ['2', '2'], ['3', '3']) },
			{ key: 'bars', label: 'Hervorhebung', kind: 'select', options: opt(['nein', 'Keine'], ['ja', 'Balken'], ['guenstig', 'Kleinsten Wert markieren']) },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: ValueList,
		detail: (p) => {
			const namen = String(p.labels ?? '').split(',').map((x) => x.trim());
			return { titel: String(p.title ?? ''), reihen: reihen(...[1, 2, 3, 4, 5, 6].map((i) => [p[`value${i}Entity`], namen[i - 1]] as [unknown, unknown])) };
		}
	},
	value: {
		type: 'value', group: 'Energie', name: 'Wert', description: 'Ein Sensorwert groß angezeigt',
		icon: 'M4 12h4l3-8 4 16 3-8h2', size: { w: 260, h: 120 }, defaults: { name: '', decimals: '1' },
		fields: [
			{ key: 'entity', label: 'Sensor', kind: 'entity', domains: ['sensor', 'binary_sensor', 'number', 'input_number', 'counter'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'leer = Name aus Home Assistant' },
			{ key: 'decimals', label: 'Nachkommastellen', kind: 'select', options: opt(['0', 'keine'], ['1', '1'], ['2', '2']) }
		],
		component: Value,
		detail: (p) => ({ titel: String(p.name ?? ''), reihen: reihen([p.entity, p.name]) })
	},

	vehicle: {
		type: 'vehicle', group: 'Energie', name: 'Fahrzeug', description: 'E-Auto (VW, Ford …): Akku, Reichweite, Laden, Schloss, Türen, Klima, Standort',
		icon: 'M5 17h14M3 17v-4l2-5h14l2 5v4M7 17v2M17 17v2M3 13h18', size: { w: 640, h: 260 },
		defaults: { name: '', brand: 'vw', paint: 'weiss', location: 'ja', prefix: '' },
		fields: [
			{ key: 'prefix', label: 'Suchbegriff für „Automatisch zuordnen“', kind: 'text', placeholder: 'z. B. id7, fordpass, Fahrgestellnummer' },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'z. B. ID.7' },
			{ key: 'photo', label: 'Produktfoto (eigenes Bild, statt Zeichnung)', kind: 'photo' },
			{ key: 'photoMode', label: 'Foto-Anordnung', kind: 'select', options: opt(['', 'Statt Symbol'], ['hinter', 'Groß hinter den Knöpfen']) },
			{ key: 'photoSize', label: 'Fotogröße', kind: 'range', min: 30, max: 250, step: 5, def: 100, unit: '%', show: (p) => !!p.photo },
			{ key: 'photoX', label: 'Foto links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoY', label: 'Foto oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'photoOpacity', label: 'Foto-Deckkraft', kind: 'range', min: 15, max: 100, step: 5, def: 100, unit: '%', show: (p) => !!p.photo && p.photoMode === 'hinter' },
			{ key: 'btnCol', label: 'Knöpfe untereinander (rechts)', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnFree', label: 'Knöpfe frei anordnen', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'btnX', label: 'Knöpfe links ↔ rechts', kind: 'range', min: 0, max: 100, step: 1, def: 50, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnY', label: 'Knöpfe oben ↕ unten', kind: 'range', min: 0, max: 100, step: 1, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'btnW', label: 'Knöpfe Breite', kind: 'range', min: 30, max: 100, step: 5, def: 100, unit: '%', show: (p) => p.btnFree === 'ja' },
			{ key: 'socEntity', label: 'Akku-Ladestand (%)', kind: 'entity', domains: SENSORS },
			{ key: 'rangeEntity', label: 'Reichweite', kind: 'entity', domains: SENSORS, optional: true },
			{ key: 'chargingEntity', label: 'Ladezustand', kind: 'entity', domains: ['binary_sensor', 'sensor', 'switch'], optional: true },
			{ key: 'powerEntity', label: 'Ladeleistung', kind: 'entity', domains: POWER, optional: true },
			{ key: 'timeEntity', label: 'Restzeit / Ladeende', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'plugEntity', label: 'Stecker', kind: 'entity', domains: ['binary_sensor', 'sensor'], optional: true },
			{ key: 'lockEntity', label: 'Schloss', kind: 'entity', domains: ['lock', 'binary_sensor'], optional: true },
			{ key: 'doorsEntity', label: 'Türen', kind: 'entity', domains: ['binary_sensor', 'sensor'], optional: true },
			{ key: 'windowsEntity', label: 'Fenster', kind: 'entity', domains: ['binary_sensor', 'sensor'], optional: true },
			{ key: 'climateEntity', label: 'Klima / Vorheizen', kind: 'entity', domains: ['climate', 'switch', 'button', 'input_boolean'], optional: true },
			{ key: 'tempEntity', label: 'Innentemperatur', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'odometerEntity', label: 'Kilometerstand', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'trackerEntity', label: 'Standort (optional)', kind: 'entity', domains: ['device_tracker', 'person'], optional: true },
			{ key: 'brand', label: 'Form', kind: 'select', options: opt(['vw', 'VW / Crossover'], ['ford', 'Ford / SUV'], ['andere', 'Andere']) },
			{ key: 'paint', label: 'Lackfarbe', kind: 'select', options: opt(['weiss', 'Weiß'], ['silber', 'Silber'], ['grau', 'Grau'], ['schwarz', 'Schwarz'], ['blau', 'Blau'], ['rot', 'Rot'], ['gruen', 'Grün'], ['gelb', 'Gelb']) },
			{ key: 'location', label: 'Standort anzeigen', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) }
		],
		component: Vehicle,
		autofill: vehicleAutofill
	},

	// ---------- Info ----------
	notice: {
		type: 'notice', group: 'Info', name: 'Hinweis', description: 'Erscheint nur bei Bedarf, z. B. „Garage offen“',
		icon: ICONS.warnung, size: { w: 440, h: 84 },
		defaults: { condition: 'an', value: '', text: 'Garage offen', sub: 'seit', icon: 'garage', color: 'rot', blink: 'ja', action: 'keine' },
		fields: [
			{ key: 'entity', label: 'Entität', kind: 'entity', domains: [] },
			{ key: 'condition', label: 'Anzeigen, wenn', kind: 'select', options: opt(['an', 'an / offen'], ['aus', 'aus / zu'], ['ueber', 'Wert über …'], ['unter', 'Wert unter …'], ['gleich', 'Zustand gleich …'], ['nicht', 'Zustand nicht …']) },
			{ key: 'value', label: 'Vergleichswert', kind: 'text', placeholder: 'nur für über/unter/gleich' },
			{ key: 'text', label: 'Text', kind: 'text' },
			{ key: 'sub', label: 'Zweite Zeile', kind: 'select', options: opt(['seit', 'Wie lange schon'], ['wert', 'Aktueller Wert'], ['kein', 'Keine']) },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: ICON_OPTIONS },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS },
			{ key: 'blink', label: 'Symbol blinkt', kind: 'select', options: opt(['nein', 'Nein'], ['ja', 'Ja']) },
			{ key: 'action', label: 'Knopf im Hinweis', kind: 'select', options: opt(['keine', 'Keiner'], ['ausschalten', 'Ausschalten'], ['schliessen', 'Schließen (Rollo/Tor)'], ['umschalten', 'Umschalten']) }
		],
		component: Notice
	},
	agenda: {
		type: 'agenda', group: 'Info', name: 'Termine', description: 'Nächste Termine aus bis zu 3 Kalendern, nach Tagen sortiert',
		icon: 'M3 4h18v18H3zM16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01', size: { w: 400, h: 420 }, defaults: { days: '7', title: 'Termine' },
		fields: [
			{ key: 'entity', label: 'Kalender', kind: 'entity', domains: ['calendar'] },
			{ key: 'calendar2Entity', label: 'Kalender 2', kind: 'entity', domains: ['calendar'], optional: true },
			{ key: 'calendar3Entity', label: 'Kalender 3', kind: 'entity', domains: ['calendar'], optional: true },
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'days', label: 'Zeitraum', kind: 'select', options: opt(['1', 'Heute'], ['3', '3 Tage'], ['7', '1 Woche'], ['14', '2 Wochen'], ['31', '1 Monat']) }
		],
		component: Agenda
	},
	todo: {
		type: 'todo', group: 'Info', name: 'Einkaufsliste / Aufgaben', description: 'Liste aus Home Assistant – abhaken, Schnell-Einträge, eigener Text',
		icon: 'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11', size: { w: 360, h: 440 }, defaults: { name: '', quick: 'Milch, Brot, Eier', done: 'ausblenden', color: 'gruen' },
		fields: [
			{ key: 'entity', label: 'Liste', kind: 'entity', domains: ['todo'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text', placeholder: 'leer = Name aus Home Assistant' },
			{ key: 'quick', label: 'Schnell-Einträge (mit Komma)', kind: 'text', placeholder: 'Milch, Brot, Eier' },
			{ key: 'done', label: 'Erledigte', kind: 'select', options: opt(['ausblenden', 'Ausblenden'], ['anzeigen', 'Anzeigen']) },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Todo
	},
	openings: {
		type: 'openings', group: 'Info', name: 'Fenster & Türen', description: 'Bis zu 8 Kontakte: „Alles zu“ oder was wie lange offen ist',
		icon: ICONS.fenster, size: { w: 360, h: 300 }, defaults: { title: 'Fenster & Türen', show: 'offen' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'contact1Entity', label: 'Kontakt 1', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'] },
			{ key: 'contact2Entity', label: 'Kontakt 2', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'], optional: true },
			{ key: 'contact3Entity', label: 'Kontakt 3', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'], optional: true },
			{ key: 'contact4Entity', label: 'Kontakt 4', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'], optional: true },
			{ key: 'contact5Entity', label: 'Kontakt 5', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'], optional: true },
			{ key: 'contact6Entity', label: 'Kontakt 6', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'], optional: true },
			{ key: 'contact7Entity', label: 'Kontakt 7', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'], optional: true },
			{ key: 'contact8Entity', label: 'Kontakt 8', kind: 'entity', domains: ['binary_sensor', 'cover', 'lock', 'sensor', 'input_boolean'], optional: true },
			{ key: 'show', label: 'Liste zeigt', kind: 'select', options: opt(['offen', 'Nur offene'], ['alle', 'Alle']) }
		],
		component: Openings
	},
	room: {
		type: 'room', group: 'Info', name: 'Raumklima', description: 'Temperatur, Luftfeuchte und CO₂ mit Wohlfühl-Feld und Lüftungshinweis',
		icon: ICONS.thermo, size: { w: 380, h: 190 }, defaults: { name: 'Wohnzimmer' },
		fields: [
			{ key: 'name', label: 'Raum', kind: 'text', placeholder: 'z. B. Wohnzimmer' },
			{ key: 'tempEntity', label: 'Temperatur', kind: 'entity', domains: ['sensor'] },
			{ key: 'humidityEntity', label: 'Luftfeuchte', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'co2Entity', label: 'CO₂', kind: 'entity', domains: ['sensor'], optional: true }
		],
		component: Room,
		detail: (p) => ({ titel: String(p.name ?? ''), reihen: reihen([p.tempEntity, 'Temperatur'], [p.humidityEntity, 'Luftfeuchte'], [p.co2Entity, 'CO₂']) })
	},
	wifi: {
		type: 'wifi', group: 'Info', name: 'Gäste-WLAN', description: 'QR-Code: Handy drauf halten und verbunden',
		icon: 'M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01', size: { w: 420, h: 200 }, defaults: { ssid: '', password: '', security: 'WPA', showPassword: 'ja', title: 'Gäste-WLAN' },
		fields: [
			{ key: 'ssid', label: 'Netzname (SSID)', kind: 'text' },
			{ key: 'password', label: 'Passwort', kind: 'text' },
			{ key: 'security', label: 'Verschlüsselung', kind: 'select', options: opt(['WPA', 'WPA/WPA2/WPA3'], ['WEP', 'WEP'], ['offen', 'Offen']) },
			{ key: 'showPassword', label: 'Passwort als Text zeigen', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein – nur QR-Code']) },
			{ key: 'title', label: 'Überschrift', kind: 'text' }
		],
		component: Wifi
	},
	web: {
		type: 'web', group: 'Info', name: 'Webseite', description: 'Beliebige Seite einbetten: Regenradar, Abfahrten, Grafana …',
		icon: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z', size: { w: 480, h: 320 }, defaults: { url: '', zoom: '100', refresh: '0', interactive: 'ja' },
		fields: [
			{ key: 'url', label: 'Adresse', kind: 'text', placeholder: 'https://…' },
			{ key: 'zoom', label: 'Zoom', kind: 'select', options: opt(['50', '50 %'], ['75', '75 %'], ['100', '100 %'], ['125', '125 %'], ['150', '150 %']) },
			{ key: 'refresh', label: 'Neu laden', kind: 'select', options: opt(['0', 'Nie'], ['60', 'Jede Minute'], ['300', 'Alle 5 Minuten'], ['900', 'Alle 15 Minuten'], ['3600', 'Stündlich']) },
			{ key: 'interactive', label: 'Bedienbar', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein – nur anzeigen']) }
		],
		component: Web
	},
	house3d: {
		type: 'house3d', group: 'Info', name: 'Haus 3D', description: 'Dein Haus in 3D: Sonne und Schatten live, Fenster leuchten, Mähroboter auf dem Rasen, PV',
		icon: 'M3 11l9-8 9 8M5 10v10h14V10M9 20v-6h6v6', size: { w: 560, h: 420 }, defaults: { mode: 'haus', rotate: 'ja', floor: '', explode: '', title: '', legend: 'ja', quality: 'hoch', paper: 'tinte', etiketten: 'leitlinie', kachel: 'ja', lineStyle: 'architektur', inkDark: '50', inkSat: '100', licht: 'echtzeit', umschalter: 'ja' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'kachel', label: 'Kachel', kind: 'select', options: opt(['ja', 'Mit Kachel'], ['nein', 'Ohne Kachel – frei auf dem Seitenhintergrund']) },
			{ key: 'mode', label: 'Ansicht', kind: 'select', options: opt(['haus', 'Haus mit Dach, Garten und Robotern'], ['grundriss', 'Grundriss 3D (aufgeschnitten, Lichter)'], ['netz', 'WLAN-Mesh mit Ausleuchtung'], ['energie', 'Energie (PV-Fluss)'], ['skizze', 'Architektur-Skizze'], ['linien', 'Bleistift-Zeichnung (Stil wählbar)']) },
			{ key: 'lineStyle', label: 'Zeichenstil', kind: 'select', show: (p) => (p.mode ?? 'haus') === 'linien', options: LINE_STYLES.map((s) => ({ value: s.value, label: s.label + ' – ' + s.hint })) },
			{ key: 'inkDark', label: 'Strichfarbe', kind: 'select', show: (p) => (p.mode ?? 'haus') === 'linien', options: opt(['20', 'Zart'], ['50', 'Normal'], ['75', 'Kräftig'], ['100', 'Sehr kräftig']) },
			{ key: 'inkSat', label: 'Farbsättigung', kind: 'select', show: (p) => (p.mode ?? 'haus') === 'linien', options: opt(['0', 'Grau'], ['50', 'Matt'], ['100', 'Voll']) },
			{ key: 'paper', label: 'Papier', kind: 'select', show: (p) => (p.mode ?? 'haus') === 'skizze', options: opt(['tinte', 'Tusche'], ['sepia', 'Sepia'], ['blaupause', 'Blaupause']) },
			{ key: 'legend', label: 'Legende', kind: 'select', show: (p) => (p.mode ?? 'haus') === 'netz', options: opt(['ja', 'Anzeigen'], ['nein', 'Ausblenden']) },
			{ key: 'etiketten', label: 'Etagenbezeichnungen', kind: 'select', options: opt(['leitlinie', 'Leitlinie – Punkt, feine Linie und Kürzel'], ['hoehenkote', 'Höhenkote – wie im Bauplan (±0,00 / +2,90)'], ['scan', 'Scan-Ebene – gewählte Etage leuchtet als Fläche'], ['chip', 'Glas-Chip – kleine Plaketten an der Fassade'], ['leiste', 'Höhenleiste – Skala am Rand'], ['aus', 'Aus']) },
			{ key: 'explode', label: 'Etagen auseinanderziehen', kind: 'select', options: opt(['', 'Automatisch'], ['0', 'Nein'], ['1', 'Etwas'], ['2.5', 'Deutlich']) },
			{ key: 'rotate', label: 'Langsam drehen', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) },
			{ key: 'licht', label: 'Licht', kind: 'select', show: (p) => (p.mode ?? 'haus') !== 'skizze', options: opt(['echtzeit', 'Echtzeit'], ['tag', 'Immer Tag']) },
			{ key: 'quality', label: 'Grafik', kind: 'select', show: (p) => (p.mode ?? 'haus') !== 'skizze' && (p.mode ?? 'haus') !== 'linien', options: opt(['hoch', 'Hoch'], ['sparsam', 'Sparsam']) },
			{ key: 'umschalter', label: 'Umschalter am Tablet', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) }
		],
		component: House3D
	},
	waste: {
		type: 'waste', group: 'Info', name: 'Müllabfuhr', description: 'Nächste Abholungen aus einem Kalender, mit Tonnen',
		icon: ICONS.muell, size: { w: 360, h: 330 }, defaults: { count: '2', title: 'Müllabfuhr' },
		fields: [
			{ key: 'entity', label: 'Abfall-Kalender', kind: 'entity', domains: ['calendar'] },
			{ key: 'count', label: 'Anzahl Termine', kind: 'select', options: opt(['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']) },
			{ key: 'title', label: 'Überschrift', kind: 'text' }
		],
		component: Waste
	},
	camera: {
		type: 'camera', group: 'Info', name: 'Kamera', description: 'Kamerabild, regelmäßig aktualisiert',
		icon: 'M23 7l-7 5 7 5V7zM1 5h15v14H1z', size: { w: 480, h: 270 }, defaults: { name: '', refresh: '10' },
		fields: [
			{ key: 'entity', label: 'Kamera', kind: 'entity', domains: ['camera'] },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'refresh', label: 'Aktualisieren alle', kind: 'select', options: opt(['2', '2 Sekunden'], ['5', '5 Sekunden'], ['10', '10 Sekunden'], ['30', '30 Sekunden']) }
		],
		component: Camera
	},
	persons: {
		type: 'persons', group: 'Info', name: 'Wer ist da?', description: 'Bis zu vier Personen mit Bild, zuhause oder unterwegs',
		icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', size: { w: 440, h: 190 }, defaults: {},
		fields: [
			{ key: 'person1Entity', label: 'Person 1', kind: 'entity', domains: ['person', 'device_tracker'] },
			{ key: 'person2Entity', label: 'Person 2', kind: 'entity', domains: ['person', 'device_tracker'], optional: true },
			{ key: 'person3Entity', label: 'Person 3', kind: 'entity', domains: ['person', 'device_tracker'], optional: true },
			{ key: 'person4Entity', label: 'Person 4', kind: 'entity', domains: ['person', 'device_tracker'], optional: true }
		],
		component: Persons
	},

	// ---------- Netzwerk ----------
	mesh3d: {
		type: 'mesh3d', group: 'Netzwerk', name: 'WLAN-Mesh 3D', description: 'Etagen in 3D mit Access Points, Verbindungen und WLAN-Ausleuchtung',
		icon: 'M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M5 12.86a10 10 0 0 1 14 0M2 8.82a15 15 0 0 1 20 0', size: { w: 640, h: 480 }, defaults: { mode: 'netz', rotate: 'ja', floor: '', explode: '', title: '', legend: 'ja', quality: 'hoch', paper: 'tinte' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'mode', label: 'Ansicht', kind: 'select', options: opt(['haus', 'Haus mit Dach, Garten und Robotern'], ['grundriss', 'Grundriss 3D (aufgeschnitten, Lichter)'], ['netz', 'WLAN-Mesh mit Ausleuchtung'], ['energie', 'Energie (PV-Fluss)'], ['skizze', 'Architektur-Skizze'], ['linien', 'Bleistift-Zeichnung (Stil wählbar)']) },
			{ key: 'lineStyle', label: 'Zeichnung: Stil', kind: 'select', options: LINE_STYLES.map((s) => ({ value: s.value, label: s.label + ' – ' + s.hint })) },
			{ key: 'inkDark', label: 'Zeichnung: Dunkelheit der Striche', kind: 'select', options: opt(['20', 'Zart'], ['50', 'Normal'], ['75', 'Kräftig'], ['100', 'Sehr kräftig']) },
			{ key: 'inkSat', label: 'Zeichnung: Sättigung', kind: 'select', options: opt(['0', 'Grau'], ['50', 'Gedämpft'], ['100', 'Volle Farbe']) },
			{ key: 'paper', label: 'Skizze: Papier', kind: 'select', options: opt(['tinte', 'Tusche auf Weiß'], ['sepia', 'Sepia'], ['blaupause', 'Blaupause']) },
			{ key: 'quality', label: 'Grafik', kind: 'select', options: opt(['hoch', 'Fotorealistisch (Himmel, Schatten, Wind)'], ['sparsam', 'Sparsam (ältere Tablets)']) },
			{ key: 'licht', label: 'Licht', kind: 'select', options: opt(['echtzeit', 'Echtzeit (abends Nacht)'], ['tag', 'Immer Tag']) },
			{ key: 'rotate', label: 'Langsam drehen', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) },
			{ key: 'explode', label: 'Etagen auseinanderziehen', kind: 'select', options: opt(['', 'Automatisch'], ['0', 'Nein'], ['1', 'Etwas'], ['2.5', 'Deutlich']) },
			{ key: 'legend', label: 'Legende (WLAN)', kind: 'select', options: opt(['ja', 'Anzeigen'], ['nein', 'Ausblenden']) }
		],
		component: House3D
	},
	netzwerk: {
		type: 'netzwerk', group: 'Netzwerk', name: 'Netzwerkdiagramm', description: 'UniFi-Netz live: Baum, Radial, Etagen 3D, VLANs & Firewall, Switch-Ports und WLAN – mit fließenden Daten',
		icon: 'M10 3h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4zM12 7v5M5 17v-3h14v3M12 12v5', size: { w: 1280, h: 800 }, defaults: { title: '', layout: '', stil: '', fx: '', seite: '', kachel: 'ja' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'Netzwerk' },
			{ key: 'kachel', label: 'Kachel', kind: 'select', options: opt(['ja', 'Mit Kachel'], ['nein', 'Ohne Kachel – frei auf dem Seitenhintergrund']) },
			{ key: 'layout', label: 'Layout', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['baum', 'Baum'], ['radial', 'Radial'], ['etagen', 'Etagen 3D'], ['segmente', 'Segmente & Firewall'], ['rack', 'Rack & WLAN'], ['kacheln', 'Kacheln']) },
			{ key: 'stil', label: 'Stil', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) },
			{ key: 'fx', label: 'Effekte', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['aus', 'Aus'], ['dezent', 'Dezent'], ['lebendig', 'Lebendig']) },
			{ key: 'seite', label: 'Details rechts', kind: 'select', options: opt(['', 'Automatisch (bei breitem Widget)'], ['ja', 'Immer'], ['nein', 'Nie']) }
		],
		component: Netzwerk
	},
	netswitch: {
		type: 'netswitch', group: 'Netzwerk', name: 'Switch-Ports', description: 'UniFi-Switches und Gateway: Ports mit Geschwindigkeit, PoE und Gegenstelle',
		icon: 'M3 7h18v10H3zM7 11h.01M10 11h.01M13 11h.01M16 11h.01', size: { w: 640, h: 240 }, defaults: { art: 'switch', title: '', geraet: '', stil: '' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }, { key: 'geraet', label: 'Nur diese Geräte', kind: 'text', placeholder: 'leer = alle, z. B. Büro, Technik' }, { key: 'stil', label: 'Farben', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }],
		component: NetzKarte
	},
	netap: {
		type: 'netap', group: 'Netzwerk', name: 'Access Points', description: 'WLAN-Kanäle, Auslastung und verbundene Clients je Access Point',
		icon: 'M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M5 12.86a10 10 0 0 1 14 0M2 8.82a15 15 0 0 1 20 0', size: { w: 420, h: 340 }, defaults: { art: 'ap', title: '', geraet: '', clients: 'ja', stil: '' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }, { key: 'geraet', label: 'Nur diese Geräte', kind: 'text', placeholder: 'leer = alle, z. B. Obergeschoss' }, { key: 'clients', label: 'Clients zeigen', kind: 'select', options: opt(['ja', 'Ja'], ['nein', 'Nein']) }, { key: 'stil', label: 'Farben', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }],
		component: NetzKarte
	},
	netfirewall: {
		type: 'netfirewall', group: 'Netzwerk', name: 'Firewall & VLANs', description: 'Netze (VLANs) und Firewall-Regeln als Grafik oder Matrix',
		icon: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4', size: { w: 640, h: 480 }, defaults: { art: 'firewall', title: '', ansicht: 'grafik', stil: '' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }, { key: 'ansicht', label: 'Darstellung', kind: 'select', options: opt(['grafik', 'Zonen-Grafik'], ['sankey', 'Fluss (Sankey)'], ['ring', 'Ring (Chord)'], ['burg', 'Vertrauensringe'], ['karten', 'Regelkarten (Ampel)'], ['heatmap', 'Heatmap-Matrix'], ['mauer', 'Mauer mit Paketen'], ['matrix', 'Matrix & Liste']) }, { key: 'stil', label: 'Farben', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }],
		component: NetzKarte
	},
	netclients: {
		type: 'netclients', group: 'Netzwerk', name: 'Netzwerk-Clients', description: 'Verbundene Geräte je Netz, sortiert nach Datenmenge',
		icon: 'M9 7a3 3 0 1 0 0-.01M3 20a6 6 0 0 1 12 0M17 11h4M19 9v4', size: { w: 420, h: 360 }, defaults: { art: 'clients', title: '', filter: 'alle', anzahl: '8', geraet: '', stil: '' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }, { key: 'filter', label: 'Zeigen', kind: 'select', options: opt(['alle', 'Alle'], ['aktiv', 'Nur aktive']) }, { key: 'anzahl', label: 'Anzahl in der Liste', kind: 'select', options: opt(['5', '5'], ['8', '8'], ['12', '12'], ['20', '20']) }, { key: 'geraet', label: 'Nur diese Geräte', kind: 'text', placeholder: 'leer = alle, z. B. AP Garten' }, { key: 'stil', label: 'Farben', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }],
		component: NetzKarte
	},
	netwan: {
		type: 'netwan', group: 'Netzwerk', name: 'Internet (UniFi)', description: 'WAN-Leitungen mit Status und Umschaltung, Download/Upload und 24-Std-Verlauf',
		icon: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z', size: { w: 460, h: 230 }, defaults: { art: 'wan', title: '', stil: '' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }, { key: 'stil', label: 'Farben', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }],
		component: NetzKarte
	},
	netevents: {
		type: 'netevents', group: 'Netzwerk', name: 'Netzwerk-Ereignisse', description: 'Wer kommt ins Netz, wer geht',
		icon: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0', size: { w: 380, h: 300 }, defaults: { art: 'events', title: '', anzahl: '8', stil: '' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text' }, { key: 'anzahl', label: 'Anzahl', kind: 'select', options: opt(['5', '5'], ['8', '8'], ['12', '12']) }, { key: 'stil', label: 'Farben', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }],
		component: NetzKarte
	},
	nettopo: {
		type: 'nettopo', group: 'Netzwerk', name: 'Netzwerk-Topologie', description: 'Baum vom Internet bis zum Client, Daten fließen sichtbar',
		icon: 'M10 3h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4zM12 7v5M5 17v-3h14v3M12 12v5', size: { w: 720, h: 560 }, defaults: { title: '', layout: 'baum', stil: '', fx: '', seite: 'nein' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'Netzwerk' }, { key: 'stil', label: 'Stil', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }, { key: 'fx', label: 'Effekte', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['aus', 'Aus'], ['dezent', 'Dezent'], ['lebendig', 'Lebendig']) }],
		component: Netzwerk
	},
	netetagen: {
		type: 'netetagen', group: 'Netzwerk', name: 'WLAN-Etagen 3D (UniFi)', description: 'Etagen aus dem Haus-Editor mit Access Points, Clients und WLAN-Abdeckung, drehbar',
		icon: 'M10 3h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4zM12 7v5M5 17v-3h14v3M12 12v5', size: { w: 720, h: 560 }, defaults: { title: '', layout: 'etagen', stil: '', fx: '', seite: 'nein' },
		fields: [{ key: 'title', label: 'Überschrift', kind: 'text', placeholder: 'Netzwerk' }, { key: 'stil', label: 'Stil', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['neon', 'Neon'], ['graphit', 'Graphit'], ['aurora', 'Aurora'], ['hell', 'Hell'], ['papier', 'Papier']) }, { key: 'fx', label: 'Effekte', kind: 'select', options: opt(['', 'Wie in Verwaltung → Netzwerk'], ['aus', 'Aus'], ['dezent', 'Dezent'], ['lebendig', 'Lebendig']) }],
		component: Netzwerk
	},
	netdevices: {
		type: 'netdevices', group: 'Netzwerk', name: 'Netzwerkgeräte', description: 'Router, Access Points, Repeater: online, Clients, Neustart',
		icon: 'M3 13h18v7H3zM7 17h.01M11 17h.01M8 9a6 6 0 0 1 8 0M5.5 6.5a10 10 0 0 1 13 0', size: { w: 420, h: 340 }, defaults: { title: 'Netzwerk', restart: 'ja' },
		fields: [
			{ key: 'title', label: 'Überschrift', kind: 'text' },
			{ key: 'restart', label: 'Neustart-Knopf', kind: 'select', options: opt(['ja', 'Anzeigen (mit Bestätigung)'], ['nein', 'Ausblenden']) }
		],
		component: NetDevices
	},
	internet: {
		type: 'internet', group: 'Netzwerk', name: 'Internet', description: 'Verbindung, Download/Upload live mit 6-Stunden-Verlauf',
		icon: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z', size: { w: 420, h: 230 }, defaults: { name: 'Internet', maxDown: '', maxUp: '' },
		autofill: internetAutofill,
		fields: [
			{ key: 'prefix', label: 'Suchbegriff für „Automatisch zuordnen“', kind: 'text', placeholder: 'z. B. fritz_box, unifi, mikrotik, speedtest' },
			{ key: 'name', label: 'Anzeigename', kind: 'text' },
			{ key: 'statusEntity', label: 'Verbindung', kind: 'entity', domains: ['binary_sensor', 'sensor'], optional: true },
			{ key: 'downEntity', label: 'Download', kind: 'entity', domains: ['sensor'] },
			{ key: 'upEntity', label: 'Upload', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'ipEntity', label: 'Externe IP', kind: 'entity', domains: ['sensor'], optional: true },
			{ key: 'maxDown', label: 'Tarif Download (Mbit/s)', kind: 'text', placeholder: 'z. B. 1000' },
			{ key: 'maxUp', label: 'Tarif Upload (Mbit/s)', kind: 'text', placeholder: 'z. B. 50' }
		],
		component: Internet
	},

	// ---------- Navigation ----------
	menu: {
		type: 'menu', group: 'Navigation', name: 'Menü', description: 'Knöpfe zu anderen Seiten – Menüs gestaltest du unter Verwaltung → Menüs',
		icon: ICONS.raster, size: { w: 720, h: 140 }, defaults: { menu: '', dir: 'zeile', look: '' },
		fields: [
			{ key: 'menu', label: 'Menü', kind: 'menu' },
			{ key: 'dir', label: 'Anordnung', kind: 'select', options: opt(['zeile', 'Nebeneinander'], ['spalte', 'Untereinander'], ['raster', 'Raster']) },
			{ key: 'look', label: 'Darstellung', kind: 'select', options: [{ value: '', label: 'Wie im Menü' }, ...LOOKS] }
		],
		component: MenuWidget
	},
	seitenfenster: {
		type: 'seitenfenster', group: 'Navigation', name: 'Fenster-Knopf', description: 'Öffnet eine andere Seite als Fenster über dieser, z. B. die Grill-Bedienung',
		icon: 'M4 4h13v11H4zM8 19h13V8', size: { w: 300, h: 72 }, defaults: { seite: '', name: '', icon: 'zahnrad', color: 'orange' },
		fields: [
			{ key: 'seite', label: 'Seite im Fenster', kind: 'seite' },
			{ key: 'name', label: 'Beschriftung', kind: 'text', placeholder: 'leer = Name der Seite' },
			{ key: 'icon', label: 'Symbol', kind: 'select', options: [...ICON_OPTIONS, { value: 'zahnrad', label: 'Zahnrad' }] },
			{ key: 'color', label: 'Farbe', kind: 'select', options: ACCENT_OPTIONS }
		],
		component: Seitenfenster
	}
};

/** Bühnengrößen für neue Seiten */
export const PRESETS = [
	{ id: 'tablet', label: 'Tablet quer', w: 1280, h: 800 },
	{ id: 'tablet-hoch', label: 'Tablet hoch', w: 800, h: 1280 },
	{ id: 'handy', label: 'Handy', w: 390, h: 844 },
	// Galaxy S26 Ultra bei Standardauflösung (FHD+ 1080×2340, Pixelverhältnis ≈ 2,8) – CSS-Pixel
	{ id: 'handy-s26', label: 'Galaxy S26 Ultra', w: 384, h: 832 },
	{ id: 'fullhd', label: 'Bildschirm Full HD', w: 1920, h: 1080 }
] as const;
