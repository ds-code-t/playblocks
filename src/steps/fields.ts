// The doer of `set`: a name ends holding a value (kept by the saving rules, as `save` keeps one), or
// a field ends holding exactly the value given, each kind of field reaching it its own way: a list
// is chosen from, a box that is checked or not is pressed until it is as said, and a text field is
// emptied and typed into (filled straight in full access).
import { PbError } from '../registry/index.ts';
import { defineDoer } from './doers.ts';

/** The words that leave a checkable box unchecked; anything else checks it. */
const OFF = /^(false|no|off|0|unchecked)$/i;

/** The roles of a box that is checked or not. */
const CHECKABLE = new Set(['checkbox', 'radio', 'switch', 'menuitemcheckbox']);

defineDoer('set', async (a, k) => {
  if (a.saveAs !== undefined) {
    const v = k.value(a.value ?? '');
    k.keep(a, v);
    return v;
  }
  if (!a.target) throw new PbError('E_INPUT', `"${a.word}" needs a field or a name`);
  const want = k.text(a.value, 'typed');
  await k.surface.each(a, a.target, async (hit) => {
    const look = await k.surface.look(hit);
    // A list a person chooses from (one that takes no typing).
    if (look.role === 'listbox' || (look.role === 'combobox' && !look.states.includes('editable')))
      return k.surface.input(hit, { choose: [want] });
    if (CHECKABLE.has(look.role)) {
      const on = !OFF.test(want.trim());
      if (look.states.includes('checked') !== on) await k.surface.input(hit, { pointer: 'press' });
      return;
    }
    return k.surface.input(hit, { text: want, how: k.mode === 'full' ? 'set' : 'replace' });
  });
});
