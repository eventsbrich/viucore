import type { RequestHandler } from './$types';
import { buildReport, reportName } from '#lib/server/logreport.ts';
import { log } from '#lib/server/log.ts';

export const GET: RequestHandler = ({ locals }) => {
	log.info('protokoll', `Heruntergeladen von ${locals.user?.name}`);
	return new Response(buildReport(), {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'content-disposition': `attachment; filename="${reportName()}"`,
			'cache-control': 'no-store'
		}
	});
};
