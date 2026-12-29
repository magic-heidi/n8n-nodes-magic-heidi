const assert = require('node:assert/strict');
const { test } = require('node:test');
const { convertFields, multipartFile, toDay } = require('../dist/nodes/shared/helpers.js');
const { apiJson } = require('../dist/nodes/shared/transport.js');

function context(...answers) {
	const requests = [];
	const respond = async (options) => {
		requests.push(options);
		return answers[Math.min(requests.length, answers.length) - 1];
	};
	return {
		requests,
		getNode: () => ({ name: 'Magic Heidi', type: 'magicHeidi', typeVersion: 1 }),
		helpers: {
			httpRequest: respond,
			httpRequestWithAuthentication: async (_name, options) => await respond(options),
		},
	};
}
const ok = { statusCode: 200, headers: {}, body: { success: true, data: { id: 'a' } } };

test('waits and tries again when the API says how long', async () => {
	const busy = { statusCode: 429, headers: { 'retry-after': '0.01' }, body: {} };
	const api = context(busy, ok);
	assert.deepEqual(await apiJson.call(api, { method: 'GET', path: '/clients' }), { id: 'a' });
	assert.equal(api.requests.length, 2);
});

test('never repeats an email that may have gone out', async () => {
	const failed = {
		statusCode: 502,
		headers: {},
		body: { error: 'Not confirmed', code: 'upstream_unavailable' },
	};
	const api = context(failed, ok);
	await assert.rejects(
		apiJson.call(api, { method: 'POST', path: '/invoices/a/send' }),
		/Not confirmed/,
	);
	assert.equal(api.requests.length, 1);
});

test('lists every field the API refused', async () => {
	const refused = {
		statusCode: 400,
		headers: {},
		body: {
			error: 'Invalid request.',
			code: 'validation_failed',
			details: {
				errors: [
					{ field: 'items[0].vatRate', message: '7.5 is not a Swiss VAT rate' },
					{ field: 'creditor.iban', message: '`creditor.iban` is not valid' },
				],
			},
		},
	};
	await assert.rejects(apiJson.call(context(refused), { method: 'POST', path: '/invoices' }), {
		httpCode: '400',
		description: 'items[0].vatRate: 7.5 is not a Swiss VAT rate\n`creditor.iban` is not valid',
	});
});

test('dates become the day the user meant', () => {
	assert.equal(toDay('2026-03-01T00:00:00'), '2026-03-01'); // n8n date picker
	assert.equal(toDay('2026-03-01'), '2026-03-01');
	assert.equal(toDay('2026-02-28T23:30:00.000Z'), '2026-03-01'); // already the next day in Zurich
	assert.equal(toDay('2026-03-01T00:00:00.000+01:00'), '2026-03-01');
	assert.equal(toDay(''), undefined);
});

test('empty fields are left out, false and 0 are kept', () => {
	assert.deepEqual(
		convertFields({ email: '', isPaid: false, vatRate: 0, ccEmails: 'a@x.ch; b@x.ch' }),
		{
			isPaid: false,
			vatRate: 0,
			ccEmails: ['a@x.ch', 'b@x.ch'],
		},
	);
});

test('a file name cannot break the upload', () => {
	const { body } = multipartFile('expense', Buffer.from('x'), 'a"\r\nX: 1.pdf', 'application/pdf');
	assert.match(body.toString(), /filename="a___X: 1.pdf"\r\n/);
});
