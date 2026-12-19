# settings

The settings of a run and how they cascade: PlayBlocks' defaults, the master block (the root profile, `profiles/default/profile.ts`), the launch block (the `PLAYBLOCKS_` variables, then a Workbench run's own choices), then each block's own profile, nearest last. `currentSettings()` is what is in force for the current step; `settingsWithSources()` also says where each value came from.

- `settings.ts`: the settings, their check, how a block's value joins the one above, and the layers.
- `master.ts`: the root profile's file, read and written without running it, and a profile's body.
- `whenever.ts`: the whenever rows a block carries beside its settings (hooks on the moments, and triggers), and how they merge by name. What a row does when it fires is the runner's.
