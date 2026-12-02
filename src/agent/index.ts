// Agent operations over live sessions, the session manager, and the local session host.
import { hostOps } from './hostops.ts';
import { ops as agentOps } from './ops.ts';

export {
  createHost,
  ensureHost,
  forward,
  type HostInfo,
  hostFile,
  type InvokeRequest,
  readHost,
  type StopReason,
  type StopResult,
  serveHost,
  stopHost,
} from './host.ts';
export { locate, revealNode, sessionsOf } from './ops.ts';
export { type LogEntry, type NetEntry, type Session, SessionManager, type StartOptions } from './sessions.ts';
export const ops = [...agentOps, ...hostOps];
