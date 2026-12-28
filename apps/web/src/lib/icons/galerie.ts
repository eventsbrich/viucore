// Symbole aus der Galerie: „sym:name“ (mitgelieferte Sammlung, static/symbole.svg) oder ein eigenes Bild (/api/photo/…)
const SYM = /^sym:([a-z0-9-]{1,40})$/;
const BILD = /^\/api\/photo\/[0-9a-f-]{36}\.(jpg|png|webp|svg)$/;

export const symbolName = (v: string) => SYM.exec(v)?.[1] ?? '';
export const istBildSymbol = (v: string) => BILD.test(v);
export const istGalerieSymbol = (v: string) => SYM.test(v) || BILD.test(v);
