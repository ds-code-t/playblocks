// A project function: {{$shout(text)}} (used by 29-more-phrases).
import { defineFunction } from 'playblocks';

defineFunction('shout', { params: [{ name: 'text', type: 'text' }] }, (t: string) => `${String(t).toUpperCase()}!`);
