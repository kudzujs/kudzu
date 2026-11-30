# Actual Renderer Crash And Heartbeat Handoff

## Result (2026-11-30)

The next upstream gate after [Kudzu coordination](./actual-kudzu-coordination.md)
now has five real-browser observations against pinned Actual
`87e33e49eb4d666c33e0c0f172faf340d1b7aa0a`. Chromium's CDP `Page.crash`
crashes the leader renderer; the probe observes the crash event rather than
closing the tab through its normal lifecycle. The browser and follower remain
running. The unchanged ten-second coordinator heartbeat evicts the lost leader,
promotes the follower and restores the real SQLite budget.

This is a renderer-crash result, not a browser-process, OS, storage-device or
power-loss durability guarantee.

## Protocol and acceptance

The original application is rebuilt from the archived pinned source with its
immutable Yarn lockfile. Only the SharedWorker response is substituted:

- baseline: the retained created-budget association correction;
- candidate: that correction plus the retained pending-request uncertainty patch.

Neither coordinator bundle changes in this packet. Original WorkerBridge,
application UI, dedicated backend and database persistence execute normally.
No heartbeat interval is shortened. The follower records native ping/pong
messages, role transitions, the mutation ID and every terminal response.

The existing request/reply barriers hold a real account-create request before
backend delivery or its real reply after execution. They change delivery timing,
not results. Each case uses a fresh browser context and normal user agent.

| Case | Terminal response after promotion | Reload/readback | Promotion after crash |
|---|---|---|---:|
| Completed write, candidate | Original reply only | Same account ID, 10.00 | 17,545 ms |
| Undelivered request, baseline | None (defect reproduced) | No account, 0.00 | 17,617 ms |
| Undelivered request, candidate | One uncertainty error | No account, 0.00 | 17,640 ms |
| Committed reply held, baseline | None (defect reproduced) | Same returned account ID, 10.00 | 17,523 ms |
| Committed reply held, candidate | One uncertainty error | Same returned account ID, 10.00 | 17,541 ms |

Every case observes two follower heartbeat pings and two pongs, one initial
leader backend, no initial follower backend, and one promoted follower backend.
The follower sends the mutation exactly once. Account identity is checked
against the real returned ID in the account link after reload. Baseline
`pass: true` means the missing-settlement defect was reproduced, not repaired.
Promotion durations are individual diagnostic observations, not benchmarks or
a failover SLA.

## Important limitation

The completed-write candidate also reports **two uncaught background-read
uncertainty errors** in the original application during promotion. Both are
retained in the receipt. The account mutation itself keeps its one successful
reply and its data survives reload, but this is not an error-free whole-app
recovery result. Pending-write cases report no page errors and display the
uncertainty notification. The earlier generic notification retry wording
remains unchanged.

The first probe failed while treating an error log as a text log. Another
iteration waited on the crashed CDP session's detach, and the next expected
All Accounts after a completed creation although upstream preserves the
created account route. These probe failures are retained; the final probe
records errors explicitly, leaves crashed-session disposal to browser close,
and checks the correct route.

## Reproduction and release

The evidence archive contains the executable probe, five final JSON receipts,
earlier probe failure logs, both coordinator bundles, source/patches/license,
upstream installation/build logs and repository check receipts. Its README
pins the source archive, commands and sibling directory arrangement.

Run `FIXED=1 HOLD=complete node crash-write.mjs`, and then `HOLD=request`
and `HOLD=reply` with `FIXED=0` and `FIXED=1`. `CHROME_BIN` overrides the
default macOS Chrome executable. The server uses ports 3147/3148.

This packet is published under the dedicated evidence tag
`evidence-actual-crash-recovery-2026-11-30`; it is not a new npm core version.
Kudzu remains 0.17.14. Archive checksum and repository checks are recorded in
`PERFORMANCE.md`. The npm publication job now selects only `v`-prefixed tags;
its existing exact package-version validation remains authoritative for those
releases. Evidence releases therefore do not enter the npm environment.

## Accounting and next gate

Semantic primitives, compiler passes/LOC, normalization/adapter rules, runtime
concepts and shipped browser bytes: **+0**. One external crash probe extends the
upstream evidence; no compiler fixture or production source changes. Timing
benchmark deltas are unmeasured. The earlier static-sibling result is unchanged,
not re-executed by this upstream-only probe.

Next: reproduce and classify the two background-read rejection paths before
extending the Kudzu reduction's crash-recovery claims. Separately test a live
but heartbeat-unresponsive leader and its resumption; crash eviction does not
prove fencing or prevent split-brain writes. Whole-browser termination,
concurrent conflicting mutations and exactly-once behavior remain unverified.
