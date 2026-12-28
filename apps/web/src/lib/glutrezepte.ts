// Grundrezepte für Glutwerk: werden als normale Pläne gespeichert und lassen sich danach frei ändern.
import { LEER, rueckwaerts, type Glutwerk } from './glutwerk.ts';

/** Schritte als [Minuten vor dem Essen, Kammer 'a' oder Ort, Sollwert, Text] */
const rezept = (name: string, portionen: string, schritte: [number, string, string, string][], zutaten: string[], zubereitung: string[]): Glutwerk => ({
	...LEER,
	name,
	portionen,
	zutaten: zutaten.join('\n'),
	zubereitung: zubereitung.join('\n'),
	schritte: rueckwaerts(schritte.map(([vor, ort, soll, text]) => ({ vor, ort: ort === 'a' ? ('a' as const) : ('' as const), wo: ort === 'a' ? '' : ort, soll, text })), '2026-01-01', '18:00').schritte
});

export const GRUNDREZEPTE: Glutwerk[] = [
	rezept('Spareribs 3-2-1', '4 Personen', [
		[405, 'a', '110-120', 'Vorheizen, Wasserschale und Räucherchips hinein'],
		[375, 'a', '110-120', 'Ribs räuchern (3 Std.)'],
		[195, 'a', '110-120', 'Ribs mit Apfelsaft in Folie dämpfen (2 Std.)'],
		[75, 'a', '110-120', 'Ribs auspacken, mit Sauce offen garen (1 Std.)'],
		[15, 'a', 'aus', 'Ribs herunternehmen, ruhen lassen'],
		[0, 'Tisch', '', 'Servieren']
	], ['4 Leitern Spareribs', '3 EL Senf', '60 g BBQ-Rub', '200 ml Apfelsaft', '250 ml BBQ-Sauce', '2 Handvoll Räucherchips', 'Alufolie'], [
		'Vorher: Silberhaut abziehen, Ribs mit Senf einreiben und würzen.',
		'Indirekt einregeln, Ribs mit der Knochenseite nach unten auflegen und 3 Stunden räuchern.',
		'Mit Apfelsaft dicht in Folie packen und 2 Stunden dämpfen.',
		'Auspacken, mit Sauce bestreichen und 1 Stunde offen garen.',
		'15 Minuten ruhen lassen, dann zwischen den Knochen aufschneiden.'
	]),
	rezept('Pulled Pork', '10 Personen', [
		[850, 'a', '110-120', 'Vorheizen, Wasserschale und Räucherchips hinein'],
		[820, 'a', '110-120', 'Schweinenacken räuchern'],
		[400, 'a', '120-130', 'Nacken mit Apfelsaft einwickeln (Kern ca. 74 °C)'],
		[100, 'a', 'aus', 'Nacken herunternehmen (Kern ca. 95 °C), in der Kühlbox ruhen lassen'],
		[20, 'Küche', '', 'Fleisch zerpflücken und mit Bratensaft mischen'],
		[0, 'Tisch', '', 'Servieren']
	], ['3 kg Schweinenacken ohne Knochen', '3 EL Senf', '80 g BBQ-Rub', '150 ml Apfelsaft', '300 ml BBQ-Sauce', '10 Burger-Brötchen', 'Krautsalat', '3 Handvoll Räucherchips', 'Butcher Paper oder Alufolie'], [
		'Am Vorabend: Nacken mit Senf einreiben, kräftig würzen und kalt stellen.',
		'Indirekt räuchern, bis etwa 74 °C im Kern erreicht sind.',
		'Mit Apfelsaft einwickeln und weitergaren, bis etwa 95 °C im Kern. Das Thermometer muss fast ohne Widerstand hineingleiten.',
		'Die Garzeit schwankt je nach Fleisch. Ist es früher fertig, ruht es einfach länger in der Kühlbox, der Kern soll über 60 °C bleiben.',
		'Zerpflücken, mit Bratensaft und etwas Sauce mischen.'
	]),
	rezept('Fleischspieße', '4 Personen', [
		[35, 'a', '200-220', 'Vorheizen, Rost bürsten und ölen'],
		[20, 'a', '200-220', 'Spieße grillen, alle 3 bis 4 Minuten wenden'],
		[5, 'a', 'aus', 'Spieße herunternehmen (Kern mind. 74 °C), kurz ruhen lassen'],
		[0, 'Tisch', '', 'Servieren']
	], ['1 kg Schweinenacken oder Hähnchenbrust in Würfeln', '2 Paprika', '2 Zwiebeln', '4 EL Öl', '2 TL Paprikapulver', '2 Knoblauchzehen', 'Salz und Pfeffer', '8 Spieße'], [
		'Vorher: Fleisch mit Öl, Paprikapulver und Knoblauch mindestens 2 Stunden im Kühlschrank marinieren. Holzspieße wässern.',
		'Fleisch, Paprika und Zwiebeln abwechselnd aufstecken und salzen.',
		'Rundum etwa 15 Minuten grillen, bis der Kern mindestens 74 °C hat.'
	]),
	rezept('Steak (rückwärts gegart)', '4 Personen', [
		[80, 'a', '110-120', 'Vorheizen'],
		[65, 'a', '110-120', 'Steaks indirekt garen, bis der Kern etwa 48 °C hat'],
		[25, 'a', '270-290', 'Steaks herausnehmen, Grill voll aufheizen'],
		[10, 'a', '270-290', 'Steaks je Seite etwa 2 Minuten scharf angrillen'],
		[5, 'a', 'aus', 'Steaks ruhen lassen (Kern 54 bis 56 °C = medium rare)'],
		[0, 'Tisch', '', 'Servieren']
	], ['4 Steaks, 4 cm dick (je ca. 350 g)', '2 EL Öl', 'Grobes Salz', 'Pfeffer', '50 g Kräuterbutter'], [
		'Steaks trocken tupfen und salzen.',
		'Bei niedriger Hitze indirekt garen, bis der Kern etwa 48 °C hat. Dünnere Steaks sind früher so weit.',
		'Herausnehmen, Grill auf volle Hitze bringen und die Steaks kurz von beiden Seiten angrillen.',
		'5 Minuten ruhen lassen, pfeffern und mit Kräuterbutter servieren.'
	]),
	rezept('Miso-Lachs', '4 Personen', [
		[35, 'a', '180-200', 'Vorheizen, Rost ölen'],
		[20, 'a', '180-200', 'Lachs auf der Hautseite indirekt grillen, Deckel zu'],
		[10, 'a', '180-200', 'Lachs mit der restlichen Marinade bestreichen'],
		[5, 'a', 'aus', 'Lachs herunternehmen (Kern ca. 60 °C, ganz durch bei 70 °C)'],
		[0, 'Tisch', '', 'Servieren']
	], ['4 Lachsfilets mit Haut (je ca. 180 g)', '3 EL helle Misopaste', '2 EL Mirin', '1 EL Sojasauce', '1 EL Honig', '1 TL geriebener Ingwer', '1 EL Sesam', '2 Frühlingszwiebeln'], [
		'Miso, Mirin, Sojasauce, Honig und Ingwer verrühren. Ein Drittel zum Bestreichen beiseitestellen.',
		'Vorher: Lachs mit dem Rest einstreichen und 30 Minuten im Kühlschrank marinieren.',
		'Überschüssige Marinade abstreifen, sie verbrennt leicht. Auf der Hautseite etwa 15 Minuten indirekt grillen.',
		'Nach 10 Minuten mit der beiseitegestellten Marinade bestreichen, mit Sesam und Frühlingszwiebeln servieren.'
	])
];
