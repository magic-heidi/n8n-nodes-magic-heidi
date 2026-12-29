# n8n-nodes-magic-heidi

Create Swiss QR invoices from your [n8n](https://n8n.io/) workflows.

[Magic Heidi](https://magicheidi.ch) is an invoicing and bookkeeping app for freelancers and small businesses in Switzerland. These nodes create invoices and quotes, email them, record payments and book expenses. You can also create a Swiss QR invoice PDF without an account.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Example workflows](#example-workflows) · [Good to know](#good-to-know) · [Development](#development)

## Installation

In n8n, open **Settings > Community nodes**, choose **Install** and enter `n8n-nodes-magic-heidi`. The [n8n guide](https://docs.n8n.io/integrations/community-nodes/installation/) explains the other ways.

## Credentials

You need a [Magic Heidi](https://magicheidi.ch) account. The resource **Free QR Invoice (No Account)** works without one.

1. In the Magic Heidi app, open **Settings > App information** and copy your API key.
2. In n8n, create a **Magic Heidi API** credential and paste the key.

The key gives full access to your account, so share it with nobody.

## Operations

| Resource | Operations |
| --- | --- |
| Invoice or Quote | Create, Download PDF, Send, Record Payment, Get, Get Many, Update, Delete |
| Client | Create, Create or Update, Get, Get Many, Update, Delete |
| Expense | Create, Create From Receipt, Get, Get Many, Update, Delete |
| Free QR Invoice (No Account) | Create |

The Magic Heidi node also works as a tool for n8n's AI Agent.

## Trigger

**Magic Heidi Trigger** starts a workflow when an invoice is paid, or when an invoice, a quote or an expense is created. It asks Magic Heidi at the interval you set under **Poll Times**.

- The first check after you activate the workflow only takes note of what is there. Events are reported from then on.
- Each check looks at your 100 newest records. For **Invoice Paid**, it also looks up 10 older unpaid invoices each time. With many old unpaid invoices, a late payment can therefore take a few checks to show up.

## Example workflows

Copy the content of a file and paste it into the n8n editor.

- [Free Swiss QR invoice as PDF](examples/free-qr-invoice.json): creates the PDF without an account. Replace the sample company and IBAN with yours.
- [Create an invoice and email it to the client](examples/create-and-send-invoice.json): saves the client, creates the invoice and sends it. Choose your credential in each node, and put your own address in the client step before you run it, because it sends a real email.

A few more ideas:

- **Webhook > Magic Heidi (Create Invoice)**: turn an order or a signed offer into an invoice.
- **Magic Heidi Trigger (Invoice Paid) > Slack**: tell your team when money arrives.
- **Gmail Trigger > Magic Heidi (Create From Receipt)**: book receipts that arrive by email.

## Good to know

- **Send** creates the PDF and emails it to your client right away. If the email service does not confirm, the node reports an error, but the email may still have gone out. Check the invoice in Magic Heidi before you send it again, and leave **Retry On Fail** off for this operation.
- **Payment reminders:** choose **Document > Payment Reminder** in the options of **Send** or **Download PDF**.
- **Safe retries:** set a **Custom ID** when you create something. A second attempt with the same ID fails instead of creating a duplicate.
- **Dates** are Swiss calendar days.
- **Line items from other nodes:** choose **Specify Line Items > Using JSON** and pass a list such as `[{"name": "Consulting", "units": 2, "price": 150, "vatRate": 8.1}]`.
- **Free QR invoices** carry a small line that says they were made with Magic Heidi. There is a limit of 20 per minute and 300 per day for each IP address. On n8n Cloud you may share that address with other users.

## Compatibility

Tested with n8n 2.50.

## Development

```bash
npm install
npm run dev    # n8n with these nodes at http://localhost:5678
npm run lint
npm test       # builds, then runs the tests
```

To release, run `npm run release`. It pushes a version tag, and GitHub Actions publishes that version to npm.

## Resources

- [Magic Heidi API documentation](https://api.magicheidi.ch/v1/docs)
- [Magic Heidi support](https://magicheidi.ch/support)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](LICENSE)
