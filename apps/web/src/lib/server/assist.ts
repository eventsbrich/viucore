// Home Assistant Assist: Text an einen Gesprächsagenten (Standard oder z. B. conversation.claude)
import { ha } from './ha';

export interface AssistResult {
	speech: string;
	conversationId: string;
}

export async function converse(text: string, agent = '', conversationId = ''): Promise<AssistResult> {
	const r = await ha.command<{
		response?: { speech?: { plain?: { speech?: string } }; response_type?: string; data?: { code?: string } };
		conversation_id?: string;
	}>({
		type: 'conversation/process',
		text,
		language: 'de',
		...(agent ? { agent_id: agent } : {}),
		...(conversationId ? { conversation_id: conversationId } : {})
	});
	return { speech: r?.response?.speech?.plain?.speech ?? '', conversationId: r?.conversation_id ?? '' };
}

/** Verfügbare Gesprächsagenten (für Auswahl und MCP) */
export async function agents(): Promise<{ id: string; name: string }[]> {
	const r = await ha.command<{ agents?: { id: string; name: string }[] }>({ type: 'conversation/agent/list', language: 'de' });
	return r?.agents ?? [];
}

/** Durchsage auf einem Echo (Alexa Devices oder Alexa Media Player) */
export { announce } from './alexa';
