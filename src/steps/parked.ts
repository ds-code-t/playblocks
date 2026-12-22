// Loose blocks, kept and never in force. In a spec file `parked(async () => { ... })` at the file's top
// level holds steps the Workbench draws greyed beside the work area's root block: it never calls them,
// so they never run and are never a test. In a definition's file `parked({ ... })` holds loose parts.
export function parked(_loose: (() => unknown) | Record<string, unknown>): void {}
