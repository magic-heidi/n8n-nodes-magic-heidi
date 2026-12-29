import type { IDataObject } from 'n8n-workflow';

/** The object without empty values, so the API applies its own defaults. */
export function compact(source: IDataObject): IDataObject {
	return Object.fromEntries(
		Object.entries(source).filter(
			([, value]) => value !== undefined && value !== null && value !== '',
		),
	);
}

/**
 * A date parameter as the calendar day YYYY-MM-DD. n8n's date picker gives a
 * local time without an offset, whose day is what the user picked. A value with
 * an offset is converted to the Swiss day, the one Magic Heidi books on.
 */
export function toDay(value: unknown): string | undefined {
	if (value === undefined || value === null || value === '') return undefined;
	const text = value instanceof Date ? value.toISOString() : String(value).trim();
	if (!/T.*(Z|[+-]\d{2}:?\d{2})$/.test(text)) {
		return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : text;
	}
	const date = new Date(text);
	if (Number.isNaN(date.getTime())) return text;
	return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(date);
}

/** "a@x.ch, b@x.ch" as a list. */
export function toList(value: unknown): string[] {
	const parts = Array.isArray(value) ? value.map(String) : String(value ?? '').split(/[,;]/);
	return parts.map((part) => part.trim()).filter(Boolean);
}

/** Replaces the parameters that the API wants in another shape. */
export function convertFields(fields: IDataObject): IDataObject {
	const out = compact(fields);
	for (const key of ['date', 'recurringDueDate']) {
		if (key in out) out[key] = toDay(out[key]);
	}
	if ('ccEmails' in out) out.ccEmails = toList(out.ccEmails);
	return out;
}

/** A single-file multipart/form-data body. */
export function multipartFile(field: string, file: Buffer, fileName: string, mimeType: string) {
	const boundary = `----MagicHeidi${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
	const safeName = fileName.replace(/["\\\r\n]/g, '_');
	const safeType = mimeType.replace(/[\r\n]/g, '');
	const head = `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${safeName}"\r\nContent-Type: ${safeType}\r\n\r\n`;
	return {
		body: Buffer.concat([Buffer.from(head, 'utf8'), file, Buffer.from(`\r\n--${boundary}--\r\n`)]),
		contentType: `multipart/form-data; boundary=${boundary}`,
	};
}
