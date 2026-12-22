// Agent operations over live sessions, the session manager, and the local session host.
import { certOps } from './certs.ts';
import { devtoolsOps } from './devtools.ts';
import { dialogOp, stepOp } from './drivestep.ts';
import { glanceOp } from './glanceops.ts';
import { hostOps } from './hostops.ts';
import { ops as agentOps } from './ops.ts';
import { livePageOps } from './livepage.ts';

export {
  createHost,
  forgetHost,
  forward,
  hostFile,
  hubMounts,
  type InvokeRequest,
  keepHubAlive,
  probeHost,
  readHost,
  stopHost,
  writeHost,
} from './host.ts';
export type { ActName } from './gestures.ts';
export { Hub, type HubEvent } from './hub.ts';
export { giveGesture, locate, revealNode, sessionsOf } from './ops.ts';
export { attachAttention } from './attention.ts';
export { matchesView, viewSentence } from './views.ts';
export { type Session, SessionManager } from './sessions.ts';
export const ops = [
  ...agentOps,
  ...hostOps,
  ...devtoolsOps,
  ...livePageOps,
  ...certOps,
  stepOp,
  dialogOp,
  glanceOp,
];
