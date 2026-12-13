/** An error response from the API (or a failure to reach it, with status 0). */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** Field-level problems from the backend, e.g. `{ email: 'Must be a valid email address' }`. */
    public readonly details?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  /** Prefix for every path. Empty in the browser (the dev proxy / same origin handles it). */
  baseUrl?: string;
  /** Read at send time so the client always uses the current token. */
  getToken: () => string | null;
  /** Called when a request that carried a token is rejected with 401 (expired or revoked). */
  onUnauthorized: () => void;
}

type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions {
  body?: unknown;
  query?: Record<string, QueryValue>;
}

export interface ApiClient {
  get<T>(path: string, options?: Pick<RequestOptions, 'query'>): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

/** Builds "?a=1&b=x", skipping undefined, null and empty-string values (blank form fields). */
function toQueryString(query: Record<string, QueryValue> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.append(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Minimal typed wrapper around fetch that adds the Bearer token and normalises errors. */
export function createApiClient({ baseUrl = '', getToken, onUnauthorized }: ApiClientOptions): ApiClient {
  async function request<T>(method: string, path: string, { body, query }: RequestOptions = {}): Promise<T> {
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}${toQueryString(query)}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
    }

    if (!response.ok) {
      // A 401 for a request that carried a token means the session is dead. Without a token it is
      // just a failed login, which the form reports itself.
      if (response.status === 401 && token) onUnauthorized();
      throw await toApiError(response);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  return {
    get: (path, options) => request('GET', path, options),
    post: (path, body) => request('POST', path, { body }),
    put: (path, body) => request('PUT', path, { body }),
    delete: (path) => request('DELETE', path),
  };
}

/** Reads the backend's `{ error, details? }` body, falling back to a generic message. */
async function toApiError(response: Response): Promise<ApiError> {
  const fallback = `Something went wrong (${response.status})`;
  try {
    const data = await response.json();
    const message = typeof data?.error === 'string' ? data.error : fallback;
    return new ApiError(message, response.status, data?.details);
  } catch {
    return new ApiError(fallback, response.status);
  }
}
