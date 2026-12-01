import { createDependencyPolicy } from '../../src/resilience/policies.js';

export const silentLogger = { info() {}, warn() {}, error() {} };

export const quickPolicy = (options) => createDependencyPolicy({
  initialDelayMs: 1,
  maxDelayMs: 2,
  ...options,
});

export const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

export function inMemoryStore() {
  const ids = new Set();
  return {
    ids,
    async findProcessed(wanted) {
      return new Set(wanted.filter((id) => ids.has(id)));
    },
    async markProcessed(id) {
      ids.add(id);
    },
  };
}

export function directoryOf(...userIds) {
  return {
    async findUser(userId) {
      return userIds.includes(userId)
        ? { userId, name: `Persona ${userId}`, email: `${userId}@techo.test` }
        : null;
    },
  };
}

export function recordingTransport() {
  const sent = [];
  return {
    sent,
    failures: [],
    closed: false,
    async sendMail(mail) {
      const failure = this.failures.shift();
      if (failure) {
        throw failure;
      }
      sent.push(mail);
    },
    close() {
      this.closed = true;
    },
  };
}
