// Schriften zur Auswahl (Google Fonts). ViuCore lädt eine Schrift beim ersten Gebrauch einmal herunter und liefert sie danach selbst aus.
export const TEXT_FONTS = ['Inter', 'Sora', 'Geist', 'Space Grotesk', 'Manrope', 'DM Sans', 'Outfit', 'Lexend', 'Nunito', 'Poppins', 'Rubik', 'Quicksand', 'Montserrat'];
export const NUM_FONTS = ['Sora', 'Inter', 'Geist Mono', 'JetBrains Mono', 'Space Mono', 'IBM Plex Mono', 'Roboto Mono', 'DM Mono'];
/** Auffällige Schriften, nur für einzelne Textfelder */
export const ZIER_FONTS = ['Bebas Neue', 'Oswald', 'Orbitron', 'Playfair Display', 'Lobster', 'Pacifico', 'Caveat', 'Dancing Script', 'Permanent Marker'];
export const ALLE_FONTS = [...new Set([...TEXT_FONTS, ...NUM_FONTS, ...ZIER_FONTS])];
export const fontSlug = (f: string) => f.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
