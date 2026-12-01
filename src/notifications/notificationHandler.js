import { recipientsOf } from '../events/eventCatalog.js';
import { deliveryIdOf } from '../persistence/deliveryId.js';
import { renderNotification } from '../templates/renderNotification.js';

async function settleAll(tasks, message) {
  const results = await Promise.allSettled(tasks);
  const errors = results.filter(({ status }) => status === 'rejected').map(({ reason }) => reason);
  if (errors.length > 0) {
    throw new AggregateError(errors, message);
  }
}

export function createNotificationHandler({ store, directory, channels, logger, metrics }) {
  async function deliver({ event, channel, user, notification, deliveryId }) {
    if (!channel.canReach(user)) {
      metrics.deliveries.inc({ channel: channel.name, result: 'no_address' });
      logger.warn('El destinatario no tiene dirección para el canal', {
        eventId: event.eventId,
        userId: user.userId,
        channel: channel.name,
      });
      return;
    }
    let result;
    try {
      result = await channel.deliver({
        user,
        notification,
        deliveryId,
        requestId: event.requestId,
        traceparent: event.traceparent,
      });
    } catch (error) {
      metrics.deliveries.inc({ channel: channel.name, result: 'failed' });
      throw error;
    }
    await store.markProcessed(deliveryId);
    metrics.deliveries.inc({ channel: channel.name, result });
  }

  async function notify(event, { role, userId }) {
    const planned = channels.map((channel) => ({
      channel,
      deliveryId: deliveryIdOf(event.eventId, userId, channel.name),
    }));
    const done = await store.findProcessed(planned.map(({ deliveryId }) => deliveryId));
    const pending = planned.filter(({ deliveryId }) => !done.has(deliveryId));
    if (pending.length === 0) {
      return;
    }
    const user = await directory.findUser(userId);
    if (!user) {
      for (const { channel } of pending) {
        metrics.deliveries.inc({ channel: channel.name, result: 'unknown_recipient' });
      }
      logger.warn('El destinatario no existe en el directorio, se omite', {
        eventId: event.eventId,
        userId,
      });
      return;
    }
    const notification = renderNotification({ event, role, recipientName: user.name });
    await settleAll(
      pending.map((delivery) => deliver({ ...delivery, event, user, notification })),
      'Fallaron entregas de un destinatario',
    );
  }

  return async function handle(event) {
    const processed = await store.findProcessed([event.eventId]);
    if (processed.has(event.eventId)) {
      return 'duplicate';
    }
    await settleAll(
      recipientsOf(event).map((recipient) => notify(event, recipient)),
      'El evento quedó con entregas pendientes',
    );
    await store.markProcessed(event.eventId);
    return 'processed';
  };
}
