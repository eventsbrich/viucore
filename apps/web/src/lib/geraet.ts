// Geräteklasse einer Seite – abgeleitet aus der Bühnengröße (für Filter, Menüs und die Handy-App)
export type Klasse = 'handy' | 'tablet' | 'bildschirm';

export const KLASSEN: Record<Klasse, string> = { tablet: 'Tablet', handy: 'Handy', bildschirm: 'Bildschirm' };

export const geraetKlasse = (c: { w: number; h: number }): Klasse => (c.w <= 600 ? 'handy' : c.w >= 1600 ? 'bildschirm' : 'tablet');

/** Handy-Browser (nicht Tablet): Android mit „Mobile“, iPhone */
export const istHandy = (ua: string) => /iPhone|iPod/.test(ua) || (/Android/.test(ua) && /Mobile/.test(ua) && !/ViuCoreDisplay/.test(ua));
