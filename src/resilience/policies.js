import {
  circuitBreaker,
  CircuitState,
  ConsecutiveBreaker,
  ExponentialBackoff,
  handleWhen,
  retry,
  wrap,
} from 'cockatiel';

export function createDependencyPolicy({
  attempts = 3,
  initialDelayMs = 200,
  maxDelayMs = 2000,
  failuresToOpen = 5,
  halfOpenAfterMs = 30000,
  onCircuitChange = () => {},
} = {}) {
  const transientFailures = handleWhen((error) => error.transient === true);
  const retryPolicy = retry(transientFailures, {
    maxAttempts: attempts - 1,
    backoff: new ExponentialBackoff({ initialDelay: initialDelayMs, maxDelay: maxDelayMs }),
  });
  const breakerPolicy = circuitBreaker(transientFailures, {
    breaker: new ConsecutiveBreaker(failuresToOpen),
    halfOpenAfter: halfOpenAfterMs,
  });
  breakerPolicy.onBreak(() => onCircuitChange(true));
  breakerPolicy.onStateChange((state) => {
    if (state === CircuitState.Closed) {
      onCircuitChange(false);
    }
  });
  return wrap(retryPolicy, breakerPolicy);
}
