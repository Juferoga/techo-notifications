const MAX_VALUE_LENGTH = 300;
const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function singleLine(value) {
  return String(value)
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ')
    .trim()
    .slice(0, MAX_VALUE_LENGTH);
}

export function escapeHtml(value) {
  return singleLine(value).replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}
