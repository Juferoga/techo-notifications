import { DependencyError } from '../resilience/dependencyError.js';
import { postJson } from '../resilience/postJson.js';

export function createTelegramChannel({ botUrl, apiKey, policy, fetchImpl = fetch, timeoutMs = 3000 }) {
  const url = `${botUrl.replace(/\/+$/, '')}/messages`;
  return {
    name: 'telegram',
    canReach: () => true,
    async deliver({ user, notification, requestId, traceparent }) {
      const { delivered } = await policy.execute(() => postJson({
        dependency: 'bot',
        url,
        headers: {
          'X-Api-Key': apiKey,
          'X-Client': 'job',
          'X-Request-Id': requestId,
          traceparent,
        },
        body: { userId: user.userId, text: notification.text },
        fetchImpl,
        timeoutMs,
      }));
      if (typeof delivered !== 'boolean') {
        throw new DependencyError('bot respondió sin el campo delivered', { transient: false });
      }
      return delivered ? 'sent' : 'not_linked';
    },
  };
}
