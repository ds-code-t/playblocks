// What a page's own source says of a secret nobody typed: a server may write a password, a card number
// or a key into the field it stands in, and an answer kept as it came would hold it in clear.
import type * as Linkedom from 'linkedom';
import { isSecretField, secretFields } from '../driver/index.ts';
import { lazyModule } from '../registry/index.ts';

const linkedom = lazyModule<typeof Linkedom>('linkedom');

/** Inputs whose value is no text a person types: a button's words, a choice, a file. */
const NO_TEXT = /^(submit|button|reset|image|checkbox|radio|file|range|color)$/i;

/** What stands in the fields of a page's source that hold a secret, by the one rule for those (three letters or more). */
export function secretsWritten(html: string): string[] {
  if (!/<(?:input|textarea)\b/i.test(html)) return [];
  const { document } = linkedom.parseHTML(html);
  const labels = [...document.querySelectorAll('label')];
  const defs = secretFields();
  return [...document.querySelectorAll('input, textarea')].flatMap((el) => {
    const field = {
      nodeType: 1,
      id: el.id,
      getAttribute: (name: string) => el.getAttribute(name),
      labels: labels.filter((l) => l.contains(el) || (el.id && l.getAttribute('for') === el.id)),
      ownerDocument: document,
    };
    if (NO_TEXT.test(el.getAttribute('type') ?? '') || !isSecretField(field, defs)) return [];
    const value = (el.localName === 'input' ? el.getAttribute('value') : el.textContent)?.trim() ?? '';
    return value.length >= 3 ? [value] : [];
  });
}
