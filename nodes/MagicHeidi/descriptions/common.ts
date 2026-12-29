import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

export const languages: INodePropertyOptions[] = [
	{ name: 'English', value: 'en' },
	{ name: 'French', value: 'fr' },
	{ name: 'German', value: 'de' },
	{ name: 'Italian', value: 'it' },
];

export const vatRates: INodePropertyOptions[] = [
	{ name: '0%', value: 0 },
	{ name: '2.6% (Reduced)', value: 2.6 },
	{ name: '3.8% (Accommodation)', value: 3.8 },
	{ name: '8.1% (Standard)', value: 8.1 },
];

export function show(resource: string, operation: string[]): INodeProperties['displayOptions'] {
	return { show: { resource: [resource], operation } };
}

export function pagination(resource: string): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			displayOptions: show(resource, ['getAll']),
			description: 'Whether to return all results or only up to a given limit',
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1 },
			default: 50,
			displayOptions: {
				show: { resource: [resource], operation: ['getAll'], returnAll: [false] },
			},
			description: 'Max number of results to return',
		},
	];
}

export function locator(
	displayName: string,
	name: string,
	searchListMethod: string,
	displayOptions: INodeProperties['displayOptions'],
	description: string,
): INodeProperties {
	return {
		displayName,
		name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions,
		description,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod, searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. Xk2pQ9rT4vW8yZ1a',
			},
		],
	};
}

export const customId: INodeProperties = {
	displayName: 'Custom ID',
	name: 'id',
	type: 'string',
	default: '',
	description:
		'Your own ID for the new record. A second attempt with the same ID fails instead of creating a duplicate, which makes retries safe.',
};
