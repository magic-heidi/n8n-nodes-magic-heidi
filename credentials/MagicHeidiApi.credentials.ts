import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class MagicHeidiApi implements ICredentialType {
	name = 'magicHeidiApi';

	displayName = 'Magic Heidi API';

	icon: Icon = { light: 'file:../icons/magicHeidi.png', dark: 'file:../icons/magicHeidi.png' };

	documentationUrl = 'https://github.com/magic-heidi/n8n-nodes-magic-heidi#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'In the Magic Heidi app, open Settings, then App information, and copy the API key. It gives full access to your account.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.magicheidi.ch/v1',
			url: '/clients',
			qs: { limit: 1 },
		},
	};
}
