// Sprachsteuerung ohne Tippen: das Tablet schickt sein Mikrofon (16 kHz, 16 bit, mono) in kleinen Stücken,
// ViuCore reicht es an die Sprach-Pipeline von Home Assistant weiter (Aktivierungswort → Erkennung → Antwort → Sprachausgabe)
// und meldet dem Tablet „ich höre zu“, den erkannten Text und die Antwort.
import { ha } from './ha';
import { log } from './log';
import { getDevice, sendToDevice } from './devices';

type Phase = 'hoere' | 'text' | 'antwort' | 'ton' | 'fehler' | 'ende';
export interface VoiceShow {
	phase: Phase;
	text?: string;
	url?: string;
}

type Session = {
	run: ReturnType<typeof ha.runPipeline> | null;
	handler: number | null;
	buffer: Uint8Array[];
	last: number;
	pauseUntil: number;
	errors: number;
	conversation: string;
	awake: boolean;
};
const g = globalThis as unknown as { __viucoreVoice?: Map<string, Session>; __viucoreVoiceTimer?: ReturnType<typeof setInterval> };
const sessions = (g.__viucoreVoice ??= new Map());

const show = (device: string, v: VoiceShow) => sendToDevice(device, { type: 'voice', voice: v });

function stop(s: Session) {
	if (s.run && s.handler !== null) s.run.audio(s.handler, new Uint8Array(0)); // Ende des Audiostroms
	s.run?.end();
	s.run = null;
	s.handler = null;
	s.buffer = [];
	s.awake = false;
}

function start(device: string, s: Session) {
	const pipeline = String(getDevice(device)?.config.voicePipeline ?? '') || undefined;
	try {
		s.run = ha.runPipeline(
			{
				start_stage: 'wake_word',
				end_stage: 'tts',
				input: { sample_rate: 16000, timeout: 3600 },
				...(pipeline ? { pipeline } : {}),
				...(s.conversation ? { conversation_id: s.conversation } : {})
			},
			(ev) => onEvent(device, s, ev)
		);
		s.run.accepted.catch((e) => {
			log.warn('sprache', `Pipeline abgelehnt: ${(e as Error).message}`);
			s.run = null;
			backoff(s);
		});
	} catch (e) {
		s.run = null;
		backoff(s);
		log.debug('sprache', (e as Error).message);
	}
}

/** nach Fehlern nicht ständig neu starten (z. B. Aktivierungswort in HA nicht eingerichtet) */
function backoff(s: Session) {
	s.errors++;
	s.pauseUntil = Date.now() + Math.min(5 * 60_000, 5000 * 2 ** Math.min(6, s.errors));
}

function onEvent(device: string, s: Session, ev: { type: string; data?: Record<string, unknown> }) {
	const d = ev.data ?? {};
	switch (ev.type) {
		case 'run-start': {
			const rd = d.runner_data as { stt_binary_handler_id?: number } | undefined;
			s.handler = typeof rd?.stt_binary_handler_id === 'number' ? rd.stt_binary_handler_id : null;
			if (s.run && s.handler !== null) for (const c of s.buffer) s.run.audio(s.handler, c);
			s.buffer = [];
			break;
		}
		case 'wake_word-end':
			if (d.wake_word_output && Object.keys(d.wake_word_output as object).length) {
				s.awake = true;
				s.errors = 0;
				show(device, { phase: 'hoere' });
			}
			break;
		case 'stt-end': {
			const text = String((d.stt_output as { text?: string } | undefined)?.text ?? '').trim();
			if (text) show(device, { phase: 'text', text });
			break;
		}
		case 'intent-end': {
			const out = d.intent_output as { conversation_id?: string; response?: { speech?: { plain?: { speech?: string } } } } | undefined;
			s.conversation = out?.conversation_id ?? '';
			const speech = out?.response?.speech?.plain?.speech ?? '';
			if (speech) show(device, { phase: 'antwort', text: speech });
			break;
		}
		case 'tts-end': {
			const url = String((d.tts_output as { url?: string } | undefined)?.url ?? '');
			if (url.startsWith('/api/tts_proxy/')) show(device, { phase: 'ton', url: '/api/sprache/ton?u=' + encodeURIComponent(url) });
			break;
		}
		case 'run-end':
			if (s.awake) show(device, { phase: 'ende' });
			s.run?.end();
			s.run = null;
			s.handler = null;
			s.awake = false;
			break;
		case 'error': {
			const code = String(d.code ?? '');
			const wasAwake = s.awake;
			s.run?.end();
			s.run = null;
			s.handler = null;
			s.awake = false;
			if (code === 'wake-word-timeout' || code === 'disconnected') break; // einfach weiter lauschen
			if (wasAwake) show(device, { phase: 'fehler', text: code === 'stt-no-text-recognized' ? 'Nicht verstanden – bitte noch einmal.' : String(d.message ?? 'Fehler in der Sprach-Pipeline') });
			else {
				log.warn('sprache', `Pipeline-Fehler: ${code} ${String(d.message ?? '')}`.trim());
				backoff(s);
			}
			break;
		}
	}
}

/** Ein Stück Mikrofon-Audio vom Tablet */
export function feed(device: string, chunk: Uint8Array): { ok: boolean; paused?: boolean } {
	if (ha.status !== 'verbunden') return { ok: false };
	let s = sessions.get(device);
	if (!s) sessions.set(device, (s = { run: null, handler: null, buffer: [], last: 0, pauseUntil: 0, errors: 0, conversation: '', awake: false }));
	s.last = Date.now();
	if (s.pauseUntil > Date.now()) return { ok: true, paused: true };
	if (!s.run) start(device, s);
	if (!s.run) return { ok: true, paused: true };
	if (s.handler === null) {
		if (s.buffer.length < 20) s.buffer.push(chunk);
	} else s.run.audio(s.handler, chunk);
	ensureTimer();
	return { ok: true };
}

/** Tablet hört nicht mehr zu (z. B. App im Hintergrund) → Pipeline nach kurzer Stille beenden */
function ensureTimer() {
	if (g.__viucoreVoiceTimer) return;
	g.__viucoreVoiceTimer = setInterval(() => {
		for (const [id, s] of sessions) {
			if (Date.now() - s.last > 6000) {
				stop(s);
				sessions.delete(id);
			}
		}
	}, 3000);
}

/** Sprachausgabe von HA für das Tablet holen (nur tts_proxy-Pfade) */
export async function ttsAudio(path: string): Promise<Response | null> {
	if (!/^\/api\/tts_proxy\/[A-Za-z0-9_.-]+$/.test(path)) return null;
	const r = await ha.authRequest(path, { method: 'GET' });
	if (!r.ok) return null;
	return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') ?? 'audio/mpeg', 'Cache-Control': 'no-store' } });
}
