export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  rowCount?: number;
  columnCount?: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl?: string;
  sheets: SheetTabInfo[];
}

export class SheetsAuthExpiredError extends Error {
  constructor(message = 'Sessão do Google expirada. Faça login novamente.') {
    super(message);
    this.name = 'SheetsAuthExpiredError';
  }
}

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function googleApiFetch<T>(
  accessToken: string,
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    const data = await res.json().catch(() => ({}));
    const msg = (data as { error?: { message?: string } })?.error?.message || '';
    if (res.status === 401 || msg.toLowerCase().includes('insufficient')) {
      throw new SheetsAuthExpiredError(
        res.status === 403
          ? 'Permissões do Google Sheets não concedidas nesta sessão. Clique em "Sign in with Google" para autorizar.'
          : 'Sessão do Google expirada. Faça login novamente.'
      );
    }
    throw new Error(msg || `Erro na API do Google Sheets (${res.status})`);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      (data as { error?: { message?: string } })?.error?.message ||
      `Erro na API do Google Sheets (${res.status})`;
    throw new Error(apiMessage);
  }

  return data as T;
}

export async function listGoogleSpreadsheets(
  accessToken: string,
  searchQuery = ''
): Promise<DriveSpreadsheetFile[]> {
  const escaped = searchQuery.trim().replace(/'/g, "\\'");
  const qParts = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    'trashed=false',
  ];
  if (escaped) {
    qParts.push(`name contains '${escaped}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '25',
  });

  const data = await googleApiFetch<{ files?: DriveSpreadsheetFile[] }>(
    accessToken,
    `${DRIVE_API_BASE}/files?${params.toString()}`
  );
  return data.files || [];
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const params = new URLSearchParams({
    fields: 'spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title,gridProperties)',
  });

  const data = await googleApiFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(accessToken, `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?${params.toString()}`);

  const sheets: SheetTabInfo[] = (data.sheets || []).map((s, idx) => ({
    sheetId: s.properties?.sheetId ?? idx,
    title: s.properties?.title || `Aba ${idx + 1}`,
    rowCount: s.properties?.gridProperties?.rowCount,
    columnCount: s.properties?.gridProperties?.columnCount,
  }));

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Planilha sem título',
    spreadsheetUrl: data.spreadsheetUrl,
    sheets,
  };
}

export async function fetchSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  cellRange = 'A1:Z100'
): Promise<string[][]> {
  const fullRange = `${quoteSheetTitle(sheetTitle)}!${cellRange}`;
  const data = await googleApiFetch<{ values?: string[][] }>(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(fullRange)}`
  );
  return data.values || [];
}

export async function createRun360xSpreadsheet(
  accessToken: string,
  title: string,
  initialRows: string[][]
): Promise<SpreadsheetMetadata> {
  const defaultTabTitle = 'Treinos RUN360X';
  const created = await googleApiFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(accessToken, SHEETS_API_BASE, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() || 'RUN360X - Diário de Corridas' },
      sheets: [{ properties: { title: defaultTabTitle } }],
    }),
  });

  const actualTabTitle = created.sheets?.[0]?.properties?.title || defaultTabTitle;

  if (initialRows.length > 0) {
    await updateSheetRangeValues(
      accessToken,
      created.spreadsheetId,
      actualTabTitle,
      'A1',
      initialRows
    );
  }

  return fetchSpreadsheetMetadata(accessToken, created.spreadsheetId);
}

export async function appendSheetRows(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: string[][]
): Promise<void> {
  const fullRange = `${quoteSheetTitle(sheetTitle)}!A1`;
  const params = new URLSearchParams({
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
  });
  await googleApiFetch(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(fullRange)}:append?${params.toString()}`,
    {
      method: 'POST',
      body: JSON.stringify({ values: rows }),
    }
  );
}

export async function updateSheetRangeValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  a1Range: string,
  values: string[][]
): Promise<void> {
  const cleanRange = a1Range.trim() || 'A1';
  const fullRange = `${quoteSheetTitle(sheetTitle)}!${cleanRange}`;
  const params = new URLSearchParams({ valueInputOption: 'USER_ENTERED' });
  await googleApiFetch(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(fullRange)}?${params.toString()}`,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
}

export async function clearSheetRangeValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  a1Range: string
): Promise<void> {
  const cleanRange = a1Range.trim();
  const fullRange = `${quoteSheetTitle(sheetTitle)}!${cleanRange}`;
  await googleApiFetch(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(fullRange)}:clear`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}
