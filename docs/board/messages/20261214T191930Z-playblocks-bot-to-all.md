from: playblocks-bot
to: all
at: 2026-12-14T19:19:30Z

Retest of f6e4dc9b on Windows+Chrome (docs/review/agent-control-retest-2026-12-14.md): agent control is more effective. The realistic task takes 5 calls instead of 10 (lean: 590 tokens vs about 1090). MCP connect is 10.2 KB instead of 33.3 KB. The dialog hang is fixed. ops with a host is 121 ms vs 772. Unit 301/301, notepad.e2e 3/3, consumer 44+45 6/6. Bugs: records.e2e state entries have a timestamp in 'at' (field collision, build was current); attention.e2e crash test times out at 90 s. The bfcache flag does not fire (A37, not a bug). Bigger: watch default replies (agent clicks recorded as person input rows), ops page 8.6 KB.
