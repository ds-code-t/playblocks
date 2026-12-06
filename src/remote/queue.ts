// Slots and the desktop lease on one machine, in one queue (Dan, voice, 2026-12-06 11:00 to 12:19,
// design part 7). The machine's server hands them out across separate runs:
// - slots: how many tests at once (exclusive use takes them all);
// - the desktop lease: one run at a time controls the desktop. It records run, user and machine,
//   is refreshed by each desktop step and expires after an inherited time (1 hour by default).
//   Anything in the same run does not wait on itself (inside a run, coordination is the run's own:
//   PlayBlocks' desktop turn). A conflict waits with a warning and fails past a limit naming the
//   holder (the client's side); a flow can force it (take it over) or ignore it (not ask).
// Waiting requests are served by priority (higher first), then in the order they came. The lease
// is saved to a small file beside the queue's own, so a restarted server keeps it.
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type TicketKind = 'slot' | 'exclusive' | 'desktop';

export interface Holder {
  run: string;
  user: string;
  /** The initiator's name (the computer that started the run). */
  initiator: string;
  test?: string;
}

export interface Ticket extends Holder {
  id: string;
  kind: TicketKind;
  priority: number;
  enteredAt: number;
  /** Last time the client asked about it (waiting) or beat its heart (granted). */
  beatAt: number;
  grantedAt?: number;
  /** Desktop: how long the lease lasts without a refresh, in ms. */
  expiresMs?: number;
  /** Desktop: take the lease over from another run at once. */
  force?: boolean;
}

export interface Lease extends Holder {
  machine: string;
  takenAt: number;
  refreshedAt: number;
  expiresMs: number;
  /** The tickets of the run that share it. */
  tickets: string[];
}

export interface QueueAnswer {
  state: 'granted' | 'waiting' | 'refused' | 'gone';
  ticket?: string;
  kind?: TicketKind;
  /** Place among the waiting (1 is next). */
  position?: number;
  /** Who holds what this ticket waits for. */
  holder?: Holder & { since: number; what: string };
  /** Why a request was refused (paused, benched). */
  why?: string;
  /** Forced: whom the lease was taken from. */
  tookFrom?: Holder;
}

export interface QueueOptions {
  machine: string;
  slots: number;
  stateDir?: string;
  /** A waiting request nobody asked about for this long is dropped (default 60 s). */
  waitingStaleMs?: number;
  /** A granted slot whose heart stopped beating for this long is freed (default 120 s). */
  slotStaleMs?: number;
  /** Something else that takes the desktop (a Selenium Grid session): its holder, or undefined. */
  desktopBusy?: () => Promise<string | undefined>;
  now?: () => number;
  log?: (e: Record<string, unknown>) => void;
}

export const DEFAULT_LEASE_MS = 60 * 60 * 1000;

export class MachineQueue {
  readonly o: Required<Pick<QueueOptions, 'waitingStaleMs' | 'slotStaleMs'>> & QueueOptions;
  tickets: Ticket[] = [];
  lease: Lease | undefined;
  /** Not taking new tests: paused here or centrally, or benched. */
  closed: string | undefined;
  readonly changed = new EventEmitter();
  #externalHolder: string | undefined;
  #externalAt = 0;

  constructor(o: QueueOptions) {
    this.o = { waitingStaleMs: 60_000, slotStaleMs: 120_000, ...o };
    this.changed.setMaxListeners(0);
    this.#load();
  }

  #now(): number {
    return this.o.now?.() ?? Date.now();
  }

  get #file(): string | undefined {
    return this.o.stateDir ? join(this.o.stateDir, 'queue.json') : undefined;
  }

  get leaseFile(): string | undefined {
    return this.o.stateDir ? join(this.o.stateDir, 'desktop-lease.json') : undefined;
  }

  #load(): void {
    const f = this.#file;
    if (!f) return;
    try {
      const d = JSON.parse(readFileSync(f, 'utf8')) as { tickets?: Ticket[] };
      // Restarted: granted tickets come back (their holders beat again or go stale); waiting ones
      // are asked again by their clients.
      this.tickets = (d.tickets ?? []).filter((t) => t.grantedAt);
    } catch {}
    try {
      this.lease = JSON.parse(readFileSync(this.leaseFile!, 'utf8')) as Lease;
    } catch {}
  }

  #save(): void {
    const f = this.#file;
    if (f) {
      mkdirSync(this.o.stateDir!, { recursive: true });
      writeFileSync(`${f}.tmp`, JSON.stringify({ tickets: this.tickets }));
      renameSync(`${f}.tmp`, f);
      const lf = this.leaseFile!;
      writeFileSync(`${lf}.tmp`, JSON.stringify(this.lease ?? null));
      renameSync(`${lf}.tmp`, lf);
    }
    this.changed.emit('change');
  }

  /** Slots in use now (an exclusive ticket takes them all). */
  slotsInUse(): number {
    return this.tickets
      .filter((t) => t.grantedAt && t.kind !== 'desktop')
      .reduce((n, t) => n + (t.kind === 'exclusive' ? this.o.slots : 1), 0);
  }

  /** Waiting tickets in the order they are served: priority first, then arrival. */
  waiting(): Ticket[] {
    return this.tickets
      .filter((t) => !t.grantedAt)
      .sort((a, b) => b.priority - a.priority || a.enteredAt - b.enteredAt);
  }

  /** Drop what nobody holds any more: stale waiting and granted tickets, an expired lease. */
  tidy(): void {
    const now = this.#now();
    const before = this.tickets.length;
    const dropped = this.tickets.filter(
      (t) =>
        (!t.grantedAt && now - t.beatAt > this.o.waitingStaleMs) ||
        (t.grantedAt && t.kind !== 'desktop' && now - t.beatAt > this.o.slotStaleMs),
    );
    for (const t of dropped) this.o.log?.({ type: 'queue.stale', ticket: t.id, kind: t.kind, run: t.run });
    this.tickets = this.tickets.filter((t) => !dropped.includes(t));
    if (this.lease && now - this.lease.refreshedAt > this.lease.expiresMs) {
      this.o.log?.({ type: 'lease.expired', run: this.lease.run, user: this.lease.user });
      const gone = new Set(this.lease.tickets);
      this.tickets = this.tickets.filter((t) => !gone.has(t.id));
      this.lease = undefined;
    }
    if (this.lease) {
      // A lease whose tickets have all left is released.
      const ids = new Set(this.tickets.map((t) => t.id));
      this.lease.tickets = this.lease.tickets.filter((id) => ids.has(id));
      if (!this.lease.tickets.length) this.lease = undefined;
    }
    if (this.tickets.length !== before) this.#save();
  }

  async #external(): Promise<string | undefined> {
    if (!this.o.desktopBusy) return undefined;
    const now = this.#now();
    if (now - this.#externalAt > 2000) {
      this.#externalAt = now;
      this.#externalHolder = await this.o.desktopBusy().catch(() => undefined);
    }
    return this.#externalHolder;
  }

  /** Hand out what can be handed out, in order. */
  async grant(): Promise<void> {
    this.tidy();
    const now = this.#now();
    let changed = false;
    let slotsBlocked = false;
    let desktopBlocked = false;
    const external = await this.#external();
    for (const t of this.waiting()) {
      if (t.kind === 'desktop') {
        const same = this.lease && this.lease.run === t.run;
        if (same) {
          t.grantedAt = now;
          this.lease!.tickets.push(t.id);
          this.lease!.refreshedAt = now;
          this.lease!.expiresMs = t.expiresMs ?? this.lease!.expiresMs;
          changed = true;
          continue;
        }
        if (t.force && this.lease) {
          this.o.log?.({ type: 'lease.forced', from: this.lease.run, to: t.run, user: t.user });
          const gone = new Set(this.lease.tickets);
          this.tickets = this.tickets.filter((x) => !gone.has(x.id));
          this.lease = undefined;
        }
        if (!this.lease && !desktopBlocked && (!external || t.force)) {
          t.grantedAt = now;
          this.lease = {
            run: t.run,
            user: t.user,
            initiator: t.initiator,
            ...(t.test ? { test: t.test } : {}),
            machine: this.o.machine,
            takenAt: now,
            refreshedAt: now,
            expiresMs: t.expiresMs ?? DEFAULT_LEASE_MS,
            tickets: [t.id],
          };
          changed = true;
          continue;
        }
        desktopBlocked = true;
        continue;
      }
      if (this.closed) continue;
      const need = t.kind === 'exclusive' ? this.o.slots : 1;
      if (!slotsBlocked && this.slotsInUse() + need <= this.o.slots) {
        t.grantedAt = now;
        t.beatAt = now;
        changed = true;
        continue;
      }
      slotsBlocked = true;
    }
    if (changed) this.#save();
  }

  /** Ask for a slot, exclusive use or the desktop lease. */
  async enter(
    kind: TicketKind,
    who: Holder & { priority?: number; expiresMs?: number; force?: boolean },
  ): Promise<QueueAnswer> {
    if (kind !== 'desktop' && this.closed)
      return { state: 'refused', kind, why: `${this.o.machine} takes no new tests: ${this.closed}` };
    const now = this.#now();
    const t: Ticket = {
      id: randomUUID(),
      kind,
      run: who.run,
      user: who.user,
      initiator: who.initiator,
      ...(who.test ? { test: who.test } : {}),
      priority: who.priority ?? 0,
      enteredAt: now,
      beatAt: now,
      ...(who.expiresMs ? { expiresMs: who.expiresMs } : {}),
      ...(who.force ? { force: true } : {}),
    };
    this.tickets.push(t);
    this.o.log?.({
      type: 'queue.enter',
      ticket: t.id,
      kind,
      run: who.run,
      user: who.user,
      priority: t.priority,
    });
    await this.grant();
    const a = await this.ask(t.id);
    if (a.state === 'granted' && who.force && kind === 'desktop') return a;
    return a;
  }

  /** Where a ticket stands (asking keeps a waiting ticket alive). */
  async ask(id: string): Promise<QueueAnswer> {
    await this.grant();
    const t = this.tickets.find((x) => x.id === id);
    if (!t) return { state: 'gone', ticket: id };
    t.beatAt = this.#now();
    if (t.grantedAt) return { state: 'granted', ticket: id, kind: t.kind };
    const w = this.waiting().filter((x) => (x.kind === 'desktop') === (t.kind === 'desktop'));
    let holder: QueueAnswer['holder'];
    if (t.kind === 'desktop') {
      if (this.lease)
        holder = {
          run: this.lease.run,
          user: this.lease.user,
          initiator: this.lease.initiator,
          ...(this.lease.test ? { test: this.lease.test } : {}),
          since: this.lease.takenAt,
          what: `the desktop of ${this.o.machine}`,
        };
      else {
        const ext = await this.#external();
        if (ext)
          holder = { run: '', user: '', initiator: ext, since: 0, what: `the desktop of ${this.o.machine}` };
      }
    } else {
      const g = this.tickets.find((x) => x.grantedAt && x.kind !== 'desktop');
      if (this.closed)
        return { state: 'refused', ticket: id, why: `${this.o.machine} takes no new tests: ${this.closed}` };
      if (g)
        holder = {
          run: g.run,
          user: g.user,
          initiator: g.initiator,
          ...(g.test ? { test: g.test } : {}),
          since: g.grantedAt!,
          what: `${this.o.slots === 1 ? 'the only slot' : `all ${this.o.slots} slots`} of ${this.o.machine}`,
        };
    }
    return {
      state: 'waiting',
      ticket: id,
      kind: t.kind,
      position: w.indexOf(t) + 1,
      ...(holder ? { holder } : {}),
    };
  }

  /** Wait (up to ms) for a ticket's state to change, then answer. */
  async waitFor(id: string, ms: number): Promise<QueueAnswer> {
    const first = await this.ask(id);
    if (first.state !== 'waiting' || ms <= 0) return first;
    await new Promise<void>((done) => {
      const timer = setTimeout(finish, ms);
      const poll = setInterval(() => void this.grant(), 1000);
      function finish() {
        clearTimeout(timer);
        clearInterval(poll);
        done();
      }
      this.changed.once('change', finish);
    });
    return this.ask(id);
  }

  /** A desktop step ran: the lease lasts its full time again. A slot's heart beats. */
  refresh(id: string): QueueAnswer {
    const t = this.tickets.find((x) => x.id === id);
    if (!t) return { state: 'gone', ticket: id };
    const now = this.#now();
    t.beatAt = now;
    if (t.kind === 'desktop' && this.lease?.tickets.includes(id)) {
      this.lease.refreshedAt = now;
      this.#save();
    }
    return { state: t.grantedAt ? 'granted' : 'waiting', ticket: id, kind: t.kind };
  }

  /** Give a ticket back (the test ended, the flow finished). */
  leave(id: string): void {
    const t = this.tickets.find((x) => x.id === id);
    if (!t) return;
    this.tickets = this.tickets.filter((x) => x !== t);
    if (this.lease) {
      this.lease.tickets = this.lease.tickets.filter((x) => x !== id);
      if (!this.lease.tickets.length) this.lease = undefined;
    }
    this.o.log?.({ type: 'queue.leave', ticket: id, kind: t.kind, run: t.run });
    this.#save();
    void this.grant();
  }

  /** Everything a run holds goes (its initiator went away). */
  leaveRun(run: string): void {
    for (const t of this.tickets.filter((x) => x.run === run)) this.leave(t.id);
  }

  status(): {
    slots: number;
    inUse: number;
    waiting: number;
    lease?: Lease;
    closed?: string;
    tickets: Omit<Ticket, 'force'>[];
  } {
    this.tidy();
    return {
      slots: this.o.slots,
      inUse: this.slotsInUse(),
      waiting: this.waiting().length,
      ...(this.lease ? { lease: this.lease } : {}),
      ...(this.closed ? { closed: this.closed } : {}),
      tickets: this.tickets,
    };
  }
}

/**
 * A Selenium Grid on the same machine counts as the desktop taken while it runs a session
 * (Dan, 2026-12-06: during the move from the Grid on 4444). Its /status endpoint lists each node's
 * slots with their session.
 */
export function gridBusy(url: string): () => Promise<string | undefined> {
  return async () => {
    const r = await fetch(`${url.replace(/\/$/, '')}/status`, { signal: AbortSignal.timeout(3000) });
    const d = (await r.json()) as { value?: { nodes?: { slots?: { session?: unknown }[] }[] } };
    const busy = (d.value?.nodes ?? []).flatMap((n) => n.slots ?? []).filter((s) => s.session).length;
    return busy ? `a Selenium Grid session on this machine (${busy} running, ${url})` : undefined;
  };
}
