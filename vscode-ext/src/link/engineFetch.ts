/** Every call to the learning engine goes through here, so the access token is added in one place. */

let baseUrl = 'http://127.0.0.1:8765';
let readToken: () => string | undefined = () => undefined;

export function configureEngine(options: { baseUrl?: string; token: () => string | undefined }): void {
  baseUrl = (options.baseUrl || 'http://127.0.0.1:8765').replace(/\/+$/, '');
  readToken = options.token;
}

const isLoopback = (url: string): boolean => {
  try {
    return ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

export async function engineFetch(path: string, body?: unknown): Promise<Response> {
  const url = `${baseUrl}${path}`;
  const token = readToken();
  const headers: Record<string, string> = {};
  // The token opens the engine on this computer, so it never goes to any other address.
  if (token && isLoopback(url)) headers['X-Hunch-Token'] = token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(4000)
  });
}
