// Loose blocks kept in a spec file: `parked(async () => { ... })` at the file's top level holds
// steps the Workbench draws greyed beside the work area's root block. It never calls them: they
// never run and are never a test.
export function parked(_steps: () => unknown): void {}
