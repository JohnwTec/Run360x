export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
}

export interface GmailLabel {
  id: string;
  name: string;
  type?: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  snippet: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  labelIds: string[];
  isUnread: boolean;
  isStarred: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
}

export class GmailAuthExpiredError extends Error {
  constructor(message = 'Sessão do Gmail expirada. Faça login novamente.') {
    super(message);
    this.name = 'GmailAuthExpiredError';
  }
}

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

async function gmailFetch<T>(
  accessToken: string,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new GmailAuthExpiredError();
  }

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      (data as { error?: { message?: string } })?.error?.message ||
      `Erro na API do Gmail (${res.status})`;
    throw new Error(apiMessage);
  }

  return data as T;
}

function getHeader(
  headers: Array<{ name: string; value: string }> | undefined,
  name: string
): string {
  if (!headers) return '';
  const match = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return match?.value || '';
}

function decodeBase64Url(encoded?: string): string {
  if (!encoded) return '';
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4;
    const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function stripHtmlTagsToText(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

function extractBodyText(payload?: GmailPart): string {
  if (!payload) return '';

  const findMime = (part: GmailPart, targetMime: string): string | null => {
    if (part.mimeType === targetMime && part.body?.data) {
      return decodeBase64Url(part.body.data);
    }
    if (part.parts) {
      for (const child of part.parts) {
        const found = findMime(child, targetMime);
        if (found !== null) return found;
      }
    }
    return null;
  };

  const plain = findMime(payload, 'text/plain');
  if (plain) return plain.trim();

  const html = findMime(payload, 'text/html');
  if (html) return stripHtmlTagsToText(html);

  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data).trim();
  }

  return '';
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeSubject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function buildRawMimeMessage(to: string, subject: string, body: string): string {
  const cleanTo = sanitizeHeaderValue(to);
  const encodedSubject = encodeMimeSubject(subject || '(Sem assunto)');
  const raw = [
    `To: ${cleanTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    body,
  ].join('\r\n');
  return encodeBase64Url(raw);
}

export async function fetchGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(accessToken, '/profile');
}

export async function fetchGmailLabels(accessToken: string): Promise<GmailLabel[]> {
  const data = await gmailFetch<{ labels?: GmailLabel[] }>(accessToken, '/labels');
  return data.labels || [];
}

export async function fetchGmailMessages(
  accessToken: string,
  options: { labelId?: string; query?: string; maxResults?: number } = {}
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams();
  params.set('maxResults', String(options.maxResults ?? 15));
  if (options.labelId && options.labelId !== 'ALL') {
    params.append('labelIds', options.labelId);
  }
  if (options.query?.trim()) {
    params.set('q', options.query.trim());
  }

  const list = await gmailFetch<{ messages?: Array<{ id: string; threadId: string }> }>(
    accessToken,
    `/messages?${params.toString()}`
  );

  if (!list.messages || list.messages.length === 0) {
    return [];
  }

  const summaries = await Promise.all(
    list.messages.map(async (item) => {
      const msg = await gmailFetch<{
        id: string;
        threadId: string;
        snippet?: string;
        labelIds?: string[];
        payload?: { headers?: Array<{ name: string; value: string }> };
      }>(
        accessToken,
        `/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`
      );
      const labelIds = msg.labelIds || [];
      return {
        id: msg.id,
        threadId: msg.threadId,
        snippet: msg.snippet || '',
        subject: getHeader(msg.payload?.headers, 'Subject') || '(Sem assunto)',
        from: getHeader(msg.payload?.headers, 'From') || 'Remetente desconhecido',
        to: getHeader(msg.payload?.headers, 'To') || '',
        date: getHeader(msg.payload?.headers, 'Date') || '',
        labelIds,
        isUnread: labelIds.includes('UNREAD'),
        isStarred: labelIds.includes('STARRED'),
      };
    })
  );

  return summaries;
}

export async function fetchGmailMessageDetail(
  accessToken: string,
  messageId: string
): Promise<GmailMessageDetail> {
  const msg = await gmailFetch<{
    id: string;
    threadId: string;
    snippet?: string;
    labelIds?: string[];
    payload?: GmailPart & { headers?: Array<{ name: string; value: string }> };
  }>(accessToken, `/messages/${encodeURIComponent(messageId)}?format=full`);

  const labelIds = msg.labelIds || [];
  return {
    id: msg.id,
    threadId: msg.threadId,
    snippet: msg.snippet || '',
    subject: getHeader(msg.payload?.headers, 'Subject') || '(Sem assunto)',
    from: getHeader(msg.payload?.headers, 'From') || 'Remetente desconhecido',
    to: getHeader(msg.payload?.headers, 'To') || '',
    date: getHeader(msg.payload?.headers, 'Date') || '',
    labelIds,
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
    bodyText: extractBodyText(msg.payload) || msg.snippet || '(Mensagem sem conteúdo textual)',
  };
}

export async function sendGmailMessage(
  accessToken: string,
  payload: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const raw = buildRawMimeMessage(payload.to, payload.subject, payload.body);
  return gmailFetch<{ id: string }>(accessToken, '/messages/send', {
    method: 'POST',
    body: JSON.stringify({ raw }),
  });
}

export async function createGmailDraft(
  accessToken: string,
  payload: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const raw = buildRawMimeMessage(payload.to, payload.subject, payload.body);
  return gmailFetch<{ id: string }>(accessToken, '/drafts', {
    method: 'POST',
    body: JSON.stringify({ message: { raw } }),
  });
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  addLabelIds: string[],
  removeLabelIds: string[]
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/modify`, {
    method: 'POST',
    body: JSON.stringify({ addLabelIds, removeLabelIds }),
  });
}

export async function trashGmailMessage(
  accessToken: string,
  messageId: string
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function deleteGmailMessagePermanently(
  accessToken: string,
  messageId: string
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
}
