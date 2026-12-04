# Triage: a failure was reported or found

Work like finding a leak in plumbing: where is it, has it always been there, and what changed?

1. **Find the test.** By its title or the error's text: `triage "<title or error text>"` does steps 1 to 4 in one call.
2. **Read its history.** When did it first fail? Every time since, or only sometimes (flaky)?
3. **Is it the same test?** A test with the same name may have changed. `triage` compares the test as it ran at its last pass, at its first failure, and now, and names the commits between them.
4. **Inside or outside the test?** Inside: its steps, data, selectors. Outside: a service outage, the network, the machine, another team's deployment. Other tests failing at the same moment with the same message, an environmental error, or a service down in the health check all point outside.
5. **Narrow it down.** Rerun the last passing and the first failing versions (`records_rerun <record>`), then the failing step alone, with the failure recording on if needed.

`triage` answers with a verdict (environment, the test changed, the app or its data, unclear), a few lines of evidence and the history. Check the services first when it says environment (`services_list`, `services_check`).
