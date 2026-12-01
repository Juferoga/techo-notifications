import { collectDefaultMetrics, Counter, Gauge, Registry } from 'prom-client';

export function createMetrics() {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  return {
    registry,
    messages: new Counter({
      name: 'techo_notifications_messages_total',
      help: 'Mensajes consumidos de la cola, por resultado',
      labelNames: ['result'],
      registers: [registry],
    }),
    deliveries: new Counter({
      name: 'techo_notifications_deliveries_total',
      help: 'Entregas por canal y resultado',
      labelNames: ['channel', 'result'],
      registers: [registry],
    }),
    circuitOpen: new Gauge({
      name: 'techo_notifications_circuit_open',
      help: 'Vale 1 cuando el circuito de la dependencia no está cerrado',
      labelNames: ['dependency'],
      registers: [registry],
    }),
  };
}
