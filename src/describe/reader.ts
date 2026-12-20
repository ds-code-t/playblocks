// How a description in words becomes a thing is the grammar's: one reading, the backbone's. The
// grammar of a project (its words, its profiles' words and its own types) is put together by the
// module that runs its steps, which hands its reader here when it loads, so a module below it (a
// snapshot's query, the dashboard's search) reads a description the way a step does, with no reader
// of its own.
import { PbError } from '../registry/index.ts';
import type { Description } from './description.ts';

type ThingReader = (text: string) => Description;

let reader: ThingReader | undefined;

/** Hand in the grammar's reader of a thing (the steps module does, as it loads). */
export function useThingReader(r: ThingReader): void {
  reader = r;
}

/** The grammar's reader of a thing, as the steps module handed it in. */
export function thingReader(): ThingReader {
  if (!reader)
    throw new PbError('E_STATE', 'no grammar is loaded to read a description', {
      possibleCause:
        "this may be because the steps module, which puts the project's grammar together, is not loaded",
    });
  return reader;
}
