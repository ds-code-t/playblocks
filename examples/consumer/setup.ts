// Run-wide values, set once before any worker starts (read-only inside tests).
import { runData } from 'playblocks';

export default async () => {
  runData.set('env', 'qa');
  runData.set('runUser', { name: 'Ava' });
};
