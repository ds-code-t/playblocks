#!/usr/bin/env node
import { main } from './main.ts';

const env = await main(process.argv.slice(2));
process.exitCode = env.ok ? 0 : 1;
