import { escapeHtml, singleLine } from './sanitize.js';

export const ACADEMIC_NOTICE = 'Proyecto académico, no es un canal oficial de la Universidad Distrital';

export class PlainTextMessageBuilder {
  #sections = [];
  #details = [];

  title(text) {
    return this.#section(singleLine(text));
  }

  greeting(name) {
    return this.#section(`Hola, ${singleLine(name)}.`);
  }

  paragraph(text) {
    return this.#section(singleLine(text));
  }

  detail(label, value) {
    this.#details.push(`${singleLine(label)}: ${singleLine(value)}`);
    return this;
  }

  build() {
    this.#closeDetails();
    return [...this.#sections, ACADEMIC_NOTICE].join('\n\n');
  }

  #section(content) {
    this.#closeDetails();
    this.#sections.push(content);
    return this;
  }

  #closeDetails() {
    if (this.#details.length > 0) {
      this.#sections.push(this.#details.join('\n'));
      this.#details = [];
    }
  }
}

export class HtmlMessageBuilder {
  #elements = [];
  #details = [];

  title(text) {
    return this.#element(`<h1>${escapeHtml(text)}</h1>`);
  }

  greeting(name) {
    return this.#element(`<p>Hola, ${escapeHtml(name)}.</p>`);
  }

  paragraph(text) {
    return this.#element(`<p>${escapeHtml(text)}</p>`);
  }

  detail(label, value) {
    this.#details.push(`<li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</li>`);
    return this;
  }

  build() {
    this.#closeDetails();
    return [
      '<!doctype html>',
      '<html lang="es"><head><meta charset="utf-8"></head><body>',
      ...this.#elements,
      `<hr><p><small>${ACADEMIC_NOTICE}</small></p>`,
      '</body></html>',
    ].join('\n');
  }

  #element(markup) {
    this.#closeDetails();
    this.#elements.push(markup);
    return this;
  }

  #closeDetails() {
    if (this.#details.length > 0) {
      this.#elements.push(`<ul>${this.#details.join('')}</ul>`);
      this.#details = [];
    }
  }
}
