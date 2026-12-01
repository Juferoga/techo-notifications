import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { deliveryIdOf, uuidV5 } from '../../src/persistence/deliveryId.js';

describe('identificador de entrega', () => {
  test('cumple el vector de prueba de UUID versión 5 de la RFC 9562', () => {
    assert.equal(
      uuidV5('www.example.com', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'),
      '2ed6657d-e927-568b-95e1-2665a8aea6a2',
    );
  });

  test('es estable y distinto por evento, persona y canal', () => {
    const base = deliveryIdOf('evento-1', 'ana', 'email');

    assert.equal(deliveryIdOf('evento-1', 'ana', 'email'), base);
    assert.equal(new Set([
      base,
      deliveryIdOf('evento-2', 'ana', 'email'),
      deliveryIdOf('evento-1', 'luis', 'email'),
      deliveryIdOf('evento-1', 'ana', 'telegram'),
    ]).size, 4);
  });
});
