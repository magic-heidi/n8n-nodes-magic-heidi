const assert = require('node:assert/strict');
const { test } = require('node:test');
const { pollCreated, pollPaid } = require('../dist/nodes/MagicHeidiTrigger/polling.js');

/** A poll context whose API serves `invoices` (newest first) in pages, like Magic Heidi. */
function context(account) {
	const calls = [];
	const answer = (statusCode, body) => ({ statusCode, headers: {}, body });
	return {
		calls,
		getNode: () => ({ name: 'Trigger', type: 'magicHeidiTrigger', typeVersion: 1 }),
		helpers: {
			httpRequestWithAuthentication: async (_credential, { url, qs }) => {
				const path = url.split('/v1')[1];
				calls.push(path);
				if (path !== '/invoices') {
					const record = account.invoices.find(({ id }) => path === `/invoices/${id}`);
					return record
						? answer(200, { data: record })
						: answer(404, { error: 'Document not found', code: 'not_found' });
				}
				const matching = account.invoices.filter((i) => qs.status !== 'unpaid' || !i.isPaid);
				const start = Number(qs.cursor ?? 0);
				const end = start + qs.limit;
				return answer(200, {
					data: {
						items: matching.slice(start, end),
						nextCursor: end < matching.length ? String(end) : null,
					},
				});
			},
		},
	};
}

const invoice = (id, isPaid = false) => ({ id, isPaid });
const ids = (records) => records.map(({ id }) => id);

test('the first check reports nothing, later ones only what is new', async () => {
	const account = { invoices: [invoice('b'), invoice('a')] };
	const first = await pollCreated.call(context(account), '/invoices');
	assert.deepEqual(first.found, []);

	account.invoices.unshift(invoice('d'), invoice('c'));
	const second = await pollCreated.call(context(account), '/invoices', first.state);
	assert.deepEqual(ids(second.found), ['c', 'd']);

	const third = await pollCreated.call(context(account), '/invoices', second.state);
	assert.deepEqual(third.found, []);
});

test('an older record that moves up after a deletion is not new', async () => {
	const account = { invoices: Array.from({ length: 300 }, (_, i) => invoice(`i${i}`, true)) };
	const created = await pollCreated.call(context(account), '/invoices');
	const paid = await pollPaid.call(context(account));
	account.invoices.splice(0, 50);
	assert.deepEqual(
		(await pollCreated.call(context(account), '/invoices', created.state)).found,
		[],
	);
	assert.deepEqual((await pollPaid.call(context(account), paid.state)).found, []);
});

test('an invoice is reported once when it is paid', async () => {
	const account = { invoices: [invoice('b'), invoice('a')] };
	const first = await pollPaid.call(context(account));
	assert.deepEqual(first.found, []);
	account.invoices[1].isPaid = true;
	const second = await pollPaid.call(context(account), first.state);
	assert.deepEqual(ids(second.found), ['a']);
	const third = await pollPaid.call(context(account), second.state);
	assert.deepEqual(third.found, []);
});

test('an invoice created and paid between two checks is reported', async () => {
	const account = { invoices: [] };
	const first = await pollPaid.call(context(account));
	account.invoices.push(invoice('a', true));
	assert.deepEqual(ids((await pollPaid.call(context(account), first.state)).found), ['a']);
});

test('old invoices that are paid late are found within a few checks', async () => {
	const account = {
		invoices: [
			...Array.from({ length: 150 }, (_, i) => invoice(`paid${i}`, true)),
			...Array.from({ length: 25 }, (_, i) => invoice(`old${i}`)),
		],
	};
	let { state } = await pollPaid.call(context(account));
	account.invoices.find(({ id }) => id === 'old24').isPaid = true;
	account.invoices = account.invoices.filter(({ id }) => id !== 'old0'); // deleted: ignored
	const found = [];
	for (let i = 0; i < 4; i++) {
		const api = context(account);
		const result = await pollPaid.call(api, state);
		assert.ok(api.calls.length <= 11);
		found.push(...ids(result.found));
		state = result.state;
	}
	assert.deepEqual(found, ['old24']);
	assert.ok(!state.unpaid.includes('old0'));
});
