// Kurz verhindern, dass eine Berührung das Seitenmenü einblendet –
// z. B. wenn im 3D-Haus ein Gerät angetippt wird (das öffnet stattdessen sein Widget).
let until = 0;
export const suppressMenu = (ms = 900) => {
	until = Date.now() + ms;
};
export const menuSuppressed = () => Date.now() < until;
