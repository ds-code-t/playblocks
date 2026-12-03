// Flows marked `test: true` also run as regular top-level tests (Dan, 2026-12-03, locked): once per
// named set of defaults ("Checkout as admin"). Written by PlayBlocks; the imports load the flows.
import '../flows/checkout.ts';
import { flowTests } from 'playblocks';

flowTests();
