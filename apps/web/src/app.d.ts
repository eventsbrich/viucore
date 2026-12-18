// See https://svelte.dev/docs/kit/types#app.d.ts
import type { User } from '#lib/server/auth.ts';
import type { Device } from '#lib/server/devices.ts';

declare global {
	namespace App {
		interface Locals {
			user: User | null;
			/** Gekoppeltes (oder wartendes) Tablet, erkannt am Geräte-Cookie */
			device: Device | null;
			/** Sprache der Oberfläche für diese Anfrage (lib/i18n.svelte.ts) */
			sprache: 'de' | 'en';
		}
	}
}

export {};
