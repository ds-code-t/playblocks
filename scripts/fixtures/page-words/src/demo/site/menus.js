/* Lists of the grammar's words, each a form the check reads, then what is not one. */
window.demoMenus = (() => {
  // An array of two states.
  const STATES = ['visible', 'hidden', 'ready'];
  // The rows of a dropdown: two mode words among its labels and values.
  const FORMS = [
    ['if', 'if'],
    ['try', 'try'],
    ['verify', 'verify'],
  ];
  // A set, made from an array.
  const PLACES = new Set([' to the test ', ' to the run ']);
  // The quoted keys of an object.
  const HELP = { 'to the test': 'until the test ends', 'to the run': 'for the whole run' };
  // The alternatives of a group in a pattern, and of a pattern given as text.
  const isReveal = (k) => /^reveal\.(open|close|resize)$/.test(k);
  const isUnit = new RegExp('^(seconds|minutes)$');
  // One string cut into a list.
  const VERBS = 'click open tab'.split(' ');

  // Not lists of the grammar's words.
  const BUTTONS = ['cancel', 'discard', 'save'];
  const ONE = ['visible', 'on', 'off'];
  const TYPES = ['Button', 'Link'];
  const api = { open() {}, close() {}, save: 1 };
  const isBoolean = (t) => /^(true|false)$/.test(t);
  const isMode = (w) => w === 'try' || w === 'verify';
  const pronoun = (n) => (n === 1 ? 'it' : 'them');
  const served = () => window.demoSchema.grammar.state;
  return { STATES, FORMS, PLACES, HELP, isReveal, isUnit, VERBS, BUTTONS, ONE, TYPES, api, isBoolean, isMode, pronoun, served };
})();
