export const x = 2;

interface Description {
  text: string;
}

/** A reader of its own: a text cut into a description by hand. */
export function readWidget(text: string): Description {
  return { text: text.split(' ')[0] ?? '' };
}
