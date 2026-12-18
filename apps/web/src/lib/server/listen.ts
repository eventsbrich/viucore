// Kandidaten für Top-10-Listen (alle Akku-Sensoren, alle update.*) aus dem Zustands-Speicher
import { ha } from './ha';
import { listenKandidaten } from '#lib/topliste.ts';

export const listenIds = () => listenKandidaten(ha.states.values());
