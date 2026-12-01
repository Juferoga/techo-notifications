export class DependencyError extends Error {
  name = 'DependencyError';

  constructor(message, { transient, status, cause } = {}) {
    super(message, { cause });
    this.transient = transient;
    this.status = status;
  }
}
