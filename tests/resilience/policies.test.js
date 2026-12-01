import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BrokenCircuitError } from 'cockatiel';
import { DependencyError } from '../../src/resilience/dependencyError.js';
import { quickPolicy } from '../support/doubles.js';

function dependency(transient = true) {
  const state = { calls: 0, healthy: false };
  state.call = async () => {
    state.calls += 1;
    if (!state.healthy) {
      throw new DependencyError('caída', { transient });
    }
    return 'ok';
  };
  return state;
}

describe('reintento y cortacircuitos', () => {
  test('abre tras cinco fallos seguidos, falla rápido y se recupera', async (context) => {
    context.mock.timers.enable({ apis: ['Date'] });
    const changes = [];
    const policy = quickPolicy({ onCircuitChange: (isOpen) => changes.push(isOpen) });
    const service = dependency();

    await assert.rejects(policy.execute(service.call), DependencyError);
    assert.equal(service.calls, 3);
    await assert.rejects(policy.execute(service.call), BrokenCircuitError);
    assert.equal(service.calls, 5);
    await assert.rejects(policy.execute(service.call), BrokenCircuitError);
    assert.equal(service.calls, 5);

    service.healthy = true;
    context.mock.timers.tick(30000);
    assert.equal(await policy.execute(service.call), 'ok');
    assert.deepEqual(changes, [true, false]);
  });

  test('un error definitivo no se reintenta ni abre el circuito', async () => {
    const policy = quickPolicy();
    const service = dependency(false);

    for (let attempt = 0; attempt < 8; attempt += 1) {
      await assert.rejects(policy.execute(service.call), DependencyError);
    }

    assert.equal(service.calls, 8);
  });
});
