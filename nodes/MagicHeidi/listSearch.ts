import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';
import { apiList, apiPage } from '../shared/transport';

type Label = (record: IDataObject) => string;

const PAGE_SIZE = 100;

const firstLine = (value: unknown) => String(value ?? '').split('\n')[0];
const day = (value: unknown) => String(value ?? '').slice(0, 10);

/** The API has no text search, so a search term is matched against the labels here. */
async function search(
	context: ILoadOptionsFunctions,
	path: string,
	label: Label,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const toResult = (record: IDataObject): INodeListSearchItems => ({
		name: label(record),
		value: record.id as string,
	});
	if (filter) {
		const term = filter.toLowerCase();
		const all = (await apiList.call(context, path)).map(toResult);
		return { results: all.filter(({ name }) => name.toLowerCase().includes(term)) };
	}
	const qs: IDataObject = { limit: PAGE_SIZE };
	if (paginationToken) qs.cursor = paginationToken;
	const page = await apiPage.call(context, path, qs);
	return { results: page.items.map(toResult), paginationToken: page.nextCursor ?? undefined };
}

export async function searchClients(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
) {
	const label: Label = ({ name, city }) => firstLine(name) + (city ? ` (${city as string})` : '');
	return await search(this, '/clients', label, filter, paginationToken);
}

export async function searchInvoices(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
) {
	const label: Label = ({ type, number, date, currency, totals }) => {
		const kind = type === 'quote' ? 'Quote' : 'Invoice';
		const total = Number((totals as IDataObject | undefined)?.total ?? 0).toFixed(2);
		return `${kind} ${number as number}, ${day(date)}, ${currency as string} ${total}`;
	};
	return await search(this, '/invoices', label, filter, paginationToken);
}

export async function searchExpenses(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
) {
	const label: Label = ({ description, date, amount }) =>
		`${firstLine(description) || 'Expense'}, ${day(date)}, CHF ${Number(amount ?? 0).toFixed(2)}`;
	return await search(this, '/expenses', label, filter, paginationToken);
}

async function options(
	context: ILoadOptionsFunctions,
	path: string,
	filters: IDataObject,
	limit?: number,
): Promise<INodePropertyOptions[]> {
	const records = await apiList.call(context, path, filters, limit);
	return records.map(({ name, id }) => ({ name: name as string, value: id as string }));
}

export async function getExpenseCategories(this: ILoadOptionsFunctions) {
	return await options(this, '/categories', { type: 'expense' });
}

export async function getPaymentMethods(this: ILoadOptionsFunctions) {
	return await options(this, '/categories', { type: 'payment' });
}

export async function getBankAccounts(this: ILoadOptionsFunctions) {
	return await options(this, '/bank-accounts', {}, 50);
}
