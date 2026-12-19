import { total } from './a/a.ts';

const shape: import('./a/index.ts').Shape = { n: total };
const { lazy } = await import('./a/index.ts');
void import('./a/index.ts').then((m) => m.viaThen);
const plugin = './a/a.ts';
console.log(shape, lazy, plugin);
