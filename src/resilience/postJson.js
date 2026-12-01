import { DependencyError } from './dependencyError.js';

const RETRYABLE_STATUSES = new Set([408, 429]);

export async function postJson({ dependency, url, headers = {}, body, fetchImpl, timeoutMs }) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (cause) {
    throw new DependencyError(`${dependency} no responde`, { transient: true, cause });
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new DependencyError(`${dependency} respondió ${response.status}`, {
      transient: response.status >= 500 || RETRYABLE_STATUSES.has(response.status),
      status: response.status,
    });
  }
  try {
    return await response.json();
  } catch (cause) {
    throw new DependencyError(`${dependency} entregó una respuesta ilegible`, {
      transient: true,
      cause,
    });
  }
}
