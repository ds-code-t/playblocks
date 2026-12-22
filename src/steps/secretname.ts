// A text that a line gives to a field is as secret as what the field holds, and a report is told the line
// as it begins, before anyone has looked for the field. So what the line itself says is asked first: a
// field called "Password", "PIN" or "Card number" holds a secret (`isSecretField`, the one rule), and one
// letter wrong in a password's name changes nothing about it. What only the page can tell is asked where
// the line fails: then its text went nowhere, and every report quotes it.
import { isSecretField, secretFields } from '../driver/index.ts';
import { type Description, typeTags } from '../element-types/index.ts';
import type { Claim, Operand } from '../lexicon/index.ts';
import { editDistance } from '../registry/index.ts';
import type { Snapshot, SNode } from '../snapshot/index.ts';
import { isCheck, type StepAction, type Target, typesText } from './grammar.ts';
import { takesTyping } from './seen.ts';

/** Whether a field that a page called by these words would hold a secret, by the definitions in force. */
const namesOne = (name: string): boolean =>
  isSecretField(
    { nodeType: 1, getAttribute: (attribute) => (attribute === 'title' ? name : null) },
    secretFields(),
  );

/** What a password's field is called by: long enough that a word with one letter wrong is no other word. */
const PASSWORDS = ['password', 'passcode', 'passphrase'];
const misspelt = (word: string): boolean =>
  PASSWORDS.some((p) => word !== p && editDistance(word, p, 1) <= 1 && namesOne(p));

/** Whether a field called this in a line holds a secret, one letter of a password's name wrong too. */
export const secretName = (name: string): boolean =>
  namesOne(name) || (name.toLowerCase().match(/\p{L}+/gu) ?? []).some(misspelt);

const typeable = (type: string | undefined): boolean => typeTags(type).includes('typeable');

/** What a description of a field calls it: its own name, else the label it stands by. */
function nameOf(t: Description): string | undefined {
  if (t.text) return t.text;
  const label = t.context
    .map((c) => c.target)
    .find((of) => of && !('it' in of) && /^(?:Label|Text)$/.test(of.category ?? ''));
  return label && nameOf(label as Description);
}

const isField = (t: Target): boolean => !('it' in t) && typeable(t.category) && secretName(nameOf(t) ?? '');

/** The value of a thing that the evaluator reads (`the "PIN" Textbox value`), where that is a secret field's. */
const isFieldRead = (o: Operand | undefined): boolean =>
  o?.kind === 'thing' &&
  typeable(o.type) &&
  (!o.vtype || /^(?:value|text)$/.test(o.vtype)) &&
  secretName(o.name?.text ?? '');

/** The texts a claim compares with. */
function textsOf(c: Claim | undefined): string[] {
  if (!c) return [];
  if (c.kind === 'all' || c.kind === 'any') return c.items.flatMap(textsOf);
  return c.kind === 'couple' && c.object.kind === 'value' ? [c.object.text] : [];
}

/**
 * The texts a line itself gives to a field that its name says holds a secret, or says such a field holds:
 * `enter "hunter2" into the "Password" Textbox`, `in the "PIN" Textbox, enter "4711"`.
 */
export function textsForSecrets(actions: StepAction[]): string[] {
  const found: string[] = [];
  /** Whether the line stands at such a field: what `it` is, and where a text with no field named goes. */
  let at = false;
  const look = (a: StepAction | undefined): void => {
    if (!a) return;
    a.group?.forEach(look);
    a.contexts?.items.forEach(look);
    // An input called "password" is given a secret, as a field of that name is.
    for (const { name, from } of a.passing ?? []) if (from.value && secretName(name)) found.push(from.value);
    for (const c of [a, ...(a.chain?.items ?? [])]) {
      look(c.cond);
      look(c.works);
    }
    const read = a.lex?.check?.subject ?? a.lex?.query;
    if (a.target && !('it' in a.target)) at = isField(a.target);
    else if (read) at = isFieldRead(read);
    if (at && a.value !== undefined && (typesText(a) || (isCheck(a) && a.target))) found.push(a.value);
    if (at) found.push(...textsOf(a.lex?.check?.claim));
    look(a.orElse);
  };
  actions.forEach(look);
  return found;
}

/**
 * Whether a text was for a field that holds a secret, once the phrase that had it failed: the field's name
 * says so, or the fields of the page called that, or nearly, do. Where none is, one on the page is enough,
 * since nothing tells which the line meant.
 */
export function wasForSecret(target: Target | undefined, snap: Snapshot | undefined): boolean {
  if (!target || 'it' in target) return false;
  const name = (nameOf(target) ?? '').toLowerCase();
  if (!name) return false;
  if (secretName(name)) return true;
  const fields = snap?.nodes.filter(takesTyping) ?? [];
  const far = (n: SNode) => editDistance(name, n.name.toLowerCase());
  const near = fields.filter((n) => far(n) <= Math.max(2, Math.floor(name.length / 3)));
  return (near.length ? near : fields).some((n) => n.secret);
}
