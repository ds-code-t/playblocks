// A project function: {{$shout(text)}} (used by 29-more-phrases).
import { defineFunction } from 'playblocks';

defineFunction('shout', { params: [{ name: 'text', kind: 'text' }] }, (t: string) => `${String(t).toUpperCase()}!`);
