// Flows marked `test: true` also run as regular top-level tests: once per
// named set of defaults ("Checkout as admin"). Written by PlayBlocks; the imports load the flows.
import '../flows/checkout.ts';
import { flowTests } from 'playblocks';

flowTests();
