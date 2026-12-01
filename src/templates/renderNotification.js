import { HtmlMessageBuilder, PlainTextMessageBuilder } from './messageBuilders.js';
import { contentFor } from './notificationContents.js';
import { singleLine } from './sanitize.js';

function compose(builder, { subject, intro, details, closing }, recipientName) {
  builder.title(subject).greeting(recipientName).paragraph(intro);
  for (const [label, value] of details) {
    builder.detail(label, value);
  }
  return builder.paragraph(closing).build();
}

export function renderNotification({ event, role, recipientName }) {
  const content = contentFor(event.eventType, event.data, role);
  return {
    subject: singleLine(content.subject),
    text: compose(new PlainTextMessageBuilder(), content, recipientName),
    html: compose(new HtmlMessageBuilder(), content, recipientName),
  };
}
