// X.509-Zertifikate ohne Zusatzpakete: eigene Zertifizierungsstelle (CA) und Serverzertifikat, ECDSA P-256 / SHA-256.
// Kleiner DER-Kodierer nur für die benötigten ASN.1-Typen. Keine SvelteKit-Importe (auch per Node direkt testbar).
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, X509Certificate, type KeyObject } from 'node:crypto';
import { isIP } from 'node:net';

// ---------- DER ----------
function laenge(n: number): Buffer {
	if (n < 128) return Buffer.from([n]);
	const b: number[] = [];
	while (n > 0) {
		b.unshift(n & 255);
		n >>= 8;
	}
	return Buffer.from([0x80 | b.length, ...b]);
}
const tlv = (tag: number, inhalt: Buffer) => Buffer.concat([Buffer.from([tag]), laenge(inhalt.length), inhalt]);
const seq = (...t: Buffer[]) => tlv(0x30, Buffer.concat(t));
const set = (...t: Buffer[]) => tlv(0x31, Buffer.concat(t));
const ctx = (n: number, inhalt: Buffer, konstruiert = true) => tlv((konstruiert ? 0xa0 : 0x80) | n, inhalt);
const bool = (b: boolean) => tlv(0x01, Buffer.from([b ? 0xff : 0]));
const oktett = (b: Buffer) => tlv(0x04, b);
const utf8 = (s: string) => tlv(0x0c, Buffer.from(s, 'utf8'));
const bits = (b: Buffer) => tlv(0x03, Buffer.concat([Buffer.from([0]), b]));
function ganz(b: Buffer): Buffer {
	let i = 0;
	while (i < b.length - 1 && b[i] === 0) i++;
	b = b.subarray(i);
	return tlv(0x02, b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b);
}
function oid(s: string): Buffer {
	const t = s.split('.').map(Number);
	const out = [40 * t[0] + t[1]];
	for (const n of t.slice(2)) {
		const g: number[] = [n & 127];
		for (let v = Math.floor(n / 128); v > 0; v = Math.floor(v / 128)) g.unshift(0x80 | (v & 127));
		out.push(...g);
	}
	return tlv(0x06, Buffer.from(out));
}
function zeit(d: Date): Buffer {
	const iso = d.toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z'; // JJJJMMTTHHMMSSZ
	return d.getUTCFullYear() < 2050 ? tlv(0x17, Buffer.from(iso.slice(2))) : tlv(0x18, Buffer.from(iso));
}

const OID = {
	ecdsaSha256: '1.2.840.10045.4.3.2',
	cn: '2.5.4.3',
	o: '2.5.4.10',
	basic: '2.5.29.19',
	keyUsage: '2.5.29.15',
	extKeyUsage: '2.5.29.37',
	san: '2.5.29.17',
	ski: '2.5.29.14',
	aki: '2.5.29.35',
	serverAuth: '1.3.6.1.5.5.7.3.1'
};

const name = (cn: string, o = 'ViuCore') => seq(set(seq(oid(OID.o), utf8(o))), set(seq(oid(OID.cn), utf8(cn))));
const ext = (id: string, kritisch: boolean, wert: Buffer) => seq(oid(id), ...(kritisch ? [bool(true)] : []), oktett(wert));
/** keyUsage als BIT STRING: Bit 0 = digitalSignature, 5 = keyCertSign, 6 = cRLSign */
function nutzung(bitsGesetzt: number[]): Buffer {
	let v = 0;
	for (const b of bitsGesetzt) v |= 0x80 >> b;
	const unbenutzt = 7 - Math.max(...bitsGesetzt);
	return tlv(0x03, Buffer.from([unbenutzt, v]));
}
function schluesselId(pub: KeyObject): Buffer {
	const spki = pub.export({ type: 'spki', format: 'der' });
	// SHA-1 über den öffentlichen Schlüssel (letzte 65 Bytes = unkomprimierter EC-Punkt) – Methode 1 aus RFC 5280
	return createHash('sha1').update(spki.subarray(spki.length - 65)).digest();
}
function ipBytes(ip: string): Buffer {
	if (isIP(ip) === 4) return Buffer.from(ip.split('.').map(Number));
	// IPv6 ausschreiben
	const [a, b = ''] = ip.split('::');
	const l = a ? a.split(':') : [];
	const r = b ? b.split(':') : [];
	const alle = ip.includes('::') ? [...l, ...Array(8 - l.length - r.length).fill('0'), ...r] : l;
	return Buffer.concat(alle.map((h) => Buffer.from(h.padStart(4, '0'), 'hex')));
}

const pem = (typ: string, der: Buffer) => `-----BEGIN ${typ}-----\n${der.toString('base64').replace(/(.{64})/g, '$1\n').replace(/\n$/, '')}\n-----END ${typ}-----\n`;

interface Ausstellen {
	subjekt: Buffer;
	aussteller: Buffer;
	pub: KeyObject;
	ausstellerKey: KeyObject;
	ausstellerPub: KeyObject;
	tage: number;
	erweiterungen: Buffer[];
}
function ausstellen(a: Ausstellen): string {
	const algo = seq(oid(OID.ecdsaSha256));
	const von = new Date(Date.now() - 3600_000); // eine Stunde Puffer für ungenaue Uhren
	const bis = new Date(Date.now() + a.tage * 864e5);
	const tbs = seq(
		ctx(0, ganz(Buffer.from([2]))), // Version 3
		ganz(Buffer.concat([Buffer.from([0x01]), randomBytes(15)])), // positive, zufällige Seriennummer
		algo,
		a.aussteller,
		seq(zeit(von), zeit(bis)),
		a.subjekt,
		a.pub.export({ type: 'spki', format: 'der' }),
		ctx(3, seq(...a.erweiterungen))
	);
	const sig = sign('sha256', tbs, a.ausstellerKey); // ECDSA, DER-kodiert
	return pem('CERTIFICATE', seq(tbs, algo, bits(sig)));
}

export interface Ausweis {
	cert: string;
	key: string;
}

/** Neue Zertifizierungsstelle für diese Installation (10 Jahre) */
export function neueCa(bezeichnung: string): Ausweis {
	const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
	const id = schluesselId(publicKey);
	const cn = `ViuCore CA – ${bezeichnung}`.slice(0, 64);
	const cert = ausstellen({
		subjekt: name(cn),
		aussteller: name(cn),
		pub: publicKey,
		ausstellerKey: privateKey,
		ausstellerPub: publicKey,
		tage: 3650,
		erweiterungen: [
			ext(OID.basic, true, seq(bool(true), ganz(Buffer.from([0])))), // CA, Pfadlänge 0
			ext(OID.keyUsage, true, nutzung([5, 6])),
			ext(OID.ski, false, oktett(id))
		]
	});
	return { cert, key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
}

/** Serverzertifikat für die angegebenen Namen und IP-Adressen (397 Tage – innerhalb der Grenze der Browser) */
export function neuesServerZertifikat(ca: Ausweis, namen: string[]): Ausweis {
	const caKey = createPublicKey(ca.key);
	const caCert = new X509Certificate(ca.cert);
	const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
	const liste = [...new Set(namen.map((n) => n.trim().toLowerCase()).filter(Boolean))];
	if (!liste.length) throw new Error('Mindestens ein Name oder eine IP-Adresse nötig');
	const san = seq(...liste.map((n) => (isIP(n) ? ctx(7, ipBytes(n), false) : ctx(2, Buffer.from(n, 'ascii'), false))));
	const ersterName = liste.find((n) => !isIP(n)) ?? liste[0];
	const cert = ausstellen({
		subjekt: name(ersterName),
		aussteller: ausstellerName(caCert),
		pub: publicKey,
		ausstellerKey: createPrivateKey(ca.key),
		ausstellerPub: caKey,
		tage: 397,
		erweiterungen: [
			ext(OID.basic, true, seq()),
			ext(OID.keyUsage, true, nutzung([0])),
			ext(OID.extKeyUsage, false, seq(oid(OID.serverAuth))),
			ext(OID.san, false, san),
			ext(OID.ski, false, oktett(schluesselId(publicKey))),
			ext(OID.aki, false, seq(ctx(0, schluesselId(caKey), false)))
		]
	});
	return { cert, key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
}

/** Subjekt der CA exakt (Byte für Byte) aus ihrem Zertifikat übernehmen – sonst passt die Kette nicht */
function ausstellerName(ca: X509Certificate): Buffer {
	// Zertifikat → tbsCertificate → [version, serial, algo, issuer, validity, subject …]
	const teile = (b: Buffer): Buffer[] => {
		const out: Buffer[] = [];
		let i = 0;
		while (i < b.length) {
			let l = b[i + 1];
			let kopf = 2;
			if (l & 0x80) {
				const n = l & 0x7f;
				l = 0;
				for (let k = 0; k < n; k++) l = (l << 8) | b[i + 2 + k];
				kopf = 2 + n;
			}
			out.push(b.subarray(i, i + kopf + l));
			i += kopf + l;
		}
		return out;
	};
	const inhalt = (b: Buffer) => b.subarray(b[1] & 0x80 ? 2 + (b[1] & 0x7f) : 2);
	const tbs = teile(inhalt(ca.raw))[0];
	const felder = teile(inhalt(tbs));
	return Buffer.from(felder[5]); // subject (Index 0 = [0] Version)
}

/** Kurzinfo zu einem Zertifikat */
export function zertInfo(pemCert: string) {
	const c = new X509Certificate(pemCert);
	return {
		subjekt: c.subject,
		bis: new Date(c.validTo).toISOString(),
		von: new Date(c.validFrom).toISOString(),
		namen: (c.subjectAltName ?? '')
			.split(', ')
			.map((s) => s.replace(/^(DNS|IP Address):/, ''))
			.filter(Boolean),
		fingerabdruck: c.fingerprint256
	};
}

/** Prüft, ob das Serverzertifikat zur CA gehört */
export const passtZurCa = (server: string, ca: string) => new X509Certificate(server).verify(new X509Certificate(ca).publicKey);
