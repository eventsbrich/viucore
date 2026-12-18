// Aktuelle Darstellungs-Vorlieben im Browser (kommen über die Daten des Wurzel-Layouts)
import { page } from '$app/state';
import { DEFAULT_UI, type UiPrefs } from './ui';

export function ui(): UiPrefs {
	return { ...DEFAULT_UI, ...((page.data as { ui?: Partial<UiPrefs> }).ui ?? {}) };
}
