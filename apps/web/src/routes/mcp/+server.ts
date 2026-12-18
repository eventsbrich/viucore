// MCP-Endpunkt (Streamable HTTP, nur JSON-Antworten). Anmeldung: Authorization: Bearer <Token>
import type { RequestHandler } from './$types';
import { checkMcpToken, handleRpc } from '#lib/server/mcp.ts';

const deny = () => new Response(JSON.stringify({ error: 'Token fehlt oder ist ungültig' }), { status: 401, headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer' } });

export const POST: RequestHandler = async ({ request }) => {
	if (!checkMcpToken(request.headers.get('authorization'))) return deny();
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400 });
	}
	const list = Array.isArray(body) ? body : [body];
	const out = (await Promise.all(list.map((m) => handleRpc(m)))).filter((x) => x !== null);
	if (!out.length) return new Response(null, { status: 202 });
	return Response.json(Array.isArray(body) ? out : out[0]);
};

// Kein Server-Push: GET (SSE) wird nicht angeboten
export const GET: RequestHandler = ({ request }) => (checkMcpToken(request.headers.get('authorization')) ? new Response(null, { status: 405, headers: { allow: 'POST' } }) : deny());
export const DELETE: RequestHandler = () => new Response(null, { status: 204 });
