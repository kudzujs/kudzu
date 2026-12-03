# Kudzu Releases

## 0.17.24 - Preserve array state correctly during live reload

- Skip sparse arrays with out-of-range properties and arrays with custom prototypes when snapshotting development state. These values could previously be restored with missing or replaced contents. Ordinary dense JSON-safe arrays still round-trip.

## 0.17.23 - Focus percent-sign fragments after navigation

- Following a link such as `/items/new#100%` now focuses and scrolls to the matching ID without a document reload. When the ID is absent, enhanced navigation retains its normal heading fallback.

## 0.17.22 - Live reload for mixed-case HTML files

- Inject the development live reload client into public HTML files even when their extension is uppercase or mixed-case. The file on disk is unchanged.

## 0.17.21 - Web app manifests in development

- Serve public `.webmanifest` files with the standard `application/manifest+json` media type in development.
- Isolate the port, reload, and runtime route tests so parallel runs do not share fixture edits, locks, or build output.

## 0.17.20 - WebAssembly assets and IPv6 dev URLs

- Serve WebAssembly as `application/wasm` so public modules can compile directly from the HTTP response. Match asset extensions without case sensitivity.
- Print a valid bracketed URL when the development server listens on an IPv6 address.

## 0.17.19 - Dev config recovery and link handling

- `kudzu dev` now stays running when startup configuration is invalid. Save the corrected config to rebuild and serve the site without restarting the process.
- Enhanced navigation skips malformed links when discovering routes. A bad link no longer stops prefetching valid links on the same page.
- The repository also records Actual Budget migration tests for pending writes, database recovery, and account-name validation. These cover selected workflows, not the full application.

## 0.17.18 - Dev reload and module serving

- Fix the syntax error that prevented the dev client from connecting to live reload and displaying build errors.
- Serve public `.mjs` files as JavaScript so browsers can import them in development.
- Build this repository's site before `npm run deploy` uploads its static assets.

## 0.17.17 - Crash Recovery and BFCache Evidence

- Synchronize the existing project browser test with actual reload completion
  instead of evaluating a reload in the disappearing context and waiting 500 ms.

- Prove completed and uncertain follower writes across real renderer crashes in
  the compiled coordination fixture: natural heartbeat promotion, no replay,
  reload/readback, exact surviving-owner cleanup and HTML-only static output.
- Retain byte-identical output across all 77 fixture deploy files.
- Exercise real BFCache restoration in unchanged pinned upstream Actual, including
  budget rejoin, post-return account creation and persisted ID/balance readback.
- Preserve leader cache eviction and fresh-document fallback as distinct outcomes;
  strict BFCache acceptance has retained failures and restoration is not guaranteed.
- No compiler, CLI, browser runtime or dependency changes. Generator 0.1.173
  retains ^0.17.12. Compiled BFCache behavior remains the next evidence gate.

## 0.17.16 - Abrupt Leader-Loss Evidence

- Retain an executable real renderer-crash probe for pinned Actual Budget,
  preserving the original heartbeat interval and real SQLite backend.
- Reproduce lost terminal responses and uncaught pending-read errors before
  correcting the latter in a separate upstream spreadsheet candidate.
- Catch discarded read/query promises, preserve replacement cache entries and
  show one visible reload/readback warning through existing notifications.
- Three upstream unit regressions and both corrected browser cases pass:
  no uncaught page errors, no mutation replay, and correct persisted account
  identity/balance after reload.
- This is a migration-evidence release: the upstream patch is not installed into
  Kudzu. No compiler, browser runtime or dependency changes. Generator 0.1.173
  retains ^0.17.12. OS-crash durability and whole-app migration remain unproven.

## 0.17.15 - Development Config Reload

- Rebuild when `kudzu.config.mjs` or `kudzu.config.js` is created, changed or deleted.
- Apply the successful build's `base` to serving paths and replace public-directory
  watchers when `publicDir` changes.
- Preserve previous serving paths after invalid configuration and recover on correction.
- Add an end-to-end development regression for config lifecycle, base-aware CSS,
  public asset updates, error recovery and both config file extensions.
- No compiler syntax, browser runtime or dependency changes. Generator
  `create-kudzu@0.1.173` retains its compatible core `^0.17.12` range.

## 0.17.14 - Native Interaction Event Inference

- Infer native events for `onPointerDown`, `onPointerMove`, `onPointerUp`,
  `onCompositionStart`, `onCompositionEnd`, `onPaste`, `onDrop`, `onScroll`,
  `onMouseEnter` and `onMouseLeave` on known HTML and SVG elements.
- Remove manual event annotations from the existing Lupin game and windowing
  examples. Strict TypeScript coverage rejects wrong event properties and unsafe
  native target accesses while preserving element-specific `currentTarget`.
- Ten declaration lines change; no compiler pass, semantic primitive, runtime
  code, dependency or new browser capability is added. Unlisted props remain open.
- Record patched-upstream Actual follower account persistence across graceful
  leader shutdown and reload separately from framework compatibility.
- Generator `create-kudzu@0.1.173` retains its compatible core `^0.17.12` range.
  No timing improvement, whole-app migration or in-flight write safety is claimed.

## 0.17.13 - Native JSX Type Safety

- Corrects intrinsic event types: `currentTarget` retains the handler element
  type, while `target` retains the native event type and may be a descendant.
  Use `event.currentTarget.value` for input handlers or narrow `event.target`.
- Rejects strings for known HTML boolean attributes such as `disabled`,
  `checked`, `required`, and `multiple`, including attribute spreads.
- Preserves nullable boolean removal, ARIA/data values, SVG attributes and custom
  elements. Unlisted attributes remain open; this is not full attribute validation.
- Adds a strict TypeScript regression covering valid and invalid TSX.
  No compiler pass, runtime code, dependency or browser capability changes.
- Repairs macOS validation: the managed-process test uses `/bin/ps`, and the
  list harness emulates foreground focus and bounds its animation-frame wait.
- Generator 0.1.173 retains its compatible core ^0.17.12 range.
  No runtime performance or broader React compatibility improvement is claimed.

## 0.17.12 - Native SharedWorker Effects

- Recognizes native `SharedWorker` as a browser global, fixing an erroneous
  build-time capture in inline effects, including `typeof` feature detection.
- Existing effect ownership handles port listeners, start, application messages
  and close cleanup. Real browser coverage verifies shared leader/follower
  transport, conditional cleanup, remount and unsupported-browser fallback.
- One known-global entry changes; no pass, runtime concept or dependency is added.
  Public worker code/protocols remain application-owned. Relative TypeScript
  SharedWorker bundling and Vite `?sharedworker` imports are outside this patch.
- Original Actual coordinator tests and reopened-budget handoff pass; a separate
  fresh-create lobby-association failure remains recorded, not fixed or hidden.
- Generator 0.1.173 targets core ^0.17.12. Static output remains zero-JavaScript;
  no speed or safe whole-application multi-tab migration claim is made.

## 0.17.11 - Shared Context Hook Aliases

- Supported relative Context hooks accept identifier aliases for state, setters
  and actions. Provider field/action identities remain stable across consumers.
- Repeated hook calls share state; action-only selections receive private state
  bindings without colliding with selected aliases or consumer locals.
- Existing capture-avoiding substitution preserves callback-local names.
  Defaults, rest, computed/string keys, duplicate selections, setter-only
  selections and private-timer aliases remain unsupported.
- Five compiler lines change with zero net LOC, new passes, runtime concepts or
  dependencies. Static siblings remain JavaScript-free.
- Generator 0.1.172 targets core ^0.17.11. Browser CRUD/sharing and source-located
  negative regressions pass; timing improvements are not claimed.

## 0.17.10 - Safe Custom Hook Aliases

- Allows identifier aliases for state, setters and directly bound returned
  callbacks from supported zero-argument relative custom hooks. Callers can
  select `data: payees` without renaming the hook's internal state.
- Preserves independent state across repeated calls and avoids capturing
  callback-local names, including nested parameters, destructuring, loops and
  catch bindings. Object keys and assignment defaults keep their meaning.
- Existing state/setter pairing and direct shorthand return rules remain.
  Defaults/rest/computed keys, duplicate fields, Context/private-timer aliases
  and general parameterized query hooks remain unsupported.
- Reuses existing signals, binding analysis and handler specialization: no new
  semantic primitive, compiler pass, browser runtime or dependency. The simple
  canonical comparison has identical deploy output; the collision comparison
  retains identical HTML/runtime and equal raw/gzip handler sizes.
- Generator 0.1.171 targets core ^0.17.10. Browser regressions preserve state
  isolation and zero-JavaScript static output. Performance timing is unmeasured.

## 0.17.9 - Event and Build Correctness

- Optimized commands preserve native bubbling, handler order and propagation
  cancellation across core, dependency and shared runtime families. Conditional
  and keyed owners attach and remove element listeners through existing hooks.
- Repeated builds invalidate transitive ESM caches while preserving physical
  module paths and relative `import.meta.url` resolution.
- Static route parameters retain the value `index`; public effect dependency
  types accept arrays already supported by the compiler.
- Development watches public asset creation, updates, deletion and rapid directory
  replacement, including configured external directories.
- Rejects public directories overlapping output or scratch, preserving previous
  deploy files on failure. Similarly prefixed sibling directories remain valid.
- Generator 0.1.170 targets core ^0.17.9. Regression coverage includes Chrome and
  zero-JavaScript static siblings. Artifact deltas are in PERFORMANCE.md;
  no timing improvement or new runtime concept is claimed.

## 0.17.8 - Parent State in New Rows

- Fixes parent-only text and attributes in delayed keyed rows. Values such as
  `disabled={busy}` now use existing keyed expression ownership, so added rows
  receive current parent state and continue updating without losing DOM identity.
- Preserves row-local state and the existing nested-parent/purity boundaries.
  Adds no semantic primitive, compiler pass or browser runtime source change.
- A compiled Chrome regression covers delayed insertion, parent-only updates,
  same-key refresh, error recovery and fresh remount. The authorizing Actual
  Budget reduction uses its real Worker/SQLite backend and proves local budget
  creation/open, missing-budget recovery, reload persistence and owner cleanup.
- All 13 existing artifact-baseline deploy trees are byte-identical. The corrected
  Actual reduction adds 1,355 raw / 441 aggregate gzip JS bytes; no speed or
  whole-application migration claim is made.
- Generator 0.1.169 targets core ^0.17.8. Startup/restoration superiority and
  independent AI-cost/1.0 gates remain unresolved.

## 0.17.7 - Accurate Style Artifact Reports

- Corrects route and runtime-family requirements that reported `kudzu-style.js`
  even when style-free binding specialization omitted the module.
- Uses existing family style facts, preserving styled bindings, styled lists and
  shared navigation dependencies. No emitter or browser runtime changes.
- Adds a compiled ten-route regression covering standalone, shared, navigation,
  base-prefixed and static output. All 13 artifact-baseline fixtures now pass.
- All 13 fixture deploy trees are byte-identical to 0.17.6; only absent style
  requirements disappear from their reports. No speed improvement is claimed.
- Publishes create-kudzu 0.1.168 targeting core ^0.17.7. Startup/restoration
  superiority and independent AI-cost/1.0 gates remain unresolved.

## 0.17.6 - Reliable Events After Row Updates

- Fixes item-capturing handlers that lost their row state/ref IDs after a second
  same-key update. Direct-row event templates now resolve through existing owner
  paths before current item captures are inserted.
- Extends the delayed-list Chrome regression with repeated item/state/ref updates
  and fresh cloned handlers, retaining ID/input identity and removal cleanup.
- Adds no semantic primitive, compiler pass or browser runtime concept. Existing
  nested replacement ownership and effect initialization ordering are retained.
- Full checks, package smoke and 48 hosted C2 journeys pass. Project-app output
  adds 94 raw / 37 local aggregate gzip bytes; C2 raw JS is unchanged (+1 level-9
  gzip byte). No gated operation regression was measured; no speed claim is made.
- Publishes create-kudzu 0.1.167 targeting core ^0.17.6. Initial-ID traversal,
  restoration superiority and AI-cost/1.0 gates remain unresolved.

## 0.17.5 - Row Ownership Before Effects

- Makes list-owned effect entries depend on the existing list capability, so row
  state/ref paths initialize before setup even when list loading is delayed.
- Fixes a compiled Chrome regression where an effect saw a null ref despite its
  row already existing in HTML. Verifies late values, stable IDs/labels and input,
  row state, removal cleanup and correctly scoped fresh clones.
- Uses native ESM ordering; no loader, runtime registry or semantic primitive is
  added. Ordinary effects and zero-JavaScript siblings remain excluded.
- Full checks, package smoke and 48 hosted C2 journeys pass. C2 adds 50 raw / 7
  level-9 gzip bytes; project-app output is unchanged. Initial-DOM medians are
  318.0/319.3 ms, with no gated operation regression; no speed claim is made.
- Publishes create-kudzu 0.1.166 targeting core ^0.17.5. Startup/restoration
  superiority and independent AI-cost/1.0 gates remain unresolved.

## 0.17.4 - Current Rows After Delayed Runtime Loading

- Applies array updates made before list runtime arrival to retained row text and
  attributes on initial mounting, even when keys and row count are unchanged.
- Removes the incorrect 13-line initial no-fill shortcut and reuses existing row
  updates. Row identity and user-entered uncontrolled input values are preserved.
- Adds a compiled TSX Chrome journey using real native update buttons while the
  list capability is delayed; previous lifecycle tests and static exclusion pass.
- C2 saves 264 raw / 87 local gzip JavaScript bytes; project-app deploy saves
  528 raw / 166 local gzip bytes. Initial mount performs necessary row writes;
  these byte savings are not a startup or interaction speed claim.
- Publishes create-kudzu 0.1.165 targeting core ^0.17.4 without new public APIs,
  source syntax, semantic primitives or browser runtime concepts.

## 0.17.3 - Reliable Calculated List Mounting

- Registers calculated lists before evaluator loading so unmount releases row
  state immediately and explicit same-node remount initializes fresh counters.
- Applies current source values on initial evaluation instead of assuming that
  matching row keys imply the pre-rendered content is still current.
- Adds a compiled TSX Chrome regression for pending loading, row-state release,
  remount, latest-value rendering and final cleanup; static sibling stays zero-JS.
- C2 adds 48 raw / 10 local gzip JavaScript bytes; project-app deploy adds 96 raw
  / 15 local gzip bytes. This is a correctness cost, not a speed improvement.
- Publishes create-kudzu 0.1.164 targeting core ^0.17.3. No new public API,
  compiler syntax, semantic primitive or browser runtime concept is introduced.

## 0.17.2 - Reliable Pending Evaluators and Keyed Conditions

- Prevents late attribute, text and condition evaluators from subscribing or
  patching after DOM unmount, same-node remount or source-state release/recreation.
- Registers pending dependencies before module loading and releases initial
  conditional branch state when its owner is removed. Pending commits wait for
  the evaluator and initialize from the latest state.
- Fixes missing keyed detail content when row data and parent selection change
  in one turn. Parent-only changes preserve retained detail DOM.
- Consolidates conditional membership into its existing registration WeakMap.
  Adds 15 native Chrome lifetime cases and a compiled keyed-condition journey.
- Compared with 0.17.1, C2 raw JS drops 108 bytes but local gzip grows 19 bytes;
  project-app deploy grows 10 raw / 100 local gzip bytes. These are correctness
  tradeoffs, not a universal size or speed claim. Static siblings remain zero-JS.
- Publishes create-kudzu 0.1.163 targeting core ^0.17.2. No public API, compiler
  syntax, semantic primitive or browser runtime concept is added.

## 0.17.1 - Smaller Binding Lifetime Tracking

- Removes duplicate mounted-binding WeakSet membership, reusing the registration
  WeakMap. Released bindings retain a tombstone until DOM unmount, preserving
  revoked authority and explicit remount behavior.
- Saves 52 raw / 7 gzip JavaScript bytes in C2 and 114 raw deploy bytes in the
  project application. Static help still ships zero JavaScript.
- Adds a release/remount regression. The 42-journey comparison passes the
  predeclared size gate, with unchanged HTML/plan and no established operation
  regression. It does not pass the separate speed gate; no latency gain is claimed.
- Publishes create-kudzu 0.1.162 targeting core ^0.17.1. Public APIs and supported
  migration syntax are unchanged. Rejected experiments remain in PERFORMANCE.md.

## 0.17.0 - Static Calculation Configuration and Lean Effects

- Selected calculation effect dependencies accept strings, finite numbers other
  than negative zero, booleans, null and normalized const aliases alongside at
  least two direct state inputs. Existing evaluators and ownership preserve
  selected-value comparison and cleanup without additional signals or runtime.
- Read-only effect families omit state-write machinery only with a validated
  exclusion proof; ordinary owned effects omit unused keyed-row machinery.
  Measured fixture reductions range from 253 to 990 raw JavaScript bytes.
  Stateful/keyed controls and C2 retain byte-identical deploy output.
- Adds the maintained Medusa preference fixture and source-boundary/browser
  regression checks. Object/array configuration and dynamic arguments remain
  unsupported. No restoration-latency or AI-token improvement is claimed.
- Publishes create-kudzu 0.1.161 targeting core ^0.17.0. The minor version marks
  the expanded compiler compatibility boundary; the independent 1.0 gate remains
  blocked. Earlier planned version labels remain evidence identifiers.

## 0.16.48 - Lean Binding Mounts

- Discover property bindings with one native attribute read and an ordinary
  loop, removing `flatMap()` intermediates and the capitalization helper.
  Runtime-family property selection, descriptor order, parsing, state and
  DOM ownership retain their existing behavior.
- C2 JavaScript shrinks by 53 raw / 43 aggregate gzip bytes; Project shrinks by
  153 / 119 across three families. Eight paired fixtures retain complete HTML,
  emitted paths and RouteIR. Exact Project output totals/hash are updated to
  the measured result without changing acceptance or gzip tolerances.
- Twenty-one rotating fresh profiles per baseline/candidate/React arm pass the
  unchanged C2 journey, including identity, cleanup, remount, accessibility,
  resilience and zero-JavaScript static siblings. Restore medians are 59.0 /
  58.6 ms, but the paired candidate-minus-baseline median is +0.3 ms: this is
  output simplification, not a demonstrated latency improvement. The measured
  React restore gap and separate AI-delivery gate remain open.
- Adds no semantic primitive, compiler pass, runtime concept or public API.
  Generator 0.1.160 and its `^0.16.36` core range are unchanged. Adds the
  current website note and links; no AI-token saving is claimed.

## 0.16.47 - Scoped AI Cleanup And Browser Verification

- Linux managed AI checks inspect their own `/proc` process subtree instead of
  scanning the entire host with `ps`. Worker-thread children are included,
  sibling work remains alive, and inspection errors remain failed checks.
  Other Unix hosts retain their bounded process-table inspection.
- Regression coverage first rejects the old whole-host scan, then proves
  timeout/interruption cleanup, worker-thread descendants, sibling isolation,
  and explicit permission-error reporting. Publishes `create-kudzu@0.1.160`
  with its unchanged `^0.16.36` core compatibility range and default app.
- Repository CDP checks reject pending/future commands on disconnect. The keyed
  benchmark reuses this transport and waits for its owned browser process to
  exit instead of awaiting a response to `Browser.close`. Raw samples print
  before a budget failure; article-search tests honor explicit non-browser runs
  while retaining required-Chrome acceptance.
- Retains the observed C2 performance loss and unsuccessful attribute-write
  experiment. No runtime optimization, compiler semantic, compatibility API,
  browser-byte reduction or measured AI-token saving is claimed. The full
  required-Chrome suite and package smoke validate the accumulated corrections;
  earlier failed runs remain recorded in `PERFORMANCE.md`.
- Adds the website release page and refreshes current release links. The
  independent AI-delivery/1.0 gate remains blocked.

## 0.16.46 - Managed AI Check Cleanup

- Two full parallel test runs found that the generated AI check's managed-runner
  cleanup can report `spawnSync ps ETIMEDOUT` while inspecting the process tree:
  the one-second inspection limit is too narrow under parallel load. Allow up
  to five seconds, retaining failure reporting if inspection still fails.
- The existing owner regression now delays `ps` by 1.2 seconds and checks that
  a timed-out check kills its descendants without killing sibling work. The
  default parallel suite, required Chrome, and packed default/AI app checks
  validate this generator-only correction; the compiler and browser artifacts
  are unchanged. No model-token or task-success improvement is claimed.
- Publishes `create-kudzu@0.1.159` alongside core 0.16.46. The generator's
  `^0.16.36` core range and default project source stay unchanged. Adds the
  current website release note and links; the R8/1.0 AI gate remains blocked.

## 0.16.45 - Named Component Ref Diagnostics

- An archive-verified inventory of R22's twenty Realtime attempts finds four
  first-build failures with only the build-time message `Kudzu DOM refs must
  initialize with null`. Each agent authored `useRef(1)` in a named `Feed`
  component. The existing compiler guard checked default exports but left
  these named components to fail later without an authored location.
- Extend that guard to unattached top-level named and variable components,
  after effect-private refs have normalized. A reduced real-source case now
  reports its source line. JSX-attached keyed-row and setter-child refs retain
  their more-specific source diagnostics; the first broad local candidate
  preempted those messages and was narrowed before release.
- The accepted R8 WebSocket source still passes unchanged Chrome acceptance
  with eleven byte-identical deploy files (44,081 raw / 15,176 aggregate gzip
  bytes) and a script-free static sibling. No semantic primitive, compiler
  pass, browser runtime concept, or public API is added.
- This is a local diagnostic boundary correction, not a measured AI-token
  improvement or R22/R8 rescore. The AI-cost/1.0 gate remains blocked.
  Generator 0.1.158 and its compatible `^0.16.36` core range are unchanged.
  Adds the current website release note and links.

## 0.16.44 - Owned Ref Boundary And Browser Errors

- A real R22 Realtime attempt built successfully but could not connect: an
  effect assigned callbacks into unattached refs that intrinsic handlers read,
  and the emitted browser refs had getter-only `.current` values. Kudzu now
  rejects that cross-owner mutable ref at the authored handler line with an
  existing state-driven effect alternative. A reduced failing fixture turns
  green; the accepted R8 WebSocket source still passes Chrome acceptance and
  emits eleven byte-identical deploy files including a zero-JavaScript sibling.
- The repository-only browser smoke now reports caught `console.error(Error)`
  objects instead of falsely returning success on that unchanged failed
  artifact. Ordinary console strings are not treated as failures. Shared CDP
  connection setup waits for both parts of `DevToolsActivePort`, covering a
  reproduced partial-file race. Historical npm `Invalid URL` logs lack that
  file and are not claimed to have this proven cause.
- A frozen diagnostic-only R22 model block scored 5/5 in both arms with an
  8.9% lower candidate cost per success, but its independent confirmation has
  four unknown timeout tails and one additional browser failure; no replicated
  AI-cost advantage or R8 rescore is claimed. The original R8/1.0 gate remains
  blocked. Raw evidence is retained separately from published package files.
- Adds this release's site page and current-release links. Generator 0.1.158
  and its compatible `^0.16.36` core range remain unchanged.

## 0.16.43 - Publication Browser Gate Separation

- Forward-releases the unchanged 0.16.42 compiler and generated AI helper after
  both protected npm attempts on its immutable tag failed before publication:
  one Chrome smoke CDP URL error and one WebSocket journey with no rendered
  browser result. Core 0.16.42 and generator 0.1.158 were not published.
- The publish job reruns `npm test` with browser tests disabled; exact-commit
  Node 24 CI still requires Chrome, while Node 22 CI and the publish job cover
  non-browser tests and package smoke. No browser acceptance rule or product
  source semantics change. The 0.16.42 tag and failed job records remain intact.
- Generator 0.1.158 is still the first publish of the changed AI helper. Its
  `^0.16.36` core range and default output stay unchanged. Graph traversal
  measurement and AI-token uncertainty retain their original scope.
- Adds the 0.16.43 website page and current-release links. The R8/1.0 AI gate
  remains blocked; no AI experiment or recovered token saving is claimed.

## 0.16.42 - Source Graph And AI Check Output

- GitHub-only release: two protected npm attempts failed on distinct browser
  test errors before either package could publish. Its tag is preserved;
  version 0.16.43 forwards the same product/tool changes to the registry.
- Defer ordinary-module lexical binding indexing until a dynamic `import()`
  actually requires its ownership proof. Seven alternating source-scale samples
  reduce the 50-route/450-imported-module graph median from 893.3 to 484.1 ms
  with identical compiler and deploy digests. Whole-build timing ranges overlap;
  no whole-build speedup is claimed.
- The opt-in generated AI check retains full logs, returns only the last 512
  bytes of long successful checks, and includes a bounded middle-of-log failure
  diagnostic when available. Failure status and cleanup remain unchanged.
- Changes the generated AI helper; the intended `create-kudzu@0.1.158` registry
  release is forwarded to 0.16.43. Its `^0.16.36` core compatibility range and
  default generated app remain unchanged.
- Reconciles the historical R2 and latest R8 AI gate summaries and corrects
  architecture owner links. R8 remains 23/25 versus 24/25; no model trial or
  measured AI-token saving follows from this release, and 1.0 remains blocked.

## 0.16.41 - Realtime Ownership Diagnostics

- R8 Realtime authoring repeatedly attempted render-time mutation of
  `useRef(0)` and then missed ref cleanup. Source-located diagnostics now point
  to existing effect-local variables and returned resource cleanup as a native
  alternative; ownership proofs and rejected forms stay unchanged.
- The reduced render-write and missing-cleanup tests fail against the old
  messages and pass with the new guidance. A WebSocket ownership fixture emits
  11 byte-identical deploy files compared with 0.16.40, including a zero-JS
  static sibling. No semantic primitive, runtime concept, browser bytes, or
  migration API is added.
- Corrects the packed README's stale current-release claim and adds a package
  smoke check for README version/tag consistency and installed content.
- Records R21's rejected AX diagnostic experiment and the independent R8 cost
  review. No AI-token savings are claimed from this diagnostic-only release.
- Adds this release's website note and updates current navigation links.
  Generator 0.1.157 and its compatible `^0.16.36` core range remain unchanged.

## 0.16.40 - Same-Origin Navigation Requests

- Merges PR #5: enhanced-navigation document requests explicitly require the
  current origin before calling fetch. Existing native-anchor eligibility,
  manual-redirect handling and document validation remain intact.
- Adds a focused regression proving foreign hosts, protocols and ports do not
  issue a request, while same-origin requests retain their signal and headers.
- Updates the Project fixture's three affected raw-byte totals and deployment
  hash for the 88-byte navigation guard. Exact comparisons and existing gzip
  tolerances remain; static Help output retains zero JavaScript.
- Local browser ownership/navigation checks and package smoke pass. This is a
  browser request boundary, not a new router or evidence of server-side requests.
- Makes the browser acceptance regression honor the existing browser-disabled
  Node 22 job; required-Chrome runs keep the full regression and reject conflicting flags.
- Adds this release's website page and refreshes current links. Generator
  0.1.157 and its compatible `^0.16.36` core range are unchanged.

## 0.16.39 - Browser Target Release Before Navigation

- Releases temporary CDP DOM handles after their last use and before native
  click/fill events can replace the document. This prevents cleanup against a
  destroyed execution context during browser smoke verification.
- Reproduces the missing-context failure in real Chrome and covers both link
  navigation and navigation from an input handler. Existing target checks and
  error handling remain intact; no error is silently ignored.
- Replays the ten historical R20 commands against unchanged retained artifacts.
  Original failures, scores and frozen inputs remain preserved; this utility
  correction is not a measured AI-cost improvement.
- Records the failed R20 confirmation: both arms score 4/5, with candidate token
  cost 19.36% higher. The experimental guidance is rejected; published generator
  guidance remains unchanged.
- Includes the publication verifier correction already on main: retain npm lookup
  errors and require a successful exit plus the exact expected version.
- Adds the website release page and updates current links. Compiler/runtime code
  and create-kudzu 0.1.157 are unchanged; these repository utilities are not
  shipped in npm package tarballs.

## 0.16.38 - Release Website Coverage

- Restores missing website notes for 0.16.32–0.16.37 and 0.8.60–0.8.62 using
  ordinary static TSX pages and a shared presentation component. GitHub notes
  already existed; the separately authored website routes had been omitted.
- Updates current home, documentation and example release links and installation
  copy, and adds this release's own website page.
- Adds a regression check requiring a website page for every released entry in
  `RELEASES.md`, excluding explicitly unreleased records, and current package
  version links throughout the site's current-release navigation.
- Verifies static release HTML, browser headings, canonical URLs and sitemap
  entries. The release checklist now requires deployed-URL verification separately
  from GitHub/npm publication.
- Records the R20 mixed result: candidate success cost is lower with 5/5 versus
  4/5 successes, but total tokens and browser calls increase. The experimental
  guidance is not shipped by this release and no reliable AI saving is claimed.
- No compiler/runtime change or new migration capability. Generator 0.1.157 and
  its compatible `^0.16.36` dependency range remain unchanged.

## 0.16.37 - Browser Observation Consistency

- Fixes the repository-only browser smoke tool so text assertions and their
  returned excerpts use one fresh full-body read. Matching still includes text
  beyond the 4,000-character excerpt; separate AX collection is not atomic.
- Waits for the opened document's frame/loader-specific `DOMContentLoaded`
  before observing it. Reloads, fragment navigation, the existing settling
  interval, overall timeout and cleanup retain their tested behavior.
- Adds deterministic changing-text and delayed-parser regressions. Local checks,
  required-Chrome default-schedule tests (1/1 then 341/341, no skips), and package
  smoke pass. Exact-commit CI must pass before tagging.
- Records the R19 independent confirmation: the first AI-cost improvement does
  not replicate. Combined successes are baseline 9/10 versus guided 8/10, with
  guided success cost unavailable because timeout tail usage is unknown.
- This is a repository tooling/evidence release. Compiler/runtime source and
  deploy output are unchanged; no measured AI-token or latency saving is claimed.
  The browser utility is not included in the npm core or generator tarballs.
- Retains `create-kudzu@0.1.157` and its compatible `@kudzujs/core@^0.16.36` range.
  New experiments must freeze the updated repository utility and public docs;
  historical inputs, scores and failures remain intact.

## 0.16.36 - Managed AI Check Cancellation

- Publishes `create-kudzu@0.1.157` with corrected cancellation for the optional
  AI check tool. Managed Unix checks inherit their outer process group rather
  than escaping its hard cancellation.
- A check-local timeout or SIGTERM stops that check's ordinary descendant
  snapshot, preserving sibling work. Native process inspection is bounded and
  failures are reported. Standalone Unix and Windows termination paths remain.
- Preserves complete logs, nonzero failure codes, recursion rejection and the
  explicit distinction between build checks and browser verification.
- Regression tests reproduce the previous post-cancellation writes and cover
  outer-group termination, own timeout, SIGTERM, grandchildren and sibling survival.
- Compiler/runtime behavior and application deploy output are unchanged. This is
  trusted-process supervision, not containment of deliberately detached jobs or
  a measured AI-cost improvement. Windows behavior was not exercised locally.
- New projects target `@kudzujs/core@^0.16.36`. Existing generated `kudzu-ai.mjs`
  files are snapshots: update the tool using the generator README's existing-app
  instructions; upgrading only core does not replace it.

```sh
npm create kudzu@0.1.157 my-app -- --ai
```

## 0.16.35 - Nested Evaluator Exclusion

- Projects existing nested scope descriptors from bindings, conditions and calculated
  list sources across the entire runtime family. Flat families omit nested context
  preparation, lookup and recursive state-ID collection; mixed families retain them.
- Preserves ordinary React-shaped TSX and generic uncompiled runtime behavior.
  The existing nested component-prop fixture verifies latest-state reads in both
  emitted and generic runtimes; its raw JS size remains unchanged.
- Removes 172 raw / 50 aggregate gzip JS bytes from search and 516 raw / 151 gzip
  bytes from the Project application. Static siblings retain zero JavaScript.
- A seven-pair timing signal prompted 21 additional interleaved pairs. Search
  transition medians change from 3.2 to 3.1 ms per 200 operations; cached evaluator
  construction changes from 1.5 to 1.4 ms per 1,000 operations. These narrow samples
  do not establish cold-page readiness, paint, memory, AI-cost or framework rankings.
- Adds no semantic primitive, pass, runtime concept or dependency. Preserves the
  released 0.16.34 AI tools and create-kudzu 0.1.156, including its expanded package
  smoke gate and compatible `^0.16.34` core range. No new CLI, diagnostic, generator,
  test-tool or AI-protocol change is part of this compiler patch.
- Integrated check and core/generator package smoke pass; macOS Chrome passes
  standalone 1/1 plus 332 tests with five Linux-only skips. Exact-commit Linux CI
  must pass before tagging; receipts are attached to the GitHub release.

```sh
npm install @kudzujs/core@^0.16.35
```

## 0.16.34 - Optional AI Authoring Tools

- Publishes `create-kudzu@0.1.156` with opt-in `--ai`: app-root instructions,
  a dependency-free Node developer tool, an `ai` npm script, and ignored local logs.
- Provides installed-version README section lookup and real typecheck/build
  execution. Check results retain failure codes, timeouts, and complete logs while
  bounding the excerpt returned to an agent. They do not certify browser behavior.
- Keeps generated app source and dependencies equivalent apart from the development
  entry point; paired packaged-generator smoke checks byte-identical deploy output
  and static zero-JavaScript output. No compiler/runtime implementation changes.
- Adds a read-only historical trace auditor. R2 accounting matches 49 archived
  usage traces; one missing-usage stream remains incomplete. This is tooling
  validation, not a new model experiment or a substitute for missing R16 evidence.
- **AI-token and monetary savings are unmeasured.** Instructions and tool calls
  also consume context. No percentage reduction or cleared AI-delivery gate is claimed.
- Exact-commit Linux CI and protected npm publication are release gates. The
  generator produces apps targeting `@kudzujs/core@^0.16.34`.

```sh
npm create kudzu@latest my-app -- --ai
```

## 0.16.33 - Conditional DOM Mount Exclusion

- Projects existing `condition.mount` metadata across each runtime family, excluding
  descendant lifecycle traversal and fragment child collection when no branch needs
  mounting. Stateful, effectful, nested reactive and shared-owner branches retain it.
- Removes 215 raw / 116 aggregate gzip JS bytes from imported article search and
  210 raw / 110 gzip bytes from the all-property binding control. Controls that need
  conditional mounts retain their raw JS size; compressed bytes vary slightly.
- Seven interleaved fresh-profile pairs measure about 3.8 ms median for 200 search
  transitions both before and after. This checks DOM completion, not paint, build
  latency, memory or cross-framework superiority.
- Preserves ordinary React-shaped TSX, keyed identity, effect cleanup and static
  zero-JS siblings. Adds no semantic primitive, pass, runtime concept or dependency.
- Generator, CLI, diagnostic output, test tools and AI protocols are unchanged.
  `create-kudzu@0.1.155` retains its compatible `^0.16.30` core dependency.
- Check, focused browser regressions and package smoke pass. Full macOS parallel
  and serial attempts encounter browser errors/stalls and outer-timeout cancellations;
  exact-commit Linux no-skip CI is required before tagging. Its receipt is linked
  from the GitHub release, preserving the earlier failed local runs.

```sh
npm install @kudzujs/core@^0.16.33
```

## 0.16.32 - Conditional State Exclusion

- Uses existing condition-owned state records to exclude state cloning and release
  code from runtime families whose branches own no state. Stateful branches and
  mixed families retain their lifecycle; generic source calls stay enabled.
- Reduces imported search by 334 raw / 119 aggregate gzip JS bytes and Project
  application JavaScript by 1,002 raw / 359 aggregate gzip bytes in paired local
  artifact measurements. The stateful positive control retains its raw size.
- Preserves React-shaped TSX, static zero-JS siblings, keyed identity and fresh
  conditional remounts. Adds no semantic primitive, pass, dependency or public API.
- Carries the unreleased 0.16.31 evidence review forward under the user's explicit
  next-version instruction. Generator, CLI and AI tooling are unchanged;
  `create-kudzu@0.1.155` retains its compatible `^0.16.30` core dependency.
- Local check/package gates pass; macOS Chrome passes standalone 1/1 plus 325
  tests with five Linux-only skips. Required no-skip Linux verification remains.

```sh
npm install @kudzujs/core@^0.16.32
```

## 0.16.31 - AI Delivery Evidence Review (Unreleased; carried into 0.16.32)

- Reconciles active delivery status with R16/R17 while preserving historical
  failures and the R17 visibility-scorer limitation.
- Derives the R16 phase gap from recorded totals: pre-first-build work accounts
  for 247,798 of 477,485 extra scheduled tokens (51.90%), selecting source discovery
  for the next trace review rather than asserting an unmeasured optimization.
- Records the missing raw-archive prerequisite and exact offline continuation
  contract in `PERFORMANCE.md`; no new model experiment or cost win is claimed.
- Changed no compiler semantics, runtime, dependencies or generator templates.
  The temporary 0.16.31 metadata was superseded by the 0.16.32 release transaction;
  no separate 0.16.31 tag or package is published by this session.
- Records the compiler/runtime versus AI-tooling session handoff and local
  verification: check/package pass, macOS tests pass with five Linux-only skips;
  required no-skip Chrome verification remains pending.

## 0.16.30 - Binding Target Specialization

Kudzu 0.16.30 specializes property patching, general-attribute decoding and
element selectors from the binding targets used by each runtime family.

### Changed in 0.16.30

- Omits unused class, disabled, checked, value and general-attribute paths while
  preserving all targets needed by shared or navigable owners.
- Skips element binding scans for text-only families and retains generic source
  helper behavior unless code generation explicitly disables a capability.
- Reduces the imported-search JavaScript graph by 605 raw / 239 aggregate gzip
  bytes. The every-property positive control keeps its previous output size;
  the Project fixture removes 1,221 raw deploy bytes.
- Validates specialization facts, generic ARIA/data attributes and shared-owner
  unions. Capability-family identifiers change intentionally with these facts.
- Adds no semantic primitive, pass, runtime concept, dependency or public API.
  These are measured output savings, not an AI-token or latency claim.
- Updates `create-kudzu@0.1.155` to generate `@kudzujs/core@^0.16.30` projects.

```sh
npm install @kudzujs/core@^0.16.30
```

## 0.16.29 - Unused Runtime Exclusion

Kudzu 0.16.29 uses existing route facts to omit style serialization and
conditional DOM ownership when a runtime family does not need them.

### Changed in 0.16.29

- Removes unused style imports, patch branches and serializer files. The maintained
  imported-search graph drops 1,202 raw bytes and about 620 aggregate gzip bytes;
  dynamic-style owners retain their serializer.
- Excludes conditional registries, template hooks and branch commit/release work
  from no-branch binding pages. The binding fixture drops a further 1,399 raw /
  415 gzip bytes. Mixed and navigable families retain capabilities used by any owner.
- Adds no semantic primitive, compiler pass, runtime concept or dependency.
  Capability-family hashes change intentionally; static routes remain script-free.
- Repository-only browser tooling reuses bounded observations, summarizes duplicate
  visible AX prose and supports explicit unique-role actions while preserving exact
  supplied names and actionable-target checks. It remains outside the npm package.
- Extends comparison infrastructure to additional frameworks, preserves authored
  Astro pages while excluding generated scratch, and adds an isolated Astro Content
  starter. Future r18 acceptance counts visible results, supporting native hiding
  as well as DOM removal; original experiment scores remain preserved.
- Records R12–R17 evidence and limitations without claiming AI-token, latency or
  React/Astro superiority. The `1.0.0` gate remains blocked.
- Updates `create-kudzu@0.1.154` to generate `@kudzujs/core@^0.16.29` projects.

```sh
npm install @kudzujs/core@^0.16.29
```

## 0.16.28 - Bounded Route HTML Summary

Kudzu 0.16.28 adds a bounded lexical inventory of final generated route HTML,
without changing compiler semantics, runtime behavior, or emitted browser bytes.

### Changed in 0.16.28

- Normal builds scan route HTML after public copying and `afterBuild`, using
  batches of 64 reads and printing only after successful output promotion.
  Counts distinguish script/modulepreload text markers from unreadable files,
  with up to five sorted, bounded paths per nonempty category.
- Quiet/JSON output, failure exits, build return contracts, artifact schemas and
  deploy bytes remain unchanged. This text scan is not zero-JavaScript proof:
  comments/inert content can match, inline event attributes are not checked,
  and extra public HTML is outside the route inventory.
- Repository-only Linux Chrome smoke tools observe rendered text/accessible
  names and native input, provide bounded exact-target diagnostics, and fail on
  observed browser/resource errors. Optional automatic favicon probes do not
  hide authored icons, scripts, styles, CSS images or `srcset` failures.
- The test runner can copy hash-pinned public tools equally into workspaces and
  invalidate changed/missing/symlink-replaced copies. This is trusted-local
  evidence tooling, not a sandbox, shipped npm API, or acceptance oracle.
- Release review fixes browser-test skip/required-Chrome handling and adds
  authored favicon image regressions. Package smoke explicitly excludes tests
  and private evidence; no npm files expansion or dependency is introduced.
- Preserves historical r9 (3/5 versus 5/5), local summary r10 and equal-browser
  tools r11 (each 4/5 versus 5/5), without rescoring. Full r8 remains 23/25 versus
  24/25. These experiments demonstrate no AI-token advantage; `1.0.0` is blocked.
- Updates `create-kudzu@0.1.153` to generate `@kudzujs/core@^0.16.28` projects.

The recorded 21-sample alternating build comparison preserves every deploy byte.
Final batched medians change +4.80% at 111 pages and -0.23% at 1,011 pages, with
overlapping ranges, not an established speedup or zero-overhead claim.

Upgrade:

```sh
npm install @kudzujs/core@^0.16.28
```

## 0.16.27 - Application Verification Guidance

Kudzu 0.16.27 clarifies post-build verification without changing compiler
semantics, runtime behavior, or emitted application browser JavaScript.

### Changed in 0.16.27

- Adds generic README and public build guidance: successful compilation is not
  browser/accessibility proof. Verify visible DOM and relevant interactions,
  labels, status updates, keyboard focus, and responsive layouts.
- Explains why binding comments and inert templates make raw HTML matching or
  tag stripping unreliable for rendered text. Keep checks bounded, reject
  missing tools/truncated evidence as passes, and recheck affected source edits.
- Documents optional inspect JSON and exact-route explain JSON as rebuilding
  compiler/artifact reports, including hooks and output emission, not mandatory
  post-build steps or browser/accessibility certification.
- Adds one ordinary build-success hint linking to docs#build. Failed, quiet,
  and JSON builds suppress it; output tests verify byte-identical fixture artifacts.
- Retains the prior npm internal-document exclusions and packed-source checks.
  No compiler pass, semantic primitive, runtime concept, API, dependency, or
  browser JavaScript is added. The only framework edit is +3 net console LOC.
- Records historical r8 on released 0.16.26: Kudzu 23/25 versus React + Vite
  24/25 across 50 attributable attempts. All Kudzu outputs pass acceptance;
  two content attempts exceed input budgets and one unchanged React CRUD output
  fails acceptance. These are not measurements of this guidance. Token benefit
  and timing improvements remain unmeasured; no new benchmark or rescoring is
  included, context isolation is not established, and `1.0.0` remains blocked.
- Updates `create-kudzu@0.1.152` to generate `@kudzujs/core@^0.16.27` projects.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.27
```

## 0.16.26 - Product Documentation And Package Hygiene

Kudzu 0.16.26 improves the installed authoring guide and removes internal
documentation from the npm package, without compiler or runtime changes.

### Changed in 0.16.26

- Documents native events/state, pure collection filters/counts, keyed children,
  and route-local static ownership with a generic, packed consumer example.
- Excludes internal benchmark, roadmap, release, and architecture documents from
  npm while retaining them in the repository. README links use public absolute URLs.
- Verifies the actual tarball manifest, required files, byte-identical installed
  framework/CLI sources, unchanged exports/bin, and two zero-JavaScript routes.
- Records the historical same-tree pre-release package comparison: 85 to 60 files
  and 536,166 to 200,431 gzip bytes (62.6% smaller). These are not exact versioned
  release bytes, browser transfer savings, or measured AI-token savings.
- Preserves the completed historical r7 run on released 0.16.25: Kudzu 20/25
  versus React + Vite 25/25 across 50 attributable attempts. All final outputs
  pass acceptance; five Kudzu content attempts exceed budgets. Context-isolation
  limitations preclude a clean documentation-only ranking or sandbox claim.
- Changes no compiler/runtime source, dependency, semantic primitive, core pass,
  runtime concept, or supported syntax. No new AI run or rescoring is included;
  the AI delivery gate and `1.0.0` remain blocked.
- Updates `create-kudzu@0.1.151` to generate `@kudzujs/core@^0.16.26` projects.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.26
```

## 0.16.25 - Static Content And Acceptance Alignment

Kudzu 0.16.25 closes the r5 static-topic and direct-count compiler gaps and
aligns future acceptance with communicated requirements. This release includes
historical r5 observations, not a fresh model rerun or replacement score.

### Changed in 0.16.25

- Keeps proven direct imported static selector maps at build time and registers
  normalized query build values for collection counts consumed directly in JSX.
- Removes four topic JavaScript files from each replayed content build: 13 to 9
  files, saving 20,539 raw / 7,299 aggregate gzip bytes. Retained JavaScript is
  byte-identical, and all ten static siblings pass source-replay acceptance.
- Rejects unsafe render-written mutable refs at authored source locations.
  Persistent realtime version refs across effect replacements remain unsupported;
  existing cleanup diagnostics and state-based realtime sources are preserved.
- Adds seven production compiler lines across two existing files, no semantic
  primitive, pass, IR kind, runtime concept, public API, or dependency.
- Aligns named CRUD groups and combined polite count/empty regions, enforces
  static exclusion on all ten content siblings, and freezes r6 protocol hashes.
  Those future-only protocols retain published 0.16.24 starters; no r6 model run
  has been performed.
- Preserves historical r5's 18/25 Kudzu versus 23/25 React + Vite, with two partial
  Kudzu traces and acceptance limitations. Published r2 remains 11/25 versus
  24/25. Neither is rescored; `1.0.0` remains blocked. No timing or cost win is claimed.
- Updates `create-kudzu@0.1.150` to generate `@kudzujs/core@^0.16.25` projects.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.25
```

## 0.16.24 - Imported Article Search And Benchmark Integrity

Kudzu 0.16.24 compiles the original authored imported-article search shape
without an inlined workaround and hardens evidence lifecycle integrity for
future AI delivery runs. This is source replay evidence, not a new AI score.

### Changed in 0.16.24

- Follows imported collection selector aliases, normalizes proven pure query
  locals, and evaluates count dependencies from signal build values.
- Adds 39 net core semantic lines across two existing compiler files, with no
  new semantic primitive, pass, IR kind, runtime concept, API, or dependency.
- Covers three byte-identical search variants, six rejected unsafe forms,
  retained keyed identity, fresh remounts, and a zero-JavaScript static sibling.
- Replays the original authored application search successfully through the
  unchanged content acceptance: 13 JavaScript files, 55,447 raw / 20,976 gzip
  bytes, identical to the retained inlined application's JavaScript.
- Checkpoints adapter usage atomically, streams bounded output evidence, shares
  the deadline with setup, kills owned process trees on timeout, and prevents
  incomplete or timed-out attempts from becoming successful attribution.
- Freezes r4 protocols with published 0.16.23 starters for future runs only.
  Historical raw evidence is unchanged. Linux lifecycle regressions cover the
  termination paths; the Windows `taskkill` path remains untested.
- Makes no fresh timing, cost, or AI performance claim. The published 11/25
  versus 24/25 comparison and the `1.0.0` block remain unchanged.
- Updates `create-kudzu@0.1.149` to generate `@kudzujs/core@^0.16.24` projects.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.24
```

## 0.16.23 - Reactive Conditional Branch Text

Kudzu 0.16.23 removes the second commerce compiler blocker selected by the
corrected `0.21.4` AI delivery evidence: scalar text inside a selected
conditional branch remains reactive without restructuring ordinary TSX.

### Changed in 0.16.23

- Lowers reactive scalar conditional branches through the existing text-binding
  compiler path while preserving conditional ownership and static HTML.
- Verifies updates that remain in one branch and later replace that branch in
  required Chrome.
- Passes all five retained commerce sources with `empty`, `below`, and `reached`
  true while preserving their zero-JavaScript static siblings.
- Adds no semantic primitive, compiler pass, runtime concept, public API,
  dependency, or shared-runtime source byte; `1.0.0` remains unauthorized pending
  a complete equal-condition rerun.
- Updates `create-kudzu@0.1.148` to generate projects on
  `@kudzujs/core@^0.16.23`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.23
```

## 0.16.22 - Reactive Collection Count Reuse

Kudzu 0.16.22 removes the first compiler blocker selected by the corrected
`0.21.4` AI delivery evidence: an ordinary filtered collection alias can now
feed keyed rendering, a top-level count, reactive text, and a count-selected
conditional branch without duplicating state or restructuring the component.

### Changed in 0.16.22

- Normalizes supported collection alias `.length` reads through existing
  collection analysis and reactive binding compilation.
- Expands count aliases before conditional compilation while preserving initial
  server-rendered values and keyed DOM ownership across filter changes.
- Verifies reactive count updates, empty-branch unmount, keyed remount, and the
  retained diagnostic for unsupported collection alias consumers in Chrome.
- Adds no semantic primitive, compiler pass, runtime concept, public API,
  dependency, or shared-runtime byte; `1.0.0` remains unauthorized.
- Updates `create-kudzu@0.1.147` to generate projects on
  `@kudzujs/core@^0.16.22`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.22
```

## 0.16.21 - AI Evidence npm Recovery

Kudzu 0.16.21 retries npm publication of the unchanged corrected `0.21.4` AI
delivery evidence after npm rejected the `0.16.20` trusted-publishing signing
certificate with HTTP 403.

### Changed in 0.16.21

- Preserves the corrected protocols, 11/25 Kudzu versus 24/25 React + Vite
  result, failed `1.0.0` gate, and `v0.16.19` raw evidence archive unchanged.
- Preserves the public `v0.16.20` tag and records its failed npm transaction
  rather than moving or reusing it.
- Adds no compiler, runtime, public API, dependency, generated behavior, or
  browser byte.
- Updates `create-kudzu@0.1.146` to generate projects on
  `@kudzujs/core@^0.16.21`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.21
```

## 0.16.20 - AI Evidence Forward Release

Kudzu 0.16.20 forward-publishes the unchanged `0.16.19` AI delivery evidence
packet after that GitHub release's npm workflow stopped on an unrelated flaky
project browser journey before either package was published.

### Changed in 0.16.20

- Preserves the corrected `0.21.4` protocols, 11/25 Kudzu versus 24/25 React +
  Vite result, failed `1.0.0` gate, and raw evidence archive byte-for-byte.
- Moves no tag and republishes no npm version; `0.16.19` remains the immutable
  GitHub evidence release.
- Adds no compiler, runtime, public API, dependency, generated behavior, or
  browser byte.
- Updates `create-kudzu@0.1.145` to generate projects on
  `@kudzujs/core@^0.16.20`.
- Its npm workflow passed every repository gate, then npm rejected the core
  trusted-publishing signing certificate with HTTP 403 before either package
  was published. The immutable recovery release is `0.16.21` with generator
  `0.1.146`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.20
```

## 0.16.19 - Corrected AI Delivery Evidence

Kudzu 0.16.19 publishes the corrected five-task `0.21.4` AI delivery proof and
records that the `1.0.0` gate did not pass.

### Changed in 0.16.19

- Adds five paired production-shaped Kudzu and React + Vite starters, frozen
  prompts, independently hashed acceptance contracts, an OpenCode adapter, and
  browser acceptance for content, forms, CRUD/shared state, commerce-derived
  state, and realtime resource ownership.
- Excludes the first diagnostic batch after finding hidden content/form selector
  assumptions and inconsistent React versions; retains that batch in the raw
  archive instead of presenting it as framework evidence.
- Records the corrected result: Kudzu 11/25 attributable successes (44%) and
  React + Vite 24/25 (96%), with one React realtime adapter timeout correctly
  retained as incomplete.
- Records that Kudzu has no successful task-level result for content or commerce,
  so its aggregate median token cost per successful task is unavailable and the
  `1.0.0` success-and-cost gate is not authorized.
- Keeps React's aggregate failure-inclusive cost unavailable because its timed-out
  realtime attempt has no attribution trace.
- Names the measured blockers: excessive correction cost for ordinary reactive
  content search, filtered-collection count reuse in CRUD, and reactive text
  frozen inside the selected commerce conditional branch.
- Publishes both batches as the release asset
  `kudzu-ai-delivery-0.21.4-gpt-5.6-sol.tar.gz` with SHA-256
  `4e37d15b4c4b0cf88720a3a7743996794b2e0172dbc43d40514f944fb01bd0f8`.
- Adds no semantic primitive, compiler pass, runtime concept, public API,
  dependency, generated application behavior, or browser byte.
- Updates `create-kudzu@0.1.144` to generate projects on
  `@kudzujs/core@^0.16.19`.
- The GitHub release and raw asset were published, but its npm workflow stopped
  before publication on an unrelated project browser-test failure. The immutable
  forward chain starts at `0.16.20` with generator `0.1.145`; npm recovery is
  `0.16.21` with generator `0.1.146`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.19
```

## 0.16.18 - AI Attribution Integrity

Kudzu 0.16.18 makes the AI delivery evidence boundary fail closed before the
production-shaped `0.21.4` comparison.

### Changed in 0.16.18

- Requires a recorded raw attribution trace before an AI delivery attempt can
  count as a success, even when its adapter, build, and acceptance all pass.
- Retains missing-trace attempts as incomplete failures and reports zero
  successes instead of synthetic zero-token, zero-cost successes.
- Keeps per-success token and monetary claims unavailable when no attributable
  success exists.
- Adds a focused exit-zero/no-trace regression while preserving the existing
  paired success/failure and tooling-comparison checks.
- Records the production corpus boundary: existing complete applications cover
  content, forms, CRUD/shared state, and resource ownership, while the pinned
  public commerce comparator remains the smallest complete paired source.
- Claims no framework ranking and leaves `0.21.4` active until five attempts per
  framework and task pass the complete behavior, accessibility, build, browser,
  output, maintainability, and retained-performance contract.
- Adds one harness condition and no semantic primitive, compiler pass, runtime
  concept, application API, dependency, or application browser byte.
- Updates `create-kudzu@0.1.143` to generate projects on
  `@kudzujs/core@^0.16.18`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.18
```

## 0.16.17 - Browser Performance Gates

Kudzu 0.16.17 turns existing browser performance and memory evidence into
maintained release alarms without changing production compiler or runtime code.

### Changed in 0.16.17

- Enforces 100 ms median budgets for 2,000-row append, filter, restore, and
  reverse operations and project table-save and enhanced-navigation actions.
- Enforces 1,000 ms bounded-list and 2,000 ms complete static 10,000-row load
  budgets while preserving retained identity and fresh off-range state.
- Records exact initial, session, and lazy JavaScript ownership, including one
  shared deferred CodeMirror chunk and zero JavaScript on static siblings.
- Revalidates 30 ownership cycles and 101 navigations with balanced editor
  handles, stable document/listener/cache counts, and 79,988 B forced-GC heap
  growth under the existing alarm.
- Keeps single-run diagnostic acceptance outside statistical median enforcement.
- Adds no semantic primitive, compiler pass, production source, runtime concept,
  public API, deploy artifact, or browser byte.
- Updates `create-kudzu@0.1.142` to generate projects on
  `@kudzujs/core@^0.16.17`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.17
```

## 0.16.16 - Bounded Compiler Module Cache

Kudzu 0.16.16 bounds canonical TypeScript AST retention so the complete
10,000-route production-scale contract runs under a 10 GiB V8 heap.

### Changed in 0.16.16

- Bounds complete canonical module records to a 1,024-entry LRU while preserving
  stable position-based module symbols and reparsing evicted source on demand.
- Fixes the measured 10,000-route failure where roughly 90,000 retained
  parent-linked TypeScript ASTs exhausted a 10,240 MiB heap.
- Completes the identical 100,000-module / 10,110,000-line topology with 5,461.0
  MiB clean-build RSS and 8,266.9 MiB retained-session peak RSS.
- Verifies 10-module / one-page incremental scope, byte-identical changed-clean
  output, deterministic digests, and clean and retained-session recovery.
- Adds scale-aware recovery timeout, diagnostic stage progress, and bounded
  temporary-fixture cleanup retries to the maintained benchmark harness.
- Adds eight net production compiler lines, no semantic primitive, compiler
  pass, runtime concept, application API, dependency, deploy artifact, or
  browser byte.
- Updates `create-kudzu@0.1.141` to generate projects on
  `@kudzujs/core@^0.16.16`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.16
```

## 0.16.15 - Production Evidence Gates

Kudzu 0.16.15 turns compiler scale, large-list parity, and AI attribution gaps
into maintained executable evidence instead of release-time assumptions.

### Changed in 0.16.15

- Adds opt-in internal source-read, graph, TypeScript parse, normalization,
  compile/transform, render, and write timing to the existing project session.
- Extends `npm run benchmark:source-scale` with retained-session incremental
  timing and RSS, clean changed-source equivalence, output digests, and clean
  and retained-session failure recovery.
- Records repeated 100-route / 1,000-module and 1,000-route / 10,000-module
  measurements. Every incremental sample recompiles 10 modules and renders one
  page while matching a clean changed-source build byte-for-byte.
- Keeps the full 10,000-route / 100,000-module run explicitly pending a
  separately provisioned host; no projection or reduced fixture is called a
  pass.
- Promotes the 10,000-item pagination decision to ordinary Chrome acceptance,
  including Enter navigation, focus retention, bounded 100-row DOM, state
  release, and a zero-JavaScript direct-list control.
- Marks missing AI attribution traces incomplete and withholds token and cost
  per-success claims instead of treating missing data as zero.
- Records the equal-condition OpenCode tooling trial: both conditions passed
  5/5, while structured tools used 16,933 more tokens per success, so no AI cost
  reduction is claimed.
- Adds no semantic primitive, compiler pass, runtime concept, application API,
  dependency, deploy artifact, or browser byte.
- Passes `npm run check`, required-Chrome 300/300, package smoke, tarball
  inspection, and both npm publish dry-runs on the exact versioned tree.
- Updates `create-kudzu@0.1.140` to generate projects on
  `@kudzujs/core@^0.16.15`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.15
```

## 0.16.14 - Fair AI Delivery Evidence

Kudzu 0.16.14 adds a repository-owned protocol and runner for equal-condition,
fully retained Kudzu and React+Vite delivery attempts.

### Changed in 0.16.14

- Adds `npm run benchmark:ai-delivery`, backed only by Node standard-library
  process, hash, filesystem, timing, and compression APIs.
- Pins model revision, pricing, tool permissions, prompt, budgets, adapter,
  acceptance command, starter trees, public context, and paired attempt order.
- Runs every attempt in an isolated starter copy, then independently reruns the
  declared build and framework-neutral acceptance command.
- Preserves raw adapter/build/acceptance output, final authored source, browser
  artifacts, hashes, token/cost/tool/file/build metrics, and source retention.
- Includes deliberate failures in the evidence and total cost-per-success
  numerator rather than cherry-picking successful attempts.
- Adds no compiler pass, semantic primitive, runtime concept, application API,
  dependency, or browser byte.
- Uses a deterministic fixture only to validate the protocol. It does not claim
  that Kudzu outperforms React+Vite; measured tooling-cost validation remains the
  next packet.
- Updates `create-kudzu@0.1.139` to generate projects on
  `@kudzujs/core@^0.16.14`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.14
```

## 0.16.13 - Route Artifact Explanations

Kudzu 0.16.13 lets tools ask why one exact emitted route owns its browser bytes
without reading raw semantic records or reconstructing an artifact graph.

### Changed in 0.16.13

- Adds `kudzu explain --route <route> --json`, which runs the authoritative build
  and projects authored source, normalization provenance, semantic owners,
  capability facts, selected artifacts, and byte reasons for one emitted route.
- Reports raw and gzip byte totals plus SHA-256 hashes for runtime, handler,
  transitive chunk, stylesheet, and Worker artifacts already selected by the
  existing route artifact report.
- Explains zero-JavaScript routes from an absent behavior runtime family and an
  empty compiler-selected JavaScript closure.
- Uses exact configured-base route matching and returns the structured
  `explain.route.not-found` diagnostic for missing routes.
- Sorts every bounded section before truncation and excludes HTML, generated
  code, RouteIR, ModuleIR, captures, and state values.
- Adds no analyzer, semantic primitive, compiler pass, runtime concept, public
  application API, or browser byte.
- Updates `create-kudzu@0.1.138` to generate projects on
  `@kudzujs/core@^0.16.13`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.13
```

## 0.16.12 - Bounded Application Inspection

Kudzu 0.16.12 lets tools select the first migration blocker from a compact
reachable-application inventory instead of reading the compiler's raw semantic
records or scanning an entire source tree.

### Changed in 0.16.12

- Adds `kudzu inspect --json`, which runs the authoritative build graph and emits
  one versioned report of reachable modules, routes, package compatibility,
  capability families, semantic owners, and blocker candidates.
- Sorts every section before applying fixed limits and reports total and omitted
  counts so large applications retain bounded deterministic context.
- Distinguishes confirmed structured diagnostic blockers from unsupported
  compatibility sites and partial-package review candidates.
- Excludes unreachable source, generated module code, HTML, RouteIR, ModuleIR,
  captures, state values, and complete artifact closures from inspection output.
- Reuses existing source, compatibility, ownership, capability, and artifact
  records; it adds no analyzer, semantic primitive, runtime concept, public
  application API, or browser byte.
- Updates `create-kudzu@0.1.137` to generate projects on
  `@kudzujs/core@^0.16.12`.

`inspect` performs the ordinary authoritative build, including configured
`afterBuild()` behavior. A structured compiler failure returns a bounded blocked
report with incomplete inventory rather than pretending that later facts exist.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.12
```

## 0.16.11 - Structured Compiler Diagnostics

Kudzu 0.16.11 gives tools and agents stable machine-readable authored-source
errors without replacing concise human diagnostics or exposing compiler internals.

### Changed in 0.16.11

- Adds `kudzu build --json`, which emits one versioned diagnostic envelope with
  stable semantic code, stage, severity, project-relative source range, message,
  nullable compatibility class, and nullable safe suggestion.
- Preserves readable source-located build and development errors; agents no
  longer need to parse maintained error-message substrings.
- Covers unresolved imports and re-exports, unsupported dynamic imports,
  TypeScript syntax errors, runtime-locale `react-i18next`, and invalid keyed-row
  ref initializers through the shared diagnostic transport.
- Reuses the existing compatibility registry and keeps pass filenames, generated
  source, IR slots, runtime records, and stack traces out of machine output.
- Adds no semantic primitive, compiler pass, runtime concept, browser module, or
  deploy byte. Representative artifact manifests and hashes remain unchanged.
- Updates `create-kudzu@0.1.136` to generate projects on
  `@kudzujs/core@^0.16.11`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.11
```

## 0.16.10 - Apache Answer Authentication Journey

Kudzu 0.16.10 promotes the existing Apache Answer authentication reduction from
build-only evidence to a complete deterministic browser journey.

### Changed in 0.16.10

- Proves anonymous startup, invalid login, valid login, token persistence, and
  token restoration after a full document reload.
- Proves one layout-owned package-neutral session record updates the shared
  header and settings route without a browser component tree.
- Proves a server 401 clears storage and shared state before native replacement
  navigation returns to the anonymous login document.
- Runs the journey against a deterministic native test server while preserving
  the public sibling as complete HTML with zero JavaScript.
- Adds no compiler behavior, semantic primitive, IR kind, runtime concept,
  package adapter, public API, or browser bytes.
- Updates `create-kudzu@0.1.135` to generate projects on
  `@kudzujs/core@^0.16.10`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.10
```

## 0.16.9 - Compatibility Boundary And Inventory

Kudzu 0.16.9 records deterministic package compatibility provenance from the
reachable authored source graph without changing semantic IR or browser output.

### Changed in 0.16.9

- Centralizes package identities and compatibility classifications used by
  React, React Router, React Bootstrap, Zustand, `clsx`, and browser-signal
  normalization.
- Writes `.kudzu/kudzu-compatibility.json` from original, pre-normalization
  source with package/API identity and exact line/column ranges.
- Classifies sites as Native, Compiled, Normalized, Adapter, Owned External UI,
  Partial, or Unsupported with stable rule names and deterministic ordering.
- Includes only modules reachable from page entries; unused migration source is
  excluded from the report just as it is from compilation.
- Keeps package origin out of ComponentAnalysis, ModuleIR, RouteIR, codegen,
  runtime modules, and deploy output. No plugin API or browser capability is
  added.
- Updates `create-kudzu@0.1.134` to generate projects on
  `@kudzujs/core@^0.16.9`.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.9
```

## 0.16.8 - Shared Lazy Capability Graphs

Kudzu 0.16.8 shares one deferred package graph across route owners while
keeping loading interaction-triggered and ownership validation lexical.

### Changed in 0.16.8

- Records one deferred CodeMirror chunk as shared by both route owners without
  duplicating its package graph.
- Keeps the shared chunk out of route HTML, module preload, navigation prefetch,
  and static siblings until an owner activates.
- Uses the native browser module map for document-scoped deduplication and adds
  no loader, prefetch registry, cache, or browser runtime.
- Resolves lazy `useEffect` ownership through lexical imports so a local
  same-named function cannot bypass ordinary dynamic-import diagnostics.
- Preserves exact owner cleanup; native in-flight imports remain non-cancellable
  and late callbacks cannot mount after disposal.
- Updates `create-kudzu@0.1.133` to generate projects on
  `@kudzujs/core@^0.16.8`.

### Output And Browser Evidence

- Both owners share one 250,086 raw / 80,890 gzip byte deferred chunk. Their
  eager graphs are 21,599 raw / 9,466 gzip and 21,609 raw / 9,468 gzip bytes.
- Required Chrome proves zero initial requests, one first-owner request, no
  route-prefetch request, no second-owner duplicate, and exact cleanup.
- The static sibling emits zero JavaScript. The maintained Worker and window
  graphs remain 907 raw / 477 gzip bytes and 14,456 raw / 6,160 gzip bytes.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.8
```

## 0.16.7 - Lazy Retained Editor Lifecycle

Kudzu 0.16.7 applies owner-triggered package loading to the real retained
CodeMirror editor journey without losing update, error, identity, or cleanup
behavior.

### Changed in 0.16.7

- Lets one retained `useRef(null)` package handle receive its single setup
  assignment inside the direct `.then()` callback of a guarded literal package
  import.
- Reuses existing owner-scoped retained state across the lazy activation effect
  and later read-only update effects.
- Keeps indirect promise callbacks, multiple assignments, update-effect writes,
  attached refs, missing null-reset cleanup, and broader dynamic imports
  unsupported.
- Preserves application-to-editor and editor-to-application updates, accessible
  package errors and recovery, retained DOM identity, conditional disposal, and
  fresh state on remount.
- Uses the native browser module map for cached remount and adds no loader,
  resource registry, widget runtime, React, VDOM, hydration, or retained browser
  component tree.
- Updates `create-kudzu@0.1.132` to generate projects on
  `@kudzujs/core@^0.16.7`.

### Output And Browser Evidence

- The eager real editor owns 214,968 raw / 71,607 gzip bytes. The lazy journey
  initially owns 15,896 raw / 7,230 gzip bytes and defers 250,086 raw / 80,890
  gzip bytes, reducing initial gzip by 64,377 bytes (89.9%).
- Required Chrome proves zero initial chunk requests, one on-demand request,
  bidirectional updates, accessible failure recovery, retained identity, exact
  conditional cleanup, cached fresh remount, and document cleanup.
- The static sibling emits zero JavaScript. The maintained Worker and window
  graphs remain 907 raw / 477 gzip bytes and 14,456 raw / 6,160 gzip bytes.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.7
```

## 0.16.6 - Owner-Triggered Capability Imports

Kudzu 0.16.6 lets one guarded effect load a literal package dependency only
when its owner activates, using native ESM code splitting without a loader or
component runtime.

### Changed in 0.16.6

- Accepts one literal bare-package `import()` directly inside an inline
  synchronous `useEffect` with a direct dependency-state early-return guard.
- Keeps relative, URL, render-time, event-handler, indirect, async-effect, and
  multiple dynamic imports unsupported with source diagnostics.
- Removes the package edge from build-time component execution and preserves it
  only in the route-owned effect bundle.
- Reports deferred handler closure separately as `handlers.lazyChunks` while
  retaining exact route ownership and shared-chunk accounting.
- Uses native module-map deduplication across owner remounts and exact effect
  cleanup on owner and document release.
- Adds no loader, retry cache, component runtime, React, VDOM, hydration, or
  retained browser component tree.
- Updates `create-kudzu@0.1.131` to generate projects on
  `@kudzujs/core@^0.16.6`.

### Output And Browser Evidence

- The eager CodeMirror route owns 214,968 raw / 71,607 gzip bytes. The lazy
  route initially owns 12,982 raw / 6,153 gzip bytes and defers 250,086 raw /
  80,890 gzip bytes, reducing initial gzip by 65,454 bytes (91.4%).
- Required Chrome proves zero initial chunk requests, one activation request,
  package mount, exact owner cleanup, cached remount without another request,
  and document cleanup.
- The static sibling emits zero JavaScript. The maintained Worker and window
  graphs remain 907 raw / 477 gzip bytes and 14,456 raw / 6,160 gzip bytes.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.6
```

## 0.16.5 - Bounded Navigation Cache

Kudzu 0.16.5 prevents superseded enhanced navigations from resurrecting pruned
prefetched documents and adds a reproducible long-session ownership gate.

### Changed in 0.16.5

- Checks the navigation revision before writing a completed prefetched document
  back into the route cache.
- Prevents stale slow navigations from retaining parsed documents after a newer
  route has committed and pruned their URLs.
- Adds a dedicated Chrome endurance harness with machine-readable heap, DOM,
  listener, logical-state, resource, and navigation counters.
- Exercises ten deterministic stale-prefetch races followed by 30 route,
  conditional, keyed, dialog, and real CodeMirror ownership cycles.
- Proves a layout-owned project notification WebSocket journey with validated
  keyed updates, reconnect, stale-callback rejection, offline recovery, retained
  navigation lifetime, and exact cleanup.
- Adds no cache abstraction, LRU, transport runtime, ResourceIR, VDOM, hydration,
  React runtime, or retained component tree.
- Updates `create-kudzu@0.1.130` to generate projects on
  `@kudzujs/core@^0.16.5`.

### Output And Browser Evidence

- Before the fix, five stale-prefetch races increased retained CDP documents
  from 8 to 16 while logical state remained empty.
- With the fix, the default 101-navigation run keeps documents at 8,
  `browserState.size` at 0, DOM nodes at 174, listeners at 7, and editor
  mounts/disposals balanced at 71/71.
- Forced-GC heap moves from 1,826,244 to 2,022,160 bytes, below the declared
  larger-of-2-MiB-or-15% alarm.
- The maintained Worker graph remains 907 raw / 477 gzip bytes; the window graph
  remains 14,456 raw / 6,160 gzip bytes. Static routes remain zero JavaScript.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.5
```

## 0.16.4 - Scoped GSAP Animation Lifecycle

Kudzu 0.16.4 lets inline GSAP callbacks remain inside one owned effect while
Kudzu retains structural DOM and exact route, conditional, and dependency
lifetime ownership.

### Changed in 0.16.4

- Accepts package references inside an unbroken chain of inline callbacks passed
  directly within an owned effect setup or cleanup.
- Keeps named, local, imported, render-time, and mixed package indirection
  unsupported.
- Preserves deterministic visible HTML before GSAP applies bounded opacity and
  transform presentation.
- Uses native `prefers-reduced-motion` detection for a static presentation with
  no residual inline opacity, transform, or visibility.
- Reverts the previous GSAP context before dependency replacement and on
  conditional or enhanced-route disposal; remount creates a fresh owner.
- Adds no animation IR, scheduler, runtime concept, React, VDOM, hydration, or
  retained component tree.
- Updates `create-kudzu@0.1.129` to generate projects on
  `@kudzujs/core@^0.16.4`.

### Output And Browser Evidence

- The GSAP fixture emits 8 JavaScript files totaling 94,110 raw / 37,819
  aggregate gzip bytes; its static sibling emits zero JavaScript.
- Required Chrome proves scoped mount, dependency replacement, reduced-motion
  fallback, conditional and route disposal, retained structure, and fresh
  remount.
- The maintained Worker and window graphs remain 907 raw / 477 gzip bytes and
  14,456 raw / 6,159 gzip bytes respectively.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.4
```

## 0.16.3 - State-Owned Drag And Drop

Kudzu 0.16.3 proves that a real SortableJS drag engine can remain a bounded
effect while existing keyed state owns durable order and DOM identity.

### Changed in 0.16.3

- Treats the browser `HTMLElement` constructor as a platform global inside
  bundled effect callbacks while preserving lexical shadowing.
- Restores package-moved DOM before applying one immutable state reorder, so
  Kudzu remains the only durable keyed DOM owner.
- Uses the same state operation for drag, keyboard movement, and reset.
- Recovers invalid package indexes without changing application state.
- Disposes on conditional and document release; remount creates a fresh package
  instance.
- Adds no drag/drop IR, animation frame, runtime concept, React, VDOM, hydration,
  or retained component tree.
- Updates `create-kudzu@0.1.128` to generate projects on
  `@kudzujs/core@^0.16.3`.

### Output And Browser Evidence

- The SortableJS fixture emits 10 JavaScript files totaling 72,251 raw / 26,603
  aggregate gzip bytes; its static sibling emits zero JavaScript.
- Required Chrome proves drag and keyboard reorder, state synchronization,
  retained row/input identity, invalid-input recovery, disposal, and fresh
  remount.
- The maintained Worker and window graphs remain 907 raw / 477 gzip bytes and
  14,456 raw / 6,159 gzip bytes respectively.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.3
```

## 0.16.1 - Retained External Editor Ownership

Kudzu 0.16.1 lets one CodeMirror-class package instance remain owned across a
mount effect and later dependency update effects without a React island or
generic widget runtime.

### Changed in 0.16.1

- Lowers one proven unattached `useRef(null)` retained-instance handle to
  existing owner-scoped object state.
- Requires one empty-dependency mount effect, one direct setup assignment,
  direct null-reset cleanup, and read-only later dependency effects.
- Preserves editor DOM identity across application-state and editor-to-state
  updates, including accessible package errors and recovery.
- Disposes on conditional and document release; remount receives a fresh handle.
- Rejects malformed cleanup, update-effect writes, multiple retained handles,
  aliases, event use, and attached retained refs.
- Adds no IR kind, runtime concept, resource registry, React, or widget runtime.
- Updates `create-kudzu@0.1.127` to generate projects on
  `@kudzujs/core@^0.16.1`.

### Output And Browser Evidence

- The CodeMirror fixture emits 7 JavaScript files totaling 214,968 raw /
  71,607 aggregate gzip bytes; its static sibling emits zero JavaScript.
- Required Chrome proves initial mount, retained application updates,
  editor-to-state updates, package-error recovery, disposal, and fresh remount.
- The smaller Typed.js boundary fixture proves the same existing effect owner
  without any production compiler change.

### Upgrade

```sh
npm install @kudzujs/core@^0.16.1
```

## 0.15.1 - Key-Scoped Native Popovers

Kudzu 0.15.1 lets ordinary keyed row components use `useId()` for native
Popover triggers and intrinsic ID relationships without duplicate cloned IDs.

### Changed in 0.15.1

- Key-scoped keyed-row `useId()` through the existing list ownership path.
- Rewrites cloned `id`, `htmlFor`, static ARIA IDREF, `form`, `headers`, `list`,
  and `popovertarget` attributes.
- Rejects keyed IDs used in text, handlers, aliases, arbitrary attributes, or
  component prop forwarding.
- Proves native Popover Escape, light dismiss, trigger focus restoration,
  retained reorder identity, inserted and remounted IDs, and route cleanup.
- Adds no overlay runtime, focus manager, positioning engine, Portal/Slot
  reconciliation, retained component tree, or public API.
- Updates `create-kudzu@0.1.126` to generate projects on
  `@kudzujs/core@^0.15.1`.

### Output And Browser Evidence

- The maintained application emits 44 files totaling 171,202 raw / 53,629
  aggregate gzip bytes; `/help` remains 0 B JavaScript.
- The two-route session remains 17 JavaScript files totaling 77,779 raw /
  27,050 aggregate gzip bytes.
- Seven Chrome profiles record a 0.5 ms table-update median and 2.5 ms
  navigation median, within prior retained-path ranges.

### Upgrade

```sh
npm install @kudzujs/core@^0.15.1
```

## 0.14.3 - 10,000-Item Browser Decision

Kudzu 0.14.3 measures direct DOM, pagination, and scroll-window alternatives
for one deterministic 10,000-project table and selects native pagination.

### Changed in 0.14.3

- Added a tracked three-route large-list decision fixture.
- Added rotating fresh-Chrome load, range, DOM, heap, and identity measurement.
- Rejected direct 10,000-row DOM after its 90,023-node result.
- Rejected fixed-height scroll windowing for the project table because pagination
  is faster to change range, uses less heap, and preserves native page/focus and
  variable-row-height behavior.
- Added no range primitive, virtualization runtime, compiler pass, or public API.
- Updated `create-kudzu@0.1.125` to generate projects on
  `@kudzujs/core@^0.14.3`.

### Browser Evidence

- Direct DOM loads in 806.6 ms median with 90,023 DOM nodes.
- Pagination loads in 165.4 ms and changes its 100-row page in 12.1 ms median
  with 1,470 DOM nodes.
- The scroll window loads in 161.2 ms and changes range in 16.5 ms median with
  1,471 DOM nodes.
- Both bounded strategies release an edited off-range row and restore fresh
  native input identity.

### Decision

Use pagination for 10,000-item project tables. `0.14.4` virtual range ownership
remains blocked until three independent real fixtures prove pagination and
application-owned bounded ranges insufficient.

### Upgrade

```sh
npm install @kudzujs/core@^0.14.3
```

## 0.14.2 - Infinite Loading Composition

Kudzu 0.14.2 composes bounded sentinel-driven loading from ordinary state,
owned effects, native `IntersectionObserver`, fetch, and existing keyed lists.

### Changed in 0.14.2

- Added an intrinsic sentinel with an owned observer and exact disconnect.
- Added cursor-based incremental fetch with duplicate project suppression.
- Added accessible loading, error, retry, and terminal states.
- Aborted in-flight incremental work when enhanced navigation releases the route.
- Bounded successful incremental pages to two and retained projects to six.
- Updated `create-kudzu@0.1.124` to generate projects on
  `@kudzujs/core@^0.14.2`.

### Output Evidence

- The application emits 44 files totaling 168,037 raw / 52,955 aggregate gzip
  bytes with deploy digest
  `230dea098442275e42a966ca595743a4da9c832327ba52d4d09de663c68f8f1a`.
- The maintained two-route session remains 17 JavaScript files and totals
  76,889 raw / 26,750 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, production compiler/runtime
  line, normalization rule, adapter, runtime concept, public API, infinite-query
  runtime, or observer scheduler was added.

### Validation

- Required Chrome proves cursor progression, duplicate trigger and record
  suppression, HTTP error and retry, terminal state, retained row identity,
  bounded requests/results, observer disconnect, and route-owned fetch abort.
- The complete suite passes 274 tests, package smoke, and serialized required-
  Chrome execution.
- Seven fresh Chrome 151 profiles record a 0.5 ms table-update median with a
  0.3-0.6 ms range and a 2.3 ms navigation median with a 2.2-2.6 ms range.

### Limits

Incremental loading is capped at two successful pages of two records and six
retained projects. Unbounded datasets, automatic query caching, windowing, and
virtualization remain separate measured decisions.

### Upgrade

```sh
npm install @kudzujs/core@^0.14.2
```

## 0.14.1 - Nested And Object-State Collections

Kudzu 0.14.1 lets one direct immutable array field of ordinary object state own
a root keyed collection and its nested direct-property lists.

### Changed in 0.14.1

- Allowed compiler-proven object-state collection roots without authored field
  state.
- Initialized binding-backed roots before nested row ownership mounts.
- Preserved project and issue DOM identity through immutable replacement and
  nested update, reorder, and removal.
- Preserved latest-item handlers and released descendant row state exactly.
- Recreated removed and re-added nested rows with fresh local state.
- Updated `create-kudzu@0.1.123` to generate projects on
  `@kudzujs/core@^0.14.1`.

### Output Evidence

- The application emits 44 files totaling 164,305 raw / 52,185 aggregate gzip
  bytes with deploy digest
  `0a3b7e10b3447a76a9c04ef34ad7c2bfa30400ea53c9d16fc85b1c7cbf2ea203`.
- The maintained two-route session remains 17 JavaScript files and totals
  74,826 raw / 26,204 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, runtime concept, or public API
  was added. One build-time validation line changed and one list-runtime line
  was added.

### Validation

- Required Chrome proves immutable whole-object replacement, nested issue
  insert, update, reorder, removal, re-addition, retained identity, latest
  handlers, descendant state release, and fresh remount.
- The complete suite passes 274 tests, package smoke, and serialized required-
  Chrome execution.
- Seven fresh Chrome profiles record a 0.8 ms table-update median with a
  0.7-0.9 ms range and a 4.1 ms navigation median with a 3.7-4.5 ms range.

### Limits

Collection roots require one direct static array field and immutable whole-
object replacement. Dynamic or computed paths, mutation, and non-array fields
remain unsupported.

### Upgrade

```sh
npm install @kudzujs/core@^0.14.1
```

## 0.14.0 - Project Table CRUD And Identity

Kudzu 0.14.0 composes a complete native project table from ordinary state,
collection selectors, and keyed ownership without a data-grid runtime.

### Changed in 0.14.0

- Replaced the project article list with valid native table structure.
- Added project insertion, inline name editing, save, and deletion.
- Added reorder, immutable name sorting, active filtering, and row selection.
- Preserved keyed row and draft-input identity through reorder and sort.
- Recreated removed rows with fresh local state after filter restoration.
- Kept editor controls mounted with native `hidden` and verified keyboard focus.
- Updated `create-kudzu@0.1.122` to generate projects on
  `@kudzujs/core@^0.14.0`.

### Output Evidence

- The application emits 44 files totaling 159,258 raw / 51,627 aggregate gzip
  bytes with deploy digest
  `ebb3358e7a03612459e723ae765c39d105498db9d293415b924f1066cddf4793`.
- The maintained two-route session remains 17 JavaScript files and totals
  73,304 raw / 25,930 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, production compiler/runtime
  line, runtime concept, public API, or data-grid runtime was added.

### Validation

- Required Chrome proves insert, update, delete, reorder, sort, filter,
  selection, keyboard access, row-local edit state, and retained DOM identity.
- The complete suite passes 273 tests.
- Seven fresh Chrome profiles record a 0.8 ms table-update median with a
  0.7-1.1 ms range and a 3.9 ms navigation median with a 3.4-6.1 ms range.

### Limits

This is an ordinary bounded table, not virtualization. Infinite loading,
windowing, dynamic row measurement, and 10,000-row strategy selection remain
separate evidence packets.

### Upgrade

```sh
npm install @kudzujs/core@^0.14.0
```

## 0.13.3 - File Upload Boundary

Kudzu 0.13.3 composes a bounded file-upload lifecycle from native controls,
ordinary state, owned effects, and keyed rows without an upload runtime.

### Changed in 0.13.3

- Added one native plain-text file input with type and 1 KiB size validation
  before any request.
- Added application-owned `FormData` and fetch upload with an owned
  `AbortController`.
- Added explicit user cancellation, delayed transport failure, and retry without
  requiring file reselection.
- Aborted in-flight upload work when enhanced navigation releases the route.
- Added successful keyed attachment mutation and an explicit statement that
  fetch does not expose upload progress.
- Updated `create-kudzu@0.1.121` to generate projects on
  `@kudzujs/core@^0.13.3`.

### Output Evidence

- The application emits 44 files totaling 150,023 raw / 50,240 aggregate gzip
  bytes with deploy digest
  `a16fd5dbc08086aa6a7c0ec0aba3a38fbe2a63b96005a81e8747a7f4e45e214e`.
- The maintained two-route session remains 17 JavaScript files and totals
  71,031 raw / 25,304 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, production compiler/runtime
  line, normalization rule, adapter, runtime concept, public API, upload
  scheduler, or transfer runtime was added.

### Validation

- Required Chrome proves pre-request validation, user cancellation, delayed
  `503` feedback, retry, successful attachment mutation, and route-departure
  cancellation.
- The complete suite passes 273 tests, including the preserved draft, nested
  form, authentication, routing, and server retry journeys.
- Seven fresh Chrome profiles record a 3.8 ms list-to-detail median with a
  3.5-5.0 ms range. The destination changed, so no same-content latency change
  is claimed.

### Limits

Fetch upload progress is unavailable and no fake progress is rendered. Chunking,
resume, background sync, binary formats, concurrent files, and files above the
authored 1 KiB in-memory text limit remain unsupported until a real application
requires a different transport.

### Upgrade

```sh
npm install @kudzujs/core@^0.13.3
```

## 0.13.2 - Multistep Draft And Autosave

Kudzu 0.13.2 composes a persistent two-step draft and debounced server save
from ordinary route state and owned effects without a wizard or autosave runtime.

### Changed in 0.13.2

- Added native first-step validation and conditional step navigation over
  parent-owned draft values.
- Added guarded versioned local-storage restore and immediate draft persistence
  across enhanced navigation and document reload.
- Added a direct dependency effect with timeout cleanup for debounced owned
  server writes.
- Rejected stale server versions and ignored late stale completions while
  retaining the current draft through conflict and transport failures.
- Added reset of step, values, status, version, storage, and pending debounce.
- Updated `create-kudzu@0.1.120` to generate projects on
  `@kudzujs/core@^0.13.2`.

### Output Evidence

- The application emits 44 files totaling 144,633 raw / 49,217 aggregate gzip
  bytes with deploy digest
  `06a35341c5e70bfec48c46ad767ac351326b39ba701f5c1f1d03992a65ec8b9e`.
- The maintained two-route session remains 17 JavaScript files and totals
  68,664 raw / 24,747 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, production compiler/runtime
  line, normalization rule, adapter, runtime concept, public API, wizard
  scheduler, or autosave scheduler was added.

### Validation

- Required Chrome proves native validation, debounced save, server rejection of
  an older in-flight version, ignored stale completion, navigation and reload
  restoration, retained conflict input, and reset cleanup.
- The complete serial suite passes 273 tests, including the preserved nested
  issue-form and server retry journey.
- Seven fresh Chrome profiles record a 6.1 ms list-to-detail median with a
  3.7-10.7 ms range. The destination changed and the range is noisy, so no
  same-content latency change is claimed.

### Limits

Draft persistence remains application-owned and versioned per form. Dynamic
step schemas, cross-document coordination, background sync, retry scheduling,
and a general autosave scheduler remain unsupported until independent real
applications prove a shared framework boundary.

### Upgrade

```sh
npm install @kudzujs/core@^0.13.2
```

## 0.13.1 - Nested Form Metadata

Kudzu 0.13.1 composes conditional fields, dynamic keyed rows, dirty/touched
display, and reset from ordinary application state without a form registry.

### Changed in 0.13.1

- Added conditional assignee fields backed by one ordinary object state.
- Added dynamic checklist rows with immutable add, reorder, remove, input, and
  touched updates over one ordinary array state.
- Preserved exact keyed DOM identity through reorder and reset while releasing
  removed and reset-added rows.
- Kept native constraints, field/form server errors, retained values, and retry
  behavior from `0.13.0`.
- Updated `create-kudzu@0.1.119` to generate projects on
  `@kudzujs/core@^0.13.1`.

### Output Evidence

- The application emits 44 files totaling 138,064 raw / 47,964 aggregate gzip
  bytes with deploy digest
  `f0d96cfd5dee2cf3fa67f4ebe25d8b32cbb1bf66e72ed5ca1c29bd06fdcc0a33`.
- The maintained two-route session remains 17 JavaScript files and totals
  65,404 raw / 23,899 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, production compiler/runtime
  line, normalization rule, adapter, public API, registration function, proxy
  metadata graph, schema adapter, or form runtime was added.

### Validation

- Required Chrome proves dirty/touched output, conditional ownership, stable-key
  reorder, removal release, native reset, and exact retained/released identity.
- The existing keyboard validation and delayed `422`, `503`, and `201` journey
  passes while nested assignee and checklist values survive failures.
- Seven fresh Chrome profiles record a 3.3 ms list-to-detail median with a
  3.2-4.7 ms range. The range overlaps `0.13.0`, so no latency change is claimed.

### Limits

Dynamic field names, schema-driven registration, generic watchers, and proxy
dirty/touched graphs remain unsupported. Add framework metadata only after
independent real forms prove the same otherwise-inexpressible graph.

### Upgrade

```sh
npm install @kudzujs/core@^0.13.1
```

## 0.13.0 - Production Form And Server Validation

Kudzu 0.13.0 compiles an accessible issue-creation form from ordinary TSX
without adding a form runtime, field registry, or metadata proxy.

### Changed in 0.13.0

- Added a native issue form with `required` and `minLength` constraints,
  keyboard submission, `FormData`, and application-owned pending state.
- Preserved field-level and form-level server errors, focused and ARIA-linked
  field feedback, valid input across failures, and retry without re-entry.
- Reused existing state, ref, conditional, binding, and async handler semantics;
  production compiler and runtime source remain unchanged.
- Updated `create-kudzu@0.1.118` to generate projects on
  `@kudzujs/core@^0.13.0`.

### Output Evidence

- The application emits 44 files totaling 127,343 raw / 46,261 aggregate gzip
  bytes with deploy digest
  `183f5a7ca081f99ae38de6974e61fdcb32ca49de699359aac053d0154ae38036`.
- The maintained two-route session uses 17 JavaScript files totaling 62,118 raw
  / 23,096 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, production compiler/runtime
  line, runtime concept, public API, form registry, schema adapter, or form
  runtime was added.

### Validation

- Required Chrome sends real Enter key input and proves native empty and
  minimum-length constraints make zero requests.
- Deterministic delayed `422`, `503`, and `201` responses prove pending state,
  exact request counts, field and form feedback, retained input, and retry.
- Seven fresh Chrome profiles record a 3.6 ms list-to-detail median with a
  2.6-5.6 ms range. This measures the changed destination form and handler, not
  a same-content compiler/runtime regression.

### Limits

Nested fields, field arrays, dirty/touched metadata, dynamic schemas, and form
registries remain unsupported. The `0.13.1` packet must first prove which of
those behaviors cannot be expressed with native controls and ordinary state.

### Upgrade

```sh
npm install @kudzujs/core@^0.13.0
```

## 0.12.4 - Nested Layout Evidence Decision

Kudzu 0.12.4 reviews executable route ownership evidence and keeps the existing
single-layout model instead of adding a speculative nested owner chain.

### Changed in 0.12.4

- Reviewed the project application's list/detail/runtime routes, Apache Answer
  route and authentication shells, Context and Zustand carts, and independent
  navigation groups.
- Recorded zero routes requiring an intermediate retained layout whose state,
  effects, or DOM survive descendant replacement and dispose on subtree exit.
- Accepted one shared layout plus static composition, route ownership, native
  document navigation, and disjoint navigation groups as the current boundary.
- Updated `create-kudzu@0.1.117` to generate projects on
  `@kudzujs/core@^0.12.4`.

### Output Evidence

- The application remains unchanged at 43 files, 123,835 raw / 45,379 aggregate
  gzip bytes, and deploy digest
  `fb9d24cc01791bf80b67b659738ba62beded6ff6ce14a86a278fa4b34d088acf`.
- The maintained enhanced session remains 16 JavaScript files totaling 61,126
  raw / 22,663 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, IR kind, compiler pass, production compiler/runtime
  line, runtime concept, layout registry, disposal path, or browser byte was
  added.

### Validation

- The machine-readable project contract records six reviewed route sets, zero
  qualifying routes, no owner chain, and the reused ownership semantics.
- The full 273-test suite, package smoke, registry metadata, and fresh
  installation are release gates.

### Limits

Nested retained-layout owners remain unsupported. Reconsideration requires
three unrelated executable application routes proving the same intermediate
lifetime and explicit deepest-first disposal order.

### Upgrade

```sh
npm install @kudzujs/core@^0.12.4
```

## 0.12.3 - Route Failure And Restoration Policy

Kudzu 0.12.3 defines recovery for enhanced route failures without adding an
error-boundary renderer or client router.

### Changed in 0.12.3

- Retained the current document when an enhanced navigation fetch or response
  body fails in transit.
- Announced transport failure through the existing polite status and restored
  focus to the initiating native link for explicit retry.
- Kept invalid document identity, missing capability modules, and missing
  stylesheets on the existing native fallback path before route disposal.
- Proved retry after a failed pending prefetch and subsequent click request.
- Updated `create-kudzu@0.1.116` to generate projects on
  `@kudzujs/core@^0.12.3`.

### Output Evidence

- The application emits 43 files, 123,835 raw / 45,379 aggregate gzip bytes,
  and deploy digest
  `fb9d24cc01791bf80b67b659738ba62beded6ff6ce14a86a278fa4b34d088acf`.
- The maintained enhanced session uses 16 JavaScript files totaling 61,126 raw
  / 22,663 aggregate gzip bytes, 359 raw bytes above `0.12.2`.
- `/help` remains complete HTML with 0 B JavaScript.
- No semantic primitive, compiler pass, core compiler line, runtime concept,
  public API, error-boundary renderer, or browser file was added.

### Validation

- Required Chrome proves retained fetch and body failures, accessible status,
  restored link focus, retry, and native invalid-document/module/style fallback.
- Seven fresh Chrome profiles record a 1.8 ms navigation median with a 1.5-2.4
  ms range. The host differs from `0.12.2`, so no latency change is claimed.
- The full 273-test suite, package smoke, registry metadata, and fresh
  installation are release gates.

### Limits

The retained-document policy covers classified transport failures. Invalid
documents and assets use native navigation; arbitrary corrupted generated mount
descriptors are outside this packet.

### Upgrade

```sh
npm install @kudzujs/core@^0.12.3
```

## 0.12.2 - Authentication And Permission Boundary

Kudzu 0.12.2 completes the project application's login, restoration,
permission-aware UI, server rejection, and logout journey using existing
application primitives.

### Changed in 0.12.2

- Replaced the placeholder login route with a native constrained form and one
  application-owned async submit handler.
- Added layout-owned token restoration, session validation, authenticated user
  state, role-aware admin controls, and explicit logout.
- Added bearer authorization to project reads and mutations; the deterministic
  server rejects missing tokens with 401 and member mutations with 403.
- Proved that protected static HTML is a UX shell while server authorization is
  the security boundary.
- Updated `create-kudzu@0.1.115` to generate projects on
  `@kudzujs/core@^0.12.2`.

### Output Evidence

- The application emits 43 files, 123,476 raw / 45,305 aggregate gzip bytes,
  and deploy digest
  `81d0b3c5e0d1d1f72f29d219647601463f5317f215274e14a45fe5ba92eb033e`.
- The maintained enhanced session uses 16 JavaScript files totaling 60,767 raw
  / 22,561 aggregate gzip bytes, 1,793 raw / 432 gzip bytes above `0.12.1`.
- The login route uses 12,093 raw / 5,795 aggregate gzip JavaScript bytes, while
  `/help` remains complete HTML with 0 B JavaScript.
- No semantic primitive, compiler pass, core compiler line, runtime concept,
  public API, auth runtime, or server was added to Kudzu.

### Validation

- Required Chrome proves invalid and valid login, reload restoration, direct
  anonymous and rejected entry, member/admin UI, server 401/403 responses,
  token clearing, and logout.
- Seven fresh Chrome profiles record a 1.4 ms navigation median with a 1.2-1.5
  ms range. The range overlaps `0.12.1`, so no latency change is claimed.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

Client conditional rendering only controls presentation. Applications and
deployment hosts remain responsible for authorizing protected data and actions.

### Upgrade

```sh
npm install @kudzujs/core@^0.12.2
```

## 0.12.1 - Shared Layout, History, Focus, And Scroll

Kudzu 0.12.1 completes the accepted same-document project route group with
explicit history, focus, announcement, and scroll behavior.

### Changed in 0.12.1

- Fixed non-hash enhanced navigation so the existing heading/main focus
  fallback runs instead of treating an empty hash as a target.
- Proved push, back, and forward navigation with retained layout state and
  freshly recreated route state.
- Added route titles, a native hash anchor, and an intrinsic hash destination to
  the maintained project application.
- Proved polite navigation announcements, hash scrolling, top scrolling, and
  browser-native links outside the configured route group.
- Updated `create-kudzu@0.1.114` to generate projects on
  `@kudzujs/core@^0.12.1`.

### Output Evidence

- The application emits 36 files, 106,096 raw / 38,201 aggregate gzip bytes,
  and deploy digest
  `4f1ce541af0794fcb17458ad37db7b32beb434f3a83cb7f949f13b3e4536fe1c`.
- The maintained enhanced session uses 16 JavaScript files totaling 58,974 raw
  / 22,129 aggregate gzip bytes, 4 raw / 5 gzip bytes above `0.12.0`.
- `/help` remains complete HTML with 0 B JavaScript.
- No semantic primitive, compiler pass, core compiler line, runtime concept,
  public API, or browser route registry was added.

### Validation

- Required Chrome proves focused anchor activation, back/forward, layout
  retention, route cleanup/reset, title/live updates, hash/heading focus, and
  hash/top scroll behavior.
- Seven fresh Chrome profiles record a 1.3 ms navigation median with a 1.3-1.5
  ms range. The range overlaps `0.12.0`, so no latency change is claimed.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

Enhanced navigation remains explicit and route-group scoped. Routes outside the
group use browser-native document navigation.

### Upgrade

```sh
npm install @kudzujs/core@^0.12.1
```

## 0.12.0 - Project Route Shell And Runtime Parameters

Kudzu 0.12.0 opens the routing and application-lifetime train with directly
addressable project and issue routes.

### Changed in 0.12.0

- Added bracket project and nested issue pages using supported React Router
  `useParams()` migration syntax.
- Emitted complete fallback HTML and pathname parameter ESM for both routes.
- Preserved native project-to-issue links without an SPA route registry.
- Emitted ordered host rewrite records while retaining exact-file precedence.
- Updated `create-kudzu@0.1.113` to generate projects on
  `@kudzujs/core@^0.12.0`.

### Output Evidence

- The application emits 36 files, 105,577 raw / 38,067 aggregate gzip bytes,
  and deploy digest
  `6a6c5985cf2a7e9649b0bbd70506357051dac995a74225b0022c5f1ecedaf2b8`.
- The standalone project route uses 17,905 raw / 8,455 aggregate gzip
  JavaScript bytes; the issue route uses 18,002 raw / 8,474 aggregate gzip.
- The maintained enhanced session remains byte-identical at 58,970 raw /
  22,124 aggregate gzip bytes, and `/help` remains 0 B JavaScript.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, server, or browser route registry was added.

### Validation

- Required Chrome proves direct project and issue entry plus issue reload.
- The parameter module rejects invalid encoded path segments before mounting.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

The deployment host must install the generated runtime rewrites. Exact emitted
files must be checked before those fallbacks.

### Upgrade

```sh
npm install @kudzujs/core@^0.12.0
```

## 0.11.4 - Pagination, Refresh, And Polling Policy

Kudzu 0.11.4 completes the `0.11.x` server-data train with bounded URL-owned
pagination and application-owned refresh policy.

### Changed in 0.11.4

- Synchronized project page/filter values with URL query signals and browser
  back navigation.
- Proved explicit refresh and exact list request counts without a query cache.
- Added optional visibility-aware polling with interval/listener cleanup.
- Bounded every server response to two retained rows.
- Updated `create-kudzu@0.1.112` to generate projects on
  `@kudzujs/core@^0.11.4`.

### Output Evidence

- The application emits 20 files, 77,263 raw / 26,156 aggregate gzip bytes, and
  deploy digest
  `a3864a5155d658e86378fce80de94e082ef0894c5db5f5793d91b4de7f359b46`.
- The list/detail session uses 16 JavaScript files totaling 58,970 raw / 22,124
  aggregate gzip bytes; `/help` remains 0 B JavaScript.
- Twenty-one fresh Chrome profiles record a 1.3 ms navigation median and
  1.2/1.6 ms range.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, cache, retained result store, or scheduler was added.

### Validation

- Required Chrome proves query push/back, bounded results, exact requests,
  refresh, hidden polling suppression, visible refresh, and cleanup.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

Polling remains authored route policy. Kudzu does not ship a universal
scheduler, request registry, invalidation graph, or retained query cache.

### Upgrade

```sh
npm install @kudzujs/core@^0.11.4
```

## 0.11.3 - Optimistic Mutation And Rollback

Kudzu 0.11.3 proves optimistic server mutation with ordinary shared state and
one owned async handler rather than a transaction runtime.

### Changed in 0.11.3

- Added immediate optimistic project name/revision updates visible from list and
  detail routes.
- Disabled duplicate submission after the synchronous-turn optimistic commit.
- Restored the exact prior state after an HTTP 500 and exposed an accessible
  error.
- Proved retry success, retained keyed row identity, enhanced navigation, and
  server restoration after document reload.
- Updated `create-kudzu@0.1.111` to generate projects on
  `@kudzujs/core@^0.11.3`.

### Output Evidence

- The application emits 19 files, 73,202 raw / 25,057 aggregate gzip bytes, and
  deploy digest
  `40c68fef4eeba5ea4c1a92e9a8003b74e6a45b7a10671ee2f3e4952010117b26`.
- The list/detail session uses 15 unique JavaScript files totaling 56,318 raw /
  21,211 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- Twenty-one fresh Chrome profiles record a 0.8 ms navigation median and
  0.7/1.0 ms range.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, transaction primitive, cache, or scheduler was added.

### Validation

- Required Chrome proves optimistic state, one accepted attempt after failure,
  exact rollback, retry, identity, navigation, and reload.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

The authored handler owns one mutation and snapshot. Generic transactions and
same-turn programmatic reentrancy are not application semantics.

### Upgrade

```sh
npm install @kudzujs/core@^0.11.3
```

## 0.11.2 - Request Coordination Evidence

Kudzu 0.11.2 reviews three unrelated server-data fixtures and closes shared
request coordination without adding a new semantic primitive.

### Changed in 0.11.2

- Reviewed the project application, TanStack Query-shaped product loading, and
  Apache Answer/SWR-shaped question loading.
- Machine-recorded that all three use one explicit owner, ordinary state, one
  owned fetch effect, dependency invalidation, cleanup, and static exclusion.
- Recorded no repeated same-key independent owners, subscriber lifetime,
  mutation invalidation, retained query result, or cache-bound requirement.
- Updated `create-kudzu@0.1.110` to generate projects on
  `@kudzujs/core@^0.11.2`.

### Output Evidence

- The project application remains byte-identical at 20 files, 69,501 raw /
  24,649 aggregate gzip bytes, and deploy digest
  `bc6335131b7867da2857621211919fad43ebfb9414aac711c45f0c8ed3803022`.
- The list/detail session remains 55,736 raw / 21,208 aggregate gzip JavaScript
  bytes; `/help` remains 0 B JavaScript.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, request registry, subscriber set, invalidation graph, cache, or
  browser byte was added.

### Validation

- Existing required-Chrome journeys remain the executable evidence for all
  three reviewed fixtures.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

Automatic same-key deduplication and retained query data remain unsupported.
They require repeated executable pressure from independent owners before a
shared primitive can be reconsidered.

### Upgrade

```sh
npm install @kudzujs/core@^0.11.2
```

## 0.11.1 - List/Detail Data Consistency

Kudzu 0.11.1 proves that ordinary layout-owned state and one native fetch effect
keep list and detail routes consistent without a query framework.

### Changed in 0.11.1

- Added one server-backed project record owned by the retained application
  layout and consumed by both project routes.
- Added a detail mutation whose confirmed result is immediately observed by the
  list without another read.
- Counted exactly one initial GET, one mutation POST, no navigation GETs, and one
  document-reload GET.
- Recorded document-lifetime retention and the absence of automatic
  deduplication, invalidation, subscribers, and retained query caches.
- Updated `create-kudzu@0.1.109` to generate projects on
  `@kudzujs/core@^0.11.1`.

### Output Evidence

- The application fixture emits 20 files, 69,501 raw / 24,649 aggregate gzip
  bytes, and deploy digest
  `bc6335131b7867da2857621211919fad43ebfb9414aac711c45f0c8ed3803022`.
- The list/detail session uses 16 unique JavaScript files totaling 55,736 raw /
  21,208 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- Twenty-one fresh Chrome profiles record a 0.9 ms navigation median and
  0.7/1.2 ms range after both initial fetches complete.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, request registry, or query runtime was added.

### Validation

- Required Chrome proves mutation visibility, exact request counts, retained
  layout identity, route release, and server restoration after reload.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

Shared data lasts for one document and retained layout owner. Independently
authored fetch owners are not deduplicated; coordinated requests remain blocked
until unrelated fixtures require the same missing contract.

### Upgrade

```sh
npm install @kudzujs/core@^0.11.1
```

## 0.11.0 - Owned Fetch Lifecycle

Kudzu 0.11.0 proves browser-only server data as application-owned state, one
native fetch effect, and exact route lifetime rather than a query framework.

### Changed in 0.11.0

- Added accessible loading, success, and HTTP error states to the maintained
  project application.
- Added explicit refetch and recovery through one primitive request dependency.
- Proved that a delayed prior continuation cannot overwrite newer keyed data.
- Added authored `AbortController` cleanup for dependency replacement and route
  removal, with late route work denied state authority.
- Updated `create-kudzu@0.1.108` to generate projects on
  `@kudzujs/core@^0.11.0`.

### Output Evidence

- The application fixture emits 19 files, 67,886 raw / 24,077 aggregate gzip
  bytes, and deploy digest
  `9c06d2a5d47b4ea2ae54cebbc0448bf161907691ee37a02a5dae0e7c37779ae4`.
- The list/detail session uses 15 unique JavaScript files totaling 54,770 raw /
  20,763 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- Twenty-one fresh Chrome profiles record a 0.8 ms navigation median and
  0.6/1.3 ms range after fetch completion and persisted workspace setup.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, cache, Provider, retry scheduler, or query runtime was added.

### Validation

- Required Chrome proves loading, stale completion rejection, accessible HTTP
  failure, recovery, cancellation, and route-removal authority loss.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

Shared request deduplication, invalidation, optimistic mutation, retries,
polling, and retained caches remain later evidence packets.

### Upgrade

```sh
npm install @kudzujs/core@^0.11.0
```

## 0.10.3 - Application-Owned Persistence

Kudzu 0.10.3 proves guarded browser persistence as application code composed
from ordinary state, effects, and native Web Storage.

### Changed in 0.10.3

- Added a versioned workspace restore recipe with deterministic static fallback
  and exact value/schema/version validation.
- Added a readiness guard so dependency persistence cannot overwrite storage
  before mount restoration completes.
- Added application-owned logout clearing and visible state reset in one native
  handler.
- Added required-Chrome cases for valid, absent, malformed, wrong-schema, and
  wrong-version records, persistence writes, and logout removal.
- Updated `create-kudzu@0.1.107` to generate projects on
  `@kudzujs/core@^0.10.3`.

### Output Evidence

- The application fixture emits 19 files, 65,376 raw / 23,471 aggregate gzip
  bytes, and deploy digest
  `bb58826876bdf090a85d2c1f8a1edcbbc9abd35d5335eb3d1e7fb1fafe6bed72`.
- The list/detail session uses 15 unique JavaScript files totaling 53,562 raw /
  20,323 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- Matched 21-profile navigation medians are 1.9 ms for 0.10.2 and 1.5 ms for
  0.10.3 with overlapping ranges, so no latency change is claimed.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, persistence API, store, or storage runtime was added.

### Validation

- Required Chrome proves restore, fallback, write, clear, conditional/keyed
  release and fresh remount, route draft reset, and fresh direct documents.
- The full suite, package smoke, registry metadata, and fresh installation are
  release gates.

### Limits

Schema migration chains, expiry, encryption, cross-tab storage events, and
server synchronization remain application concerns or later evidence packets.

### Upgrade

```sh
npm install @kudzujs/core@^0.10.3
```

## 0.10.2 - Shared-layout navigation

Kudzu 0.10.2 extends the tracked project-management application with explicit
list/detail navigation, layout-owned workspace state, and route-owned drafts
using the existing navigation and shared-state semantics.

### Changed in 0.10.2

- Added one Context-backed application layout that lowers through existing
  `SharedStateIR` and persists workspace selection across list/detail routes.
- Added an exact Alpha detail route whose draft state releases on navigation and
  initializes fresh on revisit and direct document load.
- Added a maintained seven-profile list-to-detail navigation benchmark with
  session JavaScript and lifetime metadata.
- Kept `/help` and `/login` outside the navigation group; `/help` remains a
  complete zero-JavaScript native-navigation target.
- Updated `create-kudzu@0.1.106` to generate projects on
  `@kudzujs/core@^0.10.2`.

### Output Evidence

- The application fixture emits 14 files, 57,293 raw / 19,985 aggregate gzip
  bytes, and deploy digest
  `1c867ee7119f7eb23b935c4506c2a46639acb75c13f0916b29c255421b0d123d`.
- The list/detail session uses 10 unique JavaScript files totaling 46,418 raw /
  17,045 aggregate gzip bytes; `/help` remains 0 B JavaScript.
- Seven fresh Chrome profiles record list-to-detail completion at a 2.3 ms
  median, with 1.3/6.5 ms minimum/maximum.
- No semantic primitive, compiler pass, production compiler line, runtime
  concept, store, or SPA router was added.

### Validation

- Required Chrome proves layout identity and workspace persistence in both
  directions, route DOM release, fresh draft state, and direct-load reset.
- The full suite, required-Chrome application journey, package smoke, registry
  metadata, and fresh installation are release gates.

### Limits

Navigation remains explicit and group-scoped with complete-document fallback.
This release does not add a universal SPA router, persistence, authentication,
server data, or cross-group shared state.

### Upgrade

```sh
npm install @kudzujs/core@^0.10.2
```

## 0.10.1 - Application state scale

Kudzu 0.10.1 extends the tracked project-management journey across ordinary
primitive, object, array, derived, conditional, nested keyed, and row-local
state while retaining static-first output and existing browser capabilities.

### Changed in 0.10.1

- Added deterministic workspace summary replacement, project filtering, saved
  filters, nested issue updates, conditional summary ownership, and keyed row
  state release/remount to the greenfield application contract.
- Added a maintained 1/8/32-state Chrome commit benchmark with exact `v0.10.0`
  deploy comparison and runtime metadata.
- Kept direct object-field nested-list replacement outside the accepted boundary
  after the isolated experiment failed browser replacement.
- Updated `create-kudzu@0.1.105` to generate projects on
  `@kudzujs/core@^0.10.1`.

### Output Evidence

- The application fixture emits 12 files, 47,546 raw / 16,285 aggregate gzip
  bytes, and deploy digest
  `d50c9ff6dccba338559dd9e9141c4607ec62da30385658e617a86f7af3f52e0f`.
- `/app/projects` emits 39,178 raw / 14,143 aggregate gzip JavaScript bytes;
  `/help` remains 0 B JavaScript.
- The generated scale deploy is byte-identical to `v0.10.0`; 1/8/32-state
  commit medians are 0.5/0.6/0.9 ms across seven fresh Chrome processes.
- No semantic primitive, compiler pass, browser runtime concept, normalized
  state, or generic rerender path was added.

### Validation

- Required Chrome verifies derived updates, nested keyed identity, conditional
  release/remount, keyed row state reset, and zero unrelated DOM mutations.
- `npm run check`, the complete test suite, required-Chrome application test,
  package smoke, registry metadata, and fresh installation are release gates.

### Limits

This release does not support direct object-field nested-list replacement,
arbitrary object mutation, normalized state, shared layout state, persistence,
authentication, or server data.

### Upgrade

```sh
npm install @kudzujs/core@^0.10.1
```

## 0.10.0 - Application capability baseline

Kudzu 0.10.0 begins the application capability release train with a durable
greenfield project-management contract. Later state, data, routing, form, list,
overlay, external UI, lifecycle, lazy-loading, migration, and AI work must extend
this application or another explicit evidence packet rather than claim success
from isolated build output.

### Changed in 0.10.0

- Added tracked `/login`, `/app/projects`, and `/help` greenfield application
  routes with a machine-readable capability contract.
- Reused the existing primitive state command and direct text output without a
  compiler pass, Handler ESM, new semantic primitive, or new runtime concept.
- Added a dedicated browser journey for the project-state interaction and a
  static help control that emits no JavaScript.
- Established the capability-by-minor and evidence-packet-by-patch release plan
  through the `1.0.0` application and AI delivery gate.
- Updated `create-kudzu@0.1.104` to generate projects on
  `@kudzujs/core@^0.10.0`.

### Output Evidence

- The greenfield fixture emits 4 deploy files, 1,970 raw bytes, 1,265 aggregate
  gzip bytes, and deploy digest
  `94ce7d01cac2e80823a36279294015d2f22328acaed571abb9996f8ca6171121`.
- `/app/projects` uses the existing 768 raw / 441 aggregate gzip byte command
  runtime graph.
- `/help` emits complete HTML and 0 B JavaScript.
- Production semantic primitives, compiler passes, compiler LOC, and runtime
  concepts are unchanged.

### Validation

- The focused greenfield browser contract passes in Chrome.
- `npm run check`, all 273 non-browser tests, all 273 required-Chrome tests, and
  `npm run test:package` pass on the release worktree.
- No performance comparison is claimed because production compiler and runtime
  sources are unchanged; the exact fixture output baseline is executable.

### Limits

This release does not claim project CRUD, authentication, server data, shared
layout state, or a complete large application. Those remain ordered capability
packets beginning with `0.10.1`.

### Upgrade

```sh
npm install @kudzujs/core@^0.10.0
```

## 0.9.3 - Large-app migration slices

Kudzu 0.9.3 adds evidence-backed compiler and source-migration paths derived
from Apache Answer while preserving static-first output and fail-closed package
boundaries.

### Changed in 0.9.3

- Exact static React Router `useMatch()` folds from the build-known route with
  zero browser JavaScript.
- React Router query reads support numeric pagination and static imported-string
  fallbacks, including reactive effect dependencies and read-only `popstate`.
- React Bootstrap `Row` and `Col` lower to native grid markup, including numeric
  literal breakpoint spans from 1 through 12.
- Owned native fetch effects compose URL dependencies, stale-response isolation,
  loading/error/data state, and nested keyed results without SWR or axios.
- Reduced shared-authentication build intake and route-shell, authoring, and
  admin fixtures prove package-neutral paths with static sibling exclusion.
- Runtime-resource `react-i18next` receives an actionable locale-ownership
  diagnostic rather than silently folding English or shipping i18next.

### Validation

- Apache Answer-derived positive and negative fixtures cover router, query,
  layout, data, authentication, route-shell, authoring, and admin boundaries.
- Static layout/legal/public siblings remain JavaScript-free.
- `npm run check`, `npm test`, and `npm run test:package` pass on the release
  worktree.

### Limits

This release does not claim a complete Apache Answer migration. Runtime i18n,
rich CodeMirror ownership, upload progress, broader React Bootstrap compounds,
plugins, AI screens, and all-route acceptance remain separate evidence gates.

### Upgrade

```sh
npm install @kudzujs/core@^0.9.3
```

## 0.9.2 - Legacy CSS safety

Kudzu 0.9.2 prevents pre-0.8.53 applications from silently producing an
unstyled deploy after upgrading to route-aware CSS ownership.

### Changed in 0.9.2

- When no route imports CSS and `kudzu.config styles` is empty, source CSS is
  linked globally in deterministic path order using the legacy behavior.
- The build prints an actionable warning directing applications to explicit
  source imports or global configuration.
- Projects with any explicit CSS ownership retain unchanged route-aware output;
  the fallback adds no browser JavaScript or explicit-path build work.

### Validation

- A two-route legacy fixture emits both unimported styles on both routes in path
  order and keeps both routes JavaScript-free.
- Configured global styles and explicit source-style tests retain their existing
  output.
- `npm run check`, `npm test`, and `npm run test:package` pass with 254 tests.

### Upgrade

```sh
npm install @kudzujs/core@^0.9.2
```

## 0.9.1 - Positional primitive lists

Kudzu 0.9.1 allows JSON-safe primitive values in lists keyed by their authored
position while retaining the plain-object requirement for property-keyed rows.

### Changed in 0.9.1

- Build and browser list validation now accept primitive positional rows.
- Compact object-row serialization ignores primitive arrays instead of treating
  their values as object records.
- Lupin-derived fixtures prove realtime rooms, lobby and private-room entry,
  stopwatch ownership, chat and spectator replacement, Canvas/RAF input,
  IME handling, panic shortcuts, and exact cleanup without a game runtime.

### Validation

- Static sibling routes remain complete HTML with zero JavaScript.
- `npm run check`, `npm test`, and `npm run test:package` pass with 253 tests.

### Upgrade

```sh
npm install @kudzujs/core@^0.9.1
```

## 0.9.0 - Semantic compression

Kudzu 0.9.0 consolidates evidence-backed React migration shapes onto the existing signal, handler, effect, component-ownership, and keyed-list semantics without adding React, hydration, a VDOM, or a retained browser component tree.

### Changed in 0.9.0

- Relative calculated result fields, Context and reduced Zustand actions, object-property component consumers, custom hooks, refs, and multi-boundary callbacks specialize through existing package-neutral IR and ownership.
- Keyed row state, effects, refs, conditions, nested collections, SVG, and reactive selectors preserve identity and cleanup with route-specific capabilities only.
- One-shot production builds intern repeated route descriptors, stream plan evidence, release standalone plans, and stage rendered HTML until runtime families are known.
- `create-kudzu@0.1.103` generates projects on the `@kudzujs/core@^0.9.0` line.

### Performance

- The frozen 21-profile C2 matrix passes all 19 behavior and ownership checks; row filter is faster than Vue, while row restore and search restore are within 3.5% and 1.8% of their nearest comparators.
- At 10,000 products Kudzu emits 10,011 accepted pages with cold/warm medians of 22,614.0 / 22,150.6 ms and 542,484 KiB peak RSS, versus Astro's 23,198.1 / 23,438.2 ms and 612,412 KiB.
- Static C1 routes ship zero JavaScript, and C5 Worker replacement/disposal finishes with balanced ownership and zero stale mutations or active handles.

### Validation

- `npm run check` and all 246 required-Chrome tests pass.
- Fresh-install package smoke and maintained production benchmarks pass.
- The 10,000-product deploy remains 96,379,876 B with SHA-256 `811234693329ebd61eeceb6cd05e5d52473e5c81972a820253bf1aea664a0910`.

### Upgrade

```sh
npm install @kudzujs/core@^0.9.0
```

## 0.8.62 - Outside-click hook ownership

Kudzu 0.8.62 compiles the ClimateCompatibleGrowth `createRef()` and parameterized outside-click custom-hook shape through existing DOM-ref, effect-capture, and cleanup ownership.

### Changed in 0.8.62

- A direct component `const ref = createRef<T>()` React migration input lowers to Kudzu's existing `useRef(null)` DOM ownership.
- A relative outside-click hook may accept that direct ref and one inline direct literal setter callback.
- The compiler specializes the callback into a serializable setter plus literal and retains only the ref, setter, and literal in existing effect scope.

### Boundaries

- The hook must own one static `document` `mousedown` listener, test `ref.current.contains(event.target)`, and remove the same listener in cleanup.
- Ref aliases, callback aliases or captures, dynamic event names, multiple refs/listeners, and mismatched cleanup remain rejected.
- No outside-click, listener, ref, or callback runtime is added.

### Validation

- A fixture reduced from ClimateCompatibleGrowth's MIT-licensed `useOutsideClickAlerter.ts` preserves its parameterized source shape.
- Browser coverage proves inside-click retention, outside-click closure, exact listener cleanup on conditional removal, and fresh remount ownership.
- A static sibling remains zero JavaScript and mismatched cleanup remains fail-closed.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 233 tests and 174 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.62
```

## 0.8.61 - Parameterized debounce hooks

Kudzu 0.8.61 compiles the common relative `useDebounce(state, literalDelay)` custom-hook shape through existing state and effect ownership.

### Changed in 0.8.61

- A named or default relative synchronous hook may accept one direct primitive state value and one numeric literal delay.
- The hook may initialize one state from that value, own one timeout dependency effect with exact cleanup, and directly return the debounced state.
- The compiler preserves the source signal dependency, treats the literal delay as stable scope, and initializes the debounced signal from the source signal's build value.

### Boundaries

- The hook body must be the direct `useState(value)`, `useEffect()`, and returned-state shape proven by the ClimateCompatibleGrowth fixture.
- Dynamic delays, non-primitive source state, aliases, additional statements/effects, intervals, and missing timeout cleanup remain rejected.
- No debounce/timer runtime, component tree, hydration, or new effect capability is added.

### Validation

- A fixture reduced from ClimateCompatibleGrowth's MIT-licensed `useDebouce.ts` preserves its generic parameterized custom-hook source shape.
- Browser coverage proves rapid replacement, pending-timeout cleanup on conditional removal, fresh remount state, and latest-value commit.
- A static sibling remains zero JavaScript and dynamic delay input fails at its authored call site.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 230 tests and 174 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.61
```

## 0.8.60 - Array draft effect sync

Kudzu 0.8.60 lets a specialized child synchronize direct prop-derived array draft state through the matching parent setter in an ordinary dependency effect.

### Changed in 0.8.60

- `useEffect(() => { setSelectedItems(items) }, [items, setSelectedItems])` compiles for the matching direct array prop-draft specialization.
- The compiler proves the parent state/setter pair, removes the stable setter dependency, and tracks the child array state through existing `Object.is` effect scheduling.
- Parent replacement still does not synchronize the independently owned child draft; the next authored child-state replacement reruns the effect.

### Boundaries

- The effect must be top-level, synchronous, inline, and contain exactly one direct setter call with exact `[state, setter]` dependencies.
- Setter aliases, composed values, mismatched parent state/setter pairs, cleanup, and additional callback uses remain rejected.
- Object and derived array dependencies remain unchanged; no runtime module, EffectIR kind, component tree, or automatic prop synchronization is added.

### Validation

- The ClimateCompatibleGrowth-derived dropdown now preserves its authored setter effect shape.
- Browser coverage proves initial setup, child replacement commit, independent parent reset, and effect rerun; a static sibling remains zero JavaScript.
- Existing effect ownership and object-dependency diagnostics remain covered.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 228 tests and 174 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.60
```

## 0.8.59 - Array prop draft state

Kudzu 0.8.59 lets a specialized child initialize independent local array draft state directly from one parent array-state prop while preserving an authored direct `set*` setter prop.

### Changed in 0.8.59

- `const [draft, setDraft] = useState(selectedItems)` compiles when `selectedItems` is one direct prop backed by a parent `useState([...])` literal.
- A direct parent setter may enter that prop-draft specialization through an `on*` prop or an authored `set*` prop such as `setSelectedItems`.
- Parent and child retain distinct state IDs and independently serialized arrays.
- Mounted drafts remain local until the authored handler explicitly commits them to parent state.

### Boundaries

- `set*` support is limited to prop-derived state components; unrelated effect setter props retain their existing path.
- Additional forwarding remains `on*`-only.
- Aliases, property paths, array spreads, composed expressions, indirect callbacks, and automatic prop synchronization remain rejected.
- No runtime module, VDOM, hydration, or retained component tree is added.

### Validation

- A fixture reduced from ClimateCompatibleGrowth's MIT-licensed teaching-kit `Dropdown` preserves its direct `selectedItems` and `setSelectedItems` source shape.
- Browser coverage proves child draft independence, parent replacement without draft synchronization, explicit commit, and a static zero-JavaScript sibling.
- Existing conditional-effect `setResult` props remain outside setter-callback specialization.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 225 tests and 174 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.59
```

## 0.8.58 - Keyed item draft state

Kudzu 0.8.58 lets a keyed row initialize independent local object draft state directly from its keyed item prop.

### Changed in 0.8.58

- `const [draft, setDraft] = useState(todo)` compiles when `todo` is the direct item prop of a keyed row.
- RouteIR marks the state with a narrow `list-item` initializer descriptor.
- New keys clone the current item into existing key-scoped row-state ownership without a component runtime.
- Retained keys preserve their draft state and DOM identity through item updates and reorder.

### Boundaries

- Removing a key releases its draft; re-adding that key creates a fresh draft from the current item.
- Aliases, property paths, composed expressions, and indirect item props remain rejected.
- This does not add prop-to-state synchronization, array prop drafts, a VDOM, hydration, or a retained component tree.
- Static sibling routes remain complete HTML with zero JavaScript.

### Validation

- The Todo reducer fixture proves independent row drafts, retained draft and DOM identity through reorder, exact removal, and fresh remount initialization.
- A dedicated alias fixture remains fail-closed with a source-located diagnostic.
- RouteIR records the `list-item` initializer and capability planning emits the existing complex row-state path only where required.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 224 tests and 173 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.58
```

## 0.8.57 - Plain-object prop draft state

Kudzu 0.8.57 lets a specialized setter-callback child initialize independent local draft state directly from one parent state prop authored with a JSON-safe plain-object literal.

### Changed in 0.8.57

- `const [draft, setDraft] = useState(value)` compiles when `value` is one direct prop backed by a parent `useState({ ... })` literal.
- The existing parent SignalIR remains structural input while the child receives its own state slot and setter ownership.
- Direct primitive prop initialization and primitive-only zero-argument `.toString()` retain their existing behavior.
- The source compiler reuses its serializable literal proof; ModuleIR, RouteIR, runtime modules, and browser ABI are unchanged.

### Boundaries

- Parent arrays, aliases, property paths, composed expressions, lazy values, and object `.toString()` remain rejected.
- The callback must still follow the existing direct setter-callback specialization and three-boundary limit.
- This is an object-editor migration slice, not automatic prop-to-state synchronization or a general clone runtime.
- Static siblings remain complete HTML with zero JavaScript.

### Validation

- A FIRE-derived editor proves that changing the child object draft leaves the parent unchanged until the authored save callback commits it.
- Focused RouteIR coverage records separate, equal JSON-safe initial objects for parent and child ownership.
- A dedicated array-prop fixture remains fail-closed with a source diagnostic.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 223 tests and 172 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.57
```

## 0.8.56 - Incremental affected-route development builds

Kudzu 0.8.56 keeps one project session alive during development so source edits recompile and rerender only the routes whose runtime graphs changed.

### Changed in 0.8.56

- The development server batches changed source paths and intersects them with current and prior per-page runtime graphs.
- Unaffected compiled `SourceResult` and pre-family route render records are reused across successful rebuilds.
- Every affected page recompiles its complete reachable graph so imported component specialization remains correct.
- Enhanced-navigation groups invalidate together to preserve shared layout function and ESM singleton identity.
- Generation-specific build-time module paths prevent stale Node ESM imports after both successful and failed builds.

### Safety

- Failed rebuilds retain the previous deployed output and carry every pending changed path into the next attempt.
- Added and removed source files refresh the session index and reachable source set.
- CSS, assets, and unknown source events conservatively invalidate every page.
- Production builds retain the existing complete staging, collision checks, `afterBuild()`, and rollback-safe promotion.
- No browser runtime, hydration layer, VDOM, retained component tree, or SPA router is added.

### Validation

- A focused independent-route fixture changes one route-owned helper and recompiles two of four modules while rerendering one of two pages.
- Its unaffected interactive route is reused, its static sibling remains zero JavaScript, and incremental deploy output is byte-identical to a fresh-process full build.
- Existing development error recovery, navigation groups, Workers, handlers, route families, and source-scale checks pass.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 222 tests and 171 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.56
```

## 0.8.55 - Signature-keyed runtime families

Kudzu 0.8.55 replaces site-wide runtime specialization with deterministic capability families loaded only by the routes that require them.

### Changed in 0.8.55

- Equal standalone CapabilityIR signatures share one runtime family under `assets/runtime/<family>/`.
- Different route signatures emit isolated core, binding, list, effect, native, serialization, style, and selector modules.
- Route-specific parameter, effect, and native entries import their assigned family directly.
- Artifact report v2 records exact route signatures, assigned families, emitted family requirements, handlers, Workers, styles, and chunks.
- Development state restoration discovers the family core module from the rendered document.

### Navigation ownership

- Every enhanced-navigation group unions its route capabilities into one family.
- Persistent layout state, committers, mount hooks, unmount hooks, and native listeners retain one ESM singleton identity across group navigation.
- Independent groups may reuse byte-identical family files while keeping their own route matcher and layout/application identity modules.

### Output

- Static routes emit no runtime family and remain zero JavaScript.
- An unrelated standalone route capability no longer changes another route's loaded runtime bytes or cache URL.
- Legacy root-level `assets/kudzu*.js` runtime files are no longer emitted.
- No runtime loader, hydration layer, VDOM, component tree, or SPA router is added.

### Validation

- Focused tests cover signature deduplication, distinct capability isolation, deterministic IDs, navigation unions, static exclusion, shared handler/Worker chunks, and family-aware public collisions.
- Existing navigation, effect, list, native, parameter, Worker, base-path, development restoration, and browser ownership journeys pass.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 221 tests and 170 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.55
```

## 0.8.54 - Inspectable route artifact closure

Kudzu 0.8.54 projects each validated route edge through the final handler and Worker bundle graphs into one inspectable artifact contract.

### Changed in 0.8.54

- `.kudzu/kudzu-artifacts.json` records every route in deterministic order.
- Each route receives its exact CapabilityIR manifest, SHA-256 signature, and required runtime families.
- Handler entry ownership derives from retained RouteBuildRecord references rather than HTML or filename inference.
- Handler and Worker esbuild metafiles are followed transitively to report route-owned and shared chunks.
- Chunks reached by multiple routes include a sorted reverse ownership list.
- `afterBuild()` receives the same JSON-safe report as `artifacts`.

### Boundaries

- The report distinguishes exact route runtime requirements from the currently site-specialized runtime files.
- Enhanced-navigation routes still share their existing ESM singleton and lifecycle boundary.
- Signature-keyed runtime emission remains the next route-closure slice.
- No runtime loader, manifest fetch, SPA router, or browser behavior is added.

### Validation

- Focused checks cover route-only and shared handler chunks, external-import exclusion, Worker ownership, shared Worker chunks, deterministic route order, and distinct capability signatures.
- `npm run check`, `npm test`, and `npm run test:package` pass with all 220 tests and 169 generated pages.

### Upgrade

```sh
npm install @kudzujs/core@^0.8.54
```

## 0.8.53 - Route-aware CSS closure

Kudzu 0.8.53 links source styles only from routes whose reachable TypeScript graph imports them.

### Changed in 0.8.53

- Relative CSS imports follow each page's runtime import and re-export graph in deterministic source order.
- RouteBuildRecord receives each route's exact source stylesheet URLs instead of one site-wide CSS list.
- `kudzu.config styles` remains explicitly global, deduplicated, and excluded from route-managed ownership.
- CSS `?url` imports emit downloadable assets without creating stylesheet links.
- Unimported source CSS is no longer implicitly linked; applications import route/layout styles or configure true globals.

### Enhanced navigation

- Navigable documents mark route-managed source styles separately from configured global links.
- Destination styles load before route cleanup and DOM replacement.
- Shared layout stylesheet links retain URL, DOM identity, and cascade order across navigation.
- Outgoing route styles are removed after successful preparation.
- Overlapping navigation cancels and rolls back provisional stylesheet transactions without disturbing the newer route.
- Invalid, duplicate, cross-origin, or failed managed stylesheets fall back to native document navigation.

### Migration evidence

- The React/Vite static sibling excludes the interactive app stylesheet while retaining zero JavaScript.
- Independent navigation groups exclude one another's layout and route styles.
- A delayed stylesheet browser test verifies cancellation rollback, shared-link identity, destination activation, and outgoing-link removal.
- Global style fixtures prove configured source/URL deduplication, while dynamic routes now import their intended CSS explicitly.
- The starter imports shared CSS through its common header so both generated routes reach the style intentionally.

### Output and performance

- Route HTML omits unrelated feature CSS and its cascade effects.
- Static pages remain JavaScript-free; only configured enhanced-navigation routes receive managed-style reconciliation.
- No CSS bundler, style runtime, SPA router, or new performance claim is added.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 219 tests and 168 generated pages.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.53
```

## 0.8.52 - Effect-private mutable refs

Kudzu 0.8.52 compiles component-authored mutable refs when one inline effect exclusively owns their complete lifecycle.

### Changed in 0.8.52

- Top-level `useRef(null)` and `useRef(0)` values lower when every direct `.current` reference belongs to one inline block-bodied effect setup, its nested callbacks, and cleanup.
- The compiler removes those component declarations and creates fresh mutable objects inside each effect setup invocation.
- Existing effect ownership handles dependency replacement, stale setter invalidation, conditional/keyed ownership, navigation, document disposal, and BFCache preservation.
- Animation-frame refs use the same invocation-private lowering while retaining exact scheduler, reset, and cancellation validation.
- JSX DOM refs remain component-owned; aliases, nonzero initializers, cross-effect/event use, missing cleanup invalidation, and escaped ref objects remain source-diagnosed.

### Migration evidence

- The E2B terminal fixture now preserves asynchronous generation invalidation, BFCache retain/resume, discard cleanup, and a static sibling without ResourceIR.
- A native WebSocket fixture verifies dependency replacement, listener removal, stale callback rejection, distinct connection ownership, and one close per connection.
- Mutable refs shared by multiple effects retain a focused source diagnostic.

### Output and performance

- Private refs stay inside existing route-specific effect handler ESM and are absent from build-time captures and RouteIR scope.
- Static sibling routes remain zero JavaScript.
- No ResourceIR record, component runtime, resource API, scheduler, or new performance claim is added.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 219 tests and 167 generated pages.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.52
```

## 0.8.51 - Owned effect package imports

Kudzu 0.8.51 lets inline owned effect setup and cleanup callbacks reference browser-only package imports directly.

### Changed in 0.8.51

- Direct package references are accepted inside inline `useEffect` setup callbacks and their directly returned inline cleanup functions.
- Existing package import records feed the route-specific effect handler ESM and package bundler.
- Build scratch replaces package-owning effect callbacks with inert functions because build-time rendering records ownership without executing effect code.
- Render-time, helper-indirect, mixed, side-effect, and dynamic package imports remain source-diagnosed.

### Output and performance

- Package code is retained only by routes whose effect graph references it.
- Build-time component modules and static sibling routes omit the package and its JavaScript.
- No package runtime, ResourceIR, public adapter API, or new performance claim is added.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 217 tests and 166 generated pages.
- A direct setup/cleanup fixture bundles TypeScript package data into one owned effect handler while its static sibling ships zero JavaScript.
- Focused negative fixtures retain diagnostics for render-time and helper-indirect package references.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.51
```

## 0.8.50 - Package-neutral shared state IR

Kudzu 0.8.50 contains reduced Zustand migration syntax behind package-neutral shared-state and action records before generic signal and handler consumers.

### Changed in 0.8.50

- ModuleIR v2 records JSON-safe `SharedStateIR` identities, fields, and initial values.
- `SharedActionIR` records reference their owning shared state through validated slots.
- HandlerIR records the shared actions used by route-specific native handlers.
- The Zustand adapter preserves package-specific source diagnostics while generic compiler and build-time rendering paths consume shared-state metadata.

### Output and performance

- Existing RouteIR layout state, functional action updates, same-turn behavior, and enhanced-navigation persistence remain unchanged.
- React, Zustand, subscriptions, and a generic store runtime remain absent from deploy output.
- No public store or compatibility-adapter API is added, and this release makes no new performance claim.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 215 tests and 165 generated pages.
- Focused ModuleIR tests validate JSON round-tripping and reject dangling shared-action state references.
- The maintained Zustand browser journey retains repeated same-turn updates, batched effects, layout identity, navigation persistence, and removal behavior.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.50
```

## 0.8.49 - Setter callback fan-out

Kudzu 0.8.49 lets one component forward the same destructured setter callback directly through multiple child component `on*` props.

### Changed in 0.8.49

- A specialized component may pass one callback prop directly to multiple child controls.
- Each child branch specializes independently to the original parent state signal.
- Fan-out composes with multiple direct intrinsic handlers within the existing three-boundary limit.
- Aliases, ordinary prop names, spreads, intermediate adapters, and a fourth callback boundary remain source-diagnosed.

### Output and performance

- Every leaf continues to emit its existing concrete state-operation descriptor.
- No callback registry, component runtime, browser runtime module, or public Kudzu API is added.
- This release makes no new performance claim.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 214 tests and 164 generated pages.
- A relative component fans one callback out to two child controls whose click descriptors target the same parent signal.
- Existing repeated-call and fourth-boundary negative fixtures retain their source diagnostics.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.49
```

## 0.8.48 - Multi-handler setter callbacks

Kudzu 0.8.48 lets one compiler-specialized setter-callback prop be called once from each of multiple direct intrinsic event handlers.

### Changed in 0.8.48

- A specialized leaf may call the same setter callback from multiple intrinsic `on*` attributes.
- Each handler call lowers independently to the same parent state signal.
- Direct callback forwarding through the existing three-boundary limit remains supported.
- Repeated calls inside one handler, aliases, non-handler uses, forwarding fan-out, and a fourth callback boundary remain source-diagnosed.

### Output and performance

- Command-only handlers continue to emit plain state-operation descriptors.
- No callback registry, component runtime, browser runtime module, or public Kudzu API is added.
- This release makes no new performance claim.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 213 tests and 163 generated pages.
- A positive fixture emits two independent click descriptors targeting the same parent signal.
- A focused negative fixture retains a source diagnostic for calling the callback twice inside one event handler.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.48
```

## 0.8.47 - Direct primitive prop state

Kudzu 0.8.47 lets a compiler-specialized setter-callback child initialize local state directly from one primitive parent state prop without a migration-only wrapper expression.

### Changed in 0.8.47

- `useState(value)` is accepted when `value` is a direct specialized prop linked to parent state with a proven primitive literal initializer.
- Build scratch reads the parent signal's initial primitive value while preserving the structural prop signal for handlers and effects.
- Existing direct `value.toString()` initialization remains supported for string input buffers.
- Composed expressions, aliases, and object/array state props remain source-diagnosed.

### Output and performance

- Parent and child retain independent state IDs and JSON-safe initial values.
- Handler specialization continues to target the same parent and child signals without a component runtime.
- No browser runtime module, public Kudzu API, or new performance claim is added.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 212 tests and 162 generated pages.
- A direct string-state prop emits complete initial input HTML and two matching RouteIR state seeds.
- Focused negative fixtures retain diagnostics for composed initializer expressions and object-state props.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.47
```

## 0.8.46 - Private Context action setters

Kudzu 0.8.46 lets relative Context-hook actions use Provider-owned setters without forcing those implementation-only setters into the authored Provider value or public Context type.

### Changed in 0.8.46

- An action-required setter may be omitted when its corresponding Provider state value remains exposed.
- Kudzu adds only the required setter fields to compiler build scratch so existing setter identity and HandlerIR lowering remain unchanged.
- Consumer scratch receives collision-free private bindings for action lowering without changing authored hook destructuring.
- Fully hidden action state and Provider setters exposed without their state remain source-diagnosed.

### Output and performance

- The Notes migration retains the same two RouteIR signals and concrete `notes` and `activeId` state operations.
- Context objects, Provider trees, action functions, and a setter registry remain absent from browser output; the static sibling remains zero JavaScript.
- No browser runtime module, public Kudzu API, or new performance claim is added.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 210 tests and 161 generated pages.
- The maintained Chrome Notes journey passes create, rename, select, delete, list identity, and active-note updates with authored setters omitted.
- Focused negative fixtures retain diagnostics for fully hidden action state, setter-only exposure, private captures, and indirect action references.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.46
```

## 0.8.45 - Plain TypeScript fast path

Kudzu 0.8.45 reduces large-project compiler work by sending proven plain `.ts` modules through TypeScript transpilation and relative ESM path rewriting without running Kudzu's TSX semantic transformer.

### Changed in 0.8.45

- The fast path is limited to `.ts` files whose runtime imports and exports are resolvable relative TypeScript modules.
- TSX, package imports, static assets, unresolved edges, and all uncertain module shapes retain the existing Kudzu transformer.
- `npm run benchmark:source-scale` deterministically generates 500 reachable modules and supports alternating baseline/candidate measurements with deploy-output equivalence checks.
- Compiler counters report the number of plain modules selected.

### Output and performance

- Seven alternating samples against clean `v0.8.44` reduced compile median from 2,323.9 ms to 1,413.2 ms (39.2%) and clean-build median from 3,325.3 ms to 2,382.4 ms (28.4%) on the maintained source-scale fixture.
- Compiler scratch decreased from 7,328,390 to 1,971,061 bytes and compile peak-RSS median decreased from 571.2 MiB to 552.6 MiB.
- Both targets emitted the same 50 HTML files, 10,980 deploy bytes, and SHA-256 digest. No browser runtime or public API changed.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 209 tests and 160 generated pages.
- A reduced deterministic source-scale run remains in the standard suite.
- The maintained benchmark alternates target order and rejects any deploy digest, file-count, page-count, or byte-count difference.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.45
```

## 0.8.44 - Collision-free Context actions

Kudzu 0.8.44 removes a compiler-only naming restriction from relative Context-hook actions: Provider state and setter fields needed privately by an action may now share names with ordinary consumer locals.

### Changed in 0.8.44

- Action-required Provider state/setter fields that are not publicly selected receive compiler-owned collision-free aliases in the consumer destructuring.
- The specialized action AST and its state map use the same aliases before existing HandlerIR lowering.
- Alias selection checks component parameters and top-level declarations and increments the compiler-owned suffix when necessary.
- Consumer source keeps its chosen local names and public hook destructuring; no application rename or extra Context field selection is required.
- Provider state identity, direct state operations, and existing Context action diagnostics remain unchanged.

### Output and performance

- Context action functions, Context objects, and Provider trees remain absent from browser output.
- Static siblings remain complete zero-JavaScript documents.
- No browser runtime module or public API changed. This release makes no new performance claim.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 208 tests and 158 generated pages.
- The maintained Notes Context fixture now declares a consumer-local `setNotes` while create, rename, delete, select, list identity, and active-note updates continue to pass in Chrome.
- A focused counter fixture previously rejected for consumer `setCount` collision now builds successfully.
- Private Provider captures, hidden state pairs, and indirect action references remain source-diagnosed.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.44
```

## 0.8.43 - Three-boundary callback ownership

Kudzu 0.8.43 extends ordinary React-shaped callback and ref composition through one more proven direct forwarding component without adding a callback registry, browser component tree, or runtime module.

### Changed in 0.8.43

- A direct setter or inline/simple `const` callback may cross a child component and two additional direct forwarding components before one intrinsic handler invokes it.
- Each forwarding component must destructure the callback and pass it directly exactly once as an `on*` JSX prop.
- Callback substitution now occurs after recursive component expansion, so each authored forwarding boundary is validated before the original parent callback is specialized into the leaf handler.
- Parent SignalIR, child state, effects, deterministic IDs, and parent/child object refs retain their existing ownership through the deeper tree.
- A fourth callback boundary, aliases, spreads, intermediate adapters, repeated callback uses, and dynamic hook paths remain fail-closed.

### Output and performance

- The forwarding components are specialized away and do not appear as retained browser functions.
- Static siblings remain complete zero-JavaScript documents.
- No browser runtime source or public API changed. This release makes no new build or cross-framework performance claim.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 208 tests and 157 generated pages.
- Chrome coverage proves parent callback updates, leaf local state/effects/IDs, mounted refs, conditional cleanup, null refs after removal, fresh remount state, and prop synchronization across three boundaries.
- Compiler-result checks retain the original parent signal through imported specialization and prove every forwarding component is erased from emitted JavaScript.
- A dedicated four-boundary fixture fails at the authored source location.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.43
```

## 0.8.42 - Large-route artifact sharing

Kudzu 0.8.42 reduces generated filesystem work for large static route sets and accelerates one proven hidden query form carry shape without adding a general runtime or changing the native-navigation default.

### Changed in 0.8.42

- Byte-identical native, parameter, and effect route-entry sources share the first generated route path and one emitted file within the current build.
- Existing single-route artifact URLs remain stable; deduplication is build-local and does not add a persistent or generalized cache.
- A read-only literal query shape bound only to matching hidden input `value` and `disabled` properties initializes those controls from `location.search` in a small inline script before deferred parameter ESM arrives.
- The inline form specialization requires exactly the proven hidden carry shape and falls back to existing parameter capabilities when handlers, effects, conditions, lists, writable query state, or unrelated bindings are present.
- Static siblings remain complete zero-JavaScript documents.

### Performance

- On the maintained external 1,000-product fixture, a three-run candidate check reduced cold build time from 13,866 ms to 13,203 ms, warm build time from 13,560 ms to 13,087 ms, and output from 10.48 MB to 9.53 MB.
- The generated catalog changed from 1,011 native plus 1,011 effect route entries to three native plus five effect files in the 100-product candidate inspection, while route HTML continued to reference valid complete capabilities.
- Five Slow 4G form sessions reduced hidden query carry readiness from 783 ms to 348 ms, about 56%.
- These are focused Kudzu before/after measurements, not a cross-framework fastest claim. A seven-run alternating catalog measurement remains the stronger follow-up for precise build attribution.

### Navigation decision

- A compressed static-catalog same-document navigation experiment was measured and removed rather than released.
- In three Slow 4G sessions, native navigation beat the enhanced candidate on detail latency (314 ms versus 575 ms), back latency (107 ms versus 297 ms), transfer (322.2 KB versus 511 KB), and degraded-capability survival (15/18 versus 12/18).
- Native document navigation therefore remains the default for `getStaticPaths()` catalogs; existing explicit exact and `runtimeParams` navigation groups are unchanged.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 208 tests and 156 generated pages.
- A three-route static-path fixture proves one shared native entry and one shared effect entry.
- A focused query form fixture proves three hidden fields initialize through the narrow inline path while a static sibling emits no script.
- Sites whose Content Security Policy forbids inline scripts should not rely on this optional fast path without an allowed policy; existing deferred parameter ESM remains in the document.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.42
```

## 0.8.41 - Two-boundary callback ownership

Kudzu 0.8.41 extends ordinary React-shaped component migration through one additional proven callback/ref forwarding boundary without retaining component functions or adding browser runtime machinery.

### Changed in 0.8.41

- A direct setter or inline/simple `const` state callback may cross a child component and one additional direct forwarding component before one intrinsic handler invokes it.
- The forwarding component must destructure the callback and pass it directly once as an `on*` JSX prop; aliases, spreads, intermediate adapters, repeated uses, and a third callback boundary remain fail-closed.
- Parent SignalIR remains stable through nested specialization, including direct setter input adapters and simple callbacks that capture parent state.
- Specialized children retain independent local state, effects, deterministic IDs, and `null`-initialized object refs through conditional cleanup and fresh remount.
- A parent-owned object ref may follow the same proven component tree to one direct intrinsic root.
- Static siblings still emit complete HTML with zero JavaScript; no callback registry, retained component tree, or browser runtime module was added.

### Performance

- Seven alternating clean builds measured `v0.8.40` and candidate medians of 3,565.236 ms and 3,470.277 ms. The +59.834 ms paired candidate-minus-baseline median and overlapping ranges establish no material build change.
- Peak RSS medians were 364.6 MiB and 362.0 MiB.
- Both targets emit byte-identical 176-file deploy graphs: 3,850,245 raw bytes, 1,984,991 aggregate gzip bytes, and identical route plans and deploy digests.
- Current maintained Worker, keyed-list, runtime-matrix, and commerce build measurements are recorded in `PERFORMANCE.md`; architecture and timeout limitations are explicit.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 206 tests and 156 generated pages.
- Browser coverage proves parent updates, child-local state/effects/IDs, parent ref resolution, conditional cleanup, and fresh remount across two boundaries.
- Compiler-result checks prove nested specializations retain the original parent signal, while a dedicated fixture rejects a third callback boundary at the authored source.
- Broader prop, callback, ref, and Context graphs remain migration-led work.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.41
```

## 0.8.40 - Property-level effect dependencies

Kudzu 0.8.40 starts the large-application foundation sequence by allowing ordinary object state to expose property-level effect dependencies without artificial primitive-state decomposition.

### Changed in 0.8.40

- Direct property paths over ordinary object state compile to existing tagged DerivedIR.
- Top-level immutable primitive locals derived from object properties use the same source subscription and expression evaluator.
- Source object commits schedule dependency comparison, while `Object.is` prevents cleanup and rerun when the selected property value is unchanged.
- Whole-object, dynamic-property, object-valued, and mixed whole-object/property dependencies remain fail-closed.
- The Zustand migration fixture proves property updates, equality across enhanced navigation, persistent layout ownership, and removal.
- No field signal, proxy, component rerender, RouteIR field, or browser runtime module was added.

### Performance

- Twenty-one alternating clean builds measured `v0.8.39` and candidate medians of 3,753.276 ms and 3,883.841 ms, with a +103.031 ms paired median.
- Peak RSS medians were 356.9 MiB and 363.7 MiB. Build and memory deltas remain below the 5% material-regression threshold.
- Both targets emit 175 files and byte-identical `kudzu-plan.json`; only updated docs add 98 raw and 31 aggregate gzip bytes. Runtime and route JavaScript are unchanged.
- Seven-build/fresh-profile React, Vue, and Svelte runtime comparisons pass. The matched commerce build matrix records Kudzu output at 14,689 aggregate gzip bytes versus 66,741 for React hydration, 247,612 for Next, 82,075 for Nuxt, and 41,061 for SvelteKit.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 205 tests and 155 generated pages.
- Focused checks cover direct object-property classification, canonical DerivedIR, whole-object/property ambiguity, RouteIR projection, browser equality behavior, and layout lifetime.
- The next migration-backed investigation is multi-boundary component/prop/callback/ref/context dataflow.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.40
```

## 0.8.39 - Fail-closed route contracts

Kudzu 0.8.39 completes P0.12 by deeply validating the concrete RouteIR, RouteBuildRecord, and CapabilityIR contracts before artifact selection and browser code generation.

### Changed in 0.8.39

- RouteIR v1 rejects duplicate state/parameter IDs, missing command targets, unsupported command operations, malformed captures, and invalid effect dependencies.
- Direct and evaluator bindings validate recursively, including nested scope bindings and every referenced state.
- Conditions validate identity, kinds, reactive sources, and owned states.
- Keyed lists validate state/key identity, row ownership templates, child reciprocity, duplicate parents, and ownership cycles.
- RouteBuildRecord verifies behavior, binding, list, effect, native, and parameter capability reciprocity before artifact planning.
- CapabilityIR validates standalone event/count/flag implications and exact projection equality from its validated route records before codegen.
- Strict JSON-safe checks reject cyclic, lossy, nonfinite, BigInt, sparse, accessor, symbol, and non-plain contract data with a deterministic field path.

### Performance

- Seven alternating clean 153-page builds measured `v0.8.38` and candidate medians of 2,356.477 ms and 2,352.382 ms. The +14.255 ms paired median and overlapping ranges establish no material speedup or regression.
- Peak RSS medians were 352.7 MiB and 356.8 MiB. Repeated validation of the same immutable contracts is eliminated by identity caching.
- Both targets emit the same 174 files, 3,840,694 raw bytes, 1,981,560 aggregate gzip bytes, deploy digest, and byte-identical `kudzu-plan.json`.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 203 tests and 154 generated pages.
- Focused checks cover duplicate/missing identity, malformed commands, effects, captures, bindings, conditions, lists, ownership, capabilities, versions, and JSON safety.
- Existing static, command, binding, keyed, effect, Worker, package-import, navigation, reducer, and migration fixtures retain browser behavior and zero-unused-runtime checks.
- The next migration-backed investigation is property-level derived dependencies over ordinary object state.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.39
```

## 0.8.38 - Structural route artifacts

Kudzu 0.8.38 completes P0.11 by replacing serialized route-output searches and parallel route facts with one validated RouteBuildRecord artifact graph.

### Changed in 0.8.38

- Each emitted route records its RouteIR, capability facts, route-entry paths, styles, and exact handler/effect references.
- Final event, effect, binding, conditional, and keyed-list descriptors retain handler references only when they are rendered.
- Handler modules resolve by exact module URL, and Worker references resolve by structural module/handler pairs instead of formatted keys.
- CSS output, package-client compilation, and bundle entry/chunk closure derive from retained route edges.
- CapabilityIR now folds RouteBuildRecord values directly; serialized HTML/plan `includes()` searches and parallel route capability/entry arrays are removed.

### Performance

- Seven alternating clean 152-page builds measured `v0.8.37` and candidate medians of 1,820.186 ms and 1,804.568 ms. The -20.933 ms paired median and overlapping ranges establish no material speedup or regression.
- Peak RSS medians were 351.6 MiB and 351.4 MiB.
- Both targets emit the same 173 files, 3,835,970 raw bytes, 1,979,875 aggregate gzip bytes, deploy digest, and byte-identical `kudzu-plan.json`.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 200 tests and 153 generated pages.
- Focused checks reject unsupported versions, malformed and duplicate references, missing handler modules, inconsistent route entries, and invalid JSON round trips.
- Existing static, command, binding, keyed, effect, Worker, package-import, navigation, and migration fixtures retain their browser behavior and zero-unused-runtime checks.
- P0.12 deep RouteIR and CapabilityIR validation is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.38
```

## 0.8.37 - Structural ModuleIR references

Kudzu 0.8.37 completes P0.10 by replacing mixed state names, export strings, formatted owner keys, and partial slots with one validated structural reference graph.

### Changed in 0.8.37

- ModuleIR v2 assigns deterministic slots to symbols, signals, handlers, bindings, derived values, effects, keyed blocks, and imports.
- ComponentAnalysis v2 assigns deterministic owner, specialization, state, ref, and ID slots.
- StateRef, OwnerRef, source-local SymbolRef, and stable ModuleSymbol records connect state, capture, import, effect, collection, specialization, prop-signal, and row ownership edges.
- Descriptor finalization resolves effect handlers and imports structurally instead of searching by export spelling.
- Readable state and export names remain only as codegen, runtime ABI, and diagnostic metadata.
- One fail-closed pre-codegen validator rejects unsupported versions, malformed slots, duplicate exports, invalid effect handlers, broken keyed parent-child reciprocity, ownership cycles, and dangling specialization/ref edges.

### Performance

- The maintained 100-importer fixture retains 103 parse misses, 103 export-summary misses, and 100 importer-local clones.
- Seven alternating fresh-process samples measured `v0.8.36` and 0.8.37 compiler medians of 224.506 ms and 227.158 ms. The +6.270 ms paired median and overlapping timing/RSS ranges establish no material regression.
- Source-result size increases from 395,346 B to 460,720 B because ModuleIR and ComponentAnalysis now serialize structural symbol, signal, owner, and slot metadata. This is compiler scratch data, not deployed browser JavaScript.
- Existing static, command, binding, keyed, effect, Worker, navigation, and migration fixtures retain their browser behavior and zero-unused-runtime checks.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 198 tests and 152 generated pages.
- Focused checks cover unsupported versions, malformed references, duplicate exports, parent-child reciprocity, cycles, effect-handler roles, specialization ownership, and JSON round trips.
- Package smoke installation passes from the packed tarball.
- P0.11 explicit route artifact graph is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.37
```

## 0.8.36 - Semantic state operations

Kudzu 0.8.36 completes P0.9 by proving equivalent direct, aliased, and local-helper state updates and lowering them through the existing command HandlerIR path.

### Changed in 0.8.36

- Direct `setCount(count + 1)`, an immutable result alias, a zero-argument arrow helper, and a one-parameter function helper emit the same structured `add` command.
- Binding identity proves state, setter, helper, and parameter ownership before specialization.
- Recursion, helper or alias escape, mutation, optional calls, and object-based dynamic dispatch fail at authored source locations.
- The existing direct command fast path remains first; whole-handler analysis runs only when direct specialization fails.
- Quick Start instructions now include an explicit `npm install`, and `create-kudzu@0.1.102` reports install-aware next steps and includes the install command in generated READMEs.

### Performance

- The maintained 100-importer fixture preserves the same normalized graph, source-result bytes, digest, and 103 / 103 / 100 parse, summary, and clone counts.
- Twenty-one alternating `v0.8.35`/candidate samples measured compiler medians of 947.100 ms and 942.596 ms. The +1.754 ms paired candidate-minus-baseline median and overlapping RSS ranges establish no material improvement or regression.
- Alias and helper forms avoid native handler ESM and reuse the existing command runtime; direct command artifacts remain unchanged.

### Validation

- `npm run check`, `npm test`, and `npm run test:package` pass with all 197 tests and 151 generated pages.
- Focused coverage proves identical JSON-safe command IR, signal ownership, build-module behavior calls, RouteIR commands, and zero native-handler artifacts for all four source forms.
- Existing command ABI, synchronous batching, ownership, browser runtime, and unrelated native handlers remain unchanged.
- P0.10 ModuleIR reference unification is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.36
```

## 0.8.35 - Stable module identity

Kudzu 0.8.35 completes P0.8 by giving cross-module declarations and authored compiler sites stable identities that do not depend on transformed TypeScript AST objects or readable names.

### Changed in 0.8.35

- ProjectSession summarizes declaration, import, named re-export, and `export *` sites as source-local SiteId records.
- ModuleSymbol identity combines a project-relative module path with the authored declaration SiteId; readable names remain diagnostic metadata.
- Default and named exports, local aliases, barrel chains, `export *`, cycles, and ambiguous star exports resolve through one cycle-safe symbol graph.
- Imported semantic consumers resolve ModuleSymbols first, then locate the authored SiteId in their private normalized AST clone instead of rescanning by declaration name.
- Component owners, component calls, hooks, keyed lists, effects, states, refs, and IDs expose deterministic source-local SiteIds in compiler analysis records.
- Repeated symbol resolutions are cached against their source dependencies and invalidate when any dependency source changes.

### Performance

- The 100-importer fixture retains 103 parse and 103 summary misses while removing 100 unnecessary intermediate barrel clones, reducing importer-local clones from 200 to 100.
- Twenty-one alternating `v0.8.34`/candidate samples measured compiler medians of 760.967 ms and 755.595 ms. The paired candidate-minus-baseline median was -2.971 ms, with the candidate faster in 13/21 pairs; this is a small directional improvement, not a material speedup claim.
- Peak RSS medians were 256.9 MiB and 257.8 MiB. The 12,743-byte source-result increase is deterministic SiteId metadata in build scratch, not deployed JavaScript.
- A matched whole-build check measured Kudzu at 495.4 ms, Astro at 974.5 ms, Vue SSR at 1,477.3 ms, React SSR at 1,639.5 ms, and Svelte SSR at 2,033.1 ms. Kudzu shipped less JavaScript gzip than React, Vue, and Svelte; Astro's direct imperative implementation remained much smaller.

### Validation

- `npm run check`, `npm test`, `npm run test:package`, and all 195 tests pass.
- Focused coverage verifies default/named exports, aliases, barrel chains, `export *`, ambiguity, cycles, repeated-session IDs, repeated-compilation IDs, resolution-cache invalidation, and clone-local declaration lookup.
- All five cross-framework device targets pass the same Chrome checks for initial HTML, filtering, empty state, detail fetch, superseded commands, stale-result rejection, and HTTP failures.
- Existing browser runtime code, route capabilities, source syntax, and deployed JavaScript remain unchanged; the repository build emits 150 pages.
- P0.9 semantic state operations is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.35
```

## 0.8.34 - Session-local module cache

Kudzu 0.8.34 completes P0.7 by making source parsing and supported-export summarization proportional to unique modules within one ProjectSession instead of repeated importer edges.

### Changed in 0.8.34

- ProjectSession caches one canonical read-only TypeScript AST and one narrow export summary for each file/source-text pair.
- Reachability, static collection, Zustand, client-helper, style, layout-diagnostic, and Worker graph consumers reuse canonical module records.
- Importer normalization receives a deep clone of every node with independent parent links; transformed mutable AST is never shared between transformer contexts.
- Source-text changes invalidate the parsed tree and export summary together, and independent ProjectSessions never share records.
- Export summaries preserve the existing supported direct, aliased, default, and named re-export forms. Stable ModuleSymbol/SiteId identity and `export *` expansion remain P0.8 work.
- Optional injected counters expose parse, summary, and clone misses to tests and the maintained benchmark without production logging.

### Performance

- A 100-importer fixture contains 103 unique page/barrel/component/helper modules. The candidate records exactly 103 parses, 103 export summaries, and 200 importer-local clones.
- Baseline and candidate produce the same 382,603-byte source-result graph and SHA-256 digest.
- The 21-pair timing run drifted materially on the measurement host. Paired candidate-minus-baseline differences had a +33.324 ms median, with the candidate faster in 9/21 pairs; no material speedup or regression is claimed.
- A separate matched SSR/native whole-build check measured Kudzu at 856.2 ms, Astro at 1,482.9 ms, Vue at 2,295.3 ms, React at 2,802.0 ms, and Svelte at 2,972.9 ms. Every target passed the same Chrome behavior validation; this is whole-build context, not a module-cache comparison.

### Validation

- `npm run check`, `npm test`, `npm run test:package`, and all 193 tests pass.
- Unit coverage verifies cache hits, source-text invalidation, export summaries, cross-session isolation, independent cloned node identity, and clone-local parent links.
- Existing imported components, re-export cycles, static collections, Zustand, client helpers, Workers, source diagnostics, and generated artifacts remain covered.
- The repository build emits 149 pages; unaffected static routes remain complete zero-JavaScript documents.
- P0.8 stable ModuleSymbol and SiteId is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.34
```

## 0.8.33 - Project-scoped compilation

Kudzu 0.8.33 completes P0.6 by replacing import-time project globals with an explicit build-scoped ProjectSession. Independent roots can now compile in one Node process without sharing paths, source records, graph resolution, or Worker compiler ownership.

### Changed in 0.8.33

- Each `build()` creates a ProjectSession containing the absolute project root, `src`, `src/pages`, `.kudzu`, and `dist` paths.
- Source graph resolution, source indexes, reachable source sets, source compiler helpers, and Worker compilation are bound to that session instead of the directory where compiler modules were first imported.
- The internal programmatic build and development entry points accept an explicit `root`; omitted roots still use call-time `process.cwd()`, preserving existing `kudzu build` and `kudzu dev` behavior.
- Config loading, styles, static assets, route diagnostics, generated modules, output locking, staging, promotion, and development serving all resolve against the selected project.
- Parsed-module and export-summary caching remains deferred to P0.7; this release establishes ownership without adding speculative shared caches or changing browser output.

### Validation

- `npm run check`, `npm test`, `npm run test:package`, and all 191 tests pass.
- One imported `build()` function compiles two roots with identical source filenames in sequence and verifies isolated config metadata, HTML, source results, `.kudzu` modules, and content-distinct Worker bundles.
- The standard CLI output-safety fixture still verifies staging, collision rejection, lock behavior, recovery, and replacement through call-time CWD.
- The repository build emits 148 pages, and existing static zero-JavaScript, interactive capability, Worker, navigation, ownership, and migration behavior remains covered.
- P0.7 parsed module and export summary caching is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.33
```

## 0.8.32 - Staged and collision-safe output

Kudzu 0.8.32 completes P0.5 by building production artifacts away from the active deploy tree, rejecting public/generated collisions, and replacing `dist` only after generation and trusted `afterBuild()` work succeed.

### Changed in 0.8.32

- Route HTML, runtime, handler, chunk, Worker, source CSS, and configured CSS artifacts complete in a project-local staging tree before promotion.
- Public files merge only into unowned paths. A public file cannot replace a generated file or directory, and duplicate configured stylesheet outputs fail before publication.
- Ordinary compiler, bundler, public-copy, and `afterBuild()` failures leave the previous successful `dist` unchanged.
- Same-root builds use an exclusive PID lock. Active overlap and dead/invalid lock files fail closed; after an operator removes a stale lock, the next admitted build recovers a backup left by interrupted promotion. Promotion is a guarded rollback/recovery sequence rather than a lock-free atomic directory exchange.
- Successful replacement removes stale output and staging/backup artifacts. Development rebuild errors retain the previous on-disk HTML while the existing error overlay reports the source failure.
- Route HTML writes use bounded batches. Keyed reverse/remove paths avoid repeated root-map work, and binding plus condition updates share one state commit dispatch.

### Performance

- Before final lock/recovery hardening, twenty-one alternating local replacement builds of the 1,011-page commerce fixture observed a 20,392.7 ms to 19,229.1 ms median change, 5.71% lower, while all 3,056 paths and 11,137,074 deploy bytes retained identical SHA-256 hashes.
- The optimized 1,000-row browser graph decreased by 194 B raw / 23 B gzip. External exploratory browser comparisons and their non-publication limitations are documented in `PERFORMANCE.md`; they are not a release gate or maintained general ranking.

### Validation

- `npm run check`, `npm test`, `npm run test:package`, and all 190 tests pass.
- Focused integration coverage verifies seven public/generated namespaces, configured-style collisions, late hook failure, successful stale-file removal, same-root overlap rejection, stale-lock diagnosis, interrupted-backup recovery after lock removal, and no staging/backup remnants.
- Existing keyed identity/state, nested lists, reducer rows, SVG, effects, Workers, navigation, async ownership, and static zero-JavaScript behavior remain covered.
- P0.6 ProjectSession and explicit root is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.32
```

## 0.8.31 - Async native-handler ownership

Kudzu 0.8.31 completes P0.4 by tying every mounted native-handler context to its DOM registration lifetime. Async work may finish after route, keyed, or conditional removal, but it cannot write through ownership that no longer exists.

### Changed in 0.8.31

- Native registrations expose one active lifetime to direct setters, captured setters, queued commits, and captured object refs.
- `unmountNative()` invalidates the registration before removing its listener. Enhanced navigation, keyed removal, and conditional removal use the shared unmount hook; non-persisted `pagehide` directly releases document registrations.
- Late state writes become no-ops instead of recreating released state IDs; already queued commits clear without touching replacement DOM.
- Captured object refs resolve to `null` after release, so a late handler cannot find a replacement node that reused the same compiler-owned ref ID.
- Application promises are not cancelled, and no scheduler, task registry, component runtime, or public API is added.

### Performance

- Twenty-one alternating headless Chrome processes measured 5,000 synchronous native event dispatches at a 6.4 ms median for both `0.8.30` and `0.8.31`; the recorded ranges overlap.
- The maintained `native-bubbling` fixture keeps the same eight JavaScript paths. `kudzu-native.js` and `kudzu-serialization.js` add 209 B raw / 94 B aggregate gzip; the runner rejects any other artifact change.
- Environment, raw arrays, artifact bytes, methodology, and limitations are recorded in `PERFORMANCE.md`.

### Validation

- `npm run check`, `npm test`, `npm run test:package`, and all 189 tests pass.
- Chrome starts async route and keyed-row handlers, releases and recreates their owners, and proves late state writes and refs cannot mutate replacement ownership. A persistent layout handler also proves non-persisted document disposal invalidates pending work.
- Focused context checks cover queued direct commits and captured setters. The browser suite retains normal synchronous native event semantics; unaffected static routes remain zero JavaScript.
- P0.5 atomic and collision-safe output is next.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.31
```

## 0.8.30 - Graph failure diagnostics

Kudzu 0.8.30 completes P0.3 by making ordinary source-graph failures stop at the original importer before compilation, generated module loading, or `.kudzu` paths can obscure the source error.

### Changed in 0.8.30

- Reachability validates every relative runtime import and re-export in an ordinary reachable module instead of silently dropping unresolved edges.
- Missing bound imports, side-effect imports, reachable helper imports, named/default forwarding, and `export *` report the importer file, line, column, and written specifier.
- Every ordinary dynamic `import()` form is rejected during graph discovery, including relative, package, template-literal, and computed specifiers.
- Ordinary and Worker traversal retain separate ownership, so Worker-only modules continue through Worker-specific graph diagnostics and cleanup rules.
- Type-only edges and unreachable migration source remain excluded and cannot block a build.

### Compiler Boundary

- `ordinaryRuntimeDependencies()` is the single pre-codegen validator for ordinary runtime graph edges; downstream import rewriting remains a fail-closed assertion.
- This release validates whether a relative runtime edge resolves to exactly one TypeScript file. Whether an existing target exports a requested name remains deferred to the planned module-symbol graph.
- P0.3 adds no accepted source syntax, ProjectSession, export cache, public API, browser runtime, or generated capability bytes. P0.4 async native-handler invalidation is next.

### Validation

- `npm run check`, `npm test`, `npm run test:package`, and all 189 tests pass.
- Focused in-memory and build fixtures cover missing page imports, reachable helper imports, re-exports, relative/package/computed dynamic imports, type-only exclusion, unreachable exclusion, and absence of generated `.kudzu` paths.
- Existing Worker graph diagnostics, React/Router/Zustand migrations, keyed ownership, effects, navigation, and static-route zero-JavaScript behavior remain covered.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.30
```

## 0.8.29 - Symbol-aware descriptor discovery

Kudzu 0.8.29 completes P0.2 by moving native handler, effect, binding, and list descriptor decisions from identifier spelling onto the source-local binding index introduced in 0.8.28.

### Changed in 0.8.29

- Native handlers and effects discover state, setters, reducers, imports, captures, and nested snapshots by lexical reference identity when the complete callback belongs to the source index.
- Handler lowering consumes the same indexed identity used during discovery, so callback parameters and locals that shadow state, setters, reducers, imports, or captures remain untouched.
- Reactive conditionals, bindings, keyed-list evaluators, and list state rewrites distinguish outer state from same-named nested callback parameters.
- The command fast path accepts state and setter references only when they resolve outside the callback, and recognizes `console.log()` only when `console` is the actual browser global.
- Effect resource validation distinguishes real `IntersectionObserver`, `requestAnimationFrame()`, and `cancelAnimationFrame()` globals from shadowed application bindings and matches cleanup to the exact observer or frame declaration.

### Compiler Boundary

- The binding index now recognizes normalized and original TypeScript node boundaries and exposes whether it directly owns an AST node.
- Imported, specialized, or compiler-synthesized trees continue through the established conservative shadow walker rather than borrowing an unrelated source index.
- P0.2 changes no public API, accepted source syntax, ModuleIR shape, browser runtime, or generated capability contract. P0.3 graph failure diagnostics is next.

### Validation

- `npm run check`, `npm test`, `npm run test:package`, and all 187 tests pass.
- Focused tests cover shadowed imports, browser globals, state, setters, list parameters, JSON-safe HandlerIR/BindingIR round trips, and same-named effect resource cleanup.
- Existing Context actions, keyed component callbacks, React Router search parameters, native events, effects, Workers, navigation, and static-route zero-JavaScript behavior remain covered.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.29
```

## 0.8.28 - Source-local binding index

Kudzu 0.8.28 completes the first large-application compiler foundation by resolving source-local lexical bindings before descriptor discovery and lowering.

### Changed in 0.8.28

- A source-local binding index classifies value references as local declarations, parameters, imports, outer captures, known globals, or unresolved names with deterministic slots and source ranges.
- The index models module, function parameter/body, block, loop, catch, switch, class, computed method, namespace, import, destructuring, `var`, `let`, and `const` scopes without adding a TypeScript Program or cross-module graph.
- Reactive binding capture/import discovery uses lexical identity, so component locals named `document`, `location`, `history`, `navigator`, or `console` no longer become browser globals and shadowed callback parameters no longer become imports.
- Reactive binding lowering rewrites only the indexed occurrences that resolve to state or capture bindings. Same-named nested parameters remain local.
- Synthesized keyed expressions use the existing fail-safe path unless the complete expression can be indexed, preserving keyed row state and identity behavior.

### Performance And Architecture

- A focused 1,000-reference guard verifies one index construction followed by direct indexed lookups and reports construction/lookup timing without making a cross-machine performance claim.
- The index is constructed after ordered normalization and parent repair, once per compiled source. It adds no public API, browser runtime, client metadata, or JavaScript bytes.
- Native handler, effect, and remaining descriptor discovery still use the existing analysis path; symbol-aware migration of those consumers remains the next P0.2 scope.

### Validation

- `npm run check`, `npm run test:package`, and all 185 tests pass.
- Browser integration verifies shadowed browser-global names through initial HTML and reactive evaluator updates.
- React, Router, Zustand, keyed row, nested list, effect, Worker, navigation, and static-route zero-JavaScript behavior remain covered.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.28
```

## 0.8.27 - Large-application compiler roadmap

Kudzu 0.8.27 records the evidence-backed path from the current static-first compiler to large production applications without adding a React runtime, generic client framework, or speculative resource API.

### Changed in 0.8.27

- A reduced fixture from E2B Dashboard preserves a callback-shared terminal handle, asynchronous generation token, BFCache retention, resume, and discard cleanup as the first concrete Goal C resource-ownership boundary.
- Unsupported page-level mutable value refs now fail during source analysis with the source location and the existing effect-owned animation-frame exception instead of reaching the build-time DOM-ref runtime error.
- Goal C records independent WebSocket/SSE, shared request, and optimistic transaction candidates while explicitly withholding store, resource, query, cache, Provider, subscription, and scheduler APIs.
- The new large-application and AI-native execution plan audits the current compiler, IR, runtime, navigation, package, build, fixture, and benchmark boundaries and orders the next twelve independently verifiable PRs.
- The next implementation is fixed as a source-local binding index followed by symbol-aware descriptor discovery; ecosystem features cannot skip those semantic dependencies.

### Architecture Boundary

- Existing ComponentAnalysis, ModuleIR, RouteIR, CapabilityIR, complete HTML, direct DOM ownership, native navigation, and capability runtimes remain the incremental foundation.
- The plan generalizes symbol identity, semantic state operations, component/module dataflow, resource/range ownership, artifact references, code splitting, diagnostics, migration analysis, and application-scale evidence without introducing a browser component tree.
- React ecosystem support is classified as Native, Compiled, Migrated, Adapter, Partial, or Unsupported so package-specific knowledge can move behind a compatibility boundary instead of accumulating in the core compiler.

### Validation

- `npm run check`, `npm run test:package`, and all 176 tests pass.
- The E2B fixture remains an expected failure at its proven source boundary; no browser resource runtime or public API is emitted.
- Static-route zero JavaScript, existing animation-frame support, keyed-row diagnostics, setter-child diagnostics, and all current browser ownership behavior remain covered.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.27
```

## 0.8.26 - Goal B benchmark hardening

Kudzu 0.8.26 makes the retained Goal B optimizations reproducible and directly regression-tested without changing generated runtime behavior or authoring support.

### Changed in 0.8.26

- `benchmark:commerce` requires byte-identical candidate output by default; `EXPECTED_CHANGES` explicitly preserves historical comparisons with known artifact deltas.
- The standard suite verifies that exact route-entry sources transform once per build, distinct sources do not collide, and a new build owns a fresh transform map.
- List runtime generation tests retain the measured bulk-mount threshold, majority guards, nested/owner exclusions, and per-root fallback.
- The architecture packet now covers `0.8.25`, records Goal B baseline evidence and deliberate gaps, and closes the retained-experiment checklist.

### Performance Validation

- Seven alternating `v0.8.24` and current-tree commerce builds emitted 1,011 pages and 3,056 files with no changed deploy hash.
- The measured medians were 14,766.5 ms and 12,202.4 ms. This validates the maintained runner and release direction but is not attributed to one optimization because the revisions include all `0.8.25` compiler-boundary changes.
- No new runtime bytes, scheduler, persistent cache, retained tree, or public browser capability was added.

### Validation

- `npm run check`, `npm run test:package`, and all 175 tests pass.
- The exact-output commerce runner passed seven alternating 1,011-page builds.
- No accepted syntax, runtime behavior, DOM ownership, effect cleanup, or `create-kudzu` template changed.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.26
```

## 0.8.25 - Exact route-entry reuse

Kudzu 0.8.25 removes measured repeated esbuild work from large multi-route builds, strengthens compiler boundary validation, and makes package publication gates explicit without changing generated deploy bytes or browser behavior.

### Changed in 0.8.25

- Generated native, parameter, and effect route entries reuse one build-local esbuild result when their complete source is byte-identical after route-relative URLs are resolved.
- Normalization passes now declare an immutable-root contract and reject any result that is not a TypeScript `SourceFile`.
- Finalized ModuleIR rejects invalid local slots and dangling signal, handler, derived, keyed-parent, keyed-child, keyed-selector, and ownership references.
- CI covers the minimum Node 22 runtime and the Node 24 Chrome suite, while release jobs exercise the packed package and verify package, lockfile, tag, and registry versions.
- Missing `0.8.21`, `0.8.22`, and `0.8.23` release pages and their canonical sitemap entries are restored.

### Performance

- Seven alternating clean builds of the public 1,000-product, 1,011-page fixture measured 12,581.4 ms with exact-source reuse versus 13,851.0 ms with repeated transformation, a 9.17% improvement.
- Every deploy path and SHA-256 hash matched. The map is scoped to one build and only the three generated route-entry families; no persistent or generalized transform cache was added.
- Raw arrays, environment, fixture revision, methodology, and limitations are recorded in `PERFORMANCE.md`.

### Validation

- `npm run check`, `npm run test:package`, and all 174 tests pass.
- The packed-package smoke test installs the produced tarball into a temporary consumer, imports both public entry points, runs the packed CLI, and verifies generated HTML.
- The external 1,011-page benchmark produced byte-identical deploy manifests across both targets.
- No accepted syntax, public runtime API, VDOM, hydration, scheduler, retained browser component tree, or `create-kudzu` template change was added.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.25
```

## 0.8.24 - Measured Goal B optimizations

Kudzu 0.8.24 starts the architecture optimization Goal B with two benchmark-proven optimizations for large keyed restoration and large multi-route builds while preserving complete HTML, direct DOM ownership, and existing compiler output. This is distinct from the completed historical Worker capability milestone in `GOAL_B.md`.

### Changed in 0.8.24

- A maintained `npm run benchmark:keyed` fixture measures 2,000 keyed rows with row-local state, reactive slicing/search, bulk restoration, retained-heavy append, reversal, DOM identity, reset state, and restored handlers across fresh Chrome profiles.
- Top-level flat lists batch mount-hook discovery through their connected parent only when more than 32 additions dominate both the next list and parent children. Nested lists, shared containers, and small or retained-heavy additions keep per-root mounting.
- `applyNormalizationPasses()` repairs TypeScript parent pointers only after a pass returns a structurally changed `SourceFile`; validators and no-op passes no longer walk the complete AST again.
- A focused test proves changed normalization output has repaired parent links before the next pass runs.
- Goal B records identical generated route entries as the next measured esbuild-transform investigation; no cache or generalized build system was added without isolated evidence.

### Performance

- Twenty-one fresh Chrome profiles measured 2,000-row restoration at 21.1 ms versus 26.3 ms for `0.8.23`, a 19.77% improvement. A retained-heavy 33-row append showed no material change at 2.7 ms versus 2.6 ms.
- The keyed route adds 127 B raw / 35 B aggregate gzip JavaScript. Filter, reverse, and clean-build distributions establish no material regression.
- Twenty-one alternating clean builds of [`SimYunSup/kudzu-based-bench`](https://github.com/SimYunSup/kudzu-based-bench)'s 1,000-product, 1,011-page Kudzu fixture measured 6,266.5 ms versus 6,684.7 ms for `0.8.23`, a 6.26% improvement.
- Both commerce builds emitted the same 3,056 files. Only `assets/kudzu-list.js` changed for the independently measured runtime optimization; normalization changed no output bytes.
- Exact keyed worktree setup and the checked-in `benchmark:commerce` paired runner are documented in `PERFORMANCE.md` with raw arrays and limitations.

### Validation

- `npm run check` and all 172 tests pass, including the new normalization boundary check.
- Node 22 focused compiler checks and the maintained Worker benchmark pass.
- Chrome-backed keyed list, selector, row-hook, Worker ownership, and the new large keyed benchmark checks pass.
- Before release-content updates, the complete site plus representative list, keyed-row-hook, and navigation builds retained identical file lists; only `assets/kudzu-list.js` changed, and normalized `.kudzu` trees remained identical to `v0.8.23`.
- No accepted syntax, public API behavior, VDOM, hydration, scheduler, cache, retained browser component tree, or `create-kudzu` template change was added.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.24
```

## 0.8.23 - Source compiler boundary

Kudzu 0.8.23 completes the Goal A compiler foundation by moving source normalization, TSX semantic analysis, ModuleIR finalization, handler generation, and build-module generation behind one explicit no-write source compiler result.

### Changed in 0.8.23

- `compileSource()` returns a JSON-safe source result containing the project-relative build module, component analysis, ModuleIR, optional handler module, and imported assets without writing to `.kudzu` or `dist`.
- `createKudzuTransformer()` and all TypeScript AST feature analysis moved from `framework/build.mjs` to `framework/compiler/source-compiler.mjs`.
- Shared source resolution moved to `source-graph.mjs`; shared URL and filesystem path conversion moved to `path-helpers.mjs` and is reused by the development server.
- Worker graph emission is owned and exported directly by `worker-compiler.mjs`; the source result retains only JSON-safe Worker edges and rewritten source.
- `build.mjs` decreased from 3,732 to 744 lines and now coordinates discovery, source results, RouteIR, CapabilityIR, and artifact emission.

### Goal A boundary

- Source analysis consumes all AST-bearing state before returning its result. No `ts.Node`, `Map`, `Set`, function, closure, or Symbol crosses into build orchestration.
- `compileSource()` returns project-relative generated paths and client import roots. Existing absolute paths remain only in source-located diagnostics and are normalized when comparing detached worktrees.
- RouteIR v1 and CapabilityIR v1 remain unchanged, and `core.mjs` remains authoritative for complete HTML and browser ownership IDs.
- Goal B optimization remains deferred; `0.8.23` is the corrected Goal A completion baseline.
- No accepted syntax, public API behavior, runtime capability, VDOM, hydration, component rerender, or retained browser component tree was added.

### Validation

- The complete suite passes 171/171 tests, including a direct no-write, project-relative, JSON-round-trippable `compileSource()` boundary check.
- Node 22 type checks, the 135-page complete-site build, and all 171 tests pass.
- The complete site and eight representative binding, keyed-row, effect, Worker, parameter, navigation, config, and package-handler deploy trees are byte-identical to `v0.8.22`; their `.kudzu` trees match after normalizing only checkout-root source locations.
- An invalid reducer fixture retains the same source file, line, column, and diagnostic text.
- Worker and window graph files remain byte-identical. Seven interleaved clean Node 22 builds measured a 287.0 ms candidate median against 287.7 ms for `v0.8.22`; raw arrays and provenance are recorded in `PERFORMANCE.md`.
- `create-kudzu` remains 0.1.101 because its unchanged template already accepts `@kudzujs/core@^0.8.15`.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.23
```

## 0.8.22 - Versioned compiler foundation

Kudzu 0.8.22 versions the rendered route plan as RouteIR v1 and the pure capability projection as CapabilityIR v1 while source-local ModuleIR seams and focused artifact generators preserve existing output.

### Changed in 0.8.22

- The existing `renderPage().plan` is RouteIR v1 rather than a duplicated route representation.
- Route states add a deterministic route-local numeric `slot`; existing string `id` values remain authoritative browser/DOM identities and `name` remains readable development metadata.
- The existing pure capability manifest is CapabilityIR v1. Route and capability consumers reject unsupported versions.
- List, parameter, core, effect, binding, native, and navigation runtime generation moved from `build.mjs` into focused generator modules with narrow inputs and no filesystem ownership.
- Required authored-runtime source anchors fail closed instead of silently retaining stale branches.
- `build.mjs` decreased from 3,999 to 3,732 lines and now coordinates generator results and artifact emission rather than containing those feature semantics.

### Goal A boundary

- ModuleIR slots identify source-local compiler records; RouteIR state slots identify positions in one rendered plan; browser IDs continue to own DOM/runtime behavior. The namespaces are deliberately independent.
- `core.mjs` remains authoritative for complete HTML, route/layout IDs, conditions, keyed paths, effect lifetimes, and exact cleanup.
- CapabilityIR selects shared runtime families and branches; RouteIR and ModuleIR references retain route entries, handlers, and Workers. Static pages remain complete documents with zero JavaScript.
- Goal B optimization remains deferred; the final source compiler boundary and corrected Goal A completion baseline follow in `0.8.23`.
- No accepted syntax, public API behavior, runtime capability, VDOM, hydration, component rerender, or retained browser component tree was added.

### Validation

- The complete suite passes 170/170 tests, including RouteIR JSON round-trip and slots, CapabilityIR JSON round-trip/version rejection, fail-closed generator contracts, list/parameter/navigation generation, lifecycle cleanup, and development restoration by readable state name.
- `npm run check`, focused Node 22 compiler tests, and a Node 22 complete-site build pass.
- The complete site plus six representative binding, list, effect, Worker, runtime-parameter, and navigation deploy trees are byte-identical to `v0.8.21`; normalized RouteIR meaning is identical in all seven comparisons.
- Worker and window graph files remain byte-identical. Seven interleaved clean builds measured equal 250.1 ms medians; raw arrays and provenance are recorded in `PERFORMANCE.md`.
- Release-blocking architecture audits drove full IR schema validation, accurate reachability ownership, and fail-closed source contracts before publication.
- `create-kudzu` remains 0.1.101 because its unchanged template already accepts `@kudzujs/core@^0.8.15`.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.22
```

## 0.8.21 - Explicit effect ownership

Kudzu 0.8.21 completes the next Goal A source-analysis seam: every supported effect now registers deterministic JSON-safe setup, cleanup, dependency, ownership, source, and Worker-edge data before existing build-time rendering allocates concrete lifecycle IDs.

### Changed in 0.8.21

- EffectIR links setup to finalized HandlerIR and records cleanup, ordered signal and DerivedIR dependencies, subscriptions, dependency state snapshots, and keyed-item fields.
- Component and keyed ownership retain lexical component provenance and KeyedBlockIR slots, including specialized imported rows.
- Relative TypeScript Worker rewriting returns functional callback and edge results; rendered Worker emission derives only from EffectIR rather than a build-wide mutable reference array.
- Transformed effect calls consume the registered EffectIR dependency and ownership record before final setup HandlerIR slot resolution.
- Effect dependency classification and cleanup-owned browser resource validation moved to `compiler/effect-analysis.mjs`; transformer-wide component and keyed effect AST side tables were removed.
- Mixed direct and derived dependencies create DerivedIR only for derived expressions while preserving authored dependency order.

### Goal A boundary

- `core.mjs` and the existing route plan remain authoritative for concrete route/layout/conditional/keyed effect IDs, mounting, stale-write invalidation, and cleanup order; ModuleIR does not duplicate RouteIR.
- EffectIR owns source-analysis facts and Worker graph edges. Route-specific effect codegen continues to consume rendered descriptors without rediscovering TSX semantics.
- No accepted syntax, public API, browser capability, VDOM, hydration, component rerender, or retained browser component tree was added.
- Goal A continues with the `0.8.22` RouteIR, CapabilityIR, numeric-slot, and final architecture/output audit.

### Validation

- The complete suite passes 170/170 tests, including EffectIR JSON round-trip, mixed dependencies, imported keyed provenance, Worker rendered exclusion and `about:blank` replacement, conditional/navigation ownership, stale-write isolation, and cleanup.
- `npm run check`, focused Node 22 compiler tests, and a Node 22 complete-site build pass.
- Before release-content updates, the complete 135-page site plus `effect-dependencies`, `keyed-effects`, and `worker-effects` output trees were byte-identical to `v0.8.20`.
- Worker and window graph files remain byte-identical. Seven interleaved clean builds measured a 253.0 ms candidate median against 255.6 ms for `v0.8.20`; raw arrays and provenance are recorded in `PERFORMANCE.md`.
- A release-blocking architecture audit found no implementation or runtime-correctness blockers.
- `create-kudzu` remains 0.1.101 because its unchanged template already accepts `@kudzujs/core@^0.8.15`.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.21
```

## 0.8.20 - Explicit keyed ownership

Kudzu 0.8.20 completes the next Goal A source-analysis boundary: keyed collection sites now finalize into deterministic JSON-safe ownership records before the existing build-time renderer allocates DOM identity and lifecycle state.

### Changed in 0.8.20

- KeyedBlockIR records parent/child slots, collection signal or calculated binding, key/index policy, owner field, selector reference and states, source provenance, and static status.
- Recursive same-file and imported row expansion records every component-specialization slot, including stateless intermediate components.
- Row states and refs retain their specialization owner and declaration source.
- Command, native, effect, list-expression, list-conditional, and calculated-collection HandlerIR/BindingIR records link to their owning keyed block.
- Transformer-wide keyed value, condition, event, nested-list, effect, rendered-list, and alias AST side tables were removed; temporary AST stays inside immediate source-local validation and lowering.
- The existing route list descriptor now has an explicit TypeScript shape without changing its serialized data.

### Goal A boundary

- `core.mjs` remains authoritative for final list IDs, row key paths, route descriptors, complete HTML, SVG context, state/ref/effect allocation, and exact release.
- Effect setup, cleanup, dependency, Worker, and lifetime ownership remains on the existing path until EffectIR in `0.8.21`.
- No accepted syntax, public API, browser capability, VDOM, hydration, component rerender, or retained browser component tree was added.

### Validation

- The complete suite passes 168/168 tests, including deterministic KeyedBlockIR JSON round-trip and calculated, nested, recursive-component, selector, state, ref, handler, binding, effect, and SVG ownership.
- Before release-content updates, the complete site `dist` and seven representative keyed fixture output trees matched `v0.8.19`; detached-worktree roots were normalized only in existing `.kudzu` source strings.
- The keyed list runtime remains byte-identical at 21,831 B raw / 6,930 B gzip. A same-volume 21-run interleaved comparison measured a 0.52% lower candidate median; raw arrays and provenance are recorded in `PERFORMANCE.md`.
- `create-kudzu` remains 0.1.101 because its unchanged template already accepts `@kudzujs/core@^0.8.15`.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.20
```

## 0.8.19 - Handler, binding, and derived IR

Kudzu 0.8.19 completes the next Goal A source-analysis boundary: native callbacks, reactive bindings, list evaluators, imports, and pure derived expressions now finalize into JSON-safe ModuleIR before mechanical artifact codegen.

### Changed in 0.8.19

- Native and effect callback exports retain explicit roles, signals, setters, captures, snapshot policy, imports, source ranges, and finalized export source in HandlerIR.
- Reactive bindings, list expressions, and list condition evaluators retain explicit states, captures, parameters, imports, and deterministic module-export slots in BindingIR.
- Rendered list selectors and derived effect dependencies use the existing tagged collection-expression language as canonical DerivedIR; transformed build source reads back the registered records.
- Reducer, Context, Zustand, package-import, nested snapshot, and scope semantics finish lowering while source AST and diagnostics are still available.
- `handler-codegen.mjs` imports no TypeScript or AST helpers. It renders the finalized ordered imports and concatenates generated HandlerIR/BindingIR export source.
- The previous semantic artifact arrays containing callback/expression AST, `Map`, and `Set` values were deleted. They remain only inside the source-local session until finalization and do not cross the IR boundary.

### Goal A boundary

- Effect lifetime, cleanup, dependencies, Worker edges, and ownership remain on the existing path until EffectIR in `0.8.21`; only their generated callback exports join HandlerIR now.
- Keyed DOM ownership remains on the existing path until KeyedBlockIR in `0.8.20`; list evaluators and pure selectors are explicit without moving key-path ownership early.
- `core.mjs` remains authoritative for complete HTML, final route/layout state IDs, and the serializable route plan.
- No accepted syntax, public API, runtime capability, VDOM, hydration, component rerender, or retained browser component tree was added.

### Validation

- The complete suite passes 167/167 tests, including ModuleIR JSON round-trip, command-only exclusion, native async handlers, bindings, package imports, reducer, Context, Zustand, list-derived, and effect-derived contracts.
- Before release-content updates, the complete site `dist` and nine representative fixture output trees matched `v0.8.18`; detached-worktree roots were normalized only in existing `.kudzu` diagnostic strings.
- Worker and window graphs remain byte-identical. A same-volume 21-run interleaved comparison measured a 0.32% lower candidate median; raw arrays, file lists, and environment are recorded in `PERFORMANCE.md`.
- `create-kudzu` remains 0.1.101 because its unchanged template already accepts `@kudzujs/core@^0.8.15`.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.19
```

## 0.8.18 - Explicit component ownership

Kudzu 0.8.18 completes the next Goal A source-analysis seam: state, setters, props, refs, IDs, and supported component specializations now have one ordered JSON-safe ownership result without changing final route allocation or deploy behavior.

### Changed in 0.8.18

- Every compiled non-Worker source retains component analysis alongside its transformed build module and optional handler module; Worker graphs keep their existing dedicated result.
- Lexical owners record ordered state and setter slots, destructured prop shape, object refs, deterministic IDs, and honest source ranges.
- Specialized calls record supplied/defaulted props, generated state/ref/ID ownership, and direct links to parent, reducer, custom-hook, or Context signals.
- Command IR resolves owner identity per state command instead of assigning one setter-map scope to an entire handler. Mixed parent/child and nested keyed commands remain distinct.
- Context consumer signals point to a stable Provider source owner; repeated imported and structural specializations retain independent compile-time ownership.
- AST `WeakMap` indexes remain private to immediate source rewriting. They do not cross the JSON-safe source result or become a runtime component model.

### Goal A boundary

- `core.mjs` still executes transformed components at build time and allocates final route/layout state, ref, ID, conditional, and keyed ownership in the same order.
- Initial values, browser state IDs, complete HTML, and the serializable route plan remain authoritative runtime inputs; the component result does not duplicate them.
- HandlerIR, BindingIR, and DerivedIR are the planned `0.8.19` seam. KeyedBlockIR and EffectIR remain on their existing paths until `0.8.20` and `0.8.21`.
- No accepted syntax, public API, VDOM, hydration, component rerender, or retained browser component tree was added.

### Validation

- The complete suite passes 167/167 tests, including JSON round-trip, per-signal owner, repeated/conditional/imported state, setter adapter, ref, ID, Context, reducer, and nested keyed ownership contracts.
- Before release-content updates, the complete `dist` and `.kudzu` trees were byte-identical to `v0.8.17`.
- Worker and window graphs remain byte-identical. A same-volume 21-run interleaved comparison measured a 2.43% candidate median difference, below the 5% architecture gate; raw arrays and environment are recorded in `PERFORMANCE.md`.
- `create-kudzu` remains 0.1.101 because its unchanged template already accepts `@kudzujs/core@^0.8.15`.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.18
```

## 0.8.17 - Command ModuleIR

Kudzu 0.8.17 lands the first real Goal A vertical slice: supported command handlers are recognized as plain JSON-safe data, registered in a sparse per-source ModuleIR, and lowered back through focused source codegen without changing deploy output.

### Changed in 0.8.17

- Direct setter arithmetic, functional setter arithmetic, primitive setter values, and state logging now produce plain Command IR instead of generated TypeScript array nodes during analysis.
- ModuleIR assigns deterministic numeric signal and handler slots while retaining readable state names, lexical state-owner keys, and original source ranges when they exist.
- Command codegen consumes only ModuleIR signal and handler data to reconstruct the existing `__kBehavior()` call; it performs no source analysis.
- Signed literals preserve unary-plus and negative-zero source semantics through JSON-safe syntax metadata. Non-finite numeric forms stay on the existing generic handler path.
- Same-named states in independent component owners receive distinct IR slots, while nested handlers sharing one setter environment reuse the same signal identity.
- Synthetic specialized handlers omit invented source positions; imported/original handlers retain normalized repository-relative source provenance.

### Goal A boundary

- The first active ModuleIR slice contains lexical signals and command handlers only. `core.mjs` remains authoritative for initial values, final route/layout state IDs, complete HTML, and the serializable route plan.
- State/props/ref/component specialization is the planned `0.8.18` seam. Bindings, derived values, keyed blocks, and effects remain on their existing paths until their own explicit results replace AST side tables.
- No VDOM, hydration, component rerender, runtime component tree, public API, or accepted syntax was added.

### Validation

- The complete suite passes 166/166 tests, including JSON round-trip, numeric edge, lexical owner, command codegen, specialized-component, and existing generic-handler contracts.
- Before release-content updates, the unchanged source site `dist`, Counter build module, route plan, and command runtime were byte-identical to `v0.8.16`; the final release adds only its expected version, homepage, documentation, and release-page content.
- The tracked Worker and window graphs remain byte-identical. A same-volume 21-run comparison found no build regression; raw arrays and environment are recorded in `PERFORMANCE.md`.
- `create-kudzu` remains 0.1.101 because its unchanged template already accepts `@kudzujs/core@^0.8.15`.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.17
```

## 0.8.16 - Compiler analysis boundaries

Kudzu 0.8.16 continues the behavior-preserving compiler decomposition: source-local descriptors, the pure collection language, command fast paths, reduced Zustand migration, and route capability projection now have explicit ownership outside build orchestration.

### Changed in 0.8.16

- One descriptor session owns deterministic native-handler, effect, reactive-binding, list-evaluator, and client-import registration for each source module.
- Collection roots, aliases, imported transforms, selector pipelines, and pure expression IR are shared directly by React migration, reactive JSX, effects, and keyed-list discovery.
- Direct setter arithmetic and literals remain compact command descriptors instead of becoming generic browser handler functions.
- Reduced Zustand store analysis and normalization now share one focused compiler pass while retaining the existing accepted and rejected migration boundary.
- Rendered route plans project through one pure capability manifest before runtime specialization and artifact emission.
- Route capability metadata is keyed by route identity, and effect descriptor registry ownership remains private to the source descriptor session.

### Architecture continuation

- `docs/next-architecture` records the current compiler responsibility map, Goal A through D decisions, the `0.8.17` through `0.8.22` Goal A sequence, version policy, and performance gates.
- Goal A proceeds with a sparse JSON-safe ModuleIR and one Counter command vertical slice next; it does not add a VDOM, hydration, component rerender, store/resource runtime, router, or React island.
- Component specialization, keyed-list ownership, and effect analysis remain in the main transformer until their AST-identity side tables can be replaced by explicit results rather than hidden behind large context objects.

### Validation

- `build.mjs` is 3,837 lines, down from 4,351 in 0.8.15, while retaining build orchestration and the intentionally coupled semantic transformer.
- The complete suite passes 163/163 tests, including focused descriptor, collection IR, command, Zustand, and capability-manifest contracts.
- A 21-run round-robin comparison on the same Apple M3 temp volume retained exact Worker and window graph bytes. The `0.8.16` 816.5 ms median was 3.75% above the `0.8.15` 787.0 ms baseline with overlapping distributions, below the 5% architecture gate; raw arrays and environment are recorded in `PERFORMANCE.md`.
- `create-kudzu` remains 0.1.101 because its template already accepts `@kudzujs/core@^0.8.15` and did not change.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.16
```

## 0.8.15 - Compiler architecture

Kudzu 0.8.15 makes the compiler's actual architecture explicit in source and public documentation: React-shaped TSX is normalized, analyzed into capability descriptors, and emitted as complete HTML plus route-specific ESM.

### Changed in 0.8.15

- `build.mjs` now owns build orchestration while focused compiler modules own shared AST scope analysis, ordered normalization, React and React Router migration, browser-signal and resource-lifecycle passes, Worker graphs, and effect/handler code generation.
- The duplicated page/imported-source normalization sequence is one ordered pipeline that restores TypeScript AST parent pointers after every pass.
- Private custom-hook timer metadata returns explicitly from its pass instead of relying on a module-global `WeakMap` keyed by transformed AST identity.
- Worker validation, relative graph checks, content-hashed emission, and placeholder rewriting share one compiler boundary while final rendered-effect gating remains in build orchestration.
- Effect, native-handler, reactive-binding, and keyed-list evaluator generation consume analyzed descriptors without participating in source analysis.
- The public homepage, README, and web documentation now describe Kudzu as a compiler that treats supported React-shaped TSX as input rather than as a browser runtime model.

### Fixed in 0.8.15

- Existing-project installation now states the Node.js 22 requirement and required package scripts.
- The generator package lock and generated core dependency now match the published package versions.
- The missing 0.8.2 release page is restored and release routes are included in the sitemap without replacing their page metadata.
- Documentation tables, code blocks, callouts, navigation, and long inline code remain bounded at a 390px viewport.
- Package-import handler guidance, serializable array-state guidance, benchmark provenance, and media-query external-store wording now agree with source and tests.
- Dedicated AST helper and normalization tests raise the complete suite to 153 tests.

### Boundary

This release does not broaden the accepted React-shaped syntax or add browser runtime capabilities. The main transformer still owns tightly coupled component, state, collection, and ownership analysis; future extraction should follow proven input/output seams rather than create directory structure without reducing coupling.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.15
```

## 0.8.14 - Localized blog migration

Kudzu 0.8.14 proves a localized MDX blog and continuous imperative canvas can migrate without React, request-time i18n, eval, or a canvas runtime.

### New in 0.8.14

- Build-known MDX emits complete static article HTML without `eval()` or `new Function()`.
- Locale-prefixed `/ko` and `/en` routes build through `getStaticPaths()`, and relative Link replacements automatically prefix native hrefs from the build-known locale.
- The root route selects a stored locale or reads `navigator.languages`, then preserves query and hash through native `location.replace()`.
- MDX copy blocks and tabs compile through existing clipboard, state, binding, and conditional capabilities.
- One `null`-initialized canvas ref may feed an inline effect whose local state survives recursive animation frames, visibility changes, and native input listeners.
- Bare `IntersectionObserver` and `performance` remain browser globals in route-specific effect ESM.
- Static sibling routes remain complete zero-JavaScript HTML.

### Fixed in 0.8.14

- Effect-owned `IntersectionObserver` instances must disconnect in cleanup.
- Local animation-frame handles assigned by effects must be cancelled in cleanup.
- The complete suite passes 151/151 tests.

### Boundary

This release does not execute `next-intl`, add request-time `Accept-Language` negotiation, general mutable refs, callbacks shared across effects or handlers, a canvas runtime, or arbitrary MDX component execution. Request-time locale redirects remain host/edge configuration; resource-private drawing state and listeners stay inside one owning effect.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.14
```

## 0.8.13 - Browser capability migration

Kudzu 0.8.13 proves browser-owned migration paths from Memos, Excalidraw, and Cal.com without adding React, general external-store compatibility, or browser capability runtimes.

### New in 0.8.13

- Memos-shaped scroll spies retain an effect-owned `useRef(0)` animation-frame handle with burst coalescing, exact cleanup, smooth navigation, and active-heading ARIA.
- Excalidraw-shaped `"share" in navigator` conditions emit false static fallback and mount Web Share DOM and handlers only in supporting browsers.
- Cal.com-shaped static `useSyncExternalStore` media queries emit desktop-first HTML and lower matching `change` subscriptions into owned effects.
- Direct Web Share and clipboard actions preserve application-owned success and failure state without package adapters.
- Static sibling routes remain complete zero-JavaScript HTML for every migration fixture.

### Fixed in 0.8.13

- Build-time Node `navigator` availability can no longer permanently fold browser capability UI to the wrong branch.
- Optimized state-select text bindings now register the same direct state commit path as optimized attributes.
- Animation-frame refs reject aliases, shadowed bindings, inverted guards, indirect reset/cancellation, repeated scheduling, and missing cleanup with source locations.
- The complete suite passes 149/149 tests.

### Boundary

This release does not add general mutable refs, external stores, media hooks, browser-expression rendering, animation scheduling, collaboration transport, QR generation, or React package execution. Dynamic capability names, `navigator.canShare()`, parameterized/imported media hooks, dynamic queries, and arbitrary store snapshots remain source migration work.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.13
```

## 0.8.12 - Static icon migration

Kudzu 0.8.12 proves a source migration path from Lucide React-shaped icon usage to accessible static SVG without a package factory or browser runtime.

### New in 0.8.12

- Used icons move into relative TSX components with direct intrinsic SVG roots and familiar size, stroke, class, fill, ARIA, and title props.
- Meaningful icons retain explicit roles and titles, while decorative icons remain hidden from assistive technology.
- React-shaped SVG presentation attributes normalize to native output and complete icon routes ship zero JavaScript.
- Unreachable icon modules are excluded from compilation instead of becoming deploy artifacts.
- Public documentation records the migration recipe and its deliberate package boundary.

### Fixed in 0.8.12

- Handler emission now follows references in the final route plan and HTML, removing evaluator modules left behind by build-folded component conditions while preserving list-expression evaluators.
- The complete suite passes 143/143 tests.

### Boundary

This release does not execute `lucide-react`. Dynamic icon lookup, `createLucideIcon()`, package-owned factories, and a generic icon runtime remain unsupported source migration work.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.12
```

## 0.8.11 - Stale-safe data migration

Kudzu 0.8.11 proves source migration paths for TanStack Query-shaped data and React Hook Form-shaped forms while strengthening dependency-effect stale-write isolation.

### New in 0.8.11

- Build-known query data moves to async pages and emits complete zero-JavaScript HTML.
- Browser-only query data uses one dependency effect with application-owned loading, error, result, and primitive refetch state.
- Superseded unowned dependency effects invalidate their invocation before cleanup, so late promise or fetch setters cannot overwrite newer state.
- A deterministic Chrome race verifies that a fast refetch remains visible after a delayed prior response arrives, followed by HTTP failure and recovery.
- React Hook Form-shaped signup source migrates to native controls, constraint validation, `FormData`, one async submit handler, accessible server errors, and retained uncontrolled values.
- Static sibling routes remain JavaScript-free, with no TanStack Query or React Hook Form runtime in deploy output.

### Fixed in 0.8.11

- Mobile documentation now uses a true 100% layout wrapper with explicit inner gutters instead of a reduced outer width.
- The complete suite passes 142/142 tests.

### Boundary

This release does not execute TanStack Query or React Hook Form. Query clients, Providers, caches, retries, deduplication, optimistic cache updates, query-key arrays, Suspense, controllers, watchers, resolvers, and dynamic field registration remain source migration work.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.11
```

## 0.8.10 - Native dialog migration

Kudzu 0.8.10 proves a source migration path from a shadcn/Radix-shaped dialog to the native `<dialog>` element without adding package compatibility runtime.

### New in 0.8.10

- A reduced migration fixture preserves a relative `forwardRef` component, props, children, object refs, and ordinary JSX event handlers.
- Package-owned Portal and Context behavior becomes native `showModal()`, `close()`, and cancel handling.
- Complete accessible dialog markup is pre-rendered while route output includes only the `click` and `cancel` events it uses.
- Chrome coverage verifies modal top-layer behavior, initial focus, confirm and cancel paths, and explicit trigger-focus restoration.
- Public documentation now includes the migration recipe and its deliberate library boundary.

### Fixed in 0.8.10

- Mobile documentation code blocks stay within the content grid and scroll horizontally instead of widening the viewport.
- Browser tests allow slower CI Chrome startup and report process timeouts directly instead of failing later against empty DOM output.
- The complete suite passes 140/140 tests.

### Boundary

This release does not execute Radix or arbitrary React UI packages. `Portal`, `asChild`/`Slot`, element cloning, and arbitrary compound-component Context must be removed during source migration. Applications remain responsible for dialog labeling and explicit focus restoration.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.10
```

## 0.8.9 - Context-backed CRUD actions

Kudzu 0.8.9 specializes state-backed actions exposed through one conventional Context Provider and relative custom hook.

### New in 0.8.9

- A relative zero-argument custom hook may directly return `useContext(ContextIdentifier)` from one local or named relative Context module.
- One Provider may expose direct shorthand `useState` pairs and synchronous actions that capture only those exposed pairs.
- Consumers may select state and actions across ordinary component boundaries; direct action calls inline into existing route handler ESM and concrete state operations.
- CRUD actions over object arrays compose with keyed rows, reactive selection, conditional editors, and guarded local storage effects in the React Notes migration.
- Unsupported private captures, hidden state dependencies, indirect action references, dynamic Provider values, multiple Providers, and consumer binding collisions fail with source diagnostics.
- Static sibling routes remain JavaScript-free. No action function, Context runtime, Provider tree, callback registry, VDOM, or hydration is emitted.
- The complete suite passes 139/139 tests, including Chrome coverage for create, rename, select, and delete behavior.

### Boundary

The hook must directly return `useContext(ContextIdentifier)`. The Context and exactly one Provider must be declared together in one local or named relative module, and its value must be one direct shorthand object. Actions must be synchronous, called directly in intrinsic handlers, and capture only exposed Provider state pairs.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.9
```

## 0.8.8 - Conditional keyed map roots

Kudzu 0.8.8 compiles ordinary expression-bodied conditional keyed maps through the existing pure collection selector path.

### New in 0.8.8

- One-parameter keyed maps may return `condition && <Row />` or `condition ? <Row /> : null`.
- Top-level conditions may combine the current item with direct primitive parent state; nested maps support item-only conditions.
- Omitted rows own no DOM or hooks. True-to-false transitions release row state, effects, and refs; re-entry creates fresh ownership.
- Retained siblings preserve keyed DOM identity through condition changes, insertion, and reorder.
- Same-file and relative row components remain compiler-specialized before the existing list runtime receives the normalized filter.
- Imported build-known item-only conditions still fold to complete zero-JavaScript HTML.
- The React Notes migration restores its ordinary `notes.map(note => activeId === note.id && <Editor />)` source shape.
- Map indexes, alternate JSX fallbacks, block-bodied conditional maps, arbitrary captures, and impure predicates remain diagnosed.
- The complete suite passes 134/134 tests.

### Boundary

Conditional map callbacks must be synchronous expression arrows with exactly one item parameter. Indexes are rejected because implicit filtering changes their meaning. The feature adds no runtime capability, VDOM, hydration, or component rerenderer.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.8
```

## 0.8.7 - Reactive keyed row selection

Kudzu 0.8.7 lets a flat keyed row combine its current item or index with direct primitive parent state in pure text and attribute expressions.

### New in 0.8.7

- Selected-row classes, `aria-current`, `aria-selected`, and similar pure expressions update directly after parent-state commits.
- Retained rows reevaluate only their expression text and attributes; list structure, handlers, and DOM identity remain untouched.
- Initial static HTML evaluates the same expression with build-time state values.
- Calculated SVG coverage verifies focus, Space, click, insertion, reorder, latest handlers, selected classes, ARIA state, and retained node identity.
- A React Notes migration restores its ordinary `activeId === note.id` selected-row source without imperative DOM code.
- Object/array parent state, arbitrary captures, nested-row parent state, structural conditions, mutation, and arbitrary calls remain diagnosed.
- The complete suite passes 134/134 tests.

### Boundary

This support is limited to pure flat keyed-row text and attribute expressions over the current item/index plus direct primitive parent state. It adds no component rerenderer, VDOM, hydration, or general capture runtime.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.7
```

## 0.8.6 - Responsive list reversals

Kudzu 0.8.6 fixes stale keyed-list bookkeeping after reverse and one-item removal fast paths.

### Fixed in 0.8.6

- Reverse fast paths now store the latest logical item order after moving existing keyed DOM nodes.
- One-item removal fast paths update the same baseline before subsequent list actions.
- Repeated reverse clicks apply on the next microtask instead of requiring another delayed interaction.
- Existing keyed rows retain DOM identity and uncontrolled input values through every reorder.
- Chrome coverage verifies `3,2,1 → 1,2,3 → 3,2,1` across rapid actions, and the complete suite passes 134/134 tests.

### Boundary

This is a bookkeeping correction in the existing keyed-list runtime. It adds no list capability, VDOM, hydration, or component runtime.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.6
```

## 0.8.5 - Owned timer actions

Kudzu 0.8.5 compiles one proven private timeout ref pattern from a returned relative custom-hook action into existing state and effect ownership.

### New in 0.8.5

- One directly returned relative custom-hook callback may own one `useRef<number | null>(null)`, directly clear its previous timeout, and assign a numeric-literal-delay `setTimeout()` whose callback updates hook state.
- One empty-dependency effect directly clears the latest timer on cleanup. Conditional unmount cancels pending work, and remount creates fresh ownership.
- The compiler lowers the private ref to a collision-free hidden state slot shared by existing native-handler and effect contexts; no timer scheduler or runtime is added.
- Named, default-arrow, and relative re-export hook forms retain the same specialization and independent timer identities.
- Browser coverage verifies replacement, latest-only firing, unmount cancellation, and fresh remount. Dynamic delays fail with source diagnostics.
- Static siblings remain JavaScript-free, and the complete suite passes 134/134 tests.

### Boundary

The hook may own one private timeout ref with one direct returned callback, one literal delay, and one direct cleanup effect. Multiple refs, aliases, dynamic delays, intervals, keyed ownership, indirect callbacks, and arbitrary timed graphs remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.5
```

## 0.8.4 - Browser-native handlers

Kudzu 0.8.4 fixes named event handlers that use standard browser globals during real React application migrations.

### New in 0.8.4

- Named and inline event handlers keep `localStorage`, `FileReader`, and `alert` in route-specific browser ESM instead of serializing them as component captures during static rendering.
- FrugalHQ backup export, file import, and reset handlers now build without evaluating browser-only globals in Node.
- Browser regression coverage verifies that the globals remain absent from SSR capture scope and resolve normally after a real click.
- The fix adds no runtime, shared bytes, hydration, or browser component tree.
- The complete suite passes 133/133 tests.

### Boundary

Application-owned handler captures must still be JSON-safe. This release only corrects classification of the proven standard browser globals; it does not execute browser APIs during static rendering or add arbitrary callback support.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.4
```

## 0.8.3 - Native interaction composition

Kudzu 0.8.3 characterizes ordinary clipboard, debounce, and accessible SVG point interactions through existing route-specific capabilities instead of dedicated browser runtimes.

### New in 0.8.3

- Direct async handlers and directly returned relative custom-hook callbacks may call native `navigator.clipboard.writeText()` while application state owns success and permission-failure feedback.
- Dependency effects may own debounced synchronization with `setTimeout()` and directly returned `clearTimeout()` cleanup; dependency changes and conditional unmount cancel pending work.
- Calculated keyed SVG points may use focus, click, Space, and Enter handlers to update parent state rendered in an external accessible HTML tooltip.
- Retained SVG rows preserve DOM identity and read the latest point labels after recalculation and reorder.
- Clipboard, timer, and chart-specific runtimes remain absent, and unaffected static sibling routes continue to ship zero JavaScript.
- The complete suite passes 133/133 tests with focused Chrome coverage for clipboard success/failure, latest-only debounce, unmount cleanup, fresh remount, accessible tooltip input, and retained SVG identity.

### Boundary

Debounce requires explicit effect ownership and direct cleanup. Private timer refs, unowned delayed event writes, intervals, arbitrary callback graphs, keyed-item SVG conditions, nested calculated SVG lists, and chart runtimes remain unsupported until a reduced migration fixture proves they are necessary.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.3
```

## 0.8.2 - Calculated keyed collections

Kudzu 0.8.2 lets one direct array field from a synchronous relative calculation result drive an intrinsic keyed list, preserving static HTML and existing DOM ownership while improving list and navigation hot paths.

### New in 0.8.2

- A top-level `const result = calculate(state)` may feed `result.items.map(...)` when the relative synchronous helper returns a JSON-safe array field.
- Route-specific evaluator ESM refreshes a compiler-owned array anchor after source-state commits; the existing keyed reconciler retains keys, current handlers, and SVG namespaces.
- Initial structural rows hydrate list bookkeeping without repeating DOM writes, retained direct attributes skip redundant DOM reads, and stable-list fallback avoids duplicate validation.
- Immutable local filter sources with unused ordinary `useState` setters use the existing static-filter restoration path while indirect custom-hook and reducer mutation paths remain dynamic.
- Required route modules emit `modulepreload` hints, and navigation prefetch resolves validated destination capabilities before commit while preserving complete-document fallback and cleanup ordering.
- Navigation prefetch safely ignores focus and pointer targets outside anchors.
- Calculated collection fixtures verify insert, reorder, removal, retained identity, latest handlers, scalar bindings, SVG namespace, and zero JavaScript on unaffected static routes.
- The complete suite passes 133/133 tests, and the FIRE migration retains all chart nodes and acceptance behavior.

### Boundary

The calculation must be one top-level immutable result from a synchronous relative TypeScript function, and the consumed field must remain a JSON-safe array. Indirect result aliases, dynamic fields, nested calculated SVG lists, package calculations, and asynchronous helpers remain unsupported. Static-filter specialization applies only when an ordinary local setter is provably unused; lifecycle-bearing and indirectly mutable collections retain the general path.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.2
```

## 0.8.1 - Custom-hook reset actions

Kudzu 0.8.1 compiles direct multi-state reset callbacks returned by relative custom hooks into one existing behavior command, keeping conventional hook ownership without adding a callback runtime.

### New in 0.8.1

- Returned custom-hook callbacks may reset their exposed state/setter pairs to direct string, number, negative-number, boolean, or `null` literals in one batched commit.
- Imported callback literals are synthesized before command emission, fixing source-range corruption when optimized behavior commands originate in another module.
- The FIRE Standard calculator now owns its twelve-field reset inside `useStandardParams()`; existing dependency effects update URL parameters and local storage after the same commit.
- A React/Vite migration fixture verifies exact optimized command output plus browser updates for multiple reset values.
- Static routes and routes without reset actions add no JavaScript or runtime capability.

### Boundary

Reset callbacks may capture only directly returned state/setter pairs and use direct literal setter calls. Private defaults, helper-indirect setters, dynamic values, timers, clipboard work, aliases, and arbitrary callback graphs remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.1
```

## 0.8.0 - URL-backed custom hooks

Kudzu 0.8.0 migrates practical relative React custom hooks that combine local state, effects, direct actions, writable URL search parameters, and guarded browser storage while preserving static HTML and route-specific capabilities.

### New in 0.8.0

- Named or default zero-argument custom hooks imported from relative TypeScript modules can expose direct shorthand `useState` value/setter pairs and callbacks that capture those states.
- React Router `useSearchParams()` accepts a top-level `[params, setParams]` tuple. Direct browser callbacks may pass one synchronous inline updater and optionally exactly `{ replace: true }`.
- Query writes use native `URLSearchParams` and History APIs, immediately recommit affected route signals, and follow browser `popstate` without an SPA router.
- Custom-hook mount and dependency effects can restore validated values from `localStorage`, persist subsequent state, and keep deterministic build-time fallbacks.
- Page entries now define the compiled TypeScript graph, so unreachable migration modules no longer block a build while reachable invalid imports retain diagnostics.
- Direct maps over imported immutable JSON-safe arrays fold to static HTML; relative calculation helpers can drive direct reactive result fields through route binding ESM.
- Package imports referenced directly inside JSX event handlers erase from build modules and bundle only into route handlers, enabling ExcelJS export without package execution during rendering.
- FIRE migration validation covers all fourteen routes, production Tailwind/Inter assets, URL and storage restoration, reset, presets, native SVG charts, Quiz and keyed Debt flows, and a real Excel workbook buffer.
- Static sibling routes continue to ship no JavaScript; React, React Router, hydration, a VDOM, and a browser hook dispatcher remain absent.

### Boundary

Custom hooks must be synchronous zero-argument relative imports with one final direct shorthand object return. Caller destructuring cannot use aliases, defaults, or rest. Writable search parameters require direct inline updater callbacks. Relative calculation results require direct static field reads. Package imports must be referenced directly inside intrinsic JSX event callbacks. Dynamic query reads, direct-value setters, arbitrary options, mutable value refs, generic reactive objects, calculated collection fields, helper-indirect package use, and callback graphs with private captures remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.8.0
```

## 0.7.30 - Reactive number formatting

Kudzu 0.7.30 supports fixed-locale `Intl.NumberFormat` display chains in reactive JSX locals, restoring conventional comma-formatted controlled inputs while preserving narrow render-call validation.

### New in 0.7.30

- Reactive text and attributes accept `new Intl.NumberFormat("literal").format(Math.round(expression))` over supported state-derived primitive expressions.
- Initial HTML is formatted during the build and existing binding ESM reevaluates the same native expression after state changes.
- No collection selector opcode, shared formatting runtime, hydration, or browser component instance is added.
- Locale values must be direct string literals; dynamic locales and options remain unsupported.
- Optional calls, aliases, shadowed `Intl` or `Math`, arbitrary constructors, and other render calls retain source diagnostics.
- A migration-derived FIRE `CurrencyInput` restores `100,000` annual and `8,333` monthly display while preserving annualized state updates.
- The complete suite passes 123/123 tests, including emitted evaluator and invalid dynamic-locale coverage.

### Boundary

This is display formatting only. The accepted expression requires one static locale and exactly `Math.round(expression)` as the format argument. Collection selectors and effect dependency expressions keep their existing pure expression language.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.30
```

## 0.7.29 - Hermetic TypeScript checks

Kudzu 0.7.29 makes project and migration-fixture typechecks independent of unrelated ambient types and package declarations installed in ancestor directories.

### New in 0.7.29

- The root TypeScript configuration declares an empty ambient `types` set instead of scanning every visible ancestor `node_modules/@types` directory.
- `create-kudzu` emits the same isolated TypeScript configuration for new projects.
- Migration fixture checks skip third-party declaration bodies while continuing to typecheck fixture TS and TSX against Kudzu's reduced declarations.
- A clean `npm ci` checkout nested below conflicting `@types/minimatch`, React, and React Router installations now passes `npm run check`.
- The complete suite continues to pass 122/122 tests.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.29
```

## 0.7.28 - Nested component specialization

Kudzu 0.7.28 recursively specializes components rendered inside setter-adapter children, allowing conventional optional UI such as an imported hookful Tooltip to remain declarative without adding a browser component runtime.

### New in 0.7.28

- Setter-adapter children may recursively render synchronous same-file or relative-imported components.
- Nested component props, defaults, JSX children, static assets, handlers, and relative TypeScript imports reuse the existing call-site specialization path.
- Nested `useState()`, `useId()`, `useRef()`, and supported effects join the outer generated owner on unconditional or statically truthy paths.
- Literal `&&` and ternary conditions fold before specialization, so omitted and false optional components allocate no hooks or browser capabilities.
- Recursive component cycles, namespace/package components, and unresolved component imports retain source diagnostics.
- Hookful nested components on dynamic paths fail instead of receiving incorrect unconditional ownership.
- Setter callbacks cannot cross a second component boundary.
- A migration-derived FIRE `AgeInput` now restores its imported hookful `Tooltip`, including generated ARIA identity and hover/focus state.
- The complete suite passes 122/122 tests with Chrome coverage for nested tooltip state, omitted optional UI, and existing parent/child lifecycle behavior.

### Boundary

Nested hooks are accepted only when the nested component is unconditional or guarded by a statically truthy literal after outer prop substitution. Dynamic conditional hook ownership and forwarding the setter through another component remain unsupported. Components still erase to intrinsic HTML and route-specific capabilities; React is never emitted or executed.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.28
```

## 0.7.27 - Stateful component migration

Kudzu 0.7.27 lets ordinary setter-adapter components keep their local hooks and derived render values while compiling them into static HTML plus existing route-specific capabilities, not a browser component runtime.

### New in 0.7.27

- Same-file and relative-imported children receiving one supported setter callback may own multiple directly serializable `useState()` values.
- A child string draft may initialize from one direct primitive state prop through zero-argument `.toString()`, covering conventional controlled age and numeric inputs.
- Setter-adapter children may use deterministic build-time `useId()` values and `null`-initialized object refs.
- Supported child effects reuse existing route ESM, dependency comparison, cleanup, conditional ownership, and stale-work isolation.
- Conditional removal deletes child state, resolves refs to `null`, and runs cleanup; remount creates fresh ownership and prop dependency effects synchronize drafts to the latest parent value.
- Inline and simple `const` parent callbacks continue to specialize into the generated child helper instead of becoming serialized function captures.
- Reactive JSX text and attributes may read recursively chained top-level immutable locals built from supported pure primitive state expressions.
- Impure derived render calls, non-null child refs, unsupported dynamic state initializers, repeated callback use, and wider callback forwarding retain source-located diagnostics.
- React Router normalization now safely ignores local export declarations without module specifiers.
- A migration-derived FIRE age input verifies local draft editing, parent updates, blur validation, effect synchronization, and remount after a hidden parent update.
- The complete suite passes 121/121 tests, including same-file/imported hook ownership and Chrome lifecycle coverage.

### Boundary

This remains one compiler-specialized component boundary with one supported setter callback use. Prop-derived state initialization accepts only a direct primitive state prop's zero-argument `.toString()`; other dynamic initializers remain unsupported. Refs must initialize with `null`, effects must use the existing supported callback and dependency forms, and React is never emitted or executed.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.27
```

## 0.7.26 - React-shaped migration and faster lists

Kudzu 0.7.26 broadens ordinary React-shaped migration input and removes repeated keyed-row cleanup scans, making the matched 500-card search faster than React without adding a VDOM, hydration, or a retained component tree.

### New in 0.7.26

- JSX typing accepts React 19 `ReactNode`-shaped component output while preserving Kudzu's compile-time element model.
- Intrinsic DOM handlers retain contextual event typing through migration-compatible JSX declarations.
- A direct setter or one-call value-adapter callback may cross one supported component boundary, covering ordinary controlled search inputs without serializing a function.
- Imported static collections wrapped in TypeScript-only assertions such as `as const` remain analyzable and erase normally.
- Collection selector execution caches state reads and avoids recursive rest-array, `slice()`, and `map()` allocation in hot expression paths.
- Safe keyed rows with local state but no row effects, nested lists, or shared text targets release binding and condition registrations directly by state ID instead of rescanning every removed subtree.
- Rows outside that proven boundary continue through the existing DOM-owned unmount path.
- A 21-run alternating fresh-profile benchmark measured the 500-card filter at 13.5 ms for Kudzu and 13.9 ms for React, making Kudzu 2.88% faster and 52.30% faster than its preserved 28.3 ms baseline.
- The same benchmark measured Kudzu's build 11.90% faster, keyed row toggle 7.02% faster, and emitted JavaScript 87.29% smaller by aggregate gzip.
- The complete suite passes 118/118 tests, including remove-all, unseen-key remount, and fresh row-state coverage for the indexed release path.

### Boundary

Indexed row release is compiler-selected only when cleanup can be proven from row-owned state IDs and the row has no effects, nested lists, or shared text targets. Effectful, nested, and otherwise lifecycle-bearing rows retain the general ownership cleanup path. Setter adapters remain limited to one supported component boundary and one direct intrinsic handler call. React remains migration input only and is never emitted or executed.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.26
```

## 0.7.25 - Router-shaped native navigation

Kudzu 0.7.25 accepts a narrow React Router `useNavigate()` source shape and lowers safe static destinations to native full-document navigation without shipping React Router or adding an SPA runtime.

### New in 0.7.25

- A named or aliased `useNavigate` import may initialize one top-level `const` identifier in a component.
- Direct calls from nested browser callbacks with one safe static root-relative destination lower to `globalThis.location.assign()`.
- Exactly `{ replace: true }` lowers to `globalThis.location.replace()`.
- Configured `base` is applied while query strings and fragments are preserved.
- The React Router import and navigate binding are erased from emitted component code.
- Dynamic or relative destinations, render-time calls, passed aliases, optional calls, and other navigation options fail with source diagnostics.
- Native document navigation remains deliberate even when enhanced navigation is configured.
- Unaffected destination routes remain complete static documents with zero JavaScript.
- The complete suite passes 117/117 tests with Chrome coverage for base-aware full-document navigation.

### Boundary

The supported migration shape is one top-level `const navigate = useNavigate()` and direct calls from nested browser callbacks. Destinations must be safe static root-relative strings. Only the absent options argument and exactly `{ replace: true }` are supported; dynamic values, relative paths, deltas, state, relative routing, scroll options, aliases, and render-time calls remain unsupported. No SPA router is included.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.25
```

## 0.7.24 - Router-shaped query reads

Kudzu 0.7.24 accepts a narrow read-only React Router `useSearchParams()` shape and lowers each static query read to a nullable route signal backed by native `URLSearchParams`, without adding a router runtime.

### New in 0.7.24

- A named or aliased `useSearchParams` import may initialize one top-level `const [params]` tuple without a setter.
- Direct top-level `const value = params.get("literal")` reads lower to cached nullable query signals.
- The route-specific parameter module uses native `URLSearchParams.get()` semantics for missing, empty, duplicate, plus-encoded, Unicode, and percent-encoded values.
- Static fallback HTML renders missing query text as blank and omits nullable attributes; browser values initialize before route effects mount.
- Query signals compose with direct text and attributes, effect dependencies, native handlers, React Router Link lowering, and configured same-document navigation.
- Routes without query reads emit no parameter module or query branch.
- Setter tuples, dynamic names, other methods, aliases, wrapped expressions, and indirect reads fail with source diagnostics.
- The complete suite passes 115/115 tests with Chrome coverage for standalone and navigation-group query initialization.

### Boundary

The supported migration shape is one top-level `const [params] = useSearchParams()` and one or more top-level direct `const value = params.get("literal")` reads. Query setters, `getAll`, `has`, iteration, dynamic names, aliases, inline JSX calls, fallback wrappers, layout ownership, and general URLSearchParams semantics remain unsupported. Native document navigation remains the default; no SPA router is included.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.24
```

## 0.7.23 - Router-shaped runtime params

Kudzu 0.7.23 accepts the conventional React Router `useParams()` source shape on runtime bracket routes and redirects it to the existing capability-specific pathname reader without shipping React Router.

### New in 0.7.23

- Named or aliased `useParams` imports from `react-router-dom` may be called directly on bracket pages exporting `runtimeParams = true`.
- One optional TypeScript type argument is preserved through normalization while the runtime call remains argument-free.
- The React Router binding is redirected to `@kudzujs/core`; no `react-router-dom` module reference survives emitted code.
- Mixed `Link` and `useParams` imports lower together: Link becomes a base-aware native anchor and params reuse the pathname reader.
- Runtime parameter values retain existing secure decoding, direct DOM bindings, effects, handlers, and navigation-group lifecycle behavior.
- Indirect references, runtime arguments, default/namespace imports, and unsupported router hooks fail with source diagnostics.
- The complete suite passes 112/112 tests with browser coverage for multi-parameter paths and mixed Link/params migration input.

### Boundary

React Router `useParams()` lowering requires a direct named or aliased zero-argument call on a bracket route exporting `runtimeParams = true`. Build-known `getStaticPaths()` routes continue to receive params through page props. Catch-all routes, optional segments, indirect calls, runtime arguments, and other router hooks remain unsupported. No SPA router or shared router runtime is added.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.23
```

## 0.7.22 - SVG structures and native links

Kudzu 0.7.22 extends ordinary React-shaped structural authoring into SVG and erases the common React Router `Link` form to native navigation without adding an SVG renderer or router runtime.

### New in 0.7.22

- Reactive conditional branches inside SVG parse replacement markup in the actual SVG parent context and retain existing DOM ownership semantics.
- Flat intrinsic keyed lists inside SVG support add, update, reorder, and removal while preserving keyed identity and the SVG namespace.
- SVG fragment construction is compiled out of HTML-only condition and list builds; the measured matched fixture added 333 B raw / 79 B aggregate gzip JavaScript.
- A named or aliased `Link` import from `react-router-dom` with one static root-relative `to` lowers to a native `<a href>`, receives the configured `base`, and erases the package import.
- Dynamic or relative Link destinations, traversal, `NavLink`, router-only props, spreads, default/namespace imports, and non-JSX uses fail with source diagnostics.
- Effect dependency arrays are explicitly proven for multiple direct primitive states or supported props through existing commit batching and `Object.is` comparison.
- The complete suite passes 111/111 tests with Chrome coverage for SVG namespace, conditional replacement, keyed identity, Link erasure, and zero-JavaScript static output.

### Measured fixture

On the recorded Intel i5-9500 / Chrome 142 environment, 1,000-row SVG medians were 0.8 ms conditional, 1.9 ms update, 8.3 ms reverse, 2.4 ms remove, and 3.5 ms add. The matched HTML control measured 0.7, 1.8, 8.3, 2.5, and 3.6 ms. Link and native-anchor controls emitted byte-identical 248 B HTML and zero JavaScript. Full methodology and raw arrays are in `PERFORMANCE.md`.

### Boundary

Structural SVG currently supports reactive conditionals and flat intrinsic keyed lists. Keyed-item conditions, nested SVG lists, reactive MathML, and namespaced attributes remain unsupported. React Router lowering accepts only direct named or aliased `Link` JSX with one safe static root-relative destination and native anchor props. Native document navigation remains the default; no SPA router is included.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.22
```

## 0.7.21 - Composable collections and effects

Kudzu 0.7.21 expands ordinary React-shaped collection pipelines and effect authoring while preserving keyed identity, derived dependency semantics, and capability-specific browser output.

### New in 0.7.21

- A relative-imported named or default synchronous one-parameter function may directly return a supported pure collection pipeline; Kudzu composes its selector without executing or shipping the function.
- Immutable `slice(start, end?)` accepts numeric literals and supported direct primitive state expressions for bounded pagination.
- Pure `filter` predicates may combine direct primitive state with supported string methods for reactive search.
- Expression-bodied `toSorted((left, right) => ...)` comparators compile into immutable selector sorting; mutating `sort()` fails with a source diagnostic.
- A top-level immutable primitive local derived from direct state may appear in an effect dependency array. Source commits schedule comparison, but unchanged derived results do not rerun the effect.
- Derived expressions are substituted into setup and cleanup handlers, so reruns and final disposal observe the latest value.
- Same-component top-level simple `const` setup and directly returned cleanup functions are statically substituted into effect handlers; indirect aliases remain unsupported.
- The complete suite passes 107/107 tests with browser coverage for pagination, search, sorted identity, derived equality, cleanup order, and named effect functions.

### Boundary

Collection transforms must be relative, synchronous, capture-free, one-parameter functions with one returned supported pipeline. Slice bounds and sort comparators reject arbitrary calls; `sort()` remains unsupported. Derived effect locals must be pure primitive expressions over direct state. Effect function references must be direct top-level `const` functions in the same component; dynamic selection, parameters, and cross-component references remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.21
```

## 0.7.20 - Computed child collections

Kudzu 0.7.20 accepts a common block-bodied keyed `map` callback that computes one direct child collection before returning JSX, without executing arbitrary callback code or adding a browser runtime path.

### New in 0.7.20

- A keyed `map` callback may contain one top-level `const` declaration followed by its final JSX return.
- The `const` must start from a direct parent-item child property and may use the existing pure `filter`, direct-property `flatMap`, or `Array.from` selector pipeline.
- The computed alias feeds exactly one nested keyed list source.
- The compiler substitutes the proven calculation into the returned JSX before nested-list analysis, then reuses existing selector encoding and keyed ownership.
- Child insertion, reorder, removal, indexes, and DOM identity retain the existing nested-list behavior.
- Additional statements, multiple or mixed alias reads, parent capture, mutation, arbitrary calls, and asynchronous callbacks fail during compilation.
- The complete suite passes 107/107 tests with browser coverage for dynamic computed-child insertion and source-diagnostic coverage for mixed alias use.

### Boundary

This release supports one direct-child collection `const` in a block-bodied keyed-map callback. Multiple calculations, aliases used outside one nested keyed list, imported transforms, parent captures, mutation, and async work remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.20
```

## 0.7.19 - Reusable collection aliases

Kudzu 0.7.19 lets one immutable local collection alias feed multiple keyed list sites while preserving independent DOM identity, and formalizes setter callback and object-ref ownership across one ordinary component boundary.

### New in 0.7.19

- A top-level immutable local alias over a supported collection pipeline may be reused by multiple keyed `map` sites.
- Every alias reference must remain a statically analyzable collection source; mixed reads such as `visible.length` fail with a source-located diagnostic instead of becoming stale build-time values.
- Each list site retains its own keyed DOM identity through insertion, reorder, and removal while sharing the same state-backed selector.
- Inline or simple `const` setter callbacks may cross one same-file or relative-imported component boundary to an event on the child's direct intrinsic root.
- A `null`-initialized object ref may cross the same boundary; conditional removal resolves it to `null`, and remount points it at a fresh element.
- These paths reuse compiler-owned behavior and ref descriptors without a callback registry, retained component instance, VDOM, or hydration.
- The complete suite passes 107/107 tests with browser coverage for both reusable list identity and callback/ref conditional ownership.

### Boundary

Reusable aliases must be top-level immutable locals whose every reference is a supported collection source. Search, slice, pagination, sorting, mutation, imported transforms, arbitrary callbacks, callback refs, and forwarding beyond the proven component boundary remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.19
```

## 0.7.18 - Primitive child prop dependencies

Kudzu 0.7.18 formalizes direct JSON-safe primitive parent state as a reactive child prop across ordinary same-file and relative-imported components, without adding component specialization or a browser component tree.

### New in 0.7.18

- A direct parent state identifier passed to a destructured child prop remains the same compiler-owned signal.
- Child text and attribute bindings update directly when the parent primitive changes.
- Child `useEffect` dependency arrays may reference that destructured prop and reuse the parent state ID.
- Repeated child calls share the parent signal while retaining independent effect records and captures.
- Conditional child insertion mounts its effect, parent updates run cleanup before setup, and removal cleans up exactly once.
- Same-file and relative-imported children receive matching behavior; React and component functions remain absent from browser output.
- The complete suite passes 106/106 tests with browser coverage for binding updates, dependency order, conditional mount, rerun, and removal.

### Boundary

The prop must be a direct JSON-safe primitive parent state identifier. Derived expressions, object or array dependencies, computed prop forwarding, and broader callback/ref ownership remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.18
```

## 0.7.17 - Lazy reducer initialization

Kudzu 0.7.17 lowers React-shaped `useReducer(reducer, initialArg, initializer)` calls into existing compiler-owned reducer state when the initializer is statically analyzable, and fixes capability-specialized keyed-list fallback paths.

### New in 0.7.17

- A synchronous one-parameter initializer may be inline, same-file, or imported from a relative TypeScript module.
- The initial argument must be directly serializable, and the initializer result must be a primitive, plain-object, or array literal derived only from that argument.
- The compiler substitutes the argument, emits fresh literal AST, and lowers the call to the existing two-argument reducer ownership path.
- React migration imports and direct `@kudzujs/core` imports receive matching TypeScript overloads without adding a reducer runtime.
- Dynamic calls, captures, defaults, rest parameters, async or generator functions, and non-literal results fail with source-located diagnostics.
- Keyed-list builds now use the template fallback when static collection support is absent and preserve a zero index when index capability code is removed.
- The complete suite passes 105/105 tests, including browser coverage for ordinary, nested, reducer-owned, effect-owned, and conditional keyed lists.

### Boundary

Kudzu does not execute initializer functions during compilation. It only substitutes a directly serializable argument into a directly serializable return expression. Reducer factories, package initializers, arbitrary computation, and captured values remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.17
```

## 0.7.16 - Build-time lazy state

Kudzu 0.7.16 accepts the common React-shaped `useState(() => initialValue)` form when the initializer directly returns a serializable literal, lowering it into existing compiler-owned state with no browser component runtime.

### New in 0.7.16

- Anonymous synchronous zero-argument lazy initializers may directly return primitive, plain-object, or array literals.
- The compiler lowers those functions before state analysis, so ordinary, repeated, imported, conditional, and keyed-row state reuse existing ownership paths.
- Conditional removal still deletes owned state, and remount recreates a fresh clone of the serialized object or array initializer.
- React migration imports and direct `@kudzujs/core` imports receive the same behavior and TypeScript inference.
- Dynamic calls, captures, parameters, async or generator functions, named function expressions, and multi-statement bodies fail with source-located diagnostics.
- Static routes remain JavaScript-free; lazy initializer functions are absent from generated component and browser modules.

### Boundary

This release evaluates no arbitrary user code at build time. Initializers must directly return data the compiler can already serialize. Lazy `useReducer` initialization and dynamic state factories remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.16
```

## 0.7.15 - Child state ownership

Kudzu 0.7.15 gives repeated ordinary child components independent state and adds explicit state ownership to reactive conditional branches without introducing a browser component tree.

### New in 0.7.15

- Repeated same-file and relative-imported child components receive distinct concrete state IDs.
- Shared generated handler modules retain per-element state maps and serializable prop captures, so one child update cannot mutate its sibling.
- Reactive conditional descriptors record only state created directly by each branch.
- Conditional removal unmounts DOM capabilities and deletes the active branch's owned state slots.
- Re-entry recreates primitive, object, or array state from serialized initial values instead of restoring stale state.
- Initially active branches reuse their pre-rendered state IDs rather than executing the child component a second time.
- Nested condition owners remain independent, and existing route/layout, keyed-row, effect, and navigation ownership behavior is preserved.
- Static sibling routes remain JavaScript-free; no component registry, hook dispatcher, or generic rerender loop is emitted.

### Measured fixture

The focused three-route fixture rendered repeated same-file and imported toggles plus conditional removal/re-entry. A clean local build measured approximately 270 ms and emitted 10,815 B raw JavaScript across the two interactive routes; the static sibling route emitted no script. Chrome verified sibling isolation, state deletion on removal, fresh remount values, and stable initial active-branch IDs.

### Boundary

This release owns direct state created while rendering ordinary conditional branches. Lazy `useState`/`useReducer` initialization, broader primitive prop dependencies, and additional callback/ref ownership remain fixture-driven work. Browser output still contains only state and DOM capabilities, never component functions.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.15
```

## 0.7.14 - Intrinsic forwardRef

Kudzu 0.7.14 preserves conventional direct `forwardRef()` component authoring while erasing the wrapper into build-time intrinsic output.

### New in 0.7.14

- `forwardRef` may be imported directly or with an alias from `react`, or called as a direct default/namespace React member.
- One top-level `const` component may wrap one inline synchronous `(props, ref)` render function.
- The compiler removes `ref` from ordinary props and rest bindings before supplying it as the render function's second parameter.
- The forwarded object ref must appear exactly once on the direct intrinsic root and reuses Kudzu's existing deterministic ref marker.
- Components remain valid when the optional ref prop is omitted; `null` and `undefined` intrinsic refs emit no marker.
- Same-file and relative-imported components compile without React, a wrapper function, hydration, or a browser component runtime.
- Indirect callbacks, async/generator renders, callback or composed refs, fragments, component roots, nested targets, repeated forwarding, and `memo(forwardRef(...))` fail with source diagnostics.

### Boundary

This release intentionally supports one direct object-ref boundary. It does not add React ref objects, imperative handles, generic ref composition, or browser component instances. Existing keyed-row ownership checks still require refs used inside keyed lists to originate from that row.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.14
```

## 0.7.13 - Deterministic useId

Kudzu 0.7.13 preserves conventional top-level React `useId()` authoring while emitting deterministic static HTML IDs with no browser runtime.

### New in 0.7.13

- `useId` may be imported directly or with an alias from `react`, or called as a direct default/namespace React member.
- Each top-level `const id = useId()` receives a stable build-time ID that can be reused by `id`, `htmlFor`, and ARIA ID-reference attributes.
- Repeated component calls receive distinct IDs, while unchanged clean builds reproduce the same output.
- Shared layouts and route content use separate ID namespaces during complete-document and enhanced navigation builds.
- Static routes remain JavaScript-free; no hook dispatcher, hydration metadata, or browser component function is emitted.
- Calls with arguments, non-top-level forms, and keyed-row ownership fail with source-located diagnostics.

### Boundary

`useId()` accepts no arguments and must initialize one top-level `const` identifier in an ordinary component. Keyed rows remain unsupported because cloned row templates require key-scoped rewriting of `id`, `for`, ARIA IDREF, and fragment-reference attributes; Kudzu rejects the unsafe shape instead of emitting duplicate IDs.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.13
```

## 0.7.12 - Exported row reuse

Kudzu 0.7.12 lets directly exported same-file row components remain ordinary reusable source while every supported call still specializes to intrinsic DOM.

### New in 0.7.12

- Same-file keyed rows may use direct `export function Row` declarations.
- Function-valued `export const Row = ...` declarations receive the same specialization.
- One exported row may be reused across multiple keyed maps and ordinary static JSX sites.
- Every discovered JSX call specializes independently; the exported declaration remains build-only and no component function or name enters browser assets.
- Existing keyed identity, event handlers, conditions, styles, static callbacks, reorder, and removal behavior remain unchanged.
- Non-JSX references and dynamic component aliases continue to fail with a source-located `may only be referenced as JSX` diagnostic.
- Export-list and default-export aliases, exported state-backed wrappers, and exported reducer-dispatch components remain outside this direct-row fixture.

### Boundary

This release supports direct export modifiers on same-file keyed row function declarations and function-valued constants. Every local reference must remain a JSX call, and effectful row components may still only run at keyed sites. Imported rows retain their existing default, named, aliased, and direct named re-export support.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.12
```

## 0.7.11 - Serializable defaults and rest props

Kudzu 0.7.11 preserves common non-primitive defaults and direct rest forwarding across existing compiler-specialized component boundaries.

### New in 0.7.11

- Specialized collection wrappers, keyed rows, and reducer components accept directly serializable primitive, plain-object, and array literal prop defaults.
- One final identifier rest binding may be forwarded exactly once to the component's direct intrinsic root.
- Rest props expand into ordinary JSX attributes before existing event, binding, style, and keyed-row analysis, preserving source-order overrides without a runtime rest object.
- Calling-component `const` prop spreads now resolve through lexical function scopes, including keyed row calls nested inside `map` callbacks.
- Dynamic defaults, indirect or repeated rest use, rest-forwarded children, and prototype-sensitive rest properties fail with source-located diagnostics.
- A React-shaped keyed row fixture proves object and array defaults, ARIA and event rest props, style output, and component erasure.
- The repository README is now a concise project entry point; detailed APIs, limits, and benchmarks link to the maintained web documentation.

### Boundary

Defaults must be directly serializable literals. Rest must be one final identifier binding used exactly once as a spread on the direct intrinsic root. State collections still cross specialized wrapper boundaries as direct props. Exported reusable specialized rows, `forwardRef`, and `useId` remain fixture-driven work.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.11
```

## 0.7.10 - Component composition

Kudzu 0.7.10 preserves common component composition across existing compiler-specialized collection boundaries.

### New in 0.7.10

- State-backed collection wrappers, keyed rows, and reducer specializations accept prop spreads from direct inline object literals or one direct `const` object literal declared in the calling component.
- Spread and explicit props apply in source order, preserving ordinary override behavior.
- Specialized components accept forwarded JSX children, including mixed text and element children, while still lowering to intrinsic DOM.
- Non-self-closing specialized component tags are counted as one JSX use instead of treating the closing tag as another reference.
- A conventional React-shaped landing fixture proves imported layout children, component spreads, keyed row children, interaction output, and a zero-JavaScript static route.
- Dynamic, computed, circular, prototype-sensitive, and method/accessor spread shapes fail with source-located diagnostics.

### Boundary

Spread sources must be inline object literals or one direct `const` object literal declared in the calling component. State collections still cross the specialization boundary as direct props. Rest bindings, non-primitive defaults, exported reusable specialized rows, `forwardRef`, and `useId` remain fixture-driven work.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.10
```

## 0.7.9 - Keyed-row prop defaults

Kudzu 0.7.9 lets ordinary keyed row components retain destructured primitive literal prop defaults instead of restructuring every call site.

### New in 0.7.9

- Same-file and relative-imported keyed row components accept string, finite-number, boolean, and `null` defaults.
- Missing props receive their default literals during existing component specialization.
- The component call lowers to intrinsic keyed JSX; React imports and the component call do not enter browser output.
- Rest and nested destructuring remain source-diagnosed, while object, array, computed, and call defaults remain rejected.
- No browser runtime branch or shared asset bytes are added.
- The product documents now define commerce and realtime dashboards as validation fixtures under one general React migration roadmap, not separate product verticals.

### Boundary

This release supports primitive literal defaults on compiler-specialized keyed rows. General prop spreads, rest bindings, non-primitive defaults, specialized `children`, `forwardRef`, and `useId` remain fixture-driven composition work.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.9
```

## 0.7.8 - Static collection fast paths

Kudzu 0.7.8 specializes compiler-owned static `filter` collections so repeated category changes avoid general keyed-list validation and reconciliation.

### New in 0.7.8

- Static source items, unique keys, source positions, and reference entries validate and cache once when the list mounts.
- Structural rows removed by a filter become detached prototypes; restoration clones fresh DOM, preserving remount semantics without moving retained keys.
- Interleaved additions insert only new contiguous runs instead of attaching additions and then reordering the complete list.
- General local-state lists, dynamic selectors, indexed rows, handlers, effects, refs, and row state retain their existing reconciliation paths.
- The capability is route-specific and compiles out when no compiler-owned static collection is rendered.
- The matched route adds 648 B gzip compared with 0.7.7's initial implementation while reducing 500-row restoration from 13.2 ms to 3.6 ms.

### Benchmark

The matched fixture imports 1,000 alternating products, filters to 500, then restores all 1,000 while checking retained and remounted DOM identity. Thirty-one rotating fresh Chrome 150 profiles on an Apple M3 used 4x CPU throttling. Median visible/filter/restore times were Kudzu 37.8/8.4/3.6 ms, React 86.3/12.9/6.2 ms, Vue 54.1/8.4/4.3 ms, and Svelte 61.4/11.7/8.3 ms. React, Vue, and Svelte used Vite CSR shells while Kudzu emitted initial HTML, so visible-row and artifact comparisons are architecture-dependent.

### Boundary

The fast path requires a compiler-owned static source, field keys, filter-only selection, and structural rows without handlers, effects, refs, row state, or index dependencies. It is intended for ordinary catalog-sized collections, not direct rendering of 100,000 or 1,000,000 DOM rows; use pagination or windowing for those workloads.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.8
```

## 0.7.7 - Imported memo collections

Kudzu 0.7.7 lets ordinary React migration source filter an imported static catalog through state-dependent `useMemo` while reusing existing keyed-list reconciliation.

### New in 0.7.7

- Named relative imports of exported JSON-safe `const` arrays can anchor analyzable collection pipelines.
- Direct local-state reads in collection selectors invalidate the list when their declared state dependencies change.
- Existing keys retain DOM identity through filtering and restoration; removed keys remount when restored.
- Compiler-owned static collection state is excluded from development snapshot restoration.
- Static routes remain JavaScript-free, and interactive routes ship no React runtime or browser memo cache.
- Focused fixtures verify dependency diagnostics, static output, generated selectors, and browser DOM identity.

### Boundary

Static collections must be named relative imports of exported JSON-safe `const` arrays. Package, namespace, default, dynamic, mutable, and non-serializable collection sources remain unsupported, as do arbitrary callbacks and general-purpose memo caching.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.7
```

## 0.7.6 - Zustand-shaped shared stores

Kudzu 0.7.6 lets reduced React migration source retain a Zustand `create(set => ...)` store across an explicitly configured shared-layout navigation group.

### New in 0.7.6

- One exported store with one directly serializable data property and synchronous capture-free actions compiles to one ordinary layout-lifetime Kudzu state slot.
- Components select the data or an action with direct forms such as `state => state.quantities` and `state => state.add`.
- Selected actions inline through existing functional state updates, so repeated same-turn calls observe current logical state and DOM writes still batch.
- Same-group navigation retains the store and layout DOM while incoming route bindings mount against the current value.
- Neither React, Zustand, a subscription runtime, nor a generic external-store capability enters the deploy output.
- The shopping fixture verifies two same-turn additions, product-to-cart retention, removal, layout DOM identity, package erasure, and source diagnostics in Chrome.

### Boundary

The shared layout must initialize the store before route consumers. Derived selectors, multiple data properties, middleware, `get`, subscriptions, equality functions, persist/devtools wrappers, async actions, helper captures, replacement updates, keyed-row initialization, and indirect action forwarding remain unsupported.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.6
```

## 0.7.5 - Class composition migration

Kudzu 0.7.5 lets ordinary React source retain common direct `clsx` calls while compiling them to existing static and reactive class paths.

### New in 0.7.5

- Default and named `clsx` imports lower at build time for string and number literals, literal arrays, literal object conditions, and conditional expressions.
- Dynamic object conditions reuse existing reactive class bindings without serializing or shipping the `clsx` function.
- Static uses add no browser JavaScript, and the package import is erased from compiled modules.
- Mixed React imports such as `import { useState, type ReactNode } from "react"` now erase type-only specifiers before runtime module rewriting.
- The React/Vite fixture verifies initial class output, state-driven class updates in Chrome, package erasure, and mixed type imports.

### Boundary

`clsx` spreads, computed object keys, arbitrary calls, and indirect references remain unsupported. This is source lowering for a proven migration pattern, not package execution or a general React ecosystem runtime.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.5
```

## 0.7.4 - Memoized collection pipelines

Kudzu 0.7.4 lets ordinary React/Vite source retain analyzable collection work inside `useMemo` while reusing the existing keyed-list selector and DOM identity model.

### New in 0.7.4

- Inline `useMemo` callbacks accept collection pipelines rooted in direct local array state.
- Existing `filter`, direct-property `flatMap`, and `Array.from` selector analysis is reused without a browser memo cache.
- Intermediate `.map()` calls lower to the existing `Array.from(source, mapper)` selector operation.
- Memo locals are removed from emitted server modules after their uses are inlined, so state signals never execute array methods during rendering.
- State updates preserve keyed row DOM identity while adding, removing, filtering, mapping, and reordering selected values.
- Collection callbacks must be synchronous arrows with plain `(item)` or `(item, index)` identifier parameters; async, rest, default, and optional parameters fail with source locations.
- The React/Vite fixture verifies `filter + map`, selector generation, browser updates, and retained identity for an existing row.

### Boundary

Memoized collections use the existing statically analyzable collection subset. Arbitrary callbacks, external captures, asynchronous transforms, getters, and general-purpose memo caching remain unsupported. React, a VDOM, hydration, and a retained browser component tree are not emitted.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.4
```

## 0.7.3 - React memo normalization

Kudzu 0.7.3 accepts common React memo authoring forms while preserving build-time components, direct state bindings, static HTML, and capability-only JavaScript.

### New in 0.7.3

- `memo(Component)` and aliased or direct-member equivalents lower to same-file build-time function components.
- Inline `useCallback` wrappers continue to lower directly to analyzable handler functions without a browser memo cache.
- Inline synchronous `useMemo` callbacks may return one expression over primitive literals and direct local state.
- Memoized state expressions are inlined at same-component JSX uses so existing bindings update them without component rerenders.
- Static pages wrapped in `memo` remain JavaScript-free.
- Component shadowing, impure expressions, incomplete state dependencies, duplicate memo locals, and nested memo-local captures fail with source locations.
- The React/Vite app fixture verifies repeated counter updates, derived `Double 2`/`Double 4` output, CSS and SVG assets, mount effects, and a zero-JavaScript static route.

### Boundary

`memo` identifiers must name unshadowed same-file top-level function components. `useMemo` locals must use unique `const` declarations, may reference only direct local state and primitive literals, and cannot cross nested function boundaries. No browser component cache, React runtime, VDOM, hydration, or retained component tree is emitted.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.3
```

## 0.7.2 - React hook normalization

Kudzu 0.7.2 accepts more ordinary React/Vite hook syntax while compiling through the existing static HTML and direct DOM capability paths.

### New in 0.7.2

- Supported hooks imported from `react` may retain aliases such as `useState as useMenuState` and `useEffect as runEffect`.
- Default and namespace imports may use direct supported members such as `React.useState(...)`.
- Inline React `useCallback` wrappers with literal inert dependencies are erased to their callback before Kudzu specialization.
- Captured local state must appear in the callback dependency array, preserving an actionable boundary around stale React closures.
- Unsupported members, indirect hook references, computed React members, and effectful dependency expressions fail with source locations.
- Type-only React namespaces remain available to TypeScript and do not trigger runtime migration diagnostics.
- A React/Vite-shaped app fixture verifies CSS, SVG assets, a non-root base, aliased state/effects, member state, repeated callback updates, browser interaction, and a zero-JavaScript static route.

### Boundary

`useCallback` requires an inline function and a literal array containing only identifiers or primitive literals. `memo`, `useMemo`, React classes, indirect hook references, side-effect React imports, and dynamic React imports remain unsupported. React, a VDOM, hydration, and a retained browser component tree are never emitted.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.2
```

## 0.7.1 - Vite-style landing assets

Kudzu 0.7.1 lets ordinary React/Vite landing-page source retain its common local stylesheet and static asset imports while preserving static HTML output and capability-only JavaScript.

### New in 0.7.1

- Relative side-effect CSS imports are validated and erased before server module evaluation.
- Default CSS Module imports compile to deterministic scoped class maps with no client runtime.
- Relative image, SVG, and font imports compile to base-aware URL strings; supported assets also accept `?url`.
- Relative CSS `url(...)` references are rewritten to base-aware emitted URLs, preserving query and hash suffixes.
- Referenced asset bytes are copied under deterministic source-relative `dist/assets` paths.
- Static assets and CSS Modules work inside specialized relative keyed-row components.
- Declaration files under `src` remain available to TypeScript but are excluded from executable module compilation.
- The migration fixture verifies a non-root base, byte-identical assets, scoped classes, browser interaction, and zero JavaScript on its static route.

### Boundary

CSS Module `composes`, arbitrary import queries, import hashes/attributes, and named or namespace asset bindings fail at build time with source locations. React, a VDOM, hydration, and a retained browser component tree remain absent.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.1
```

## 0.7.0 - React-source migration preview

Kudzu 0.7.0 begins the migration track for ordinary React-shaped landing pages. Existing source may retain conventional supported imports from `react`; Kudzu rewrites those imports to compile-time APIs, pre-renders complete HTML, and emits only the route capabilities that are actually used. React, a virtual DOM, hydration, and a browser component tree are never emitted or executed.

```tsx
import React, { useState } from "react"

export default function Header() {
  const [open, setOpen] = useState(false)

  return <React.Fragment>
    <button onClick={() => setOpen(!open)}>{open ? "Close" : "Menu"}</button>
    {open && <nav>Navigation</nav>}
  </React.Fragment>
}
```

### New in 0.7.0

- Conventional unaliased named imports of supported hooks from `react` compile through Kudzu without loading React.
- Default, namespace, and named `Fragment` imports are accepted for migration source.
- Relative function components, props, children, conditions, attributes, text, and event handlers keep their familiar TSX shape.
- Static routes using the accepted React import forms still ship zero JavaScript.
- Interactive routes ship direct DOM capabilities only; the landing-page acceptance fixture adds state, text, attribute, condition, and menu-handler capabilities.
- Emitted modules are checked for surviving runtime React references, and side-effect React imports fail with a source location.
- Keyed collections now support analyzable `filter`, direct-property `flatMap`, `Array.from`, positional keys, recursively deep sibling child maps, nested conditions, latest-item handlers, multiple serializable row states, effects, and `null` object refs.

### Current boundary

This is source migration support, not a React compatibility runtime. Aliased hooks, member hook calls such as `React.useState`, `memo`, `useMemo`, `useCallback`, React classes, React Router, Next-specific components, React UI packages, side-effect imports, and dynamic React imports remain unsupported. Migrate a real route, reduce the first unsupported pattern to a fixture, and extend the compiler one proven blocker at a time.

### Measured fixture

The two-route landing fixture retains React imports across relative components. Its static route has no script, while its interactive mobile-menu route emitted 10,245 B raw / 5,030 B aggregate gzip JavaScript across seven capability files in the 0.7.0 release snapshot. Seven clean builds after one warm-up measured a 310.0 ms median in that historical development environment; the original runner and raw array are not tracked in the current repository.

### Upgrade

```bash
npm install @kudzujs/core@^0.7.0
```

New Kudzu source should continue importing APIs from `@kudzujs/core`. Retaining `react` imports is intended for migration input where minimizing source edits matters.
