import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { apiList } from '../shared/transport';
import { pollCreated, pollPaid, type PollState } from './polling';

const EVENTS: Record<string, { path: string; type?: string; sample: IDataObject }> = {
	expenseCreated: { path: '/expenses', sample: {} },
	invoiceCreated: { path: '/invoices', type: 'normal', sample: { type: 'invoice' } },
	invoicePaid: { path: '/invoices', type: 'normal', sample: { type: 'invoice', status: 'paid' } },
	quoteCreated: { path: '/invoices', type: 'quote', sample: { type: 'quote' } },
};

export class MagicHeidiTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Magic Heidi Trigger',
		name: 'magicHeidiTrigger',
		icon: { light: 'file:../../icons/magicHeidi.png', dark: 'file:../../icons/magicHeidi.png' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow when an invoice is created or paid in Magic Heidi',
		defaults: { name: 'Magic Heidi Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'magicHeidiApi', required: true }],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Expense Created', value: 'expenseCreated' },
					{ name: 'Invoice Created', value: 'invoiceCreated' },
					{ name: 'Invoice Paid', value: 'invoicePaid' },
					{ name: 'Quote Created', value: 'quoteCreated' },
				],
				default: 'invoicePaid',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const event = this.getNodeParameter('event') as string;
		const { path, type, sample } = EVENTS[event];

		// "Fetch test event" shows the newest matching record and remembers nothing.
		if (this.getMode() === 'manual') {
			const latest = await apiList.call(this, path, sample, 1);
			return latest.length ? [this.helpers.returnJsonArray(latest)] : null;
		}

		const staticData = this.getWorkflowStaticData('node');
		const previous =
			staticData.event === event ? (staticData.state as unknown as PollState) : undefined;
		const { state, found } =
			event === 'invoicePaid'
				? await pollPaid.call(this, previous)
				: await pollCreated.call(this, path, previous);

		staticData.event = event;
		staticData.state = state as unknown as IDataObject;

		const matches = found.filter((record) => !type || (record.type ?? 'normal') === type);
		return matches.length ? [this.helpers.returnJsonArray(matches)] : null;
	}
}
