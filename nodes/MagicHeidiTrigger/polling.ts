import type { IDataObject, IPollFunctions, JsonObject } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { apiJson, apiList } from '../shared/transport';

/** What is remembered between polls. The API has no webhooks or "changed since" filter. */
export interface PollState {
	/** Ids that were already looked at, newest first. */
	seen: string[];
	/** Paid event: ids of the documents that were still unpaid. */
	unpaid?: string[];
}

export interface PollResult {
	state: PollState;
	found: IDataObject[];
}

const PAGE_SIZE = 100;
/**
 * More than a page is noted at the start: deleting a record moves an older one
 * onto the page, and that one must not look new.
 */
const SEEN_AT_START = 1000;
const MAX_SEEN = 2000;
const OLDER_CHECKS_PER_POLL = 10;

const idOf = (record: IDataObject) => record.id as string;

function remember(newest: IDataObject[], seen: string[]): string[] {
	return [...new Set([...newest.map(idOf), ...seen])].slice(0, MAX_SEEN);
}

/** New records among the newest ones. The first poll only takes note of what is there. */
export async function pollCreated(
	this: IPollFunctions,
	path: string,
	previous?: PollState,
): Promise<PollResult> {
	if (!previous) {
		const existing = await apiList.call(this, path, {}, SEEN_AT_START);
		return { state: { seen: existing.map(idOf) }, found: [] };
	}
	const newest = await apiList.call(this, path, {}, PAGE_SIZE);
	const seen = new Set(previous.seen);
	return {
		state: { seen: remember(newest, previous.seen) },
		found: newest.filter((record) => !seen.has(idOf(record))).reverse(),
	};
}

/**
 * Invoices that were unpaid (or not there) at the last poll and are paid now.
 * The newest ones come with the page; a few older unpaid ones are looked up in
 * turn, so an invoice paid late is found without reading the whole account.
 */
export async function pollPaid(this: IPollFunctions, previous?: PollState): Promise<PollResult> {
	if (!previous) {
		const existing = await apiList.call(this, '/invoices', {}, SEEN_AT_START);
		const unpaid = await apiList.call(this, '/invoices', { status: 'unpaid' });
		return { state: { seen: existing.map(idOf), unpaid: unpaid.map(idOf) }, found: [] };
	}

	const newest = await apiList.call(this, '/invoices', {}, PAGE_SIZE);
	const seen = new Set(previous.seen);
	const wasUnpaid = new Set(previous.unpaid);
	const onPage = new Set(newest.map(idOf));
	const found = newest.filter(
		(record) => record.isPaid && (wasUnpaid.has(idOf(record)) || !seen.has(idOf(record))),
	);
	const unpaidOnPage = newest.filter((record) => !record.isPaid).map(idOf);

	const older = [...wasUnpaid].filter((id) => !onPage.has(id));
	const stillUnpaid: string[] = [];
	for (const id of older.slice(0, OLDER_CHECKS_PER_POLL)) {
		try {
			const record = await apiJson.call(this, {
				method: 'GET',
				path: `/invoices/${encodeURIComponent(id)}`,
			});
			if (record.isPaid) found.push(record);
			else stillUnpaid.push(id);
		} catch (error) {
			// Deleted since the last poll.
			if (error.httpCode !== '404') throw new NodeApiError(this.getNode(), error as JsonObject);
		}
	}
	return {
		state: {
			seen: remember(newest, previous.seen),
			// Those just checked go to the back of the queue.
			unpaid: [...unpaidOnPage, ...older.slice(OLDER_CHECKS_PER_POLL), ...stillUnpaid],
		},
		found: found.reverse(),
	};
}
