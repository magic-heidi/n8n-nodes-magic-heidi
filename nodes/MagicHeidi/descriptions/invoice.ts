import type { INodeProperties } from 'n8n-workflow';
import { clientFields } from './client';
import { customId, languages, locator, pagination, show, vatRates } from './common';

const newClient = {
	show: { resource: ['invoice'], operation: ['create'], clientMode: ['details'] },
};

export const itemsJsonHint = '[{"name": "Consulting", "units": 2, "price": 150, "vatRate": 8.1}]';

const documentFields: INodeProperties[] = [
	{
		displayName: 'Bank Account Name or ID',
		name: 'bankId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getBankAccounts' },
		default: '',
		description:
			'The account the client pays to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Confirm Date Outside Current Year',
		name: 'confirmDate',
		type: 'boolean',
		default: false,
		description: 'Whether to accept an invoice date that is not in the current calendar year',
	},
	{
		displayName: 'Currency Code',
		name: 'currency',
		type: 'string',
		default: 'CHF',
		placeholder: 'e.g. CHF',
		description: 'Three-letter ISO currency code. Swiss QR bills exist for CHF and EUR.',
	},
	{
		displayName: 'Date',
		name: 'date',
		type: 'dateTime',
		default: '',
		description: 'Invoice date. Today when left out.',
	},
	{
		displayName: 'Footer Text',
		name: 'description',
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		description: 'Text below the line items',
	},
	{
		displayName: 'Header Text',
		name: 'headerDescription',
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		description: 'Text above the line items',
	},
	{
		displayName: 'Invoice Number',
		name: 'version',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 1,
		description: 'Must be unused in that year. The next free number when left out.',
	},
	{
		displayName: 'Language',
		name: 'language',
		type: 'options',
		options: languages,
		default: 'de',
	},
	{
		displayName: 'Prices',
		name: 'vatMode',
		type: 'options',
		options: [
			{ name: 'Exclude VAT', value: 'additive', description: 'VAT is added on top' },
			{ name: 'Include VAT', value: 'inclusive', description: 'VAT is already in the prices' },
		],
		default: 'additive',
	},
	{
		displayName: 'Repeat',
		name: 'recurring',
		type: 'options',
		options: [
			{ name: 'Every 4 Months', value: 'triYearly' },
			{ name: 'Every 6 Months', value: 'biYearly' },
			{ name: 'Monthly', value: 'monthly' },
			{ name: 'Never', value: 'disabled' },
			{ name: 'Quarterly', value: 'quarterly' },
			{ name: 'Yearly', value: 'yearly' },
		],
		default: 'disabled',
		description: 'Whether Magic Heidi creates this invoice again on a schedule',
	},
	{
		displayName: 'VAT Enabled',
		name: 'vatEnabled',
		type: 'boolean',
		default: true,
		description: 'Whether the invoice has VAT. Your company setting applies when left out.',
	},
];

const documentStyle: INodeProperties = {
	displayName: 'Document',
	name: 'document',
	type: 'options',
	options: [
		{ name: 'Delivery Note', value: 'deliveryBill' },
		{ name: 'Invoice or Quote', value: 'original', description: 'The document as it is stored' },
		{ name: 'Order Confirmation', value: 'orderConfirmation' },
		{ name: 'Payment Confirmation', value: 'paid' },
		{ name: 'Payment Reminder', value: 'late' },
	],
	default: 'original',
	description: 'What the document is made out as. The stored invoice does not change.',
};

const documentLanguage: INodeProperties = {
	displayName: 'Language',
	name: 'locale',
	type: 'options',
	options: languages,
	default: 'de',
	description: 'Language of the PDF. Your account language when left out.',
};

export const invoiceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['invoice'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create an invoice or a quote',
				action: 'Create an invoice or quote',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete an invoice or a quote permanently',
				action: 'Delete an invoice',
			},
			{
				name: 'Download PDF',
				value: 'getPdf',
				description: 'Create the PDF with the Swiss QR bill and download it',
				action: 'Download an invoice PDF',
			},
			{ name: 'Get', value: 'get', description: 'Retrieve an invoice', action: 'Get an invoice' },
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of invoices and quotes',
				action: 'Get many invoices',
			},
			{
				name: 'Record Payment',
				value: 'recordPayment',
				description: 'Record a payment that arrived for an invoice',
				action: 'Record a payment for an invoice',
			},
			{
				name: 'Send',
				value: 'send',
				description: 'Email the invoice PDF to the client',
				action: 'Send an invoice by email',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Update an invoice',
				action: 'Update an invoice',
			},
		],
		default: 'create',
	},
	locator(
		'Invoice',
		'invoiceId',
		'searchInvoices',
		show('invoice', ['get', 'update', 'delete', 'getPdf', 'send', 'recordPayment']),
		'The invoice or quote to work with',
	),

	// Create
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		required: true,
		options: [
			{ name: 'Invoice', value: 'normal' },
			{ name: 'Quote', value: 'quote' },
		],
		default: 'normal',
		displayOptions: show('invoice', ['create']),
	},
	{
		displayName: 'Specify Client',
		name: 'clientMode',
		type: 'options',
		required: true,
		options: [
			{
				name: 'By Name and Address',
				value: 'details',
				description: 'Uses the client with this name or email, or creates one',
			},
			{ name: 'Existing Client', value: 'existing' },
		],
		default: 'existing',
		displayOptions: show('invoice', ['create']),
	},
	locator(
		'Client',
		'clientId',
		'searchClients',
		{ show: { resource: ['invoice'], operation: ['create'], clientMode: ['existing'] } },
		'The client who gets the invoice',
	),
	{
		displayName: 'Client Name',
		name: 'clientName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. ACME GmbH',
		displayOptions: newClient,
	},
	{
		displayName: 'Client Fields',
		name: 'clientFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: newClient,
		options: clientFields,
	},
	{
		displayName: 'Specify Line Items',
		name: 'itemsMode',
		type: 'options',
		required: true,
		options: [
			{ name: 'Using Fields Below', value: 'fields' },
			{ name: 'Using JSON', value: 'json' },
		],
		default: 'fields',
		displayOptions: show('invoice', ['create']),
	},
	{
		displayName: 'Line Items',
		name: 'items',
		type: 'fixedCollection',
		required: true,
		typeOptions: { multipleValues: true, sortable: true },
		placeholder: 'Add Line Item',
		default: { item: [{ name: '', units: 1, price: 0, vatRate: 8.1, discount: 0 }] },
		displayOptions: {
			show: { resource: ['invoice'], operation: ['create'], itemsMode: ['fields'] },
		},
		options: [
			{
				displayName: 'Item',
				name: 'item',
				values: [
					{
						displayName: 'Description',
						name: 'name',
						type: 'string',
						typeOptions: { rows: 2 },
						required: true,
						default: '',
						placeholder: 'e.g. Consulting',
						description: 'The first line is the title. More lines are allowed.',
					},
					{
						displayName: 'Discount (%)',
						name: 'discount',
						type: 'number',
						typeOptions: { minValue: 0, maxValue: 100 },
						default: 0,
					},
					{
						displayName: 'Quantity',
						name: 'units',
						type: 'number',
						default: 1,
					},
					{
						displayName: 'Unit Price',
						name: 'price',
						type: 'number',
						typeOptions: { numberPrecision: 2 },
						default: 0,
						description: 'In the invoice currency',
					},
					{
						displayName: 'VAT Rate',
						name: 'vatRate',
						type: 'options',
						options: vatRates,
						default: 8.1,
						description: 'Only used when the invoice has VAT',
					},
				],
			},
		],
	},
	{
		displayName: 'Line Items (JSON)',
		name: 'itemsJson',
		type: 'json',
		required: true,
		default: itemsJsonHint,
		displayOptions: {
			show: { resource: ['invoice'], operation: ['create'], itemsMode: ['json'] },
		},
		description: 'List of line items, each with name, units, price and vatRate',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('invoice', ['create']),
		options: [...documentFields.slice(0, 3), customId, ...documentFields.slice(3)],
	},

	// Update
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('invoice', ['update']),
		options: [
			...documentFields.slice(0, 8),
			{
				displayName: 'Line Items (JSON)',
				name: 'itemsJson',
				type: 'json',
				default: itemsJsonHint,
				description: 'Replaces all line items of the invoice, so include the ones to keep',
			},
			...documentFields.slice(8),
		],
	},

	// Get many
	...pagination('invoice'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('invoice', ['getAll']),
		options: [
			{
				displayName: 'Client ID',
				name: 'clientId',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Paid', value: 'paid' },
					{ name: 'Unpaid', value: 'unpaid' },
				],
				default: 'unpaid',
			},
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				options: [
					{ name: 'Invoice', value: 'invoice' },
					{ name: 'Quote', value: 'quote' },
				],
				default: 'invoice',
			},
			{
				displayName: 'Year',
				name: 'year',
				type: 'number',
				default: 2026,
				description: 'Only documents dated in this calendar year',
			},
		],
	},

	// Download PDF
	{
		displayName: 'Put Output File in Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the output binary field to put the file in',
		displayOptions: show('invoice', ['getPdf']),
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('invoice', ['getPdf']),
		options: [documentStyle, documentLanguage],
	},

	// Send
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('invoice', ['send']),
		options: [
			{
				displayName: 'CC Emails',
				name: 'ccEmails',
				type: 'string',
				default: '',
				placeholder: 'e.g. finance@acme.ch, office@acme.ch',
				description:
					"Separated by commas. The client's own CC addresses are used when both this and To Email are left out.",
			},
			documentStyle,
			documentLanguage,
			{
				displayName: 'Message',
				name: 'note',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				description: "Text of the email. The invoice's footer text when left out.",
			},
			{ displayName: 'Subject', name: 'subject', type: 'string', default: '' },
			{
				displayName: 'To Email',
				name: 'toEmail',
				type: 'string',
				default: '',
				placeholder: 'e.g. billing@acme.ch',
				description: "The client's email address when left out",
			},
		],
	},

	// Record payment
	{
		displayName: 'Amount',
		name: 'amount',
		type: 'number',
		required: true,
		typeOptions: { numberPrecision: 2 },
		default: 0,
		displayOptions: show('invoice', ['recordPayment']),
		description: 'In the invoice currency',
	},
	{
		displayName: 'Payment Method',
		name: 'methodName',
		type: 'string',
		required: true,
		default: 'Bank transfer',
		placeholder: 'e.g. TWINT',
		displayOptions: show('invoice', ['recordPayment']),
		description: 'Name of the payment method. Magic Heidi creates it if you do not have it yet.',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('invoice', ['recordPayment']),
		options: [
			{
				displayName: 'Date',
				name: 'date',
				type: 'dateTime',
				default: '',
				description: 'When the money arrived. Today when left out.',
			},
			{
				displayName: 'Mark as Paid',
				name: 'markPaid',
				type: 'boolean',
				default: true,
				description:
					'Whether the invoice counts as paid after this payment. When left out, it does once the payments cover the total.',
			},
		],
	},
];
