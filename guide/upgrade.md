# After a PlayBlocks upgrade: the upgrade check

The upgrade check is a tool, never part of a plain test run. Run it after the project moves to a new PlayBlocks version, or when the person asks what an upgrade changed.

## Steps

1. `upgrade_check` (CLI `npx playblocks upgrade check`; the Workbench's **Upgrade check** button does the same). The first check only records the baseline (`pb_settings/upgrade.ts`: the version and one fingerprint per built-in definition); there is nothing to compare yet.
2. After an upgrade it lists what changed in the built-in element types and built-in profiles since the last check (`changes`: changed, added or removed, with the shipped catalog's own note where there is one), the test files that use them (`tests`: a changed type named in a step, or a profile that includes a changed built-in profile), each profile's catalog map rerun on its own snapshots (`maps`, the same as `profile_map <App> --again`), and the result of rerunning only those tests (`run`).
3. Read the warnings. A failure among the rerun tests may come from the change: compare the type's old and new definition (`categories show <Type>`, the profile's effective view) and decide with the person whether to copy the old definition into the project (it never changes again) or adapt the test.
4. The baseline moves to the installed version once a check passes. `--keep` leaves it where it is; it also stays when a rerun test failed, so the next check lists the same changes. `--no-run` lists the tests without running them.

Nothing fails hard: a pinned reference keeps resolving, and copies never change (principle 20). A test that ran under a pinned built-in profile of another version is tagged with the mismatch in its record (`@profile-version:<name>@<version>`), and a later failure lists it as a possible cause.
