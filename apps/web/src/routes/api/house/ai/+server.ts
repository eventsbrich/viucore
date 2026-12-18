// KI-Anbieter in Home Assistant (ai_task.*)
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { aiEntities } from '#lib/server/house.ts';

export const GET: RequestHandler = async () => json(await aiEntities());
