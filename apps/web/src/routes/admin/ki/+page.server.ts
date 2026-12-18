import type { Actions, PageServerLoad } from './$types';
import { mcpStatus, newMcpToken, revokeMcp } from '#lib/server/mcp.ts';
import { agents } from '#lib/server/assist.ts';
import { ha } from '#lib/server/ha.ts';
import { log } from '#lib/server/log.ts';

export const load: PageServerLoad = async ({ url }) => {
	let list: { id: string; name: string }[] = [];
	try {
		list = await agents();
	} catch {
		/* HA nicht verbunden */
	}
	const states = [...ha.states.values()];
	return {
		mcp: mcpStatus(),
		origin: url.origin,
		agents: list,
		echos: states.filter((s) => s.entity_id.startsWith('media_player.') && (/echo|alexa/i.test(s.entity_id + String(s.attributes.friendly_name ?? '')) || 'last_called' in s.attributes)).map((s) => s.entity_id),
		stt: states.filter((s) => s.entity_id.startsWith('stt.')).map((s) => s.entity_id)
	};
};

export const actions: Actions = {
	token: async ({ locals }) => {
		const token = newMcpToken();
		log.info('mcp', `Neues Token erzeugt von ${locals.user?.name}`);
		return { token };
	},
	revoke: async ({ locals }) => {
		revokeMcp();
		log.info('mcp', `Zugang widerrufen von ${locals.user?.name}`);
		return { ok: 'MCP-Zugang ist aus. Verbundene KI-Programme haben keinen Zugriff mehr.' };
	}
};
