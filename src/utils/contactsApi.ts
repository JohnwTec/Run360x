export interface GoogleContactItem {
  resourceName: string;
  etag?: string;
  displayName: string;
  givenName: string;
  familyName: string;
  email: string;
  phone: string;
  organization: string;
  jobTitle: string;
  notes: string;
  photoUrl?: string;
  source: 'connections' | 'other';
}

export interface MyGoogleAccountProfile {
  displayName: string;
  email: string;
  phone: string;
  organization: string;
  address: string;
  photoUrl?: string;
}

export interface ContactDraftPayload {
  givenName: string;
  familyName: string;
  email: string;
  phone: string;
  organization: string;
  jobTitle: string;
  notes: string;
}

export class ContactsAuthExpiredError extends Error {
  constructor(message = 'Sessão do Google expirada. Faça login novamente.') {
    super(message);
    this.name = 'ContactsAuthExpiredError';
  }
}

const PEOPLE_API_BASE = 'https://people.googleapis.com/v1';

interface RawPerson {
  resourceName?: string;
  etag?: string;
  names?: Array<{ displayName?: string; givenName?: string; familyName?: string }>;
  emailAddresses?: Array<{ value?: string }>;
  phoneNumbers?: Array<{ value?: string }>;
  organizations?: Array<{ name?: string; title?: string }>;
  biographies?: Array<{ value?: string }>;
  addresses?: Array<{ formattedValue?: string }>;
  photos?: Array<{ url?: string; default?: boolean }>;
}

async function peopleFetch<T>(
  accessToken: string,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${PEOPLE_API_BASE}${path}`, {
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
      throw new ContactsAuthExpiredError(
        res.status === 403
          ? 'Permissões do Google Contatos não concedidas nesta sessão. Clique em "Sign in with Google" para autorizar.'
          : 'Sessão do Google expirada. Faça login novamente.'
      );
    }
    throw new Error(msg || `Erro na API do Google Contatos (${res.status})`);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      (data as { error?: { message?: string } })?.error?.message ||
      `Erro na API do Google Contatos (${res.status})`;
    throw new Error(apiMessage);
  }

  return data as T;
}

function mapRawPerson(person: RawPerson, source: 'connections' | 'other'): GoogleContactItem {
  const primaryName = person.names?.[0];
  const email = person.emailAddresses?.[0]?.value || '';
  const phone = person.phoneNumbers?.[0]?.value || '';
  const org = person.organizations?.[0];
  const bio = person.biographies?.[0]?.value || '';
  const photo = person.photos?.find((p) => !p.default)?.url || person.photos?.[0]?.url;

  const givenName = primaryName?.givenName || '';
  const familyName = primaryName?.familyName || '';
  const fallbackName = [givenName, familyName].filter(Boolean).join(' ') || email || phone || 'Sem nome';

  return {
    resourceName: person.resourceName || `contact_${Math.random().toString(36).slice(2)}`,
    etag: person.etag,
    displayName: primaryName?.displayName || fallbackName,
    givenName,
    familyName,
    email,
    phone,
    organization: org?.name || '',
    jobTitle: org?.title || '',
    notes: bio,
    photoUrl: photo,
    source,
  };
}

export async function fetchMyGoogleProfile(
  accessToken: string
): Promise<MyGoogleAccountProfile> {
  const person = await peopleFetch<RawPerson>(
    accessToken,
    '/people/me?personFields=names,emailAddresses,phoneNumbers,addresses,organizations,photos'
  );
  return {
    displayName: person.names?.[0]?.displayName || 'Atleta Google',
    email: person.emailAddresses?.[0]?.value || '',
    phone: person.phoneNumbers?.[0]?.value || '',
    organization: person.organizations?.[0]?.name || '',
    address: person.addresses?.[0]?.formattedValue || '',
    photoUrl: person.photos?.[0]?.url,
  };
}

export async function fetchGoogleContacts(
  accessToken: string,
  pageSize = 100
): Promise<GoogleContactItem[]> {
  const params = new URLSearchParams({
    personFields: 'names,emailAddresses,phoneNumbers,organizations,biographies,photos',
    sortOrder: 'FIRST_NAME_ASCENDING',
    pageSize: String(pageSize),
  });
  const data = await peopleFetch<{ connections?: RawPerson[] }>(
    accessToken,
    `/people/me/connections?${params.toString()}`
  );
  return (data.connections || []).map((p) => mapRawPerson(p, 'connections'));
}

export async function searchGoogleContacts(
  accessToken: string,
  query: string
): Promise<GoogleContactItem[]> {
  const params = new URLSearchParams({
    query: query.trim(),
    readMask: 'names,emailAddresses,phoneNumbers,organizations,biographies,photos',
    pageSize: '30',
  });
  const data = await peopleFetch<{ results?: Array<{ person?: RawPerson }> }>(
    accessToken,
    `/people:searchContacts?${params.toString()}`
  );
  return (data.results || [])
    .filter((r) => Boolean(r.person))
    .map((r) => mapRawPerson(r.person!, 'connections'));
}

export async function fetchOtherGoogleContacts(
  accessToken: string
): Promise<GoogleContactItem[]> {
  const params = new URLSearchParams({
    readMask: 'names,emailAddresses,phoneNumbers,photos',
    pageSize: '50',
  });
  const data = await peopleFetch<{ otherContacts?: RawPerson[] }>(
    accessToken,
    `/otherContacts?${params.toString()}`
  );
  return (data.otherContacts || []).map((p) => mapRawPerson(p, 'other'));
}

function buildPersonBody(payload: ContactDraftPayload, etag?: string) {
  return {
    ...(etag ? { etag } : {}),
    names: [
      {
        givenName: payload.givenName.trim(),
        familyName: payload.familyName.trim(),
      },
    ],
    emailAddresses: payload.email.trim() ? [{ value: payload.email.trim() }] : [],
    phoneNumbers: payload.phone.trim() ? [{ value: payload.phone.trim() }] : [],
    organizations:
      payload.organization.trim() || payload.jobTitle.trim()
        ? [{ name: payload.organization.trim(), title: payload.jobTitle.trim() }]
        : [],
    biographies: payload.notes.trim() ? [{ value: payload.notes.trim(), contentType: 'TEXT_PLAIN' }] : [],
  };
}

export async function createGoogleContact(
  accessToken: string,
  payload: ContactDraftPayload
): Promise<GoogleContactItem> {
  const created = await peopleFetch<RawPerson>(accessToken, '/people:createContact', {
    method: 'POST',
    body: JSON.stringify(buildPersonBody(payload)),
  });
  return mapRawPerson(created, 'connections');
}

export async function updateGoogleContact(
  accessToken: string,
  resourceName: string,
  etag: string | undefined,
  payload: ContactDraftPayload
): Promise<GoogleContactItem> {
  const encodedPath = resourceName
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const params = new URLSearchParams({
    updatePersonFields: 'names,emailAddresses,phoneNumbers,organizations,biographies',
  });
  const updated = await peopleFetch<RawPerson>(
    accessToken,
    `/${encodedPath}:updateContact?${params.toString()}`,
    {
      method: 'PATCH',
      body: JSON.stringify(buildPersonBody(payload, etag)),
    }
  );
  return mapRawPerson(updated, 'connections');
}

export async function deleteGoogleContact(
  accessToken: string,
  resourceName: string
): Promise<void> {
  const encodedPath = resourceName
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  await peopleFetch(accessToken, `/${encodedPath}:deleteContact`, {
    method: 'DELETE',
  });
}
