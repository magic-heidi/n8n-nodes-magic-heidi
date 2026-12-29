import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, sleep } from 'n8n-workflow';

export const BASE_URL = 'https://api.magicheidi.ch/v1';

const PAGE_SIZE = 200;
const MAX_ATTEMPTS = 4;
const MAX_WAIT_SECONDS = 60;

export type Context = IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions;

export interface ApiRequest {
	method: IHttpRequestMethods;
	path: string;
	qs?: IDataObject;
	body?: IDataObject | Buffer;
	headers?: IDataObject;
	/** The free AI Invoice API needs no API key. */
	anonymous?: boolean;
	/** Return the raw file instead of JSON. */
	binary?: boolean;
	itemIndex?: number;
}

function parseBody(body: unknown): IDataObject {
	if (Buffer.isBuffer(body) || body instanceof ArrayBuffer) {
		return parseBody(Buffer.from(body as Buffer).toString('utf8'));
	}
	if (typeof body === 'string') {
		try {
			return JSON.parse(body) as IDataObject;
		} catch {
			// Not JSON, for example an error page of a proxy on the way.
			return {};
		}
	}
	return (body ?? {}) as IDataObject;
}

function apiError(context: Context, response: IN8nHttpFullResponse, itemIndex?: number) {
	const body = parseBody(response.body);
	const details = (body.details ?? {}) as IDataObject;
	const problems = ((details.errors as IDataObject[] | undefined) ?? [])
		.map(({ field, message }) =>
			String(message).includes(`\`${field as string}\``)
				? message
				: `${field as string}: ${message as string}`,
		)
		.join('\n');
	const message = problems
		? 'Magic Heidi did not accept the request'
		: ((body.error as string) ?? `Magic Heidi answered with status ${response.statusCode}`);
	return new NodeApiError(context.getNode(), body as JsonObject, {
		message,
		description: problems || (body.code ? `Error code: ${body.code as string}` : undefined),
		httpCode: String(response.statusCode),
		itemIndex,
	});
}

/** One API call. Returns `data` of the answer, or a Buffer with `binary`. */
export async function apiRequest(
	this: Context,
	request: ApiRequest,
): Promise<IDataObject | Buffer> {
	const options: IHttpRequestOptions = {
		method: request.method,
		url: `${BASE_URL}${request.path}`,
		qs: request.qs,
		body: request.body,
		headers: { 'User-Agent': 'n8n-nodes-magic-heidi', ...request.headers },
		json: !Buffer.isBuffer(request.body) && !request.binary,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};
	if (request.binary) options.encoding = 'arraybuffer';

	for (let attempt = 1; ; attempt++) {
		let response: IN8nHttpFullResponse;
		try {
			response = (
				request.anonymous
					? await this.helpers.httpRequest(options)
					: await this.helpers.httpRequestWithAuthentication.call(this, 'magicHeidiApi', options)
			) as IN8nHttpFullResponse;
		} catch (error) {
			throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: request.itemIndex });
		}

		if (response.statusCode < 400) {
			if (request.binary) return Buffer.from(response.body as unknown as Buffer);
			return (parseBody(response.body).data ?? {}) as IDataObject;
		}

		// With a Retry-After header nothing was stored or sent, so trying again is safe.
		// Other failures are never retried here: a repeated send could email a client twice.
		const wait = Number(response.headers['retry-after']);
		const canRetry =
			[429, 503].includes(response.statusCode) && wait > 0 && wait <= MAX_WAIT_SECONDS;
		if (!canRetry || attempt >= MAX_ATTEMPTS) throw apiError(this, response, request.itemIndex);
		await sleep(wait * 1000);
	}
}

export async function apiJson(this: Context, request: ApiRequest): Promise<IDataObject> {
	return (await apiRequest.call(this, request)) as IDataObject;
}

export interface Page {
	items: IDataObject[];
	nextCursor: string | null;
}

export async function apiPage(
	this: Context,
	path: string,
	qs: IDataObject,
	itemIndex?: number,
): Promise<Page> {
	return (await apiJson.call(this, { method: 'GET', path, qs, itemIndex })) as unknown as Page;
}

/** Every item of a paged list, or the first `limit`. */
export async function apiList(
	this: Context,
	path: string,
	filters: IDataObject = {},
	limit = Infinity,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	let cursor: string | null = null;
	do {
		const qs: IDataObject = { ...filters, limit: Math.min(PAGE_SIZE, limit - items.length) };
		if (cursor) qs.cursor = cursor;
		const page: Page = await apiPage.call(this, path, qs, itemIndex);
		items.push(...page.items);
		cursor = page.nextCursor;
	} while (cursor && items.length < limit);
	return items;
}
