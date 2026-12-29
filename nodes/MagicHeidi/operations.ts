import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { compact, convertFields, multipartFile, toDay, toList } from '../shared/helpers';
import { apiJson, apiList, apiRequest } from '../shared/transport';

type Output = Array<Pick<INodeExecutionData, 'json' | 'binary'>>;

const PATHS: Record<string, string> = {
	client: '/clients',
	invoice: '/invoices',
	expense: '/expenses',
};

/** `document` option -> how the PDF is made out, and the label in the invoice's email history. */
const DOCUMENTS: Record<string, { paymentStatus: string; invoiceStatus: string }> = {
	late: { paymentStatus: 'late', invoiceStatus: 'reminder' },
	paid: { paymentStatus: 'paid', invoiceStatus: 'confirmation' },
	orderConfirmation: { paymentStatus: 'orderConfirmation', invoiceStatus: 'orderConfirmation' },
	deliveryBill: { paymentStatus: 'deliveryBill', invoiceStatus: 'deliveryBill' },
};

const one = (json: IDataObject): Output => [{ json }];

function collection(context: IExecuteFunctions, name: string, i: number): IDataObject {
	return context.getNodeParameter(name, i, {}) as IDataObject;
}

function recordId(context: IExecuteFunctions, name: string, i: number): string {
	const id = String(context.getNodeParameter(name, i, '', { extractValue: true }) ?? '').trim();
	if (!id) {
		throw new NodeOperationError(context.getNode(), 'No record selected', {
			description: 'Choose one from the list or enter its ID.',
			itemIndex: i,
		});
	}
	return id;
}

function parseItems(context: IExecuteFunctions, value: unknown, i: number): IDataObject[] {
	let items = value;
	if (typeof value === 'string') {
		try {
			items = JSON.parse(value);
		} catch {
			items = undefined;
		}
	}
	if (!Array.isArray(items)) {
		throw new NodeOperationError(context.getNode(), 'Line Items (JSON) must be a JSON array', {
			description: 'Example: [{"name": "Consulting", "units": 2, "price": 150, "vatRate": 8.1}]',
			itemIndex: i,
		});
	}
	return items as IDataObject[];
}

function updateFields(context: IExecuteFunctions, i: number): IDataObject {
	const { itemsJson, ...fields } = collection(context, 'updateFields', i);
	const body = convertFields(fields);
	if (itemsJson !== undefined && itemsJson !== '') body.items = parseItems(context, itemsJson, i);
	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(context.getNode(), 'Nothing to update', {
			description: 'Add at least one field under Update Fields.',
			itemIndex: i,
		});
	}
	return body;
}

function newInvoice(context: IExecuteFunctions, i: number): IDataObject {
	const body = convertFields(collection(context, 'additionalFields', i));
	body.type = context.getNodeParameter('type', i) as string;
	if (context.getNodeParameter('clientMode', i) === 'existing') {
		body.clientId = recordId(context, 'clientId', i);
	} else {
		body.client = {
			...convertFields(collection(context, 'clientFields', i)),
			name: context.getNodeParameter('clientName', i) as string,
		};
	}
	body.items =
		context.getNodeParameter('itemsMode', i) === 'json'
			? parseItems(context, context.getNodeParameter('itemsJson', i), i)
			: ((collection(context, 'items', i).item as IDataObject[] | undefined) ?? []);
	return body;
}

async function generatePdf(
	context: IExecuteFunctions,
	path: string,
	options: IDataObject,
	i: number,
) {
	const style = DOCUMENTS[options.document as string];
	const shared: IDataObject = compact({ locale: options.locale });
	if (style) shared.overrides = { invoice: { paymentStatus: style.paymentStatus } };
	const pdf = await apiJson.call(context, {
		method: 'POST',
		path: `${path}/generate`,
		body: { ...shared, reuse: true },
		itemIndex: i,
	});
	return { pdf, shared, style };
}

async function invoiceAction(
	context: IExecuteFunctions,
	operation: string,
	path: string,
	i: number,
): Promise<Output> {
	if (operation === 'recordPayment') {
		const body = {
			...convertFields(collection(context, 'additionalFields', i)),
			amount: context.getNodeParameter('amount', i) as number,
			methodName: context.getNodeParameter('methodName', i) as string,
		};
		return one(
			await apiJson.call(context, {
				method: 'POST',
				path: `${path}/record-payment`,
				body,
				itemIndex: i,
			}),
		);
	}

	const options = collection(context, 'options', i);
	const { pdf, shared, style } = await generatePdf(context, path, options, i);

	if (operation === 'send') {
		// The email carries the PDF generated last, so it was made just now with the same settings.
		const body: IDataObject = {
			...shared,
			...compact({ toEmail: options.toEmail, subject: options.subject, note: options.note }),
		};
		const ccEmails = toList(options.ccEmails);
		if (ccEmails.length) body.ccEmails = ccEmails;
		if (style) body.invoiceStatus = style.invoiceStatus;
		return one(
			await apiJson.call(context, { method: 'POST', path: `${path}/send`, body, itemIndex: i }),
		);
	}

	// getPdf: the link is signed, so it needs no API key.
	const file = (await context.helpers.httpRequest({
		method: 'GET',
		url: pdf.url as string,
		encoding: 'arraybuffer',
	})) as Buffer;
	const fileName = `${(pdf.filename as string) || 'invoice'}.pdf`;
	const property = context.getNodeParameter('binaryPropertyName', i) as string;
	return [
		{
			json: { ...pdf, filename: fileName },
			binary: {
				[property]: await context.helpers.prepareBinaryData(
					Buffer.from(file),
					fileName,
					'application/pdf',
				),
			},
		},
	];
}

async function scanReceipt(context: IExecuteFunctions, i: number): Promise<Output> {
	const property = context.getNodeParameter('binaryPropertyName', i) as string;
	const receipt = context.helpers.assertBinaryData(i, property);
	const file = await context.helpers.getBinaryDataBuffer(i, property);
	const { body, contentType } = multipartFile(
		'expense',
		file,
		receipt.fileName ?? `receipt.${receipt.fileExtension ?? 'pdf'}`,
		receipt.mimeType,
	);
	return one(
		await apiJson.call(context, {
			method: 'POST',
			path: '/expenses/scan-and-create',
			body,
			headers: { 'Content-Type': contentType, Accept: 'application/json' },
			itemIndex: i,
		}),
	);
}

async function createQrInvoice(context: IExecuteFunctions, i: number): Promise<Output> {
	const text = (name: string) => context.getNodeParameter(name, i) as string;
	const fields = compact(collection(context, 'additionalFields', i));
	const debtor = compact(collection(context, 'debtor', i));
	const chargesVat = Boolean(fields.vat_number);
	const items = (collection(context, 'qrItems', i).item as IDataObject[] | undefined) ?? [];

	const body: IDataObject = {
		...compact({
			language: fields.language,
			currency: fields.currency,
			reference: fields.reference,
			prices_include_vat: chargesVat ? fields.prices_include_vat : undefined,
		}),
		creditor: {
			name: text('creditorName'),
			street: text('creditorStreet'),
			postal_code: String(context.getNodeParameter('creditorPostalCode', i)),
			city: text('creditorCity'),
			iban: text('creditorIban'),
		},
		invoice: compact({
			number: String(context.getNodeParameter('invoiceNumber', i)),
			date: toDay(fields.date),
			due_date: toDay(fields.due_date),
			title: fields.title,
			intro: fields.intro,
			notes: fields.notes,
			vat_number: fields.vat_number,
		}),
		items: items.map(({ vat_rate, ...item }) => (chargesVat ? { ...item, vat_rate } : item)),
	};
	// The country alone (its default) is no client.
	if (Object.keys(debtor).some((key) => key !== 'country')) body.debtor = debtor;

	const request = {
		method: 'POST' as const,
		path: '/ai-invoice',
		body,
		anonymous: true,
		itemIndex: i,
	};
	if (context.getNodeParameter('output', i) === 'link') {
		return one(await apiJson.call(context, request));
	}

	const file = (await apiRequest.call(context, {
		...request,
		binary: true,
		headers: { Accept: 'application/pdf' },
	})) as Buffer;
	const number = String(context.getNodeParameter('invoiceNumber', i));
	const fileName = `invoice-${number.replace(/[^\w.-]+/g, '-')}.pdf`;
	const property = context.getNodeParameter('binaryPropertyName', i) as string;
	return [
		{
			json: { invoiceNumber: number, filename: fileName },
			binary: {
				[property]: await context.helpers.prepareBinaryData(file, fileName, 'application/pdf'),
			},
		},
	];
}

export async function runOperation(
	context: IExecuteFunctions,
	resource: string,
	operation: string,
	i: number,
): Promise<Output> {
	if (resource === 'qrInvoice') return await createQrInvoice(context, i);

	const path = PATHS[resource];
	const call = async (
		method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
		url: string,
		body?: IDataObject,
	) => one(await apiJson.call(context, { method, path: url, body, itemIndex: i }));

	switch (operation) {
		case 'getAll': {
			const limit = context.getNodeParameter('returnAll', i)
				? Infinity
				: (context.getNodeParameter('limit', i) as number);
			const filters = compact(collection(context, 'filters', i));
			const records = await apiList.call(context, path, filters, limit, i);
			return records.map((json) => ({ json }));
		}
		case 'create': {
			if (resource === 'invoice') return await call('POST', path, newInvoice(context, i));
			const body = convertFields(collection(context, 'additionalFields', i));
			if (resource === 'client') {
				body.name = context.getNodeParameter('name', i) as string;
			} else {
				body.description = context.getNodeParameter('description', i) as string;
				body.amount = context.getNodeParameter('amount', i) as number;
			}
			return await call('POST', path, body);
		}
		case 'upsert': {
			const client = {
				...convertFields(collection(context, 'additionalFields', i)),
				name: context.getNodeParameter('name', i) as string,
			};
			return await call('POST', `${path}/save`, { client });
		}
		case 'scan':
			return await scanReceipt(context, i);
	}

	const recordPath = `${path}/${encodeURIComponent(recordId(context, `${resource}Id`, i))}`;
	switch (operation) {
		case 'get':
			return await call('GET', recordPath);
		case 'delete':
			return await call('DELETE', recordPath);
		case 'update':
			return await call('PATCH', recordPath, updateFields(context, i));
		case 'getPdf':
		case 'send':
		case 'recordPayment':
			return await invoiceAction(context, operation, recordPath, i);
	}
	throw new NodeOperationError(context.getNode(), `Unknown operation: ${operation}`, {
		itemIndex: i,
	});
}
