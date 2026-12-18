// QR-Codes als SVG (uqr, ohne Abhängigkeiten) – dunkle Punkte auf Weiß, damit jede Handykamera sie liest
import { renderSVG } from 'uqr';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function qrSvg(text: string, label = 'QR-Code'): string {
	return renderSVG(text, { border: 2, pixelSize: 8, ecc: 'M', whiteColor: '#ffffff', blackColor: '#0b0e13' }).replace(
		'<svg ',
		`<svg shape-rendering="crispEdges" role="img" aria-label="${esc(label)}" width="100%" height="100%" `
	);
}
