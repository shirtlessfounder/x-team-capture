import type { XApiResponse } from './types.js';

const X_API_BASE_URL = 'https://api.x.com/2';

function normalizeError(body: XApiResponse<unknown>, status: number): string {
  const message =
    body.detail ??
    body.title ??
    body.errors?.[0]?.detail ??
    body.errors?.[0]?.message ??
    body.errors?.[0]?.title;

  return message ?? `X API request failed with HTTP ${status}`;
}

export async function fetchXJson<T>(
  path: string,
  input: {
    bearerToken: string;
    searchParams?: URLSearchParams;
    fetchImpl?: typeof fetch;
  },
): Promise<XApiResponse<T>> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const url = new URL(`${X_API_BASE_URL}${path}`);

  if (input.searchParams) {
    url.search = input.searchParams.toString();
  }

  const response = await fetchImpl(url.toString(), {
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${input.bearerToken}`,
    },
  });
  const body = await response.json() as XApiResponse<T>;

  if (!response.ok) {
    throw new Error(normalizeError(body, response.status));
  }

  return body;
}
