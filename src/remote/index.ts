// Remote machines (Dan, voice, 2026-12-06 11:00 to 12:19, design part 7): the machine server, the
// initiator's client, the relay, the queue with slots and the desktop lease, the machines list with
// benching and load balancing, and the installer for whole-run mode.
export { checkAllowEntry, ipAllowed, isLoopback } from './allow.ts';
export { fingerprintOf, type MachineCert, sameFingerprint, selfSignedCert } from './cert.ts';
export {
  type ClientOptions,
  type Connected,
  holderWords,
  MachineClient,
  type MachineEntry,
  type MachineProblem,
  RemoteUiaBackend,
  waitGranted,
} from './client.ts';
export { type HostFacts, hostFacts, mainIp, quickFacts, type Screen } from './facts.ts';
export { checkGithubToken, forgetGithubAnswers, type GithubAnswer, type GithubRule } from './github.ts';
export {
  DEFAULT_LEASE_MS,
  gridBusy,
  type Holder,
  type Lease,
  MachineQueue,
  type QueueAnswer,
  type Ticket,
  type TicketKind,
} from './queue.ts';
export { DEFAULT_RELAY_PORT, dialRelay, relayedSocket, type RunningRelay, startRelay } from './relay.ts';
export {
  type Control,
  DEFAULT_MACHINE_PORT,
  DESKTOP_CALLS,
  MACHINE_COMMANDS,
  type MachineServerOptions,
  machineStateDir,
  type RunningMachineServer,
  setLocalPause,
  startMachineServer,
} from './server.ts';
export {
  BENCH_DEFAULTS,
  type BenchSetting,
  type Candidate,
  type MachineLook,
  type MachineRecord,
  type MachinesState,
  machinesStateFile,
  meets,
  noteProblem,
  noteTestDone,
  pickMachine,
  readMachinesState,
  requirementTerms,
  setCentralPause,
  unbench,
  updateMachinesState,
  withFileLock,
} from './machines.ts';
export { playblocksVersion, playwrightVersion, versionMismatch } from './version.ts';
export { type InstallOptions, installerPs1, installerSh, workflowYaml } from './install.ts';
export { ops } from './ops.ts';
