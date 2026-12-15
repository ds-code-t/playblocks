# Tutorials and the scratch area

The Workbench ships with tutorials that teach it in the window itself. They are predefined: they come with PlayBlocks, run with no agent, and go one step at a time, waiting for the person after each. Each step is a small card beside the part of the window it explains, with that part outlined; there is no popup to dismiss. Next, Back and Stop are on the card; a step that asks the person to do something goes on by itself once they have done it.

Open them from **Help**:

- **Tutorial: build your first test** walks through the top bar, the Explorer and its modes (Tests, Data, Files, Definitions), the canvas with its tabs and its Steps and Picture views, and the Inspector tabs (Page, Control & Record, Palette & References, Definitions, Block info), saying what each is for. On the way the person places a typed step in the scratch area and writes a click, `click the "Save" Button`, and can try it on an open page.
- **All tutorials…** lists every tutorial, including one short tutorial for each kind of block in the block menu. Right-click any block and choose **Show me how** to open its own.
- **Scratch area (not saved)** opens a canvas to try blocks on.

## What is kept, and where

Tutorial progress (which step, which tutorials are finished) is kept in the person's browser, never in the project. A tutorial left open picks up at its step after a reload.

The scratch area sits over the canvas, below the canvas tabs, and is marked "not saved". It has its own block list, **Try on the page** (runs its typed steps on the open session, as the `step` operation does), **Clear** and **Close**. What is on it is kept in the browser across reloads until the person clears it; nothing on it is ever written under the project, so `git status` stays clean.

## For agents

An agent can show a tutorial to the person but cannot write one:

| Task | Tool |
| --- | --- |
| list the tutorials (`--kind block`, `--steps`) | `tutorial_list` |
| start one for the person (`workbench`, `block:pb_loop`, `--step 2`) | `tutorial_start` |
| read where they are and whether the step waits for them | `tutorial_state` |
| move on or back (next is refused while the step waits for the person) | `tutorial_next`, `tutorial_back` |
| stop it | `tutorial_stop` |
| open, read or clear the scratch area | `scratch_open`, `scratch_state`, `scratch_clear` |

Do not do the person's part of a tutorial for them unless they ask: the point is that they do it.
