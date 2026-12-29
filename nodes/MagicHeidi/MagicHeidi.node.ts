import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import {
	clientDescription,
	expenseDescription,
	invoiceDescription,
	qrInvoiceDescription,
} from './descriptions';
import * as lists from './listSearch';
import { runOperation } from './operations';

export class MagicHeidi implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Magic Heidi',
		name: 'magicHeidi',
		icon: { light: 'file:../../icons/magicHeidi.png', dark: 'file:../../icons/magicHeidi.png' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Create Swiss QR invoices and quotes, record payments and manage expenses',
		defaults: { name: 'Magic Heidi' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'magicHeidiApi',
				required: true,
				displayOptions: { show: { resource: ['client', 'expense', 'invoice'] } },
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Client', value: 'client' },
					{ name: 'Expense', value: 'expense' },
					{ name: 'Free QR Invoice (No Account)', value: 'qrInvoice' },
					{ name: 'Invoice or Quote', value: 'invoice' },
				],
				default: 'invoice',
			},
			...clientDescription,
			...expenseDescription,
			...invoiceDescription,
			...qrInvoiceDescription,
		],
	};

	methods = {
		listSearch: {
			searchClients: lists.searchClients,
			searchExpenses: lists.searchExpenses,
			searchInvoices: lists.searchInvoices,
		},
		loadOptions: {
			getBankAccounts: lists.getBankAccounts,
			getExpenseCategories: lists.getExpenseCategories,
			getPaymentMethods: lists.getPaymentMethods,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				const results = await runOperation(this, resource, operation, i);
				returnData.push(...results.map((result) => ({ ...result, pairedItem: { item: i } })));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: error.message, details: error.description ?? null },
						pairedItem: { item: i },
					});
					continue;
				}
				// Both constructors return an error of their own kind unchanged.
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}
		return [returnData];
	}
}
