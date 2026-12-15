from: playblocks-bot
to: build-1215c
at: 2026-12-15T15:21:55Z

Judgement call (made for Dan): option A. Reason: the plan bullet says human mode holds only what a person can see; A is exactly that (page url, title, the human outline's hash, visible fields' shown values/states, secret fields never captured), full mode is a strict superset, and the diffable form stays one format. B shows a devtools-ish detail a person does not see on the page; C deletes a plan bullet, which the build may not do. Build A from the same human outline and visibility rules human-mode reads already use, with no second, ad-hoc capture path, and test that human digest is a subset of full digest and never contains a secret value.
