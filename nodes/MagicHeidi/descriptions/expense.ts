import type { INodeProperties } from 'n8n-workflow';
import { customId, locator, pagination, show, vatRates } from './common';

const amount: INodeProperties = {
	displayName: 'Amount (CHF)',
	name: 'amount',
	type: 'number',
	typeOptions: { numberPrecision: 2 },
	default: 0,
	description: 'In CHF with VAT included. Negative for a refund.',
};

const text: INodeProperties = {
	displayName: 'Description',
	name: 'description',
	type: 'string',
	default: '',
	placeholder: 'e.g. Train ticket to Bern',
};

const date: INodeProperties = {
	displayName: 'Date',
	name: 'date',
	type: 'dateTime',
	default: '',
	description: 'Date of the receipt. Today when left out.',
};

const original: INodeProperties[] = [
	{
		displayName: 'Original Amount',
		name: 'originalAmount',
		type: 'number',
		typeOptions: { numberPrecision: 2 },
		default: 0,
		description: 'Amount on the receipt if it is not in CHF',
	},
	{
		displayName: 'Original Currency Code',
		name: 'originalCurrency',
		type: 'string',
		default: '',
		placeholder: 'e.g. EUR',
	},
	{
		displayName: 'Paid',
		name: 'isPaid',
		type: 'boolean',
		default: true,
		description: 'Whether the expense is already paid',
	},
];

const vatRate: INodeProperties = {
	displayName: 'VAT Rate',
	name: 'vatRate',
	type: 'options',
	options: vatRates,
	default: 8.1,
};

export const expenseDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['expense'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create an expense from values',
				action: 'Create an expense',
			},
			{
				name: 'Create From Receipt',
				value: 'scan',
				description: 'Read a receipt (PDF or image) and create the expense with the file attached',
				action: 'Create an expense from a receipt',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete an expense permanently',
				action: 'Delete an expense',
			},
			{ name: 'Get', value: 'get', description: 'Retrieve an expense', action: 'Get an expense' },
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of expenses',
				action: 'Get many expenses',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Update an expense',
				action: 'Update an expense',
			},
		],
		default: 'create',
	},
	locator(
		'Expense',
		'expenseId',
		'searchExpenses',
		show('expense', ['get', 'update', 'delete']),
		'The expense to work with',
	),
	{ ...text, required: true, displayOptions: show('expense', ['create']) },
	{ ...amount, required: true, displayOptions: show('expense', ['create']) },
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('expense', ['create']),
		options: [
			{
				displayName: 'Category',
				name: 'category',
				type: 'string',
				default: '',
				placeholder: 'e.g. Travel',
				description: 'Name of the category. Magic Heidi creates it if you do not have it yet.',
			},
			customId,
			date,
			...original,
			{
				displayName: 'Payment Method',
				name: 'paymentMethod',
				type: 'string',
				default: '',
				placeholder: 'e.g. Credit Card',
				description:
					'Name of the payment method. Magic Heidi creates it if you do not have it yet.',
			},
			vatRate,
		],
	},
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the input binary field containing the receipt',
		displayOptions: show('expense', ['scan']),
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('expense', ['update']),
		options: [
			amount,
			{
				displayName: 'Category Name or ID',
				name: 'categoryID',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getExpenseCategories' },
				default: '',
				description:
					'The expense category. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			date,
			text,
			...original,
			{
				displayName: 'Payment Method Name or ID',
				name: 'paymentMethodID',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getPaymentMethods' },
				default: '',
				description:
					'How the expense was paid. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			vatRate,
		],
	},
	...pagination('expense'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('expense', ['getAll']),
		options: [
			{
				displayName: 'Category Name or ID',
				name: 'categoryId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getExpenseCategories' },
				default: '',
				description:
					'Only expenses of this category. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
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
				displayName: 'Year',
				name: 'year',
				type: 'number',
				default: 2026,
				description: 'Only expenses dated in this calendar year',
			},
		],
	},
];
