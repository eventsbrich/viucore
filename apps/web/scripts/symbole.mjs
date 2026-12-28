// Erzeugt die große Symbolsammlung der Galerie aus Tabler Icons (MIT):
//   static/symbole.svg                    – alle Symbole in einer Datei (<use href="/symbole.svg#name">)
//   src/lib/icons/symbole.generated.ts    – Namen, Gruppen und deutsche Suchwörter
// Aufruf: node scripts/symbole.mjs <Ordner node_modules mit @tabler/icons>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const nm = process.argv[2];
if (!nm) throw new Error('Pfad zu node_modules angeben');

// Gruppe: tabler-name=Deutsch, …
const GRUPPEN = {
	Haus: 'home=Haus,home-2=Haus mit Tür,building=Gebäude,building-warehouse=Garage,building-cottage=Gartenhaus,door=Tür,door-enter=Eingang,door-exit=Ausgang,window=Fenster,stairs=Treppe,stairs-up=Treppe hoch,stairs-down=Treppe runter,elevator=Aufzug,bed=Bett,sofa=Sofa,armchair=Sessel,desk=Schreibtisch,lamp=Lampe,bath=Badewanne,toilet-paper=WC,fence=Zaun,key=Schlüssel,lock=Schloss zu,lock-open=Schloss offen,bell=Klingel,bell-ringing=Klingel läutet,mailbox=Briefkasten,package=Paket,trash=Mülltonne,recycle=Recycling,hanger=Kleiderbügel,ladder=Leiter',
	Licht: 'bulb=Glühbirne,bulb-off=Glühbirne aus,lamp-2=Stehlampe,sun=Sonne,sun-high=Sonne hell,moon=Mond,moon-stars=Mond und Sterne,brightness-up=Heller,brightness-down=Dunkler,candle=Kerze,sparkles=Funkeln,palette=Farben,adjustments=Regler,power=Ein/Aus,toggle-left=Schalter aus,toggle-right=Schalter an',
	Klima: 'temperature=Thermometer,temperature-plus=Wärmer,temperature-minus=Kälter,flame=Flamme,snowflake=Schneeflocke,wind=Wind,air-conditioning=Klimaanlage,propeller=Lüfter,car-fan=Ventilator,droplet=Tropfen,droplets=Luftfeuchte,ripple=Wasser,cloud=Wolke,cloud-rain=Regen,cloud-snow=Schnee,cloud-storm=Gewitter,cloud-fog=Nebel,sunrise=Sonnenaufgang,sunset=Sonnenuntergang,umbrella=Regenschirm,rainbow=Regenbogen,tornado=Sturm,heart-rate-monitor=Messwerte,gauge=Messgerät',
	Energie: 'bolt=Blitz,plug=Stecker,plug-connected=Stecker verbunden,battery=Akku leer,battery-1=Akku niedrig,battery-2=Akku halb,battery-3=Akku gut,battery-4=Akku voll,battery-charging=Akku lädt,solar-panel=Solaranlage,solar-panel-2=Solarmodul,windmill=Windrad,charging-pile=Ladesäule,gas-station=Tankstelle,meter-square=Zähler,chart-line=Verlauf,chart-bar=Balken,chart-pie=Anteile,coin-euro=Kosten,receipt=Rechnung,leaf=Blatt',
	Küche: 'fridge=Kühlschrank,microwave=Mikrowelle,cooker=Herd,grill=Grill,grill-fork=Grillgabel,grill-spatula=Grillwender,meat=Fleisch,sausage=Wurst,fish=Fisch,egg=Ei,bread=Brot,cheese=Käse,pizza=Pizza,salad=Salat,soup=Suppe,carrot=Karotte,apple=Apfel,pepper=Chili,salt=Salz,chef-hat=Kochmütze,tools-kitchen-2=Besteck,coffee=Kaffee,cup=Becher,mug=Tasse,bottle=Flasche,beer=Bier,glass-full=Glas,ice-cream=Eis,cake=Kuchen,shopping-cart=Einkaufswagen,basket=Korb,wash-machine=Waschmaschine,wash-tumble-dry=Trockner,ironing=Bügeln,vacuum-cleaner=Staubsauger,bucket=Eimer',
	Garten: 'lawn-mower=Rasenmäher,tractor=Traktor,garden-cart=Schubkarre,plant=Pflanze,plant-2=Topfpflanze,flower=Blume,trees=Bäume,tree=Baum,seedling=Keimling,grain=Saat,shovel=Schaufel,bucket-droplet=Gießen,pool=Pool,campfire=Lagerfeuer,tent=Zelt,beach=Strand,mushroom=Pilz,cactus=Kaktus,cat=Katze,dog=Hund,paw=Pfote,feather=Feder,bug=Käfer,butterfly=Schmetterling',
	Unterwegs: 'car=Auto,car-suv=SUV,caravan=Wohnwagen,camper=Wohnmobil,bus=Bus,truck=Lkw,motorbike=Motorrad,bike=Fahrrad,scooter=Roller,scooter-electric=E-Roller,train=Zug,plane=Flugzeug,ship=Schiff,sailboat=Segelboot,walk=Zu Fuß,run=Laufen,map-pin=Ort,map=Karte,compass=Kompass,navigation=Navigation,road=Straße,parking=Parken,wheel=Rad,engine=Motor,steering-wheel=Lenkrad,luggage=Koffer,backpack=Rucksack',
	Medien: 'device-tv=Fernseher,device-remote=Fernbedienung,movie=Film,music=Musik,headphones=Kopfhörer,device-speaker=Lautsprecher,volume=Lautstärke,volume-off=Stumm,microphone=Mikrofon,radio=Radio,vinyl=Schallplatte,playlist=Wiedergabeliste,player-play=Start,player-pause=Pause,player-stop=Stopp,player-skip-forward=Weiter,player-skip-back=Zurück,device-gamepad-2=Spielkonsole,camera=Fotoapparat,photo=Foto,video=Video,cast=Übertragen,book=Buch,books=Bücher,news=Nachrichten',
	Technik: 'wifi=WLAN,wifi-off=WLAN aus,bluetooth=Bluetooth,router=Router,server=Server,database=Datenbank,cloud-computing=Cloud,device-desktop=Computer,device-laptop=Laptop,device-tablet=Tablet,device-mobile=Handy,device-watch=Uhr,printer=Drucker,robot=Roboter,cpu=Prozessor,network=Netzwerk,antenna=Antenne,satellite=Satellit,world=Internet,settings=Zahnrad,tool=Werkzeug,tools=Werkzeuge,hammer=Hammer,refresh=Neu laden,download=Herunterladen,upload=Hochladen,search=Suchen,qrcode=QR-Code',
	Sicherheit: 'shield=Schild,shield-check=Geschützt,shield-lock=Gesichert,alarm=Wecker,urgent=Alarm,alert-triangle=Warnung,alert-circle=Hinweis,info-circle=Info,device-cctv=Überwachungskamera,eye=Auge,eye-off=Verborgen,fingerprint=Fingerabdruck,alarm-smoke=Rauchmelder,flame-off=Feuer aus,first-aid-kit=Erste Hilfe,firetruck=Feuerwehr,ambulance=Krankenwagen,phone=Telefon',
	Familie: 'user=Person,users=Familie,man=Mann,woman=Frau,baby-carriage=Kinderwagen,mood-smile=Lächeln,mood-kid=Kind,heart=Herz,star=Stern,gift=Geschenk,confetti=Konfetti,balloon=Ballon,christmas-tree=Weihnachtsbaum,crown=Krone,trophy=Pokal,school=Schule,briefcase=Arbeit,calendar=Kalender,calendar-event=Termin,clock=Uhr,hourglass=Sanduhr,stopwatch=Stoppuhr,list-check=Aufgaben,checklist=Checkliste,note=Notiz,message=Nachricht,mail=E-Mail,pill=Tablette,stethoscope=Arzt,barbell=Training,ball-football=Fußball,puzzle=Puzzle,horse-toy=Schaukelpferd',
	Zeichen: 'check=Haken,x=Kreuz,plus=Plus,minus=Minus,arrow-up=Pfeil hoch,arrow-down=Pfeil runter,arrow-left=Pfeil links,arrow-right=Pfeil rechts,arrows-up-down=Hoch und runter,rotate=Drehen,layout-grid=Raster,list=Liste,menu-2=Menü,dots=Mehr,help=Hilfe,flag=Flagge,bookmark=Lesezeichen,pin=Pinnnadel,link=Verknüpfung,thumb-up=Daumen hoch,circle=Kreis,square=Quadrat,triangle=Dreieck,hexagon=Sechseck'
};

const pfade = (svg) =>
	[...svg.matchAll(/<path([^>]*)\/?>/g)]
		.filter((m) => !/stroke="none"/.test(m[1]))
		.map((m) => /\sd="([^"]+)"/.exec(m[1])?.[1])
		.filter(Boolean);

const da = new Set();
const fehlt = [];
const liste = [];
let sprite = '';
for (const [g, zeile] of Object.entries(GRUPPEN)) {
	for (const teil of zeile.split(',')) {
		const [n, de] = teil.split('=');
		if (da.has(n)) continue;
		const datei = join(nm, '@tabler/icons/icons/outline', `${n}.svg`);
		if (!existsSync(datei)) {
			fehlt.push(n);
			continue;
		}
		da.add(n);
		liste.push(`\t['${n}', '${de}', '${g}']`);
		sprite += `<g id="${n}">${pfade(readFileSync(datei, 'utf8')).map((d) => `<path d="${d}"/>`).join('')}</g>\n`;
	}
}
writeFileSync('static/symbole.svg', `<!-- Tabler Icons (MIT, tabler.io/icons) – erzeugt von scripts/symbole.mjs -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs>\n${sprite}</defs></svg>\n`);
writeFileSync(
	'src/lib/icons/symbole.generated.ts',
	`// Automatisch erzeugt von scripts/symbole.mjs – nicht von Hand ändern.\n// Symbole: Tabler Icons (MIT, tabler.io/icons). [Name in static/symbole.svg, deutsche Bezeichnung, Gruppe]\nexport const SYMBOLE: [string, string, string][] = [\n${liste.join(',\n')}\n];\n`
);
console.log(`${da.size} Symbole, nicht gefunden: ${fehlt.join(', ') || '–'}`);
