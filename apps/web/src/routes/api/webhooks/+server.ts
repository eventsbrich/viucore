// Webhook-Liste für den Editor (nur Name/ID, keine Adressen)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listWebhooks } from '#lib/server/automation.ts';

export const GET: RequestHandler = async () => json(listWebhooks().map((h) => ({ id: h.id, name: h.name })));
