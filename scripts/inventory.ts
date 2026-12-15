// Writes docs/reference/word-inventory.md from src/inventory/words.ts (npm run inventory).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeWords } from '../src/inventory/code.ts';
import { inventoryReport } from '../src/inventory/report.ts';

const { markdown, flags } = inventoryReport(codeWords());
writeFileSync(join(import.meta.dirname, '..', 'docs', 'reference', 'word-inventory.md'), markdown);
console.log(`docs/reference/word-inventory.md: ${flags.length} flags`);
