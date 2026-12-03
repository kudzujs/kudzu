import assert from "node:assert/strict"
import { existsSync as fileExistsSync } from "node:fs"
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { spawn, spawnSync } from "node:child_process"
import { gzipSync } from "node:zlib"
import { createConnection } from "node:net"
import test from "node:test"
import { CDP, evaluate } from "./browser-cdp.mjs"
import { build, normalizeNavigation, specializeRuntime, writeRouteEntry } from "../framework/build.mjs"
import { __kUseRouteMatch, behavior, conditional, createContext, list, listConditional, nativeBehavior, renderPage, useContext, useEffect, useId, useParams, useRef, useState } from "../framework/core.mjs"
import { jsx } from "../framework/jsx-runtime.mjs"
import { applyCommands } from "../framework/runtime.js"
import { patchBinding } from "../framework/binding-runtime.js"
import { createNativeContext } from "../framework/native-runtime.js"

const chromePaths = [process.env.CHROME_BIN, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean)
const existsSync = path => process.env.KUDZU_SKIP_BROWSER && chromePaths.includes(path) ? false : fileExistsSync(path)

if (process.env.KUDZU_REQUIRE_CHROME && !chromePaths.some(fileExistsSync)) throw new Error("Chrome is required for framework browser tests; set CHROME_BIN to an executable Chrome or Chromium binary")

// Keep fixture listeners outside the ephemeral range used by headless Chrome.
let browserPort = 10000 + process.pid % 10000
const nextBrowserPort = () => browserPort++

async function runtimeAssetUrl(fixture, name, route = "/") {
  const root = fixture instanceof URL ? new URL("./", `${fixture.href}/`) : new URL(`./fixtures/${fixture}/`, import.meta.url)
  const report = JSON.parse(await readFile(new URL(".kudzu/kudzu-artifacts.json", root), "utf8"))
  const record = report.routes.find(entry => entry.route === route) ?? report.routes.find(entry => route === "/" ? entry.route.endsWith("/") : entry.route.endsWith(route))
  const path = record?.runtime.requirements.find(entry => entry.endsWith(`/${name}`))
  if (!path) return undefined
  return new URL(`dist${path.slice(path.indexOf("/assets/"))}`, root)
}

async function readRuntime(fixture, name, route = "/") {
  const url = await runtimeAssetUrl(fixture, name, route)
  if (!url) throw new Error(`Runtime ${name} was not emitted for ${route}`)
  return readFile(url, "utf8")
}

const hasRuntime = async (fixture, name, route = "/") => Boolean(await runtimeAssetUrl(fixture, name, route))

async function navigationAssetUrl(fixture, route) {
  const root = fixture instanceof URL ? new URL("./", `${fixture.href}/`) : new URL(`./fixtures/${fixture}/`, import.meta.url)
  const report = JSON.parse(await readFile(new URL(".kudzu/kudzu-artifacts.json", root), "utf8"))
  const record = report.routes.find(entry => entry.route === route) ?? report.routes.find(entry => route === "/" ? entry.route.endsWith("/") : entry.route.endsWith(route))
  const path = record?.runtime.entries.find(entry => /\/kudzu-navigation(?:-[a-f0-9]+)?\.js$/.test(entry))
  if (!path) throw new Error(`Navigation runtime was not emitted for ${route}`)
  return new URL(`dist${path.slice(path.indexOf("/assets/"))}`, root)
}

async function readNavigationRuntime(fixture, route) {
  return readFile(await navigationAssetUrl(fixture, route), "utf8")
}

test("reuses only exact route-entry transforms within one build", async () => {
  const transforms = new Map()
  const writes = []
  let calls = 0
  const transform = async source => ({ code: `compiled:${source}:${++calls}` })
  const write = async (file, code) => writes.push([file, code])

  await writeRouteEntry("first.js", "same", true, transforms, transform, write)
  await writeRouteEntry("second.js", "same", true, transforms, transform, write)
  await writeRouteEntry("third.js", "different", true, transforms, transform, write)
  await writeRouteEntry("next-build.js", "same", true, new Map(), transform, write)

  assert.equal(calls, 3)
  assert.deepEqual(writes, [
    ["first.js", "compiled:same:1"],
    ["second.js", "compiled:same:1"],
    ["third.js", "compiled:different:2"],
    ["next-build.js", "compiled:same:3"]
  ])
})

test("emits identical static-path route entries once", async t => {
  const fixture = new URL("./fixtures/route-entry-dedup", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/route-entry-dedup/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/route-entry-dedup/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const output = new URL("./fixtures/route-entry-dedup/dist/", import.meta.url)
  const html = await Promise.all(["oak", "pine", "vine"].map(id => readFile(new URL(`items/${id}/index.html`, output), "utf8")))
  const entry = kind => html.map(source => source.match(new RegExp(`src="([^"]+/assets/${kind}/[^"]+\\.js)"`))?.[1])
  assert.equal(new Set(entry("native")).size, 1)
  assert.equal(new Set(entry("effects")).size, 1)
  const files = await readdir(new URL("assets", output), { recursive: true })
  assert.equal(files.filter(file => file.startsWith("native/") && file.endsWith(".js")).length, 1)
  assert.equal(files.filter(file => file.startsWith("effects/") && file.endsWith(".js")).length, 1)
  const artifacts = JSON.parse(await readFile(new URL("./fixtures/route-entry-dedup/.kudzu/kudzu-artifacts.json", import.meta.url), "utf8"))
  assert.equal(new Set(artifacts.routes.map(route => route.runtime.family)).size, 1)
  assert.equal(artifacts.runtimeFamilies.length, 1)
  assert.deepEqual(await readdir(new URL("assets/runtime", output)), [artifacts.runtimeFamilies[0].id])
})

test("inlines critical read-only query form carry", async t => {
  const fixture = new URL("./fixtures/query-form-carry", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/query-form-carry/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/query-form-carry/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/query-form-carry/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/query-form-carry/dist/static/index.html", import.meta.url), "utf8")
  assert.equal((html.match(/data-k-query-carry/g) ?? []).length, 3)
  assert.match(html, /new URLSearchParams\(location\.search\)/)
  assert.match(html, /assets\/params\/index\.js/)
  assert.doesNotMatch(staticHtml, /<script/)
})

const inspectSourceResult = (fixture, file) => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", `
const { build } = await import(${JSON.stringify(new URL("../framework/build.mjs", import.meta.url).href)})
const result = await build({ quiet: true })
process.stdout.write(JSON.stringify(result.sourceResults.find(source => source.file === ${JSON.stringify(file)})))
`], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  return JSON.parse(result.stdout)
}

test("builds TSX into HTML and behavior commands without React", async () => {
  const buildResult = await build({ quiet: true })
  const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"))
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8")
  const runtime = await readRuntime(new URL("../", import.meta.url), "kudzu.js")
  const docs = await readFile(new URL("../dist/docs/index.html", import.meta.url), "utf8")
  const examples = await readFile(new URL("../dist/example/index.html", import.meta.url), "utf8")
  const blog = await readFile(new URL("../dist/example/blog/personal/index.html", import.meta.url), "utf8")
  const release = await readFile(new URL("../dist/releases/0.16.30/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("../.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("../.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  const home = plan.routes.find(route => route.route === "/")
  const homeSource = buildResult.sourceResults.find(result => result.file === "src/pages/index.tsx")
  const homeAnalysis = homeSource.componentAnalysis

  assert.match(html, /React-shaped input.*Static-first output/s)
  assert.match(html, /property="og:image"/)
  assert.match(html, /rel="icon" href="\/favicon\.ico"/)
  assert.match(html, /data-k-on-click/)
  assert.match(html, /data-k-text="s0"/)
  assert.match(html, /<head>.*<script type="module"[^>]+kudzu\.js.*<\/head><body/s)
  assert.doesNotMatch(html.split("</head>")[1], /<script type="module"/)
  assert.match(html, /hero-code.*tok-keyword/s)
  assert.match(docs, /Zustand stores.*shared layout.*Values survive enhanced navigation.*persist\/devtools wrappers/s)
  assert.match(docs, /Compiler architecture.*ordered normalization passes.*route-specific capability ESM/s)
  assert.ok(docs.includes(`@kudzujs/core@^${version} typescript`))
  assert.ok(docs.includes(`Current ${version} release evidence`))
  assert.match(docs, /no speed improvement is claimed.*AI-cost improvements remain unproven.*1\.0\.0.*blocked/s)
  assert.match(docs, /138\.2 ms.*39\.6 \/ 5\.8 ms.*Kudzu 0\.16\.8.*4\.2-9\.9 KiB.*15 \/ 18/s)
  assert.ok(examples.includes(`Release ${version}`) && examples.includes(`v${version}`))
  assert.match(examples, /KUDZU EXAMPLE CATALOG/)
  assert.ok(blog.includes(`Kudzu ${version}`) && blog.includes(`v${version}`))
  assert.match(blog, /source compiled by the current Kudzu release/)
  assert.ok(html.includes(`class="release-banner" href="/releases/${version}"`))
  assert.match(html, /Preserve array state correctly during live reload/)
  assert.match(release, /Kudzu 0\.16\.30.*Patch the target.*Skip the rest/s)
  assert.match(release, /BINDING TARGET SPECIALIZATION.*npm install @kudzujs\/core@\^0\.16\.30/s)
  assert.match(release, /<title>Kudzu 0\.16\.30 - Binding target specialization<\/title>/)
  assert.match(release, /rel="canonical" href="https:\/\/kudzujs\.cloud\/releases\/0\.16\.30"/)
  assert.match(release, /Only used property handlers.*Bounded element discovery.*Shared owners retain capabilities.*Measured output, unchanged goals/s)
  assert.doesNotMatch(release, /<script/)
  assert.doesNotMatch(component, /from ["']react["']/)
  assert.match(component, /const \[count, setCount\] = useState\(0, "count"\)/)
  assert.match(component, /__kBehavior\(\[\["add", count, 1\]\]\)/)
  assert.match(runtime, /textContent=/)
  assert.match(runtime, /\["click"\]/)
  assert.equal(runtime.trim().split("\n").length, 1)
  assert.doesNotMatch(runtime, /patchBinding|data-k-bind|deserialize/)
  assert.doesNotMatch([html, docs, runtime].join("\n"), /sessionStorage|__kudzu_state|snapshotState|restoreState|__kudzu_dev/)
  assert.deepEqual(homeAnalysis.owners.find(owner => owner.name === "HomePage").states.map(state => state.name), ["count"])
  assert.deepEqual(JSON.parse(JSON.stringify(homeAnalysis)), homeAnalysis)
  assert.equal(homeSource.handlerModule, undefined)
  assert.deepEqual(homeSource.moduleIR.handlers.map(handler => handler.kind), ["commands", "commands"])
  assert.deepEqual(homeSource.moduleIR.bindings, [])
  assert.deepEqual(JSON.parse(JSON.stringify(homeSource.moduleIR)), homeSource.moduleIR)
  assert.equal(homeSource.buildModule.path, ".kudzu/pages/index.mjs")
  assert.equal(homeSource.buildModule.code, component)
  assert.deepEqual(homeSource.importedAssets, [])
  for (const source of buildResult.sourceResults) assert.deepEqual(JSON.parse(JSON.stringify(source)), source)
  assert.ok(buildResult.sourceResults.some(source => source.moduleIR.handlers.some(handler => handler.kind === "module-export")))
  assert.ok(buildResult.sourceResults.some(source => source.moduleIR.bindings.length))
  assert.doesNotMatch(html, /kudzu-binding\.js/)
  assert.doesNotMatch(html, /kudzu-list\.js/)
  assert.doesNotMatch(html, /data-k-state=/)
  assert.match(docs, /data-k-if=/)
  assert.match(docs, /kudzu-binding\.js/)
  assert.match(docs, /<script[^>]+kudzu-list\.js/)
  assert.match(docs, /LIVE KEYED LIST/)
  assert.match(docs, /Open menu/)
  assert.equal(home.version, 1)
  assert.deepEqual(home.states[0], { slot: 0, id: "s0", name: "count", initialValue: 0 })
  assert.ok(plan.routes.every(route => route.version === 1 && route.states.every((state, slot) => state.slot === slot)))
  assert.deepEqual(home.events[0].commands, [["add", "s0", 1]])
  assert.deepEqual(home.events[1].commands, [["add", "s0", 1], ["add", "s0", 1]])
  const chrome = chromePaths.find(existsSync)
  if (chrome) {
    await runReleaseNotesBrowserTest(chrome)
    await runDocsListBrowserTest(chrome)
  }
})

test("reports ordinary source graph failures before generated module loading", () => {
  const cases = [
    ["graph-invalid-page-import", /src\/pages\/index\.tsx:2:\d+ Relative runtime import "\.\/missing"/],
    ["graph-invalid-helper-import", /src\/helper\.ts:2:\d+ Relative runtime import "\.\/missing"/],
    ["graph-invalid-reexport", /src\/barrel\.ts:2:\d+ Relative runtime re-export "\.\/missing"/],
    ["graph-invalid-dynamic-import", /src\/pages\/index\.tsx:2:\d+ Dynamic import "\.\.\/helper" is not supported in ordinary source modules/]
  ]
  for (const [name, expected] of cases) {
    const fixture = new URL(`./fixtures/${name}`, import.meta.url)
    const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
    const output = `${result.stdout}\n${result.stderr}`
    assert.notEqual(result.status, 0)
    assert.match(output, expected)
    assert.doesNotMatch(output, /\.kudzu/)
  }
})

test("emits configured global styles in every document head", async t => {
  const fixture = new URL("./fixtures/global-styles", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/global-styles/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/global-styles/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  for (const route of ["", "about/"]) {
    const html = await readFile(new URL(`./fixtures/global-styles/dist/${route}index.html`, import.meta.url), "utf8")
    assert.match(html, /<head>.*href="\/guide\/assets\/base\.css".*href="\/guide\/assets\/generated\.css".*href="HTTPS:\/\/cdn\.example\.test\/theme\.css".*<\/head><body>/)
    assert.equal(html.match(/href="\/guide\/assets\/base\.css"/g)?.length, 1)
    assert.doesNotMatch(html.split("<body>")[1], /rel="stylesheet"/)
    assert.doesNotMatch(html, /<script/)
  }
  assert.equal(await readFile(new URL("./fixtures/global-styles/dist/assets/generated.css", import.meta.url), "utf8"), "main { color: rebeccapurple; }")
})

test("preserves legacy global CSS when no route declares style ownership", async t => {
  const fixture = new URL("./fixtures/legacy-global-styles", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/legacy-global-styles/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/legacy-global-styles/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  assert.match(`${result.stdout}\n${result.stderr}`, /applying the legacy global CSS fallback/)
  for (const route of ["", "about/"]) {
    const html = await readFile(new URL(`./fixtures/legacy-global-styles/dist/${route}index.html`, import.meta.url), "utf8")
    assert.match(html, /href="\/assets\/a\.css".*href="\/assets\/z\.css"/)
    assert.doesNotMatch(html, /<script/)
  }
  assert.equal(await readFile(new URL("./fixtures/legacy-global-styles/dist/assets/a.css", import.meta.url), "utf8"), "html { color: navy; }\n")
  assert.equal(await readFile(new URL("./fixtures/legacy-global-styles/dist/assets/z.css", import.meta.url), "utf8"), "main { display: grid; }\n")
})

test("builds declarative document metadata, source styles, and public assets", async t => {
  const fixture = new URL("./fixtures/config-authoring", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/config-authoring/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/config-authoring/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const ko = await readFile(new URL("./fixtures/config-authoring/dist/ko/index.html", import.meta.url), "utf8")
  const en = await readFile(new URL("./fixtures/config-authoring/dist/en/index.html", import.meta.url), "utf8")
  assert.match(ko, /^<!doctype html><html lang="ko"><head>.*<link rel="manifest" href="\/manifest\.json">.*<link rel="stylesheet" href="\/assets\/app\.css">/)
  assert.match(ko, /<title>KO page<\/title>/)
  assert.doesNotMatch(ko, /<script/)
  assert.match(en, /^<!doctype html><html lang="en">/)
  assert.equal(await readFile(new URL("./fixtures/config-authoring/dist/assets/app.css", import.meta.url), "utf8"), "main { color: rebeccapurple; }\n")
  assert.deepEqual(JSON.parse(await readFile(new URL("./fixtures/config-authoring/dist/manifest.json", import.meta.url), "utf8")), { name: "Config fixture" })
})

test("renders page layouts with collision-free layout and route scopes", async t => {
  const fixture = new URL("./fixtures/layout-scopes", import.meta.url)
  const invalidPage = new URL("./fixtures/layout-scopes/src/pages/invalid.tsx", import.meta.url)
  t.after(async () => {
    await rm(invalidPage, { force: true })
    await rm(new URL("./fixtures/layout-scopes/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/layout-scopes/dist", import.meta.url), { recursive: true, force: true })
  })

  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/layout-scopes/dist/items/[id]/index.html", import.meta.url), "utf8")
  const plain = await readFile(new URL("./fixtures/layout-scopes/dist/plain/index.html", import.meta.url), "utf8")
  const effects = await readFile(new URL("./fixtures/layout-scopes/dist/assets/effects/items/[id]/index.js", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/layout-scopes/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  const scoped = plan.find(route => route.route === "/items/[id]")

  assert.match(html, /^<!doctype html><html[^>]*><head>.*<\/head><body[^>]*><div data-shell="true">/s)
  assert.match(html, /<div data-shell="true">.*<template data-k-route-start><\/template><main.*<\/main><template data-k-route-end><\/template><footer>Layout footer<\/footer><\/div><\/body><\/html>$/s)
  assert.match(html, /data-k-ref="lr0".*data-k-ref="rr0"/s)
  assert.equal(scoped.version, 1)
  assert.deepEqual(scoped.states.map(state => [state.slot, state.id, state.lifetime]), [[0, "ls0", "layout"], [1, "ls1", "layout"], [2, "rs0", "route"], [3, "rs1", "route"]])
  assert.deepEqual(scoped.params, [{ name: "id", id: "rp0" }])
  assert.deepEqual(scoped.conditions.map(condition => condition.id), ["lc0", "rc0"])
  assert.deepEqual(scoped.lists.map(list => list.id), ["ll0", "rl0"])
  assert.deepEqual(scoped.effects.map(effect => effect.lifetime), ["layout", "layout", "route", "route"])
  assert.deepEqual(scoped.effects.filter(effect => effect.owner).map(effect => effect.owner), ["le0", "re0"])
  assert.ok(scoped.effects.every(effect => Object.hasOwn(effect, "scope") && !Object.hasOwn(effect, "captures")))
  assert.doesNotMatch(effects, /"lifetime":"(?:layout|route)"/)
  assert.match(plain, /data-k-text="s0"/)
  assert.doesNotMatch(plain, /data-k-route-(?:start|end)|data-k-text="rs0"/)

  const legacy = await renderPage(() => {
    const [count] = useState(1)
    return jsx("p", { children: count })
  }, { styles: false })
  assert.equal(legacy.html, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kudzu</title></head><body><p><span data-k-text="s0" data-k-value='1'>1</span></p></body></html>`)
  assert.deepEqual(legacy.plan.states, [{ slot: 0, id: "s0", name: "s0", initialValue: 1 }])
  assert.deepEqual(JSON.parse(JSON.stringify(legacy.plan)), legacy.plan)
  const ids = await renderPage(() => jsx("main", { id: useId() }), { styles: false }, {}, ({ children }) => jsx("div", { id: useId(), children }))
  assert.match(ids.html, /<div id="k-li0">.*<main id="k-ri0"><\/main>.*<\/div>/)
  await assert.rejects(renderPage(() => null, { styles: false, runtimeParams: ["id"] }, {}, () => useParams()), /useParams\(\) is only supported in route scope/)

  await writeFile(invalidPage, "export const layout = 1\nexport default function Page() { return <main /> }\n")
  const invalid = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(invalid.status, 0)
  assert.match(`${invalid.stdout}\n${invalid.stderr}`, /src\/pages\/invalid\.tsx:1:\d+ layout export must be a function/)
})

test("enhances configured emitted routes sharing one layout", async t => {
  const fixture = new URL("./fixtures/navigation", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/navigation/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/navigation/dist", import.meta.url), { recursive: true, force: true })
  })

  assert.throws(() => normalizeNavigation([]), /plain object/)
  assert.throws(() => normalizeNavigation({ routes: [] }), /nonempty array/)
  assert.throws(() => normalizeNavigation({ routes: ["/product", "/product"] }), /unique paths/)
  for (const path of ["product", "/product?x=1", "/product#x", "/a/../product", "/%2e%2e/product"]) assert.throws(() => normalizeNavigation({ routes: [path] }), /root-relative path/)

  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const product = await readFile(new URL("./fixtures/navigation/dist/product/index.html", import.meta.url), "utf8")
  const cart = await readFile(new URL("./fixtures/navigation/dist/cart/index.html", import.meta.url), "utf8")
  const chart = await readFile(new URL("./fixtures/navigation/dist/chart/index.html", import.meta.url), "utf8")
  const broken = await readFile(new URL("./fixtures/navigation/dist/broken/index.html", import.meta.url), "utf8")
  const item = await readFile(new URL("./fixtures/navigation/dist/items/[id]/index.html", import.meta.url), "utf8")
  const newItem = await readFile(new URL("./fixtures/navigation/dist/items/new/index.html", import.meta.url), "utf8")
  const genericItem = await readFile(new URL("./fixtures/navigation/dist/[section]/[id]/index.html", import.meta.url), "utf8")
  const itemParams = await readFile(new URL("./fixtures/navigation/dist/assets/params/items/[id]/index.js", import.meta.url), "utf8")
  const productEffects = await readFile(new URL("./fixtures/navigation/dist/assets/effects/product/index.js", import.meta.url), "utf8")
  const outside = await readFile(new URL("./fixtures/navigation/dist/outside/index.html", import.meta.url), "utf8")
  const navigation = await readNavigationRuntime(fixture, "/shop/product")

  const second = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(second.status, 0, `${second.stdout}\n${second.stderr}`)
  assert.equal(await readFile(new URL("./fixtures/navigation/dist/product/index.html", import.meta.url), "utf8"), product)
  assert.equal(await readFile(new URL("./fixtures/navigation/dist/cart/index.html", import.meta.url), "utf8"), cart)
  assert.equal(await readNavigationRuntime(fixture, "/shop/product"), navigation)

  for (const html of [product, cart, chart, broken, item, newItem, genericItem]) {
    assert.match(html, /^<!doctype html>.*<body[^>]+data-k-application="a-a8d4d2fb8e9e69eb"[^>]+data-k-layout="l-a8d4d2fb8e9e69eb".*data-k-route-start.*data-k-route-end.*<\/body><\/html>$/s)
    assert.match(html, /data-k-route="\/(?:product|cart|chart|broken|items\/(?:\[id\]|new)|\[section\]\/\[id\])"/)
    assert.equal((html.match(/<script[^>]+kudzu-navigation\.js/g) ?? []).length, 1)
  }
  assert.doesNotMatch(outside, /data-k-(?:application|layout)|kudzu-navigation\.js|data-k-capability/)
  assert.match(navigation, /popstate/)
  assert.match(navigation, /\/shop\/product/)
  assert.match(navigation, /\/items\/\[id\]/)
  assert.match(navigation, /path:"\/shop\/items\/new"/)
  assert.match(navigation, /base:"\/shop",segments:\["items",null\]/)
  assert.ok(navigation.indexOf('segments:["items",null]') < navigation.indexOf("segments:[null,null]"))
  assert.match(itemParams, /export\s*\{[^}]*initializeParams|export function initializeParams/)
  assert.match(itemParams, /decodeURIComponent/)
  assert.doesNotMatch(itemParams, /location\.pathname/)
  assert.doesNotMatch(productEffects, /registerMountHook|registerUnmountHook|data-k-effect/)
  assert.doesNotMatch(navigation, /[?&](?:v|t)=|Date\.now|Math\.random/)
  assert.ok(gzipSync(navigation).length > 0)

  const chrome = chromePaths.find(existsSync)
  assert.match(chart, /data-chart="true" data-sample="0"/)
  if (chrome) await runNavigationBrowserTest(fixture, chrome)
})

test("specializes effect-free exact navigation", async t => {
  const fixture = new URL("./fixtures/navigation-static", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/navigation-static/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/navigation-static/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, result.stderr)
  const navigation = await readNavigationRuntime(fixture, "/")
  const runtime = await readRuntime("navigation-static", "kudzu.js")
  assert.doesNotMatch(navigation, /capabilities|mountInitial|mountRouteEffects|initializeParams|pagehide|decodeSegment/)
  assert.doesNotMatch(runtime, /indexOf/)
})

test("emits independent shared-layout navigation groups", async t => {
  const fixture = new URL("./fixtures/navigation-groups", import.meta.url)
  const config = new URL("kudzu.config.mjs", `${fixture.href}/`)
  const originalConfig = await readFile(config, "utf8")
  const exactDiagnostic = new URL("src/pages/items/new.tsx", `${fixture.href}/`)
  const runtimeDiagnostic = new URL("src/pages/[section]/[slug].tsx", `${fixture.href}/`)
  t.after(async () => {
    await writeFile(config, originalConfig)
    await rm(exactDiagnostic, { force: true })
    await rm(runtimeDiagnostic, { force: true })
    await rm(new URL("./fixtures/navigation-groups/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/navigation-groups/dist", import.meta.url), { recursive: true, force: true })
  })

  assert.throws(() => normalizeNavigation({ routes: ["/a"], groups: [{ routes: ["/b"] }] }), /exactly one/)
  assert.throws(() => normalizeNavigation({ groups: [] }), /nonempty array/)
  assert.throws(() => normalizeNavigation({ groups: [null] }), /groups\[0\] must be a plain object/)
  assert.throws(() => normalizeNavigation({ groups: [{ routes: ["/a"], name: "a" }] }), /groups\[0\] only supports routes/)
  assert.throws(() => normalizeNavigation({ groups: [{ routes: ["/a"] }, { routes: ["/a"] }] }), /duplicates kudzu\.config navigation\.groups\[0\]/)

  const groups = normalizeNavigation({ groups: [{ routes: ["/alpha", "/items/[id]"] }, { routes: ["/beta", "/gamma"] }] })
  const buildFixture = () => spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  const first = buildFixture()
  assert.equal(first.status, 0, `${first.stdout}\n${first.stderr}`)
  const assetA = groups[0].assetName
  const assetB = groups[1].assetName
  const alpha = await readFile(new URL("dist/alpha/index.html", `${fixture.href}/`), "utf8")
  const beta = await readFile(new URL("dist/beta/index.html", `${fixture.href}/`), "utf8")
  const outside = await readFile(new URL("dist/outside/index.html", `${fixture.href}/`), "utf8")
  const nativeItem = await readFile(new URL("dist/items/native/index.html", `${fixture.href}/`), "utf8")
  const artifacts = JSON.parse(await readFile(new URL(".kudzu/kudzu-artifacts.json", `${fixture.href}/`), "utf8"))
  const routeArtifact = route => artifacts.routes.find(entry => entry.route === route)
  assert.equal(routeArtifact("/app/alpha").runtime.family, routeArtifact("/app/items/[id]").runtime.family)
  assert.equal(routeArtifact("/app/beta").runtime.family, routeArtifact("/app/gamma").runtime.family)
  assert.notEqual(routeArtifact("/app/alpha").runtime.family, routeArtifact("/app/beta").runtime.family)
  assert.notEqual(routeArtifact("/app/alpha").capability.signature, routeArtifact("/app/items/[id]").capability.signature)
  const sourceA = await readNavigationRuntime(fixture, "/app/alpha")
  const sourceB = await readNavigationRuntime(fixture, "/app/beta")
  assert.match(alpha, new RegExp(assetA.replace(".", "\\.")))
  assert.doesNotMatch(alpha, new RegExp(assetB.replace(".", "\\.")))
  assert.match(beta, new RegExp(assetB.replace(".", "\\.")))
  assert.doesNotMatch(beta, new RegExp(assetA.replace(".", "\\.")))
  assert.match(sourceA, /\/app\/alpha/)
  assert.match(sourceA, /\/items\/\[id\]/)
  assert.match(sourceA, /id:"\/items\/native",path:"\/app\/items\/native",native:!0/)
  assert.doesNotMatch(sourceA, /\/app\/(?:beta|gamma)/)
  assert.match(sourceB, /\/app\/beta/)
  assert.match(sourceB, /\/app\/gamma/)
  assert.doesNotMatch(sourceB, /\/app\/alpha|\/items\/\[id\]/)
  assert.doesNotMatch(sourceB, /capabilities|mountInitial|mountRouteEffects|initializeParams|pagehide|decodeSegment/)
  assert.doesNotMatch(outside, /data-k-(?:application|layout|route)|kudzu-navigation|data-k-capability/)
  assert.doesNotMatch(nativeItem, /data-k-(?:application|layout|route)|kudzu-navigation|data-k-capability/)
  assert.match(alpha, /href="\/app\/assets\/styles\/shell-a\.css" data-k-route-style/)
  assert.match(alpha, /href="\/app\/assets\/styles\/alpha\.css" data-k-route-style/)
  assert.doesNotMatch(alpha, /styles\/(?:item|shell-b|beta|gamma)\.css/)
  assert.match(beta, /href="\/app\/assets\/styles\/shell-b\.css" data-k-route-style/)
  assert.match(beta, /href="\/app\/assets\/styles\/beta\.css" data-k-route-style/)
  assert.doesNotMatch(beta, /styles\/(?:shell-a|alpha|item|gamma)\.css/)
  assert.doesNotMatch(outside, /data-k-route-style|assets\/styles\//)

  await writeFile(config, `export default { base: "/app", navigation: { groups: [{ routes: ["/beta", "/gamma"] }, { routes: ["/alpha", "/items/[id]"] }] } }\n`)
  const reordered = buildFixture()
  assert.equal(reordered.status, 0, `${reordered.stdout}\n${reordered.stderr}`)
  assert.equal(await readNavigationRuntime(fixture, "/app/alpha"), sourceA)
  assert.equal(await readNavigationRuntime(fixture, "/app/beta"), sourceB)
  assert.equal(await readFile(new URL("dist/alpha/index.html", `${fixture.href}/`), "utf8"), alpha)
  const reorderedArtifacts = JSON.parse(await readFile(new URL(".kudzu/kudzu-artifacts.json", `${fixture.href}/`), "utf8"))
  assert.deepEqual([...new Set(reorderedArtifacts.routes.flatMap(route => route.runtime.entries.filter(path => path.includes("kudzu-navigation-"))).map(path => path.split("/").at(-1)))].sort(), [assetA, assetB].sort())

  await writeFile(config, originalConfig)
  const rebuilt = buildFixture()
  assert.equal(rebuilt.status, 0, `${rebuilt.stdout}\n${rebuilt.stderr}`)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNavigationGroupsBrowserTest(fixture, chrome)

  const invalidBuild = async (navigation, pattern) => {
    await writeFile(config, `export default { base: "/app", navigation: ${JSON.stringify(navigation)} }\n`)
    const result = buildFixture()
    assert.notEqual(result.status, 0)
    assert.match(`${result.stdout}\n${result.stderr}`, pattern)
  }
  await invalidBuild({ groups: [{ routes: ["/missing"] }] }, /navigation\.groups\[0\] route "\/missing" is not an emitted route/)
  await invalidBuild({ groups: [{ routes: ["/outside"] }] }, /navigation\.groups\[0\] emitted route "\/app\/outside" must export a layout function/)
  await invalidBuild({ groups: [{ routes: ["/alpha", "/beta"] }] }, /routes "\/alpha" and "\/beta" must export the same layout function identity/)
  await mkdir(new URL("src/pages/items", `${fixture.href}/`), { recursive: true })
  await writeFile(exactDiagnostic, 'import { ShellB } from "../../ShellB"\nexport const layout = ShellB\nexport default function Page() { return <main>New</main> }\n')
  await invalidBuild({ groups: [{ routes: ["/items/[id]"] }, { routes: ["/items/new"] }] }, /overlap.*groups\[0\] route "\/items\/\[id\]".*groups\[1\] route "\/items\/new"/)
  await mkdir(new URL("src/pages/[section]", `${fixture.href}/`), { recursive: true })
  await writeFile(runtimeDiagnostic, 'import { ShellB } from "../../ShellB"\nexport const layout = ShellB\nexport const runtimeParams = true\nexport default function Page() { return <main>Generic</main> }\n')
  await invalidBuild({ groups: [{ routes: ["/items/[id]"] }, { routes: ["/[section]/[slug]"] }] }, /overlap.*groups\[0\] route "\/items\/\[id\]".*groups\[1\] route "\/\[section\]\/\[slug\]"/)
})

test("plans DOM-owned effects in navigation groups", async () => {
  function OwnedEffect() {
    useEffect(() => {}, [], "/effect.js", "effect0", [], [], "fixture.tsx:4:5", false)
    return jsx("span", { children: "owned" })
  }
  function Page() {
    const [shown] = useState(true)
    return conditional("and", shown, () => jsx(OwnedEffect, {}), () => null, "/condition.js", "condition0", [["shown", shown]], [])
  }
  const result = await renderPage(Page, { styles: false, navigationAsset: "/navigation.js" })
  assert.equal(result.plan.effects[0].owner, "e0")
  assert.match(result.html, /data-k-effect="e0"/)
})

test("owns conditional and keyed effects across navigation lifetimes", async t => {
  const fixture = new URL("./fixtures/navigation-owned-effects", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/navigation-owned-effects/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/navigation-owned-effects/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const entry = await readFile(new URL("./fixtures/navigation-owned-effects/dist/assets/effects/index.js", import.meta.url), "utf8")
  const runtime = await readRuntime("navigation-owned-effects", "kudzu.js")
  const listRuntime = await readRuntime("navigation-owned-effects", "kudzu-list.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/navigation-owned-effects/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(entry, /registerMountHook|registerUnmountHook/)
  assert.match(entry, /registerListItemHook/)
  assert.doesNotMatch(entry, /dependencyIds/)
  assert.match(runtime, /registerListItemHook|notifyListItem/)
  assert.match(listRuntime, /notifyListItem/)
  assert.match(entry, /mountLayoutEffects|mountRouteEffects/)
  assert.match(runtime, /indexOf/)
  assert.deepEqual(plan.effects.map(effect => [effect.lifetime, effect.owner, effect.list, effect.itemDependencies, effect.listState]), [
    ["layout", "le0", undefined, undefined, undefined],
    ["route", "re0", undefined, undefined, undefined],
    ["route", "re1", true, ["id"], "rs4"],
    ["route", "re2", true, ["name"], "rs4"]
  ])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runOwnedNavigationEffectBrowserTest(fixture, chrome)
})

test("rejects stylesheets rendered in the document body", async t => {
  const fixture = new URL("./fixtures/body-stylesheet", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/body-stylesheet/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/body-stylesheet/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:2:\d+ Stylesheets must be placed under src\/ or declared in kudzu\.config styles so Kudzu can emit them in <head>/)
  await assert.rejects(
    renderPage(() => jsx("link", { rel: "stylesheet", href: "/late.css" }), { styles: false }),
    /Stylesheets must be placed under src\/ or declared in kudzu\.config styles/
  )
  await assert.rejects(
    renderPage(() => jsx("lInK", { REL: "stylesheet", href: "/late.css" }), { styles: false }),
    /Stylesheets must be placed under src\/ or declared in kudzu\.config styles/
  )
})

test("rejects ambiguous global stylesheet URLs", async t => {
  const fixture = new URL("./fixtures/global-styles-invalid", import.meta.url)
  const dist = new URL("./fixtures/global-styles-invalid/dist/", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/global-styles-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/global-styles-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  await mkdir(dist, { recursive: true })
  await writeFile(new URL("last-good.txt", dist), "keep")
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /kudzu\.config styles\[0\] must be root-relative or an absolute HTTP URL/)
  assert.equal(await readFile(new URL("last-good.txt", dist), "utf8"), "keep")
})

test("removes unused initial state bootstrapping from both runtimes", async () => {
  for (const file of ["runtime.js", "shared-runtime.js"]) {
    const source = await readFile(new URL(`../framework/${file}`, import.meta.url), "utf8")
    assert.doesNotMatch(specializeRuntime(source, [], false), /initialState/)
  }
})

test("applies setters immediately in source order and commits once", () => {
  const state = new Map([["s0", 7], ["s1", false]])
  const commits = []
  const logs = []

  applyCommands(state, [
    ["set", "s0", 10],
    ["log", "s0", "first"],
    ["add", "s0", 1],
    ["log", "s0", "second"],
    ["add", "s0", -2],
    ["toggle", "s1", false]
  ], (id, value) => {
    commits.push([id, value])
  }, (...values) => {
    logs.push(values)
  })

  assert.equal(state.get("s0"), 9)
  assert.equal(state.get("s1"), true)
  assert.deepEqual(logs, [["first", 10], ["second", 11]])
  assert.deepEqual(commits, [["s0", 9], ["s1", true]])
})

test("does not serialize unused state on static pages", async () => {
  const result = await renderPage(() => {
    useState(1n)
    return "static"
  }, { styles: false })
  assert.doesNotMatch(result.html, /data-k-state/)
  assert.equal(result.hasBehaviors, false)
})

test("escapes compact JSON attributes", async () => {
  const result = await renderPage(() => {
    const [value] = useState("it's <&")
    return jsx("button", { onClick: behavior([["set", value, "it's <&"]]), children: "Set" })
  }, { styles: false })
  assert.match(result.html, /data-k-on-click='\[\["set","s0","it&#39;s &lt;&amp;"\]\]'/)
})

test("escapes custom runtime asset URLs", async () => {
  const result = await renderPage(() => {
    const [value] = useState(false)
    return jsx("button", { onClick: behavior([["set", value, true]]), children: "Set" })
  }, { styles: false, runtimeAsset: '\"><script data-injected>' })
  assert.match(result.html, /src="&quot;&gt;&lt;script data-injected&gt;"/)
  assert.doesNotMatch(result.html, /<script data-injected>/)
})

test("renders reactive SVG structures and rejects reactive MathML structures", async () => {
  const conditionalResult = await renderPage(() => {
    const [open] = useState(true)
    const branch = conditional("and", true, () => jsx("circle", {}), () => null, "/binding.js", "binding0", [["open", open]], [])
    return jsx("svg", { children: branch })
  }, { styles: false })
  assert.match(conditionalResult.html, /data-k-svg-true="&lt;circle&gt;&lt;\/circle&gt;"/)

  const listResult = await renderPage(() => {
    const [items] = useState([{ id: 1 }])
    return jsx("svg", { children: list(items, "id", item => jsx("circle", { "data-id": item.id })) })
  }, { styles: false })
  assert.match(listResult.html, /data-k-svg-template="&lt;circle data-k-list-root=/)

  await assert.rejects(renderPage(() => {
    const [open] = useState(true)
    const branch = conditional("and", true, () => jsx("mi", {}), () => null, "/binding.js", "binding0", [["open", open]], [])
    return jsx("math", { children: branch })
  }, { styles: false }), /Reactive conditional DOM is not supported inside math/)

  await assert.rejects(renderPage(() => {
    const [items] = useState([{ id: 1 }])
    return jsx("math", { children: list(items, "id", item => jsx("mi", { children: item.id })) })
  }, { styles: false }), /Reactive keyed lists are not supported inside math/)

  await assert.rejects(renderPage(() => {
    const [items] = useState([{ id: 1, children: [{ id: 2 }] }])
    return jsx("svg", { children: list(items, "id", () => jsx("g", { children: list(items, "id", child => jsx("circle", { "data-id": child.id }), "children") })) })
  }, { styles: false }), /Nested reactive keyed lists are not supported inside svg/)

  await assert.rejects(renderPage(() => {
    const [items] = useState([{ id: 1, visible: true }])
    return jsx("svg", { children: list(items, "id", item => jsx("g", { children: listConditional("and", () => item.visible, () => jsx("circle", {}), () => null, "/list.js", "condition0") })) })
  }, { styles: false }), /Keyed row conditions are not supported inside svg/)
})

test("normalizes React-shaped SVG presentation attributes", async () => {
  const result = await renderPage(() => jsx("svg", {
    viewBox: "0 0 24 24",
    children: jsx("path", { fillRule: "evenodd", clipRule: "evenodd", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" })
  }), { styles: false })
  assert.match(result.html, /<svg viewBox="0 0 24 24"><path fill-rule="evenodd" clip-rule="evenodd" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><\/path><\/svg>/)
})

test("rejects unsafe or reserved reactive attributes", async () => {
  await assert.rejects(renderPage(() => jsx("button", { onclick: "alert(1)" }), { styles: false }), /onclick must use a camelCase event handler/)
  await assert.rejects(renderPage(() => jsx("div", { "data-k-bind-class": "user" }), { styles: false }), /reserved data-k-\* prefix/)
  await assert.rejects(renderPage(() => jsx("div", { "DATA-K-BIND-CLASS": "user" }), { styles: false }), /reserved data-k-\* prefix/)
  await assert.rejects(renderPage(() => {
    const [style] = useState("color:red")
    return jsx("div", { style })
  }, { styles: false }), /style must be an object/)
})

test("renders object refs and rejects unsupported ref shapes", async () => {
  const result = await renderPage(() => {
    const inputRef = useRef(null)
    return jsx("input", { ref: inputRef })
  }, { styles: false })
  assert.match(result.html, /<input data-k-ref="r0">/)
  await assert.rejects(renderPage(() => jsx("input", { ref: { current: null } }), { styles: false }), /ref must be created by useRef/)
  await assert.rejects(renderPage(() => {
    const inputRef = useRef(null)
    const [items] = useState([{ id: 1 }])
    return list(items, "id", () => jsx("input", { ref: inputRef }))
  }, { styles: false }), /Refs in keyed lists must be declared by the keyed row component/)
})

test("renders static raw HTML and rejects reactive or conflicting content", async () => {
  const result = await renderPage(() => jsx("article", { dangerouslySetInnerHTML: { __html: "<strong>Trusted</strong>" } }), { styles: false })
  assert.match(result.html, /<article><strong>Trusted<\/strong><\/article>/)
  await assert.rejects(renderPage(() => {
    const [html] = useState("<strong>Reactive</strong>")
    return jsx("article", { dangerouslySetInnerHTML: { __html: html } })
  }, { styles: false }), /Reactive dangerouslySetInnerHTML is not supported/)
  await assert.rejects(renderPage(() => jsx("article", { dangerouslySetInnerHTML: { __html: "<b>Raw</b>" }, children: "Text" }), { styles: false }), /cannot be used with children/)
})

test("renders context defaults and nested providers", async () => {
  const Theme = createContext("default")
  const Value = () => jsx("span", { children: useContext(Theme) })
  const result = await renderPage(() => jsx(Symbol.for("kudzu.fragment"), { children: [
    jsx(Value, {}),
    jsx(Theme.Provider, { value: "outer", children: [jsx(Value, {}), jsx(Theme.Provider, { value: "inner", children: jsx(Value, {}) })] })
  ] }), { styles: false })
  assert.match(result.html, /<span>default<\/span><span>outer<\/span><span>inner<\/span>/)
  await assert.rejects(renderPage(() => useContext({}), { styles: false }), /requires a Kudzu context/)
})

test("rejects non-serializable keyed list data", async () => {
  for (const [key, value, message] of [
    [NaN, "value", /finite number/],
    [1, undefined, /JSON-safe values/]
  ]) {
    await assert.rejects(renderPage(() => {
      const [items] = useState([{ id: key, name: value }])
      return list(items, "id", item => jsx("p", { children: item.name }))
    }, { styles: false }), message)
  }
  await assert.rejects(renderPage(() => {
    const item = []
    item.id = 1
    item.name = "array"
    const [items] = useState([item])
    return list(items, "id", entry => jsx("p", { children: entry.name }))
  }, { styles: false }), /must be ordinary plain objects/)
  await assert.rejects(renderPage(() => {
    const item = { name: "hidden key" }
    Object.defineProperty(item, "id", { value: 1 })
    const [items] = useState([item])
    return list(items, "id", entry => jsx("p", { children: entry.name }))
  }, { styles: false }), /non-enumerable properties/)
  await assert.rejects(renderPage(() => {
    const item = Object.assign(Object.create(null), { id: 1, name: "Oak" })
    const [items] = useState([item])
    return list(items, "id", entry => jsx("p", { children: entry.name }))
  }, { styles: false }), /ordinary plain objects/)
  await assert.rejects(renderPage(() => {
    const [items] = useState([{ id: 1, nested: Object.assign(Object.create(null), { name: "Oak" }) }])
    return list(items, "id", entry => jsx("p", { children: entry.id }))
  }, { styles: false }), /ordinary plain objects/)
})

test("uses object state as a nested keyed list ownership anchor", async () => {
  const result = await renderPage(() => {
    const [parents] = useState([{ id: "parent", children: [{ id: "child" }] }])
    const [data] = useState({ parents: parents.value })
    return list(parents, "id", () => jsx("section", {
      children: list(data, "id", child => jsx("p", { "data-child": child.id }), "children")
    }))
  }, { styles: false })
  assert.match(result.html, /data-child="child"/)

  await assert.rejects(renderPage(() => {
    const [data] = useState({ items: [{ id: "item" }] })
    return list(data, "id", () => jsx("p", {}))
  }, { styles: false }), /A keyed list must use local array state/)

  await assert.rejects(renderPage(() => {
    const [parents] = useState([{ id: "parent", children: {} }])
    const [data] = useState({ parents: parents.value })
    return list(parents, "id", () => jsx("section", {
      children: list(data, "id", child => jsx("p", { "data-child": child.id }), "children")
    }))
  }, { styles: false }), /Nested keyed list property "children" must remain an array/)
})

test("renders JSON-safe primitive positional list data", async () => {
  const result = await renderPage(() => {
    const [items] = useState(["Oak", 7])
    return list(items, null, () => jsx("p", { children: "row" }))
  }, { styles: false })
  assert.match(result.html, /data-k-state='\[\["s0",\["Oak",7\]\]\]'/)
  assert.equal((result.html.match(/<p[^>]*>row<\/p>/g) ?? []).length, 3)
})

test("seeds text state used only by an empty keyed list template", async () => {
  const result = await renderPage(() => {
    const [items] = useState([])
    const [count] = useState(7)
    return list(items, "id", () => jsx("p", { children: count }))
  }, { styles: false })
  assert.match(result.html, /data-k-state='\[\["s0",\[\]\],\["s1",7\]\]'/)
})

test("produces the same execution plan for the same input", async () => {
  await build({ quiet: true })
  const first = await readFile(new URL("../.kudzu/kudzu-plan.json", import.meta.url), "utf8")
  await build({ quiet: true })
  const second = await readFile(new URL("../.kudzu/kudzu-plan.json", import.meta.url), "utf8")
  assert.equal(second, first)
})

test("emits dynamic routes from getStaticPaths with page props", async t => {
  const fixture = new URL("./fixtures/dynamic", import.meta.url)
  const config = new URL("./fixtures/dynamic/kudzu.config.mjs", import.meta.url)
  await writeFile(config, `
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
export default {
  base: "/newsletter",
  async afterBuild({ outDir, routes }) {
    await writeFile(join(outDir, "routes.json"), JSON.stringify(routes))
  }
}
`)
  t.after(async () => {
    await rm(config, { force: true })
    await rm(new URL("./fixtures/dynamic/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/dynamic/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  assert.match(result.stdout, /Built 2 page\(s\), 2 interactive page\(s\)/)
  const oak = await readFile(new URL("./fixtures/dynamic/dist/posts/oak/index.html", import.meta.url), "utf8")
  const pine = await readFile(new URL("./fixtures/dynamic/dist/posts/pine/index.html", import.meta.url), "utf8")
  assert.match(oak, /href="\/newsletter\/assets\/newsletter\.css"/)
  assert.match(oak, /href="\/newsletter\/assets\/style\.css"/)
  assert.match(oak, /rel="icon" href="\/newsletter\/icon\.svg"/)
  assert.match(oak, /rel="manifest" href="\/newsletter\/manifest\.webmanifest"/)
  assert.match(oak, /src="\/newsletter\/assets\/runtime\/[a-f0-9]+\/kudzu(?:-binding)?\.js"/)
  assert.match(oak, /src="\/newsletter\/assets\/effects\/posts\/oak\/index\.js"/)
  assert.match(oak, /data-title="Oak".*<h1>Oak<\/h1><p>Score: 7<\/p><p data-mounted="true">.*pending.*<\/p><section><article><strong>Oak body<\/strong><\/article><\/section>/)
  assert.match(pine, /data-title="Pine".*<h1>Pine<\/h1><p>Score: 9<\/p><p data-mounted="true">.*pending.*<\/p><section><article><strong>Pine body<\/strong><\/article><\/section>/)
  assert.equal(existsSync(new URL("./fixtures/dynamic/dist/assets/newsletter.css", import.meta.url)), true)
  assert.equal(existsSync(new URL("./fixtures/dynamic/dist/assets/style.css", import.meta.url)), true)
  assert.deepEqual(JSON.parse(await readFile(new URL("./fixtures/dynamic/dist/routes.json", import.meta.url), "utf8")), ["/newsletter/posts/oak", "/newsletter/posts/pine"])
  const plans = JSON.parse(await readFile(new URL("./fixtures/dynamic/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.deepEqual(plans.map(plan => plan.route), ["/newsletter/posts/oak", "/newsletter/posts/pine"])
  assert.deepEqual(plans.map(plan => plan.events[0].native.scope.title), ["Oak", "Pine"])
  assert.deepEqual(plans.map(plan => plan.effects[0].scope.title), ["Oak", "Pine"])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runDynamicBrowserTest(fixture, chrome)
})

test("rejects unsafe dynamic route params", async t => {
  const fixture = new URL("./fixtures/dynamic-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/dynamic-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/dynamic-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Invalid param "slug" for route \[slug\]/)
})

test("compiles runtime route params to a static fallback and route ESM", async t => {
  const fixture = new URL("./fixtures/runtime-params", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/runtime-params/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/runtime-params/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/runtime-params/dist/orgs/[org]/items/[id]/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/runtime-params/dist/orgs/acme/items/new/index.html", import.meta.url), "utf8")
  const params = await readFile(new URL("./fixtures/runtime-params/dist/assets/params/orgs/[org]/items/[id]/index.js", import.meta.url), "utf8")
  const effect = await readFile(new URL("./fixtures/runtime-params/dist/assets/effects/orgs/[org]/items/[id]/index.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/runtime-params/.kudzu/pages/orgs/[org]/items/[id].mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/runtime-params/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  const afterBuild = JSON.parse(await readFile(new URL("./fixtures/runtime-params/dist/rewrites.json", import.meta.url), "utf8"))
  assert.match(html, /data-k-text="p0"/)
  assert.match(html, /data-k-text="p1"/)
  assert.match(html, /<a data-help="true" href="\/%ED%8F%AC%ED%84%B8\/help">Help<\/a>/)
  assert.match(html, /kudzu\.js.*params\/orgs\/\[org\]\/items\/\[id\]\/index\.js.*kudzu-binding\.js.*effects\/orgs\/\[org\]\/items\/\[id\]\/index\.js/s)
  assert.match(staticHtml, /data-static-new/)
  assert.doesNotMatch(staticHtml, /<script|data-k-state/)
  assert.match(params, /location\.pathname/)
  assert.match(params, /decodeURIComponent/)
  assert.doesNotMatch(params, /pushState|popstate|preventDefault/)
  assert.match(effect, /params\/orgs\/\[org\]\/items\/\[id\]\/index\.js/)
  assert.match(component, /useParams as useRouteParams.*@kudzujs\/core/)
  assert.doesNotMatch(component, /react-router-dom/)
  assert.deepEqual(plan.routes.find(route => route.route.includes("[org]")).params, [{ name: "org", id: "p0" }, { name: "id", id: "p1" }])
  assert.deepEqual(plan.routes.find(route => route.route.includes("[org]")).effects[0].dependencies, ["p0", "p1"])
  assert.equal(plan.routes.find(route => route.route.endsWith("/new")).params.length, 0)
  assert.deepEqual(plan.rewrites, afterBuild.rewrites)
  assert.equal(afterBuild.base, "/%ED%8F%AC%ED%84%B8")
  assert.deepEqual(plan.rewrites[0].pattern, "/%ED%8F%AC%ED%84%B8/orgs/[org]/items/[id]")
  assert.deepEqual(plan.rewrites[0].file, "orgs/[org]/items/[id]/index.html")
  const paramModule = new URL("./fixtures/runtime-params/dist/assets/params/orgs/[org]/items/[id]/index.js", import.meta.url).href
  const runParamModule = pathname => spawnSync(process.execPath, ["--input-type=module", "-e", `globalThis.location={pathname:${JSON.stringify(pathname)}};globalThis.document={body:{dataset:{}},querySelectorAll:()=>[]};await import(${JSON.stringify(`${paramModule}?path=${encodeURIComponent(pathname)}`)})`], { encoding: "utf8" })
  assert.equal(runParamModule("/%ED%8F%AC%ED%84%B8/orgs/acme/items/report.json").status, 0)
  assert.equal(runParamModule("/%ed%8f%ac%ed%84%b8/orgs/acme/items/report.json").status, 0)
  assert.equal(runParamModule("/%ED%8F%AC%ED%84%B8/orgs/acme/items/report%2Ejson").status, 0)
  for (const pathname of [
    "/%ED%8F%AC%ED%84%B8/orgs/acme/items/%2F",
    "/%ED%8F%AC%ED%84%B8/orgs/acme/items/%252f",
    "/%ED%8F%AC%ED%84%B8/orgs/acme/items/%252e%252e",
    "/%ED%8F%AC%ED%84%B8/orgs/acme/items/%C2%85",
    "/%ED%8F%AC%ED%84%B8/orgs/acme/items/%E0%A4%A",
    "/%ED%8F%AC%ED%84%B8/orgs/acme/items/../secret"
  ]) assert.notEqual(runParamModule(pathname).status, 0, pathname)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runRuntimeParamsBrowserTest(fixture, chrome)
})

test("rejects invalid runtime route declarations", () => {
  for (const [fixture, message] of [
    ["runtime-params-invalid-static", /runtimeParams requires a bracket page/],
    ["runtime-params-invalid-value", /runtimeParams must be exactly true/],
    ["runtime-params-invalid-paths", /cannot be combined with getStaticPaths/],
    ["runtime-params-invalid-partial", /must occupy a complete path segment/],
    ["runtime-params-invalid-hook", /useParams\(\) requires export const runtimeParams = true/],
    ["runtime-params-invalid-duplicate", /duplicate runtime parameter "id"/],
    ["runtime-params-invalid-name", /invalid runtime parameter name "bad-name"/],
    ["runtime-params-invalid-catchall", /Catch-all routes are not supported/],
    ["runtime-params-invalid-ambiguous", /Ambiguous runtime routes/]
  ]) {
    const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL(`./fixtures/${fixture}`, import.meta.url), encoding: "utf8" })
    assert.notEqual(result.status, 0)
    assert.match(`${result.stdout}\n${result.stderr}`, message)
  }
})

test("orders overlapping runtime rewrites by specificity", async t => {
  const fixture = new URL("./fixtures/runtime-params-specificity", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/runtime-params-specificity/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/runtime-params-specificity/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const plan = JSON.parse(await readFile(new URL("./fixtures/runtime-params-specificity/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.deepEqual(plan.rewrites.map(rewrite => rewrite.pattern), ["/items/new/[tab]", "/items/[id]/[tab]"])
})

test("patches reactive attributes and form properties without a VDOM", async t => {
  const fixture = new URL("./fixtures/bindings", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/bindings/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/bindings/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
    cwd: fixture,
    encoding: "utf8"
  })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)

  const html = await readFile(new URL("./fixtures/bindings/dist/index.html", import.meta.url), "utf8")
  const bindings = await readFile(new URL("./fixtures/bindings/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const commandRuntime = await readRuntime("bindings", "kudzu.js")
  const bindingRuntime = await readRuntime("bindings", "kudzu-binding.js")
  const serialization = await readRuntime("bindings", "kudzu-serialization.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/bindings/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /class="idle" data-k-bind-class=/)
  assert.match(html, /data-derived="true" title="Kudzu!:idle" data-k-bind-attrs=.*Kudzu!:idle/)
  assert.match(html, /disabled data-k-bind-disabled=/)
  assert.match(html, /value="Kudzu" data-k-bind-value=/)
  assert.match(html, /value="Kudzu!" data-k-bind-value=/)
  assert.match(html, /value="false" data-k-bind-value=/)
  assert.match(html, /type="checkbox" data-k-bind-checked=/)
  assert.match(html, /type="radio" checked data-k-bind-checked=/)
  assert.match(html, /<select data-k-bind-value=.*<option>Kudzu<\/option><option selected>Grown<\/option><\/select>/)
  assert.match(html, /class="waiting" data-k-bind-class=.*aria-checked="false" data-state="closed" hidden title="Inactive" data-k-bind-attrs=/)
  assert.match(html, /style="color:red;width:8px;opacity:0.5;--accent:1" data-k-bind-style=/)
  assert.match(html, /<output data-formatted="true" title="12" data-k-bind-attrs=.*>.*12.*<\/output>/)
  assert.match(html, /class="prop-active">Static prop/)
  assert.match(html, /class="prop-idle" data-k-bind-class=.*>Static prop/)
  assert.match(html, /class="nested-idle" data-k-bind-class=.*>Nested/)
  assert.match(html, /class="off">Shadowed/)
  assert.match(html, /data-shadowed="true">.*Kudzu:document\|location\|history\|navigator\|console.*<\/div>/)
  assert.match(html, /<body data-k-state=/)
  assert.match(html, /kudzu-binding\.js/)
  assert.doesNotMatch(html, /kudzu-list\.js/)
  assert.equal(await hasRuntime("bindings", "kudzu-list.js"), false)
  assert.doesNotMatch(html, /kudzu-native\.js/)
  assert.doesNotMatch(commandRuntime, /patchBinding|data-k-bind/)
  assert.match(commandRuntime, /registerCommitter/)
  assert.match(commandRuntime, /\["change","click"\]/)
  assert.match(bindingRuntime, /patchBinding|data-k-bind/)
  assert.match(bindingRuntime, /Reactive text marker has no end|k-text:/)
  assert.equal(plan.conditions.length, 0)
  assert.doesNotMatch(bindingRuntime, /data-k-if|data-k-true|data-k-false/, "attribute/text bindings must not ship unused conditional DOM ownership")
  assert.match(bindingRuntime, /kudzu-style\.js/)
  assert.equal(await hasRuntime("bindings", "kudzu-style.js"), true)
  assert.match(serialization, /as deserialize/)
  assert.match(bindings, /as binding0/)
  assert.match(bindings, /\.get\("active"\)/)
  assert.doesNotMatch(bindings, /activeClass|decoratedName|derivedStatus/)
  assert.match(bindings, /new Intl\.NumberFormat\("en-US"\)\.format\(Math\.round/)
  assert.doesNotMatch(bindings, /displayValue|formattedValue/)
  assert.doesNotMatch(bindings, /\beval\b|new Function/)
  assert.equal(plan.bindings.length, 24)
  assert.ok(plan.bindings.some(binding => Object.keys(binding.scopeBindings ?? {}).length > 0))
  assert.match(bindingRuntime, /scopeBindings/, "nested component-prop evaluators must retain recursive context and dependency support")
  const resolveDescriptor = descriptor => ({ ...descriptor, module: new URL(`./fixtures/bindings/dist${descriptor.module}`, import.meta.url).href, scopeBindings: Object.fromEntries(Object.entries(descriptor.scopeBindings).map(([name, binding]) => [name, resolveDescriptor(binding)])) })
  const nestedDescriptor = resolveDescriptor(plan.bindings.find(binding => Object.keys(binding.scopeBindings ?? {}).length > 0))
  for (const [bindingUrl, stateUrl] of [
    [await runtimeAssetUrl("bindings", "kudzu-binding.js"), await runtimeAssetUrl("bindings", "kudzu.js")],
    [new URL("../framework/binding-runtime.js", import.meta.url), new URL("../framework/shared-runtime.js", import.meta.url)]
  ]) {
    const { loadEvaluator } = await import(bindingUrl.href)
    const { browserState } = await import(stateUrl.href)
    const hadState = browserState.has("s1"), previous = browserState.get("s1")
    try {
      browserState.set("s1", "Kudzu")
      const nested = await loadEvaluator(nestedDescriptor)
      assert.deepEqual([...nested.stateIds], ["s1"])
      assert.equal(nested.read(), "Kudzu!")
      browserState.set("s1", "Grown")
      assert.equal(nested.read(), "Grown!", "nested evaluator reads current state in compiled and generic runtime")
    } finally {
      if (hadState) browserState.set("s1", previous)
      else browserState.delete("s1")
    }
  }

  const evaluators = await import(`${new URL("./fixtures/bindings/dist/assets/handlers/pages/index.js", import.meta.url).href}?v=${Date.now()}`)
  const context = {
    get: name => name === "active" ? true : name === "name" ? "Kudzu" : undefined,
    scope: name => name === "active" ? true : name === "activeClass" ? "is-active" : name === "item" ? 1 : name === "value" ? "Kudzu!" : ["document", "location", "history", "navigator", "console"].includes(name) ? name : undefined
  }
  assert.equal(evaluators.binding0(context), "prop-active")
  assert.equal(evaluators.binding1(context), "Kudzu!")
  assert.equal(evaluators.binding2(context), "Kudzu!:active")
  assert.equal(evaluators.binding3(context), "Kudzu!:active")
  assert.equal(evaluators.binding4(context), JSON.stringify({ active: true }))
  assert.equal(evaluators.binding5(context), "nested-1")
  assert.equal(evaluators.binding7(context), false)
  assert.equal(evaluators.binding8(context), "Kudzu!")
  assert.ok(Object.values(evaluators).some(evaluate => evaluate(context) === "Kudzu!:active"))
  assert.ok(Object.values(evaluators).some(evaluate => evaluate(context) === "1,235"))
  assert.ok(Object.values(evaluators).some(evaluate => evaluate(context) === "Kudzu:document|location|history|navigator|console"))

  const attributes = new Map()
  let value = "old"
  let checked = false
  const node = {
    get value() { return value },
    set value(next) { value = next },
    get checked() { return checked },
    set checked(next) { checked = next },
    setAttribute: (name, entry) => attributes.set(name, entry),
    removeAttribute: name => attributes.delete(name),
    toggleAttribute: (name, enabled) => enabled ? attributes.set(name, "") : attributes.delete(name)
  }
  patchBinding(node, "class", "ready")
  assert.equal(attributes.get("class"), "ready")
  patchBinding(node, "class", false)
  assert.equal(attributes.has("class"), false)
  patchBinding(node, "disabled", true)
  assert.equal(attributes.has("disabled"), true)
  patchBinding(node, "disabled", false)
  assert.equal(attributes.has("disabled"), false)
  patchBinding(node, "value", "next")
  assert.equal(node.value, "next")
  patchBinding(node, "value", false)
  assert.equal(node.value, "false")
  patchBinding(node, "checked", true)
  assert.equal(node.checked, true)
  patchBinding(node, "checked", 0)
  assert.equal(node.checked, false)
  patchBinding(node, "aria-expanded", false)
  assert.equal(attributes.get("aria-expanded"), "false")
  patchBinding(node, "data-state", false)
  assert.equal(attributes.get("data-state"), "false")
  patchBinding(node, "hidden", true)
  assert.equal(attributes.get("hidden"), "")
  patchBinding(node, "hidden", false)
  assert.equal(attributes.has("hidden"), false)
  patchBinding(node, "title", "Ready")
  assert.equal(attributes.get("title"), "Ready")
  patchBinding(node, "title", null)
  assert.equal(attributes.has("title"), false)
  patchBinding(node, "style", { marginTop: 12, opacity: 0.5, "--gap": 2 })
  assert.equal(attributes.get("style"), "margin-top:12px;opacity:0.5;--gap:2")
  patchBinding(node, "style", null)
  assert.equal(attributes.has("style"), false)
})

test("rejects impure reactive JSX locals", () => {
  const fixture = new URL("./fixtures/reactive-local-invalid-call", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Reactive JSX local expressions cannot call arbitrary functions/)
})

test("rejects asynchronous imported reactive calculations", () => {
  const fixture = new URL("./fixtures/reactive-imported-calculation-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Reactive imported calculations must be synchronous functions/)
})

test("rejects imported reactive calculations without object results", () => {
  const fixture = new URL("./fixtures/reactive-imported-calculation-shape-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Reactive imported calculations must return a plain object/)
})

test("rejects imported reactive calculations with fallthrough paths", () => {
  const fixture = new URL("./fixtures/reactive-imported-calculation-fallthrough-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Reactive imported calculations must return a plain object/)
})

test("rejects dynamic reactive Intl locales", () => {
  const fixture = new URL("./fixtures/reactive-local-invalid-intl", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Reactive JSX Intl\.NumberFormat requires exactly one static string locale/)
})

test("compiles a selected Derived field as an effect dependency", async t => {
  const fixture = new URL("./fixtures/derived-medusa-product-actions", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/derived-medusa-product-actions/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/derived-medusa-product-actions/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const source = inspectSourceResult(fixture, "src/pages/index.tsx")
  const derived = source.moduleIR.derived.find(entry => entry.kind === "calculation")
  assert.deepEqual(derived.calculation, { binding: 0, fields: ["id", "price", "available"] })
  assert.deepEqual(derived.signals, [0, 1])
  assert.deepEqual(source.moduleIR.bindings[0].signals, [0, 1])
  assert.deepEqual(source.moduleIR.bindings[1].derived, { derived: derived.slot, fields: ["price"] })
  assert.deepEqual(source.moduleIR.bindings[2].derived, { derived: derived.slot, fields: ["available"] })
  assert.deepEqual(source.moduleIR.effects[0].dependencies, [{ kind: "derived", derived: derived.slot, sources: [0, 1], field: "id", evaluator: 0 }])
  assert.deepEqual(source.moduleIR.effects[0].subscriptions, [0, 1])

  const html = await readFile(new URL("./fixtures/derived-medusa-product-actions/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/derived-medusa-product-actions/dist/static/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/derived-medusa-product-actions/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  const effectEntry = await readFile(new URL("./fixtures/derived-medusa-product-actions/dist/assets/effects/index.js", import.meta.url), "utf8")
  assert.match(html, /<output>.*20,000.*<button[^>]*>Add to cart/s)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.equal(plan.effects[0].dependencyEvaluators[0].field, "id")
  assert.deepEqual(plan.effects[0].dependencyEvaluators[0].states, { color: "s0", size: "s1" })
  assert.match(effectEntry, /calculated dependency/)
  assert.doesNotMatch(effectEntry, /evaluateCollectionExpression|kudzu-collection-selector/)
  assert.equal(await hasRuntime("derived-medusa-product-actions", "kudzu-collection-selector.js"), false)

  const preferred = inspectSourceResult(fixture, "src/pages/preference.tsx")
  const preferredDerived = preferred.moduleIR.derived.find(entry => entry.kind === "calculation")
  assert.deepEqual(preferredDerived.signals, [0, 1], "static configuration must not allocate another signal")
  assert.match(preferred.moduleIR.bindings[0].code, /derivePreferredVariant\([\s\S]*"Black"/)
  const preferencePlan = JSON.parse(await readFile(new URL("./fixtures/derived-medusa-product-actions/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/preference")
  assert.equal(preferencePlan.states.length, 2)
  assert.deepEqual(preferencePlan.effects[0].dependencyEvaluators[0].states, { color: "s0", size: "s1" })
  assert.deepEqual(preferencePlan.effects[0].dependencyEvaluators[0].scope, {}, "static arguments normalize into the existing evaluator")

  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runDerivedCalculationBrowserTest(fixture, chrome)
})

test("reuses one Derived identity for an unrelated financial projection", async t => {
  const fixture = new URL("./fixtures/derived-mercury-profit-sharing", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/derived-mercury-profit-sharing/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/derived-mercury-profit-sharing/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const source = inspectSourceResult(fixture, "src/pages/index.tsx")
  const derived = source.moduleIR.derived.find(entry => entry.kind === "calculation")
  assert.deepEqual(derived.calculation, { binding: 0, fields: ["totalProfit", "totalRevenue", "rows"] })
  assert.deepEqual(derived.signals, [0, 1, 2, 3])
  assert.deepEqual(source.moduleIR.effects[0].dependencies, [{ kind: "derived", derived: derived.slot, sources: [0, 1, 2, 3], field: "totalProfit", evaluator: 0 }])
  const calculatedBlock = source.moduleIR.keyedBlocks.find(block => block.collection.kind === "binding")
  assert.ok(calculatedBlock)
  assert.deepEqual(source.moduleIR.bindings[calculatedBlock.collection.binding].derived, { derived: derived.slot, fields: ["rows"] })

  const html = await readFile(new URL("./fixtures/derived-mercury-profit-sharing/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/derived-mercury-profit-sharing/dist/static/index.html", import.meta.url), "utf8")
  assert.match(html, /data-revenue[^>]*>.*2310.*data-profit[^>]*>.*462/s)
  assert.match(html, /data-year="1"[^>]*>.*1100.*220.*data-year="2"[^>]*>.*1210.*242/s)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.equal(await hasRuntime("derived-mercury-profit-sharing", "kudzu-collection-selector.js"), false)

  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runMercuryDerivedBrowserTest(fixture, chrome)
})

test("compiles conditional DOM branches with nested behavior", async t => {
  const fixture = new URL("./fixtures/conditionals", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/conditionals/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/conditionals/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
    cwd: fixture,
    encoding: "utf8"
  })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)

  const html = await readFile(new URL("./fixtures/conditionals/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/conditionals/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const evaluators = await readFile(new URL("./fixtures/conditionals/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const runtime = await readRuntime("conditionals", "kudzu-binding.js")
  const commandRuntime = await readRuntime("conditionals", "kudzu.js")
  const nativeRuntime = await readRuntime("conditionals", "kudzu-native.js")
  const serialization = await readRuntime("conditionals", "kudzu-serialization.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/conditionals/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]

  assert.match(component, /__kConditional/)
  assert.match(component, /function EarlyReturn[\s\S]*return __kConditional/)
  assert.match(component, /function AssignedLocal[\s\S]*const view = __kConditional/)
  assert.doesNotMatch(component, /value: __kBinding\([^)]*setContextCount/)
  assert.match(html, /data-k-if=/)
  assert.match(html, /data-k-if-end="c0"/)
  assert.match(html, /Closed state/)
  assert.match(html, /Static condition/)
  assert.match(html, /Static local/)
  assert.match(html, /Local closed/)
  assert.match(html, /2 remaining/)
  assert.match(html, /data-context="true" class="theme-light"/)
  assert.match(html, /data-theme="nested" class="theme-nested">nested/)
  assert.match(html, /data-theme="default" class="theme-default">default/)
  assert.match(html, /data-k-state=/)
  assert.match(html, /kudzu-binding\.js/)
  assert.doesNotMatch(html, /kudzu-list\.js/)
  assert.match(html, /assets\/native\/index\.js/)
  assert.match(runtime, /template\[data-k-if\]/)
  assert.match(runtime, /comparePoint/, "nested reactive branches must retain descendant lifecycle traversal")
  assert.doesNotMatch(runtime, /createContextualFragment/)
  assert.match(commandRuntime, /\["click"\]/)
  assert.match(nativeRuntime, /\["click"\]/)
  assert.match(serialization, /setter/)
  assert.match(evaluators, /as binding/)
  assert.doesNotMatch(evaluators, /\beval\b|new Function/)
  assert.equal(plan.conditions.length, 18)
  assert.ok(plan.events.some(event => event.native))
  assert.ok(plan.events.some(event => (JSON.stringify(event.native?.scope) ?? "").includes('"type":"setter"')))
  assert.ok(plan.bindings.some(binding => (JSON.stringify(binding.scope) ?? "").includes('"type":"state"')))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runConditionalBrowserTest(fixture, chrome)
})

test("rejects effectful reactive render statements", () => {
  const fixture = new URL("./fixtures/conditional-invalid-statement", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /must use terminal returns or exhaustive adjacent JSX assignment/)
})

test("compiles and patches keyed reactive lists without remounting existing keys", async t => {
  const fixture = new URL("./fixtures/lists", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lists/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lists/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
    cwd: fixture,
    encoding: "utf8"
  })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)

  const html = await readFile(new URL("./fixtures/lists/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/lists/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const runtime = await readRuntime("lists", "kudzu-list.js")
  const handlers = await readFile(new URL("./fixtures/lists/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/lists/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  const browserFiles = (await readdir(new URL("./fixtures/lists/dist", import.meta.url), { recursive: true })).filter(file => file.endsWith(".js"))
  const browserOutput = (await Promise.all(browserFiles.map(file => readFile(new URL(`./fixtures/lists/dist/${file}`, import.meta.url), "utf8")))).join("\n")
  assert.match(component, /export function ItemRow/)
  assert.match(component, /export const TableRow/)
  assert.doesNotMatch(component, /_(?:jsx|jsxs)\((?:ItemRow|TableRow)/)
  assert.doesNotMatch(browserOutput, /\b(?:ItemRow|TableRow)\b/)
  assert.match(component, /__kList\(items, "id"/)
  assert.match(component, /const rows = undefined/)
  assert.match(component, /const unusedRows = undefined/)
  assert.match(component, /__kListExpression/)
  assert.match(component, /__kListConditional/)
  assert.match(component, /__kListItem/)
  assert.match(component, /const TableRow = \(\{ item \}\) =>/)
  assert.match(component, /"data-row": __kListField/)
  assert.doesNotMatch(component.slice(component.indexOf("function ItemRow"), component.indexOf("export const TableRow")), /__kList/)
  assert.match(html, /<li data-id="1".*>.*Oak/)
  assert.match(html, /<tr data-row="2"/)
  assert.match(html, /data-static.*Static/)
  assert.doesNotMatch(html, /data-k-list-item/)
  assert.match(html, /data-k-list-text="name"/)
  assert.match(html, /data-k-list-attrs=/)
  assert.match(html, /class="active" aria-label="Oak item"/)
  assert.match(html, /style="opacity:1;border-width:1px;--tone:warm"/)
  assert.match(html, /style="color:brown"/)
  assert.match(html, /OAK<template data-k-list-expression-end><\/template> tree/)
  assert.match(html, /data-k-list-expression=/)
  assert.match(html, /data-k-list-expression-attrs=/)
  assert.match(html, /data-k-list-condition=/)
  assert.match(html, /data-k-list-condition-end/)
  assert.match(html, /data-k-list-events=/)
  assert.match(html, /data-k-native-click=/)
  assert.match(html, /kudzu-list\.js/)
  assert.match(html, /assets\/native\/index\.js/)
  assert.match(runtime, /kudzu-style\.js/)
  assert.equal(await hasRuntime("lists", "kudzu-style.js"), true)
  assert.equal(await hasRuntime("lists", "kudzu-collection-selector.js"), false)
  assert.doesNotMatch(runtime, /collection-selector|selectCollection|Rendered collection/)
  assert.doesNotMatch(runtime, /list-index|\.indexed|\.selector|kListConditionHandler|no matching template/)
  assert.doesNotMatch(html, /kudzu-binding\.js/)
  assert.equal(await hasRuntime("lists", "kudzu-binding.js"), false)
  assert.match(runtime, /Keyed list state must remain an array/)
  assert.match(runtime, /Keyed list condition marker has no end/)
  assert.doesNotMatch(runtime, /createContextualFragment/)
  assert.match(runtime, /\.children\[/)
  assert.doesNotMatch(html, /data-k-effects|data-k-effect-item/)
  assert.doesNotMatch(runtime, /data-k-effects|kEffectItem/)
  assert.doesNotMatch(runtime, /\beval\b|new Function/)
  assert.match(handlers, /as handler/)
  assert.match(handlers, /as listExpression/)
  assert.match(handlers, /\.scope\("item"\)/)
  assert.doesNotMatch(handlers, /\beval\b|new Function/)
  assert.equal(plan.lists.length, 4)
  assert.equal(plan.lists[0].state, "s0")
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runListBrowserTest(fixture, chrome)
})

test("patches conditional and keyed SVG ranges in their namespace", async t => {
  const fixture = new URL("./fixtures/svg-structures", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/svg-structures/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/svg-structures/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)

  const html = await readFile(new URL("./fixtures/svg-structures/dist/index.html", import.meta.url), "utf8")
  const bindingRuntime = await readRuntime("svg-structures", "kudzu-binding.js")
  const listRuntime = await readRuntime("svg-structures", "kudzu-list.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/svg-structures/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-k-svg-true=/)
  assert.match(html, /data-k-svg-template=/)
  assert.match(bindingRuntime, /createContextualFragment/)
  assert.match(listRuntime, /createContextualFragment/)
  assert.equal(plan.conditions[0].svg, true)
  assert.equal(plan.lists[0].svg, true)

  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSvgStructureBrowserTest(fixture, chrome)
})

test("reevaluates calculated collection fields through keyed SVG lists", async t => {
  const fixture = new URL("./fixtures/calculated-collections", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/calculated-collections/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/calculated-collections/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const sourceResult = inspectSourceResult(fixture, "src/pages/index.tsx")
  const calculatedBlock = sourceResult.moduleIR.keyedBlocks.find(block => block.collection.kind === "binding")
  assert.ok(calculatedBlock)
  assert.equal(sourceResult.moduleIR.bindings[calculatedBlock.collection.binding].keyedBlock, calculatedBlock.slot)

  const html = await readFile(new URL("./fixtures/calculated-collections/dist/index.html", import.meta.url), "utf8")
  const ordinaryHtml = await readFile(new URL("./fixtures/calculated-collections/dist/ordinary/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/calculated-collections/dist/static/index.html", import.meta.url), "utf8")
  const runtime = await readRuntime("calculated-collections", "kudzu-list.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/calculated-collections/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  const route = plan.find(entry => entry.route === "/")

  assert.match(html, /<svg[^>]+data-chart.*<circle[^>]+data-point="a"[^>]+class="point "[^>]+cx="10"[^>]+role="button"[^>]+aria-label="Alpha"[^>]+aria-describedby="point-tooltip"[^>]+aria-current="false".*<circle[^>]+data-point="b"/s)
  assert.match(html, /"expressionStates":\["s\d+"\]/)
  assert.match(html, /data-k-list-expression-attrs=&#39;[^>]*selectedId/)
  assert.match(html, /id="point-tooltip" role="tooltip" aria-live="polite" hidden(?:="true")?[^>]*>.*No point selected/s)
  assert.match(html, /data-k-list='[^']+"source":\{"module":"\/assets\/handlers\/pages\/index\.js","handler":"binding\d+"/)
  assert.equal(route.lists[0].source.handler, "binding1")
  assert.equal(route.lists[0].selector, undefined)
  assert.doesNotMatch(runtime, /selectCollection/)
  assert.match(runtime, /import\("\.\/kudzu-binding\.js"\)/)
  assert.doesNotMatch(runtime, /kTextBindings/)
  assert.equal(await hasRuntime("calculated-collections", "kudzu-collection-selector.js"), false)
  assert.match(ordinaryHtml, /kudzu-list\.js/)
  assert.doesNotMatch(ordinaryHtml, /kudzu-binding\.js/)
  assert.doesNotMatch(staticHtml, /<script/)

  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runCalculatedCollectionsBrowserTest(fixture, chrome)
})

test("compiles synchronous rendered collection selectors and React positional keys", async t => {
  const fixture = new URL("./fixtures/rendered-collections", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/rendered-collections/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/rendered-collections/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const derived = inspectSourceResult(fixture, "src/pages/index.tsx").moduleIR.derived
  assert.ok(derived.some(entry => entry.kind === "selector" && entry.selector.some(step => step[0] === "filter")))
  const html = await readFile(new URL("./fixtures/rendered-collections/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/rendered-collections/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const runtime = await readRuntime("rendered-collections", "kudzu-list.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/rendered-collections/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-stable[\s\S]*"keys":\["a","c"\]/)
  assert.match(html, /data-reused[\s\S]*"keys":\["a","c"\]/)
  assert.match(html, /data-imported[\s\S]*"keys":\["a","c"\]/)
  assert.match(html, /data-page[\s\S]*"keys":\["a","b"\]/)
  assert.match(html, /data-search[\s\S]*"keys":\["a","b","c"\]/)
  assert.match(html, /data-search-count[^>]*>[\s\S]*3[\s\S]* articles/)
  assert.match(html, /data-search-results[\s\S]*"keys":\["a","b","c"\]/)
  assert.match(html, /data-sorted[\s\S]*"keys":\["a","b","c"\]/)
  assert.match(html, /data-from-map[\s\S]*0-Alpha[\s\S]*2-Gamma/)
  assert.match(html, /data-flat[\s\S]*Xray/)
  assert.match(html, /data-undefined[^>]*>[\s\S]*Alpha/)
  assert.doesNotMatch(html.match(/<div data-undefined>[\s\S]*?<\/div>/)?.[0] ?? "", /Beta/)
  assert.match(html, /data-conditional-and[\s\S]*"keys":\["a"\][\s\S]*Alpha/)
  assert.match(html, /data-conditional-ternary[\s\S]*"keys":\["a","c"\]/)
  assert.match(component, /JSON\.parse\("\[\[\\"filter\\"/)
  assert.match(component, /__kList\(items, null/)
  assert.doesNotMatch(component, /selectVisible\(items\)/)
  assert.ok(plan.lists.some(list => list.key === null && list.indexed))
  assert.ok(plan.lists.some(list => list.selector?.some(operation => operation[0] === "flatMap")))
  assert.ok(plan.lists.some(list => list.ownerField === "children" && list.selector?.some(operation => operation[0] === "filter")))
  assert.ok(plan.lists.some(list => list.selector?.some(operation => operation[0] === "slice") && Object.values(list.selectorStates ?? {}).includes("s2")))
  assert.ok(plan.lists.some(list => list.selector?.some(operation => operation[0] === "filter") && Object.values(list.selectorStates ?? {}).includes("s3")))
  assert.ok(plan.lists.some(list => list.selector?.some(operation => operation[0] === "sort")))
  assert.ok(new Set(plan.lists.flatMap(list => Object.values(list.selectorStates ?? {}))).size >= 3)
  assert.doesNotMatch(runtime, /\beval\b|new Function|Promise|async /)
  assert.equal(await hasRuntime("rendered-collections", "kudzu-collection-selector.js"), true)
  const invalid = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL("./fixtures/rendered-collections-invalid", import.meta.url), encoding: "utf8" })
  assert.notEqual(invalid.status, 0)
  assert.match(`${invalid.stdout}\n${invalid.stderr}`, /rendered-collections-invalid\/src\/pages\/index\.tsx:\d+:\d+ Rendered collection filter\(\) callback must be a synchronous arrow function/)
  const invalidAlias = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL("./fixtures/rendered-collection-alias-invalid", import.meta.url), encoding: "utf8" })
  assert.notEqual(invalidAlias.status, 0)
  assert.match(`${invalidAlias.stdout}\n${invalidAlias.stderr}`, /rendered-collection-alias-invalid\/src\/pages\/index\.tsx:\d+:\d+ Rendered collection alias "visible" may only be used as a rendered collection source/)
  const invalidChild = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL("./fixtures/computed-child-collection-invalid", import.meta.url), encoding: "utf8" })
  assert.notEqual(invalidChild.status, 0)
  assert.match(`${invalidChild.stdout}\n${invalidChild.stderr}`, /computed-child-collection-invalid\/src\/pages\/index\.tsx:\d+:\d+ Computed child collection alias "visibleChildren" must be used exactly once/)
  const invalidImported = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL("./fixtures/imported-collection-transform-invalid", import.meta.url), encoding: "utf8" })
  assert.notEqual(invalidImported.status, 0)
  assert.match(`${invalidImported.stdout}\n${invalidImported.stderr}`, /imported-collection-transform-invalid\/src\/selectVisible\.ts:\d+:\d+ Rendered collection expression identifier "includeVisible" is not allowed/)
  const invalidSlice = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL("./fixtures/slice-collection-invalid", import.meta.url), encoding: "utf8" })
  assert.notEqual(invalidSlice.status, 0)
  assert.match(`${invalidSlice.stdout}\n${invalidSlice.stderr}`, /slice-collection-invalid\/src\/pages\/index\.tsx:\d+:\d+ Rendered collection expressions cannot call arbitrary functions/)
  const invalidSort = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL("./fixtures/sorted-collection-invalid", import.meta.url), encoding: "utf8" })
  assert.notEqual(invalidSort.status, 0)
  assert.match(`${invalidSort.stdout}\n${invalidSort.stderr}`, /sorted-collection-invalid\/src\/pages\/index\.tsx:\d+:\d+ Rendered collections cannot use mutating sort\(\); use toSorted\(\)/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runRenderedCollectionBrowserTest(fixture, chrome)
})

test("compiles arbitrarily deep keyed lists owned by immediate parent rows", async t => {
  const fixture = new URL("./fixtures/nested-lists", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/nested-lists/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/nested-lists/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const keyedBlocks = inspectSourceResult(fixture, "src/pages/index.tsx").moduleIR.keyedBlocks
  assert.deepEqual(keyedBlocks.map(block => [block.slot, block.parent, block.children, block.ownerField]), [
    [0, undefined, [1], undefined],
    [1, 0, [2, 4, 5], "items"],
    [2, 1, [3], "groups"],
    [3, 2, [], "options"],
    [4, 1, [], "badges"],
    [5, 1, [], "badges"]
  ])
  assert.deepEqual(JSON.parse(JSON.stringify(keyedBlocks)), keyedBlocks)
  const html = await readFile(new URL("./fixtures/nested-lists/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/nested-lists/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/nested-lists/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-category="c1"[\s\S]*Spa[\s\S]*data-item="a1"[\s\S]*Sauna[\s\S]*data-item="a2"[\s\S]*Massage/)
  assert.doesNotMatch(html, /data-category="c2"|data-item="b1"/)
  assert.equal((component.match(/__kList\(/g) ?? []).length, 6)
  assert.match(component, /__kList\(categories, "id", item =>[\s\S]*, "items", JSON\.parse\("\[\]"\), false\)/)
  assert.match(component, /__kList\(categories, "id", item =>[\s\S]*, "groups", JSON\.parse\("\[\]"\), false\)/)
  assert.match(component, /__kList\(categories, "id", item =>[\s\S]*, "options", JSON\.parse\("\[\]"\), false\)/)
  assert.equal((component.match(/, "badges", JSON\.parse\("\[\]"\), false\)/g) ?? []).length, 2)
  assert.equal(plan.lists.length, 6)
  assert.deepEqual(plan.lists.map(list => list.state), ["s0", "s0", "s0", "s0", "s0", "s0"])
  assert.deepEqual(plan.lists.filter(list => list.ownerField).map(list => list.ownerField), ["options", "groups", "badges", "badges", "items"])
  assert.deepEqual(plan.lists.filter(list => list.children).map(list => list.children.map(child => child.field)), [["options"], ["groups", "badges", "badges"], ["items"]])
  assert.equal(new Set(plan.lists.flatMap(list => list.children ?? []).map(child => child.id)).size, 5)
  assert.equal((html.match(/data-k-list-root="l1"/g) ?? []).length, 1)
  assert.equal((html.match(/data-k-list-root="l2"/g) ?? []).length, 1)
  assert.equal((html.match(/data-k-list-root="l3"/g) ?? []).length, 1)
  assert.doesNotMatch(html, /data-k-list-condition-handler/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNestedListBrowserTest(fixture, chrome)
})

test("refreshes indexed nested rows and treats optional direct properties as empty", async t => {
  const fixture = new URL("./fixtures/nested-indexed-optional", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/nested-indexed-optional/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/nested-indexed-optional/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const runtime = await readRuntime("nested-indexed-optional", "kudzu-list.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/nested-indexed-optional/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.ok(plan.lists.some(list => list.ownerField === "children" && list.indexed && !list.selector))
  assert.ok(plan.lists.some(list => list.ownerField === "optional" && !list.selector))
  assert.equal(await hasRuntime("nested-indexed-optional", "kudzu-collection-selector.js"), false)
  assert.doesNotMatch(runtime, /collection-selector|selectCollection/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNestedIndexedOptionalBrowserTest(fixture, chrome)
})

test("specializes local and imported nested keyed row components", async t => {
  const fixture = new URL("./fixtures/nested-component-lists", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/nested-component-lists/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/nested-component-lists/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const sourceResult = inspectSourceResult(fixture, "src/pages/index.tsx")
  const repeatedKeyedBlocks = inspectSourceResult(fixture, "src/pages/index.tsx").moduleIR.keyedBlocks
  assert.deepEqual(repeatedKeyedBlocks, sourceResult.moduleIR.keyedBlocks)
  const recursiveBlock = sourceResult.moduleIR.keyedBlocks.find(block => block.rowStates.length)
  assert.deepEqual(recursiveBlock.specializations, [3, 4, 5])
  assert.deepEqual(sourceResult.moduleIR.signals[recursiveBlock.rowStates[0].signal].reference.owner, { kind: "specialization", slot: 5 })
  assert.equal(recursiveBlock.rowRefs[0].specialization, 5)
  assert.ok(sourceResult.moduleIR.handlers.some(handler => handler.role === "effect" && handler.keyedBlock === recursiveBlock.slot))
  assert.ok(sourceResult.moduleIR.bindings.some(binding => binding.role === "list-expression" && binding.keyedBlock === recursiveBlock.slot))
  const html = await readFile(new URL("./fixtures/nested-component-lists/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/nested-component-lists/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/nested-component-lists/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-local-item="a1"[\s\S]*SAUNA[\s\S]*data-imported-item="a1"[\s\S]*SAUNA/)
  assert.doesNotMatch(component, /<LocalItem|<LocalShell|<LocalStatus|<ImportedItem|<ImportedShell|<ImportedStatus/)
  assert.equal((component.match(/__kList\(/g) ?? []).length, 4)
  assert.equal(plan.lists.length, 4)
  assert.equal(plan.lists.filter(list => list.ownerField === "items").length, 2)
  assert.ok(plan.lists.some(list => list.rowStates?.length === 1 && list.rowRefs?.length === 1))
  assert.ok(plan.effects.some(effect => effect.itemDependencies?.includes("title")))
  assert.equal(plan.lists.filter(list => list.ownerField === "items" && list.conditions).length, 1)
  assert.equal(plan.lists.filter(list => list.children).some(list => list.conditions), false)
  assert.equal((html.match(/data-k-list-condition(?=[ =>])/g) ?? []).length, 7)
  assert.equal((html.match(/data-k-list-condition='/g) ?? []).length, 3)
  assert.equal((html.match(/data-k-list-true/g) ?? []).length, 3)
  assert.equal((html.match(/data-k-list-root="l1"/g) ?? []).length, 1)
  assert.equal((html.match(/data-k-list-root="l3"/g) ?? []).length, 1)
  assert.match(html, /data-local-item="a1"[^>]*title="Sauna"[^>]*data-k-list-attrs(?=[ >])/)
  assert.match(html, /data-direct[^>]*data-k-list-text(?=[ >])>Sauna/)
  assert.match(html, /data-deep[^>]*data-k-list-text="title"/)
  assert.match(html, /data-deep[^>]*>Sauna/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNestedComponentListBrowserTest(fixture, chrome)
})

test("owns ordinary keyed-row hooks by structural site and ancestor key path", async t => {
  const fixture = new URL("./fixtures/keyed-row-hooks", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/keyed-row-hooks/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/keyed-row-hooks/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const keyedBlocks = inspectSourceResult(fixture, "src/pages/index.tsx").moduleIR.keyedBlocks
  assert.equal(keyedBlocks.length, 3)
  assert.deepEqual(keyedBlocks.map(block => [block.specializations, block.rowStates.length, block.rowRefs.length]), [[[0], 2, 0], [[1], 3, 1], [[2], 3, 1]])
  const sourceResult = inspectSourceResult(fixture, "src/pages/index.tsx")
  assert.deepEqual(keyedBlocks[0].selectorSignals.map(slot => sourceResult.moduleIR.signals[slot].debugName), ["showSecond"])
  const html = await readFile(new URL("./fixtures/keyed-row-hooks/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/keyed-row-hooks/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const runtime = await readRuntime("keyed-row-hooks", "kudzu-list.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/keyed-row-hooks/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /l0%3Dstring%3Ap1%2Fl1%3Dstring%3Ashared/)
  assert.match(html, /data-k-ref=/)
  assert.match(component, /__kRowUseState\(\{ updates: 0 \}/)
  assert.match(component, /__kRowUseState\(\[\]/)
  assert.match(component, /__kRowUseRef/)
  assert.match(runtime, /structuredClone|structuredClone\w*/)
  assert.match(runtime, /listRowPaths/)
  assert.doesNotMatch(runtime, /kRowPath/)
  assert.equal(plan.lists.filter(list => list.rowStates).length, 3)
  assert.equal(plan.lists.filter(list => list.rowRefs).length, 2)
  assert.ok(plan.lists.some(list => list.selector?.some(operation => operation[0] === "filter") && Object.values(list.selectorStates ?? {}).includes("s1")))
  assert.ok(plan.effects.some(effect => effect.dependencies?.some(id => id.includes("$k")) && effect.itemDependencies?.includes("label")))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runKeyedRowHooksBrowserTest(fixture, chrome)
})

test("owns flat keyed-row hooks without the nested-list capability", async t => {
  const fixture = new URL("./fixtures/keyed-row-hooks-flat", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/keyed-row-hooks-flat/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/keyed-row-hooks-flat/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const runtime = await readRuntime("keyed-row-hooks-flat", "kudzu-list.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/keyed-row-hooks-flat/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.equal(plan.lists.length, 1)
  assert.equal(plan.lists[0].ownerField, undefined)
  assert.ok(plan.lists[0].rowStates?.length)
  assert.equal(plan.lists[0].fastRelease, undefined, "row command listeners require unmount cleanup")
  assert.doesNotMatch(runtime, /Nested keyed list has no parent row|ownedLists|childPrototypes/)
  assert.doesNotMatch(runtime, /structuredClone|listIndexes|ownershipPaths|rowReplacements|kRowPath/)
  const html = await readFile(new URL("./fixtures/keyed-row-hooks-flat/dist/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(html, /l0%3D/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runFlatKeyedRowHooksBrowserTest(fixture, chrome)
})

test("lowers directly serializable lazy keyed-row state", async t => {
  const fixture = new URL("./fixtures/keyed-row-hooks-invalid-lazy", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/keyed-row-hooks-invalid-lazy/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/keyed-row-hooks-invalid-lazy/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const plan = JSON.parse(await readFile(new URL("./fixtures/keyed-row-hooks-invalid-lazy/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.deepEqual(plan.lists[0].rowStates.map(state => state.initialValue), [0])
})

test("rejects invalid keyed-row refs with source locations", async t => {
  const fixture = new URL("./fixtures/keyed-row-hooks-invalid-ref", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/keyed-row-hooks-invalid-ref/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/keyed-row-hooks-invalid-ref/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:4:\d+ Keyed row useRef\(\) must use the direct initial value null/)
  const machine = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build", "--json"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(machine.status, 0)
  const envelope = JSON.parse(machine.stderr)
  assert.equal(envelope.version, 1)
  assert.deepEqual(envelope.diagnostics[0], {
    code: "keyed.ref.initializer.unsupported",
    stage: "analyze",
    severity: "error",
    compatibilityClass: null,
    suggestion: "Initialize the object ref directly with null.",
    message: "Keyed row useRef() must use the direct initial value null",
    source: {
      file: "src/pages/index.tsx",
      start: envelope.diagnostics[0].source.start,
      end: envelope.diagnostics[0].source.end,
    },
  })
  assert.equal(envelope.diagnostics[0].source.start.line, 4)
})

test("integrates ordinary React-shaped collection, component, condition, and keyed-row hook authoring", async t => {
  const fixture = new URL("./fixtures/react-shaped-integration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-shaped-integration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-shaped-integration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-shaped-integration/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-shaped-integration/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/react-shaped-integration/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-stable[\s\S]*data-projection="a"[\s\S]*Alpha[\s\S]*data-projection="c"[\s\S]*Gamma/)
  assert.match(html, /data-primary[\s\S]*data-secondary/)
  assert.match(component, /const visible = undefined/)
  assert.ok(plan.lists.some(list => list.selector?.map(operation => operation[0]).join(",") === "flatMap,filter"))
  assert.ok(plan.lists.some(list => list.key === null && list.indexed))
  assert.ok(plan.lists.some(list => list.children?.map(child => child.field).join(",") === "primary,secondary"))
  assert.ok(plan.lists.some(list => list.rowStates?.length === 2 && list.rowRefs?.length === 1))
  assert.ok(plan.effects.some(effect => effect.itemDependencies?.includes("label")))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runReactShapedIntegrationBrowserTest(fixture, chrome)
})

test("builds React-imported landing pages without the React runtime", async t => {
  const fixture = new URL("./fixtures/landing-page-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/landing-page-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/landing-page-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/landing-page-migration/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/landing-page-migration/dist/static/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/landing-page-migration/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const sections = await readFile(new URL("./fixtures/landing-page-migration/.kudzu/LandingSections.mjs", import.meta.url), "utf8")
  const landingCss = await readFile(new URL("./fixtures/landing-page-migration/dist/assets/styles/landing.css", import.meta.url), "utf8")
  const moduleCss = await readFile(new URL("./fixtures/landing-page-migration/dist/assets/styles/Hero.module.css", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/landing-page-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(html, /Ship a faster landing page.*Static first.*Small runtime.*Built for the web/s)
  assert.match(html, /href="\/preview\/assets\/styles\/landing\.css".*href="\/preview\/assets\/styles\/Hero\.module\.css"/)
  assert.match(html, /src="\/preview\/assets\/assets\/hero\.svg"/)
  assert.match(html, /src="\/preview\/assets\/assets\/preview\.webp"/)
  assert.match(html, /src="\/preview\/assets\/assets\/badge\.png"/)
  assert.match(html, /class="k[0-9a-f]{8}_hero"/)
  assert.match(staticHtml, /class="k[0-9a-f]{8}_hero"/)
  assert.match(landingCss, /url\("\/preview\/assets\/assets\/landing\.woff2"\)/)
  assert.match(landingCss, /url\("\.\.\/assets\/not-a-file\.png"\).*"url\(\.\.\/assets\/not-a-file\.png\)"/s)
  assert.match(moduleCss, /\.k[0-9a-f]{8}_hero/)
  assert.match(moduleCss, /url\("?\/preview\/assets\/assets\/module-mark\.svg\?v=1#leaf"?\)/)
  assert.match(html, /aria-expanded="false"[^>]*data-k-bind-attrs/)
  assert.match(html, /data-k-if=/)
  assert.match(component, /import React, \{ useState \} from "@kudzujs\/core"/)
  assert.match(component, /useState\(false, "menuOpen"\)/)
  assert.doesNotMatch(sections, /(?:\.module\.css|\.webp\?url)/)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.equal(plan.find(route => route.route === "/preview/static").states.length, 0)
  for (const file of ["hero.svg", "preview.webp", "badge.png", "landing.woff2", "module-mark.svg"]) {
    assert.deepEqual(
      await readFile(new URL(`./fixtures/landing-page-migration/dist/assets/assets/${file}`, import.meta.url)),
      await readFile(new URL(`./fixtures/landing-page-migration/src/assets/${file}`, import.meta.url))
    )
  }
  for (const directory of [new URL("./fixtures/landing-page-migration/.kudzu/", import.meta.url), new URL("./fixtures/landing-page-migration/dist/", import.meta.url)]) {
    const files = (await readdir(directory, { recursive: true })).filter(file => /\.(?:html|js|mjs|json)$/.test(file))
    const output = (await Promise.all(files.map(file => readFile(new URL(file, directory), "utf8")))).join("\n")
    assert.doesNotMatch(output, /(?:\bfrom\s*|\bimport\s*\(\s*)["']react["']/)
  }
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runLandingPageMigrationBrowserTest(fixture, chrome)
})

test("specializes conventional component spreads and forwarded children", async t => {
  const fixture = new URL("./fixtures/component-composition", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/component-composition/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/component-composition/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/component-composition/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/component-composition/dist/static/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/component-composition/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(html, /landing-shell.*Compose an ordinary landing page.*Kudzu capabilities.*Static first.*Complete HTML at first load.* Compiled <small>directly<\/small>/s)
  assert.match(html, /data-feature="1".*data-feature="2"/s)
  assert.match(staticHtml, /class="static-card" data-kind="static".*Static composition/s)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.equal(plan.find(route => route.route === "/static").states.length, 0)
})

test("rejects dynamic specialized component prop spreads with a source diagnostic", () => {
  const fixture = new URL("./fixtures/component-composition-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Keyed list component prop spreads must use an inline object literal or one direct const object literal declared in the calling component/)
})

test("erases React forwardRef across ordinary component boundaries", async t => {
  const fixture = new URL("./fixtures/react-forward-ref", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-forward-ref/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-forward-ref/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-forward-ref/dist/index.html", import.meta.url), "utf8")
  assert.match(html, /<input aria-label="Local input" name="local" data-local="true" data-k-ref="r0">/)
  assert.match(html, /<input name="imported" aria-label="Imported input" data-imported="true" data-k-ref="r1">/)
  assert.match(html, /<input aria-label="Optional ref" name="optional" data-local="true">/)
  assert.doesNotMatch(html, /<script|\sref=/)
  for (const file of ["ImportedInput.mjs", "pages/index.mjs"]) {
    const output = await readFile(new URL(`./fixtures/react-forward-ref/.kudzu/${file}`, import.meta.url), "utf8")
    assert.doesNotMatch(output, /["']react["']|forwardRef/)
  }
})

test("migrates a React-shaped dialog to the native dialog element", async t => {
  const fixture = new URL("./fixtures/native-dialog-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/native-dialog-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/native-dialog-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/native-dialog-migration/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/native-dialog-migration/.kudzu/DialogContent.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/native-dialog-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(html, /<dialog aria-labelledby="dialog-title" aria-describedby="dialog-description"[^>]*data-k-native-cancel=[^>]*data-k-ref="r0">.*Edit profile.*Update your public profile.*Save changes.*Cancel<\/button>/s)
  assert.match(html, /id="dialog-trigger" data-k-ref="r1" data-k-native-click=/)
  assert.doesNotMatch(`${html}\n${component}`, /["']react["']|@radix-ui|forwardRef/)
  assert.deepEqual([...new Set(plan.routes[0].events.map(event => event.event))].sort(), ["cancel", "click"])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNativeDialogMigrationBrowserTest(fixture, chrome)
})

test("migrates a react-hook-form-shaped signup to native form semantics", async t => {
  const fixture = new URL("./fixtures/react-hook-form-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-hook-form-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-hook-form-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-hook-form-migration/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/react-hook-form-migration/dist/static/index.html", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/react-hook-form-migration/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-hook-form-migration/.kudzu/SignupField.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/react-hook-form-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(html, /<form id="signup-form" data-k-native-submit=/)
  assert.match(html, /<input id="email" name="email" type="email" required aria-invalid="false"/)
  assert.match(html, /<input id="password" name="password" type="password" required minLength="8"/)
  assert.match(handler, /new FormData\([^)]*currentTarget\)/)
  assert.doesNotMatch(`${html}\n${staticHtml}\n${handler}\n${component}`, /react-hook-form|["']react["']/)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.deepEqual(plan.routes.map(route => [route.route, route.events.map(event => event.event)]), [["/", ["submit"]], ["/static", []]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runReactHookFormMigrationBrowserTest(fixture, chrome)
})

test("migrates TanStack Query-shaped data by availability time", async t => {
  const fixture = new URL("./fixtures/tanstack-query-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/tanstack-query-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/tanstack-query-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const buildHtml = await readFile(new URL("./fixtures/tanstack-query-migration/dist/index.html", import.meta.url), "utf8")
  const browserHtml = await readFile(new URL("./fixtures/tanstack-query-migration/dist/browser/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/tanstack-query-migration/dist/static/index.html", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/tanstack-query-migration/dist/assets/handlers/pages/browser.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/tanstack-query-migration/.kudzu/pages/browser.mjs", import.meta.url), "utf8")
  const plans = JSON.parse(await readFile(new URL("./fixtures/tanstack-query-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(buildHtml, /Build-known products.*Build oak.*Build pine/s)
  assert.doesNotMatch(`${buildHtml}\n${staticHtml}`, /<script|data-k-state/)
  assert.match(browserHtml, /Browser-only products.*role="status">Loading products/s)
  assert.doesNotMatch(browserHtml, /Old oak|Fresh pine|Recovered cedar/)
  assert.match(handler, /fetch\(`\/api\/products\?request=/)
  assert.match(handler, /queryCleanup/)
  assert.doesNotMatch(`${buildHtml}\n${browserHtml}\n${staticHtml}\n${handler}\n${component}`, /@tanstack\/react-query|QueryClient|QueryClientProvider|["']react["']/)
  assert.deepEqual(plans.map(plan => [plan.route, plan.events.map(event => event.event), plan.effects.length]), [["/browser", ["click"], 1], ["/", [], 0], ["/static", [], 0]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runTanStackQueryMigrationBrowserTest(fixture, chrome)
})

test("migrates used Lucide icons to source-owned static SVG", async t => {
  const fixture = new URL("./fixtures/lucide-source-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lucide-source-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lucide-source-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/lucide-source-migration/dist/index.html", import.meta.url), "utf8")
  const icons = await readFile(new URL("./fixtures/lucide-source-migration/.kudzu/icons.mjs", import.meta.url), "utf8")
  const page = await readFile(new URL("./fixtures/lucide-source-migration/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const assets = await readdir(new URL("./fixtures/lucide-source-migration/dist/assets", import.meta.url), { recursive: true })
  assert.match(html, /<svg viewBox="0 0 24 24" width="28" height="20" fill="none" stroke="currentColor" stroke-width="1\.5" stroke-linecap="round" stroke-linejoin="round" data-icon="search" class="catalog-icon" role="img"><title>Search catalog<\/title>/)
  assert.match(html, /<svg viewBox="0 0 24 24" width="16" height="18" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" data-icon="check" class="status-icon" aria-hidden="true"><path/)
  assert.doesNotMatch(html, /data-icon="check"[^>]*><title>/)
  assert.doesNotMatch(html, /<script/)
  assert.deepEqual(assets.filter(file => /\.(?:js|mjs)$/.test(file)), [])
  assert.equal(existsSync(new URL("./fixtures/lucide-source-migration/.kudzu/UnusedIcon.mjs", import.meta.url)), false)
  assert.doesNotMatch(`${html}\n${icons}\n${page}`, /lucide-react|data-icon["']?: ["']unused|Unused icon|["']react["']/)
})

test("migrates Memos outline tracking with an effect-owned animation frame", async t => {
  const fixture = new URL("./fixtures/memos-outline-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/memos-outline-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/memos-outline-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/memos-outline-migration/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/memos-outline-migration/dist/static/index.html", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/memos-outline-migration/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/memos-outline-migration/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/memos-outline-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(html, /<nav aria-label="Memo outline">.*href="#overview".*href="#decisions".*href="#follow-up"/s)
  assert.match(handler, /requestAnimationFrame/)
  assert.match(handler, /cancelAnimationFrame/)
  assert.match(component, /const rafRef = \{ current: 0 \}/)
  assert.doesNotMatch(`${html}\n${handler}\n${component}`, /["']react["']/)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.deepEqual(plan.map(route => [route.route, route.events.map(event => event.event), route.effects.map(effect => effect.cleanup)]), [["/", ["click", "click", "click"], [true]], ["/static", [], []]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runMemosOutlineMigrationBrowserTest(fixture, chrome)
})

test("connects the Memos feed, CRUD, and realtime journey", async t => {
  const fixture = new URL("./fixtures/memos-feed-crud", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/memos-feed-crud/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/memos-feed-crud/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const output = new URL("./fixtures/memos-feed-crud/dist/", import.meta.url)
  const publicHtml = await readFile(new URL("public/index.html", output), "utf8")
  const feedHtml = await readFile(new URL("feed/index.html", output), "utf8")
  const handlerRoot = new URL("assets/handlers/", output)
  const files = await readdir(handlerRoot, { recursive: true })
  const handlers = await Promise.all(files.filter(file => file.endsWith(".js")).map(file => readFile(new URL(file, handlerRoot), "utf8")))
  const artifacts = JSON.parse(await readFile(new URL("./fixtures/memos-feed-crud/.kudzu/kudzu-artifacts.json", import.meta.url), "utf8"))
  assert.equal(artifacts.routes.length, 3)
  assert.match(feedHtml, /role="status">Loading memos/)
  assert.doesNotMatch(handlers.join("\n"), /zustand|tanstack|connectrpc|axios|["']react["']/i)
  assert.doesNotMatch(publicHtml, /<script|data-k-/)
  await Promise.all(["README.md", "kudzu.config.mjs", "src/Shell.tsx", "src/session.ts", "src/pages/index.tsx", "src/pages/feed.tsx", "src/pages/public.tsx"].map(source => readFile(new URL(source, `${fixture.href}/`))))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runMemosFeedCrudBrowserTest(fixture, chrome)
})

test("rejects effect-owned animation frames without cleanup cancellation", () => {
  const fixture = new URL("./fixtures/effect-animation-frame-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Animation frame refs require direct cancellation in effect cleanup/)
})

test("lowers an effect-private E2B terminal handle without a resource runtime", async t => {
  const fixture = new URL("./fixtures/goal-c-e2b-terminal", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/goal-c-e2b-terminal/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/goal-c-e2b-terminal/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/goal-c-e2b-terminal/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/goal-c-e2b-terminal/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/goal-c-e2b-terminal/dist/static/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/goal-c-e2b-terminal/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(component, /useEffect\(\(\) => \{\s*const handleRef = \{ current: null \};\s*const generationRef = \{ current: 0 \}/)
  assert.match(handler, /pagehide/)
  assert.match(handler, /pageshow/)
  assert.match(handler, /\.resume\(\)/)
  assert.deepEqual(plan.effects[0].scope, {})
  assert.doesNotMatch(staticHtml, /<script/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runTerminalResourceBrowserTest(fixture, chrome)
})

test("owns effect-private WebSocket refs across replacement and cleanup", async t => {
  const fixture = new URL("./fixtures/goal-c-route-websocket", import.meta.url)
  const OriginalWebSocket = globalThis.WebSocket
  t.after(async () => {
    if (OriginalWebSocket === undefined) delete globalThis.WebSocket
    else globalThis.WebSocket = OriginalWebSocket
    await rm(new URL("./fixtures/goal-c-route-websocket/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/goal-c-route-websocket/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/goal-c-route-websocket/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/goal-c-route-websocket/dist/static/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/goal-c-route-websocket/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(component, /useEffect\(\(\) => \{\s*const socketRef = \{ current: null \};\s*const generationRef = \{ current: 0 \}/)
  assert.deepEqual(plan.effects[0].scope, {})
  assert.doesNotMatch(staticHtml, /<script/)

  class FakeSocket {
    static instances = []
    listeners = new Map()
    closeCount = 0
    constructor(url) {
      this.url = url
      FakeSocket.instances.push(this)
    }
    addEventListener(name, callback) { this.listeners.set(name, callback) }
    removeEventListener(name, callback) {
      if (this.listeners.get(name) === callback) this.listeners.delete(name)
    }
    close() { this.closeCount += 1 }
  }
  globalThis.WebSocket = FakeSocket
  const handler = await import(`${new URL("./fixtures/goal-c-route-websocket/dist/assets/handlers/pages/index.js", import.meta.url).href}?test=${Date.now()}`)
  const writes = []
  let room = "general"
  const context = { get: name => name === "room" ? room : "connecting", set: (name, value) => writes.push([name, value]) }
  const firstCleanup = handler.effect0(context)
  const first = FakeSocket.instances[0]
  assert.equal(first.url, "wss://example.invalid/rooms/general")
  first.listeners.get("open")()
  assert.deepEqual(writes.at(-1), ["status", "connected"])
  const staleOpen = first.listeners.get("open")
  firstCleanup()
  const writesAfterCleanup = writes.length
  staleOpen()
  assert.equal(writes.length, writesAfterCleanup)
  assert.equal(first.closeCount, 1)
  assert.equal(first.listeners.size, 0)

  room = "support"
  const secondCleanup = handler.effect0(context)
  const second = FakeSocket.instances[1]
  assert.equal(second.url, "wss://example.invalid/rooms/support")
  assert.notEqual(first, second)
  secondCleanup()
  assert.equal(second.closeCount, 1)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runWebSocketResourceBrowserTest(fixture, chrome)
})

test("composes a Lupin-shaped realtime room without a client runtime", async t => {
  const fixture = new URL("./fixtures/lupin-realtime-room", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lupin-realtime-room/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lupin-realtime-room/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/lupin-realtime-room/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/lupin-realtime-room/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/lupin-realtime-room/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /<h1>.*office.*<\/h1>.*data-participant="player-1".*Lupin.*<canvas data-k-ref="r0"/s)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.deepEqual(route.states.filter(state => !state.internal).map(state => state.name), ["connection", "snapshot"])
  assert.equal(route.events.length, 1)
  assert.equal(route.effects.length, 2)
  assert.equal(route.lists.length, 1)
  assert.deepEqual(route.effects[1].dependencyExpressions[0], ["get", ["state", "snapshot"], "participants", false])
  assert.equal(Object.values(route.lists[0].source.states).join(), "s1")
  const chrome = chromePaths.find(existsSync)
  if (chrome) await runLupinRealtimeRoomBrowserTest(fixture, chrome)
})

test("builds the Lupin lobby create and join flow from ordinary TSX", async t => {
  const fixture = new URL("./fixtures/lupin-lobby-room-flow", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lupin-lobby-room-flow/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lupin-lobby-room-flow/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/lupin-lobby-room-flow/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/lupin-lobby-room-flow/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/lupin-lobby-room-flow/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /<h1>월급루팡연구소<\/h1>.*아직 열린 방이 없습니다/s)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.deepEqual(route.events.map(event => event.event), ["input", "submit", "click"])
  assert.equal(route.effects.length, 1)
  assert.equal(route.lists.length, 1)
  assert.equal(route.lists[0].key, "id")
  assert.equal(route.lists[0].events, true)
  const chrome = chromePaths.find(existsSync)
  if (chrome) await runLupinLobbyBrowserTest(fixture, chrome)
})

test("builds the Lupin stopwatch room and owned local timer", async t => {
  const fixture = new URL("./fixtures/lupin-stopwatch-room", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lupin-stopwatch-room/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lupin-stopwatch-room/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/lupin-stopwatch-room/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/lupin-stopwatch-room/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/lupin-stopwatch-room/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /<output aria-live="off">.*0\.00.*<\/output>.*data-user="루팡"/s)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.equal(route.effects.length, 2)
  assert.deepEqual(route.effects[1].dependencies, ["s1", "s2"])
  assert.equal(route.lists.length, 2)
  assert.equal(route.lists[0].key, "name")
  assert.equal(route.lists[1].indexed, true)
  const chrome = chromePaths.find(existsSync)
  if (chrome) await runLupinStopwatchBrowserTest(fixture, chrome)
})

test("builds Lupin room chat and player-spectator replacement", async t => {
  const fixture = new URL("./fixtures/lupin-room-social", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lupin-room-social/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lupin-room-social/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const staticHtml = await readFile(new URL("./fixtures/lupin-room-social/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/lupin-room-social/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.equal(route.effects.length, 1)
  assert.deepEqual(route.effects[0].dependencies, ["s0"])
  assert.equal(route.lists.length, 2)
  assert.ok(route.lists.every(list => list.indexed))
  const chrome = chromePaths.find(existsSync)
  if (chrome) await runLupinRoomSocialBrowserTest(fixture, chrome)
})

test("builds Lupin private player and spectator entry", async t => {
  const fixture = new URL("./fixtures/lupin-private-room", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lupin-private-room/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lupin-private-room/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/lupin-private-room/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/lupin-private-room/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/lupin-private-room/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /data-room="secret".*플레이.*관전/s)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.equal(route.lists.length, 0)
  assert.equal(route.conditions.length, 2)
  assert.ok(route.events.some(event => event.event === "submit"))
  const chrome = chromePaths.find(existsSync)
  if (chrome) await runLupinPrivateRoomBrowserTest(fixture, chrome)
})

test("composes the remaining Lupin game capabilities in Kudzu", async t => {
  const fixture = new URL("./fixtures/lupin-game-capability-matrix", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lupin-game-capability-matrix/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lupin-game-capability-matrix/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/lupin-game-capability-matrix/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/lupin-game-capability-matrix/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/lupin-game-capability-matrix/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /<canvas data-k-ref="r0"[^>]+aria-label="실시간 게임 보드"/)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.equal(route.effects.length, 2)
  assert.deepEqual(route.effects[1].dependencies, ["s4"])
  assert.deepEqual(route.events.map(event => event.event), ["submit", "input", "compositionstart", "compositionend", "paste", "drop", "click", "click", "pointerdown", "pointermove", "keydown", "pointerup"])
  assert.equal(route.lists.length, 1)
  assert.equal(route.lists[0].key, "id")
  const chrome = chromePaths.find(existsSync)
  if (chrome) await runLupinGameCapabilityBrowserTest(fixture, chrome)
})

test("rejects mutable refs shared by multiple effects", () => {
  const fixture = new URL("./fixtures/effect-private-ref-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Mutable useRef\(\) values must be referenced exclusively inside one owned effect; DOM refs require useRef\(null\)/)
})

test("migrates locale routing, interactive MDX, and an effect-owned canvas", async t => {
  const fixture = new URL("./fixtures/colonni-blog-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/colonni-blog-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/colonni-blog-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const koHtml = await readFile(new URL("./fixtures/colonni-blog-migration/dist/ko/index.html", import.meta.url), "utf8")
  const enHtml = await readFile(new URL("./fixtures/colonni-blog-migration/dist/en/index.html", import.meta.url), "utf8")
  const entryHtml = await readFile(new URL("./fixtures/colonni-blog-migration/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/colonni-blog-migration/dist/static/index.html", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/colonni-blog-migration/dist/assets/handlers/pages/[locale]/index.js", import.meta.url), "utf8")
  const entryHandler = await readFile(new URL("./fixtures/colonni-blog-migration/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const mdxHandler = await readFile(new URL("./fixtures/colonni-blog-migration/dist/assets/handlers/components/MdxComponents.js", import.meta.url), "utf8")
  const plans = JSON.parse(await readFile(new URL("./fixtures/colonni-blog-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(koHtml, /<html lang="ko">.*href="\/ko">Home.*href="\/ko\/posts\?tag=JavaScript">Posts.*href="\/en\/posts\/math-for-development">Switch language.*<article lang="ko"><h1>Math for development<\/h1>.*Build-known MDX becomes static HTML.*role="tablist".*<canvas data-k-ref="r0"/s)
  assert.match(enHtml, /<html lang="en">.*href="\/en">Home.*href="\/en\/posts\?tag=JavaScript">Posts.*href="\/ko\/posts\/math-for-development">Switch language.*<article lang="en">/s)
  assert.match(entryHtml, /Choosing your language/)
  assert.match(entryHandler, /localStorage\.getItem\("locale"\)/)
  assert.match(entryHandler, /navigator\.languages/)
  assert.match(entryHandler, /location\.replace/)
  assert.match(mdxHandler, /navigator\.clipboard\.writeText/)
  assert.match(handler, /new IntersectionObserver/)
  assert.match(handler, /requestAnimationFrame/)
  assert.match(handler, /cancelAnimationFrame/)
  assert.match(handler, /performance\.now/)
  for (const route of ["/", "/ko", "/en"]) {
    assert.doesNotMatch(await readRuntime(fixture, "kudzu-effect.js", route), /queueMicrotask|new Set|\.clear\(/, "stateless locale/canvas effects must not ship a state-write scheduler")
  }
  assert.doesNotMatch(`${entryHtml}\n${koHtml}\n${enHtml}\n${entryHandler}\n${mdxHandler}\n${handler}`, /new Function|\beval\(|["']react["']|next-intl/)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.deepEqual(plans.map(plan => [plan.route, plan.states.length, plan.events.length, plan.effects.length]), [["/ko", 2, 3, 1], ["/en", 2, 3, 1], ["/", 0, 0, 1], ["/static", 0, 0, 0]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) {
    await runColonniBlogMigrationBrowserTest(fixture, chrome)
    await runColonniLocaleDetectionBrowserTest(fixture, chrome)
  }
})

test("rejects canvas observers without owned cleanup", () => {
  const fixture = new URL("./fixtures/canvas-effect-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ IntersectionObserver effects must disconnect "observer" in cleanup/)
})

test("migrates Excalidraw room sharing with a browser capability condition", async t => {
  const fixture = new URL("./fixtures/excalidraw-share-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/excalidraw-share-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/excalidraw-share-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/excalidraw-share-migration/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/excalidraw-share-migration/dist/static/index.html", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/excalidraw-share-migration/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/excalidraw-share-migration/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/excalidraw-share-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(html, /id="room-link" value="https:\/\/draw\.example\.test\/#room=oak,cedar" readOnly/)
  assert.match(html, /data-k-if='\{"id":"c0","kind":"and","initial":false,"state":"s1","mount":true\}'/)
  assert.match(handler, /navigator\.share/)
  assert.match(handler, /navigator\.clipboard\.writeText/)
  assert.match(handler, /"share"in navigator/)
  assert.match(component, /useState\(false, "isShareSupported"\)/)
  assert.doesNotMatch(`${html}\n${handler}\n${component}`, /["']react["']/)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.deepEqual(plan.map(route => [route.route, route.states.map(state => state.initialValue), route.effects.length, route.conditions.length]), [["/", ["idle", false], 1, 2], ["/static", [], 0, 0]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runExcalidrawShareMigrationBrowserTest(fixture, chrome)
})

test("rejects escaped navigator capability values", () => {
  const fixture = new URL("./fixtures/navigator-capability-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Navigator capability values may only control one direct JSX && branch/)
})

test("migrates Cal.com responsive booking with static media query stores", async t => {
  const fixture = new URL("./fixtures/calcom-media-query-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/calcom-media-query-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/calcom-media-query-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/calcom-media-query-migration/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/calcom-media-query-migration/dist/static/index.html", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/calcom-media-query-migration/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/calcom-media-query-migration/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/calcom-media-query-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(html, /data-layout="column".*id="layout"[^>]*>.*column.*id="visible-days"[^>]*>.*7.* visible days/s)
  assert.match(handler, /matchMedia\("\(max-width: 768px\)"\)/)
  assert.match(handler, /matchMedia\("\(max-width: 1024px\)"\)/)
  assert.match(handler, /addEventListener\("change"/)
  assert.match(handler, /removeEventListener\("change"/)
  assert.doesNotMatch(`${html}\n${handler}\n${component}`, /useSyncExternalStore|["']react["']/)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.deepEqual(plan.map(route => [route.route, route.states.map(state => state.initialValue), route.effects.map(effect => effect.cleanup)]), [["/", [false, false], [true, true]], ["/static", [], []]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runCalcomMediaQueryMigrationBrowserTest(fixture, chrome)
})

test("rejects media query stores without matching cleanup", () => {
  const fixture = new URL("./fixtures/media-query-external-store-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Media query subscriptions must add and remove one matching change listener/)
})

test("owns setter callbacks and object refs across three component boundaries", async t => {
  const fixture = new URL("./fixtures/callback-ref-ownership", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/callback-ref-ownership/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/callback-ref-ownership/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const sourceResult = inspectSourceResult(fixture, "src/pages/index.tsx")
  const html = await readFile(new URL("./fixtures/callback-ref-ownership/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/callback-ref-ownership/dist/static/index.html", import.meta.url), "utf8")
  assert.match(html, /id="local-button" data-k-ref="r0" data-generated-id="[^"]+" data-k-native-click=/)
  assert.match(html, /id="imported-button" data-k-ref="r1" data-generated-id="[^"]+" data-k-native-click=/)
  assert.match(html, /id="imported-search" data-k-native-input=/)
  assert.match(html, /id="profile-draft"[^>]*>.*Pine.*<\/span>/)
  assert.match(html, /role="tooltip"[^>]*>Current age help<\/span>/)
  assert.equal(html.match(/role="tooltip"/g)?.length, 2)
  assert.doesNotMatch(staticHtml, /<script/)
  const emitted = (await Promise.all((await readdir(new URL("./fixtures/callback-ref-ownership/dist/", import.meta.url), { recursive: true })).filter(file => file.endsWith(".js")).map(file => readFile(new URL(file, new URL("./fixtures/callback-ref-ownership/dist/", import.meta.url)), "utf8")))).join("\n")
  assert.doesNotMatch(emitted, /function (?:ImportedControls|ImportedControlRow|ImportedButton|ImportedSearchField|ImportedSearch)\b|["']react["']/)
  const signalNames = slots => slots.map(slot => sourceResult.moduleIR.signals[slot].debugName)
  const specializationProp = (file, prop) => sourceResult.componentAnalysis.specializations.find(entry => entry.source?.file === file).props.find(entry => entry.name === prop)
  assert.deepEqual(signalNames(specializationProp("src/ImportedControls.tsx", "onPress").signals), ["count"])
  assert.deepEqual(signalNames(specializationProp("src/ImportedSearchField.tsx", "onValueChange").signals), ["query"])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runCallbackRefOwnershipBrowserTest(fixture, chrome)
})

test("uses one setter callback from multiple intrinsic handlers", async t => {
  const fixture = new URL("./fixtures/setter-adapter-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/setter-adapter-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/setter-adapter-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/setter-adapter-invalid/dist/index.html", import.meta.url), "utf8")
  assert.match(html, /id="first"[^>]*data-k-on-click='\[\["set","s0","first"\]\]'/)
  assert.match(html, /id="second"[^>]*data-k-on-click='\[\["set","s0","second"\]\]'/)
})

test("fans one setter callback out to multiple direct child handlers", async t => {
  const fixture = new URL("./fixtures/setter-callback-fanout", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/setter-callback-fanout/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/setter-callback-fanout/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/setter-callback-fanout/dist/index.html", import.meta.url), "utf8")
  assert.match(html, /id="first"[^>]*data-k-on-click='\[\["set","s0","first"\]\]'/)
  assert.match(html, /id="second"[^>]*data-k-on-click='\[\["set","s0","second"\]\]'/)
})

test("rejects repeated setter callback calls in one handler", t => {
  const fixture = new URL("./fixtures/setter-adapter-repeated-handler-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/setter-adapter-repeated-handler-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/setter-adapter-repeated-handler-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/Adapter\.tsx:\d+:\d+ Setter-callback prop "onValueChange" may only be called once per event handler/)
})

test("rejects non-null setter-child refs", () => {
  const fixture = new URL("./fixtures/setter-child-invalid-ref", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/InvalidInput\.tsx:\d+:\d+ Setter-callback component useRef\(\) must use the direct initial value null/)
})

test("initializes setter-child state from a direct primitive state prop", async t => {
  const fixture = new URL("./fixtures/setter-child-invalid-initializer", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/setter-child-invalid-initializer/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/setter-child-invalid-initializer/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/setter-child-invalid-initializer/dist/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/setter-child-invalid-initializer/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(html, /<input value="initial"/)
  assert.deepEqual(plan.routes[0].states.map(state => state.initialValue), ["initial", "initial"])
})

test("rejects indirect setter-child state initializers", () => {
  const fixture = new URL("./fixtures/setter-child-indirect-initializer-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/InvalidInput\.tsx:\d+:\d+ Setter-callback component useState\(\) must use one directly serializable primitive, plain object, or array initial value or direct state prop initialized with a primitive, plain object, or array; \.toString\(\) requires a primitive prop; other dynamic initializers are not supported/)
})

test("initializes setter-child state from a direct plain-object state prop", async t => {
  const fixture = new URL("./fixtures/setter-child-object-initializer-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/setter-child-object-initializer-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/setter-child-object-initializer-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/setter-child-object-initializer-invalid/dist/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/setter-child-object-initializer-invalid/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(html, /id="parent"[^>]*>.*initial.*<\/span>/)
  assert.match(html, /id="draft"[^>]*>.*initial.*<\/span>/)
  assert.deepEqual(plan.routes[0].states.map(state => state.initialValue), [{ text: "initial" }, { text: "initial" }])
})

test("propagates WorkLedger object properties through component consumers", async t => {
  const fixture = new URL("./fixtures/object-prop-workledger-conversation", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/object-prop-workledger-conversation/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/object-prop-workledger-conversation/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const sourceResult = inspectSourceResult(fixture, "src/pages/index.tsx")
  const html = await readFile(new URL("./fixtures/object-prop-workledger-conversation/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/object-prop-workledger-conversation/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/object-prop-workledger-conversation/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  const emitted = (await Promise.all((await readdir(new URL("./fixtures/object-prop-workledger-conversation/dist/", import.meta.url), { recursive: true })).filter(file => file.endsWith(".js")).map(file => readFile(new URL(file, new URL("./fixtures/object-prop-workledger-conversation/dist/", import.meta.url)), "utf8")))).join("\n")
  assert.equal((html.match(/data-instance=/g) ?? []).length, 4)
  assert.equal((html.match(/data-message="message-1"/g) ?? []).length, 4)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.doesNotMatch(emitted, /function ConversationView\b|["']react["']/)
  assert.deepEqual(route.states.filter(state => !state.internal).map(state => state.name), ["conversation", "showConditional"])
  assert.equal(route.effects.length, 3)
  assert.ok(route.effects.every(effect => effect.dependencies[0] === "s0" && effect.dependencyExpressions[0][0] === "get" && effect.dependencyExpressions[0][2] === "messages"))
  assert.equal(route.lists.length, 3)
  assert.ok(route.lists.every(list => Object.values(list.source.states).join() === "s0"))
  const links = sourceResult.componentAnalysis.specializations.map(specialization => specialization.props.find(prop => prop.name === "conversation").properties)
  assert.equal(links.length, 3)
  assert.ok(links.every(properties => JSON.stringify(properties) === JSON.stringify([
    { signal: 0, path: ["messages"], consumers: ["effect", "list"], equality: "object-is" },
    { signal: 0, path: ["label"], consumers: ["binding"], equality: "object-is" },
  ])))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runObjectPropComponentBrowserTest(fixture, chrome)
})

test("rejects dynamic object-property component dependencies", () => {
  const fixture = new URL("./fixtures/object-prop-component-dynamic-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/DynamicView\.tsx:\d+:\d+ useEffect\(\) object property dependencies require a direct static property path/)
})

test("rejects object-property component aliases", () => {
  const fixture = new URL("./fixtures/object-prop-component-alias-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/AliasView\.tsx:\d+:\d+ Object-property component property aliases are not supported/)
})

test("rejects object-property component mutation", () => {
  const fixture = new URL("./fixtures/object-prop-component-mutation-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/MutationView\.tsx:\d+:\d+ Object-property component props must remain immutable/)
})

test("initializes setter-child state from a direct array state prop", async t => {
  const fixture = new URL("./fixtures/array-prop-draft", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/array-prop-draft/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/array-prop-draft/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/array-prop-draft/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/array-prop-draft/dist/static/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/array-prop-draft/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/array-prop-draft/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  const arrays = route.states.filter(state => Array.isArray(state.initialValue))
  assert.match(html, /id="selected".*Solar.*id="dropdown"/s)
  assert.doesNotMatch(`${html}\n${component}`, /from ["']react["']/)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.equal(arrays.length, 2)
  assert.notEqual(arrays[0].id, arrays[1].id)
  assert.deepEqual(arrays.map(state => state.initialValue), [[{ id: 1, label: "Solar" }], [{ id: 1, label: "Solar" }]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runArrayPropDraftBrowserTest(fixture, chrome)
})

test("synchronizes setter-child array state through a direct dependency effect", async t => {
  const fixture = new URL("./fixtures/array-prop-effect-sync", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/array-prop-effect-sync/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/array-prop-effect-sync/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/array-prop-effect-sync/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/array-prop-effect-sync/dist/static/index.html", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/array-prop-effect-sync/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /id="selected".*Solar.*id="add-draft"/s)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.equal(route.effects.length, 1)
  assert.deepEqual(route.effects[0].dependencies, [route.states[1].id])
  assert.deepEqual(route.states.map(state => state.initialValue), [[{ id: 1, label: "Solar" }], [{ id: 1, label: "Solar" }]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runArrayPropDraftBrowserTest(fixture, chrome, true)
})

test("rejects composed setter-child effect values", () => {
  const fixture = new URL("./fixtures/array-prop-effect-sync-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/Dropdown\.tsx:\d+:\d+ Setter-callback prop "setSelectedItems" must be called directly inside an intrinsic event handler/)
})

test("rejects mismatched setter-child effect pairs", () => {
  const fixture = new URL("./fixtures/array-prop-effect-pair-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Setter-callback effect prop "setSelectedItems" must target the same direct array state passed through "selectedItems"/)
})

test("rejects composed array-state setter-child initializers", () => {
  const fixture = new URL("./fixtures/setter-child-array-initializer-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/ArrayInput\.tsx:\d+:\d+ Setter-callback component useState\(\) must use one directly serializable primitive, plain object, or array initial value or direct state prop initialized with a primitive, plain object, or array; \.toString\(\) requires a primitive prop; other dynamic initializers are not supported/)
})

test("rejects hookful nested setter children on dynamic paths", () => {
  const fixture = new URL("./fixtures/setter-child-nested-hook-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/Adapter\.tsx:\d+:\d+ Hookful nested setter-callback components require an unconditional or statically truthy render path/)
})

test("rejects setter callbacks across a fourth component boundary", () => {
  const fixture = new URL("./fixtures/setter-third-boundary-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Setter callbacks cannot cross more than three component boundaries/)
})

test("rejects forwardRef without direct intrinsic ref forwarding", () => {
  const fixture = new URL("./fixtures/react-forward-ref-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React forwardRef\(\) ref must be forwarded exactly once as ref=\{ref\} on the direct intrinsic root/)
})

test("rejects indirect React forwardRef render functions", () => {
  const fixture = new URL("./fixtures/react-forward-ref-indirect-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React forwardRef\(\) requires exactly one inline render function/)
})

test("owns repeated non-keyed child state across ordinary component boundaries", async t => {
  const fixture = new URL("./fixtures/non-keyed-child-state", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/non-keyed-child-state/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/non-keyed-child-state/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/non-keyed-child-state/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/non-keyed-child-state/dist/static/index.html", import.meta.url), "utf8")
  const plans = JSON.parse(await readFile(new URL("./fixtures/non-keyed-child-state/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  const plan = plans.find(route => route.route === "/")
  const initialPlan = plans.find(route => route.route === "/initial")
  const initialHtml = await readFile(new URL("./fixtures/non-keyed-child-state/dist/initial/index.html", import.meta.url), "utf8")
  const pageModule = await readFile(new URL("./fixtures/non-keyed-child-state/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const importedModule = await readFile(new URL("./fixtures/non-keyed-child-state/.kudzu/ImportedToggle.mjs", import.meta.url), "utf8")
  assert.deepEqual(plan.states.map(state => state.id), ["s0", "s1", "s2", "s3", "s4", "s5"])
  assert.deepEqual(plan.conditions.find(condition => condition.owned)?.owned, { true: [["s5", { value: 0 }]], false: [] })
  assert.match(await readRuntime("non-keyed-child-state", "kudzu-binding.js"), /structuredClone/, "branch-owned object state must retain fresh remount cloning")
  assert.deepEqual(JSON.parse(html.match(/data-k-state='([^']+)'/)[1]).map(([id]) => id), ["s0", "s1", "s2", "s3", "s4"])
  assert.deepEqual(initialPlan.states.map(state => state.id), ["s0", "s1"])
  assert.deepEqual(initialPlan.conditions[0].owned, { true: [["s1", 0]], false: [] })
  assert.equal(initialHtml.match(/data-k-text="s1"/g)?.length, 2)
  assert.doesNotMatch(initialHtml, /data-k-text="s2"/)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.doesNotMatch(`${pageModule}\n${importedModule}`, /useState\(\(\)\s*=>/)
  const assets = new URL("./fixtures/non-keyed-child-state/dist/assets/", import.meta.url)
  const browserOutput = (await Promise.all((await readdir(assets, { recursive: true })).filter(file => file.endsWith(".js")).map(file => readFile(new URL(file, assets), "utf8")))).join("\n")
  assert.doesNotMatch(browserOutput, /function (?:Toggle|ImportedToggle|OwnedCounter)\b|["']react["']/)
  const chrome = [process.env.CHROME_BIN, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNonKeyedChildStateBrowserTest(fixture, chrome)
})

test("preserves direct primitive state props in child bindings and effects", async t => {
  const fixture = new URL("./fixtures/primitive-prop-dependencies", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/primitive-prop-dependencies/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/primitive-prop-dependencies/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/primitive-prop-dependencies/dist/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/primitive-prop-dependencies/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-status="Local">Local: <span data-k-text="s0"/)
  assert.match(html, /data-status="Imported">Imported: <span data-k-text="s0"/)
  assert.deepEqual(plan.effects.map(effect => effect.dependencies), [["s0"], ["s0"], ["s0"]])
  assert.match(plan.effects[2].owner, /^e\d+$/)
  assert.equal(plan.conditions[0].mount, true)
  const assets = new URL("./fixtures/primitive-prop-dependencies/dist/assets/", import.meta.url)
  const browserOutput = (await Promise.all((await readdir(assets, { recursive: true })).filter(file => file.endsWith(".js")).map(file => readFile(new URL(file, assets), "utf8")))).join("\n")
  assert.doesNotMatch(browserOutput, /function (?:LocalStatus|ImportedStatus)\b|["']react["']/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runPrimitivePropDependencyBrowserTest(fixture, chrome)
})

test("rejects dynamic lazy useState initializers", () => {
  const fixture = new URL("./fixtures/lazy-state-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Lazy useState\(\) initializer must return one directly serializable primitive, plain-object, or array literal/)
})

test("renders deterministic React useId values without browser JavaScript", async t => {
  const fixture = new URL("./fixtures/react-use-id", import.meta.url)
  const generated = [new URL("./fixtures/react-use-id/.kudzu", import.meta.url), new URL("./fixtures/react-use-id/dist", import.meta.url)]
  t.after(async () => Promise.all(generated.map(directory => rm(directory, { recursive: true, force: true }))))

  const build = () => spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  const first = build()
  assert.equal(first.status, 0, `${first.stdout}\n${first.stderr}`)
  const firstHtml = await readFile(new URL("./fixtures/react-use-id/dist/index.html", import.meta.url), "utf8")
  assert.match(firstHtml, /<label for="k-i0">First name<\/label><input id="k-i0" aria-describedby="k-i0-hint"><small id="k-i0-hint">Required<\/small>/)
  assert.match(firstHtml, /<label for="k-i1">Last name<\/label><input id="k-i1" aria-describedby="k-i1-hint"><small id="k-i1-hint">Required<\/small>/)
  assert.match(firstHtml, /<label for="k-i2">Email<\/label><input id="k-i2">/)
  assert.doesNotMatch(firstHtml, /<script|data-k-/)

  await Promise.all(generated.map(directory => rm(directory, { recursive: true, force: true })))
  const second = build()
  assert.equal(second.status, 0, `${second.stdout}\n${second.stderr}`)
  assert.equal(await readFile(new URL("./fixtures/react-use-id/dist/index.html", import.meta.url), "utf8"), firstHtml)
  for (const file of ["Field.mjs", "pages/index.mjs"]) {
    const output = await readFile(new URL(`./fixtures/react-use-id/.kudzu/${file}`, import.meta.url), "utf8")
    assert.doesNotMatch(output, /["']react["']|React\.useId|makeId/)
  }
})

test("scopes useId and ID references to keyed rows", async t => {
  const fixture = new URL("./fixtures/react-use-id-keyed", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-use-id-keyed/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-use-id-keyed/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-use-id-keyed/dist/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/react-use-id-keyed/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(html, /<label for="(k-[^"]+)">[\s\S]*?Name[\s\S]*?<input id="\1"><\/label>/)
  assert.equal(plan.routes[0].lists.some(list => list.rowIds?.length === 1 && list.rowIds[0].includes("$k")), true)
})

test("rejects keyed useId values outside ID attributes", () => {
  const fixture = new URL("./fixtures/react-use-id-keyed-usage-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Keyed row useId\(\) values may only be used in intrinsic id and ID-reference attributes/)
})

test("rejects non-top-level React useId calls", () => {
  const fixture = new URL("./fixtures/react-use-id-shape-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ useId\(\) must be assigned to one top-level const identifier in a component/)
})

test("migrates aliased and member React hooks from a Vite-shaped app", async t => {
  const fixture = new URL("./fixtures/react-vite-app", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-vite-app/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-vite-app/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-vite-app/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/react-vite-app/dist/static/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-vite-app/.kudzu/App.mjs", import.meta.url), "utf8")
  const hook = await readFile(new URL("./fixtures/react-vite-app/.kudzu/useCounter.mjs", import.meta.url), "utf8")
  const timerHook = await readFile(new URL("./fixtures/react-vite-app/.kudzu/useErrorFlash.mjs", import.meta.url), "utf8")
  const pulseHook = await readFile(new URL("./fixtures/react-vite-app/.kudzu/usePulse.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/react-vite-app/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/app/")
  assert.match(html, /href="\/app\/assets\/app\.css"/)
  assert.doesNotMatch(staticHtml, /href="\/app\/assets\/app\.css"/)
  assert.match(staticHtml, /href="\/app\/assets\/download\.css">Download CSS/)
  assert.doesNotMatch(staticHtml, /rel="stylesheet" href="\/app\/assets\/download\.css"/)
  assert.equal(await readFile(new URL("./fixtures/react-vite-app/dist/assets/download.css", import.meta.url), "utf8"), "main { color: teal; }\n")
  assert.match(html, /src="\/app\/assets\/logo\.svg"/)
  assert.match(html, /aria-expanded="false"[^>]*data-k-bind-attrs/)
  assert.match(html, /Count.*0/s)
  assert.match(html, /id="reset" data-k-on-click='\[\["set","s\d+",0\],\["set","s\d+","ready"\],\["set","s\d+",-1\],\["set","s\d+",null\]\]'/)
  assert.match(html, /Compiler-grown UI.*Double.*0/s)
  assert.doesNotMatch(component, /\b(?:ReactNode|useCallback|useMemo|useMenuState|runEffect|preserve|derive)\b|React\.useState/)
  assert.match(component, /useState\(false, "menuOpen"\)/)
  assert.match(component, /useCounter\(\)/)
  assert.match(hook, /useState\(0, "count"\)/)
  assert.match(timerHook, /useState\(null, "__kTimerState_/)
  assert.match(pulseHook, /useState\(null, "__kTimerState_/)
  assert.notEqual(timerHook.match(/__kTimerState_[a-f\d]+/)?.[0], pulseHook.match(/__kTimerState_[a-f\d]+/)?.[0])
  assert.equal(existsSync(new URL("./fixtures/react-vite-app/.kudzu/Unused.mjs", import.meta.url)), false)
  assert.equal(existsSync(new URL("./fixtures/react-vite-app/.kudzu/TypeOnly.mjs", import.meta.url)), false)
  assert.doesNotMatch(component, /const visibleItems\b/)
  assert.match(html, /id="memo-items".*data-item="a".*Alpha/s)
  assert.match(html, /id="memo-items" class="items "/)
  assert.doesNotMatch(component, /from "clsx"/)
  assert.doesNotMatch(html, /data-item="b"/)
  assert.match(staticHtml, /<a href="\/app\/about\?tab=all#top" class="about-link">About<\/a>/)
  assert.doesNotMatch(await readFile(new URL("./fixtures/react-vite-app/.kudzu/pages/static.mjs", import.meta.url), "utf8"), /RouterLink|react-router-dom/)
  assert.ok(plan.lists.some(list => list.selector?.map(operation => operation[0]).join(",") === "filter,from"))
  assert.doesNotMatch(staticHtml, /<script/)
  const deployFiles = await readdir(new URL("./fixtures/react-vite-app/dist/assets/", import.meta.url), { recursive: true })
  const deployModules = (await Promise.all(deployFiles.filter(file => file.endsWith(".js")).map(file => readFile(new URL(`./fixtures/react-vite-app/dist/assets/${file}`, import.meta.url), "utf8")))).join("\n")
  assert.match(deployModules, /navigator\.clipboard\.writeText/)
  assert.match(deployModules, /setTimeout/)
  assert.match(deployModules, /clearTimeout/)
  assert.ok(!deployFiles.some(file => /kudzu-(?:clipboard|timer)/.test(file)))
  for (const directory of [new URL("./fixtures/react-vite-app/.kudzu/", import.meta.url), new URL("./fixtures/react-vite-app/dist/", import.meta.url)]) {
    const files = (await readdir(directory, { recursive: true })).filter(file => /\.(?:html|js|mjs|json)$/.test(file))
    const output = (await Promise.all(files.map(file => readFile(new URL(file, directory), "utf8")))).join("\n")
    assert.doesNotMatch(output, /(?:\bfrom\s*|\bimport\s*\(\s*)["'](?:react|react-router-dom)["']/)
  }
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runReactViteAppBrowserTest(fixture, chrome)
})

test("specializes aliased custom hook states, setters and callbacks independently", async t => {
  const fixture = new URL("./fixtures/custom-hook-alias", import.meta.url)
  t.after(() => Promise.all(["dist", ".kudzu"].map(path => rm(new URL(`${fixture.href}/${path}`), { recursive: true, force: true }))))
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL(`${fixture.href}/dist/index.html`), "utf8")
  assert.match(html, /id="payees"><span[^>]*>First/)
  assert.match(html, /id="other"><span[^>]*>First/)
  assert.doesNotMatch(await readFile(new URL(`${fixture.href}/dist/static/index.html`), "utf8"), /<script|modulepreload/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome && !process.env.KUDZU_SKIP_BROWSER) await runCustomHookAliasBrowserTest(fixture, chrome)
  else if (process.env.KUDZU_REQUIRE_CHROME) throw new Error("Chrome is required for custom hook alias validation")
})

test("rejects defaulted relative custom hook result aliases", () => {
  const fixture = new URL("./fixtures/custom-hook-alias-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Relative custom hook results require identifier fields and local names without defaults or rest/)
})

test("rejects dynamic private custom-hook timer delays", () => {
  const fixture = new URL("./fixtures/custom-hook-timer-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/hooks\/useFlash\.ts:\d+:\d+ Private timeout refs require setTimeout\(\) with one zero-argument callback and a numeric literal delay/)
})

test("specializes a parameterized primitive debounce hook", async t => {
  const fixture = new URL("./fixtures/parameterized-debounce-hook", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/parameterized-debounce-hook/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/parameterized-debounce-hook/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/parameterized-debounce-hook/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/parameterized-debounce-hook/dist/static/index.html", import.meta.url), "utf8")
  const hook = await readFile(new URL("./fixtures/parameterized-debounce-hook/.kudzu/useDebounce.mjs", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/parameterized-debounce-hook/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /id="toggle".*id="query".*id="debounced"/s)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.match(hook, /useState\(value\.value, "debouncedValue"\)/)
  assert.doesNotMatch(hook, /from ["']react["']/)
  assert.equal(route.effects.length, 1)
  assert.deepEqual(route.effects[0].dependencies, [route.states.find(state => state.name === "query").id])
  assert.deepEqual(route.effects[0].scope, { delay: 80 })
  assert.equal(route.effects[0].cleanup, true)
  assert.ok(route.effects[0].owner)
  const deployFiles = await readdir(new URL("./fixtures/parameterized-debounce-hook/dist/assets/", import.meta.url), { recursive: true })
  assert.ok(!deployFiles.some(file => /kudzu-(?:debounce|timer)/.test(file)))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runParameterizedDebounceBrowserTest(fixture, chrome)
})

test("rejects dynamic parameterized debounce delays", () => {
  const fixture = new URL("./fixtures/parameterized-debounce-hook-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Parameterized debounce hook delays must be numeric literals/)
})

test("specializes a parameterized outside-click hook", async t => {
  const fixture = new URL("./fixtures/outside-click-hook", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/outside-click-hook/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/outside-click-hook/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/outside-click-hook/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/outside-click-hook/dist/static/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/outside-click-hook/.kudzu/Dropdown.mjs", import.meta.url), "utf8")
  const hook = await readFile(new URL("./fixtures/outside-click-hook/.kudzu/useOutsideClickAlerter.mjs", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/outside-click-hook/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /id="outside".*id="wrapper"[^>]*data-k-ref=.*id="results"/s)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.match(component, /const wrapperRef = useRef\(null\)/)
  assert.match(component, /useOutsideClickAlerter\(wrapperRef, setShowResults, false\)/)
  assert.doesNotMatch(`${component}\n${hook}`, /\bcreateRef\b|from ["']react["']/)
  assert.equal(route.effects.length, 1)
  assert.equal(route.effects[0].cleanup, true)
  assert.ok(route.effects[0].owner)
  assert.deepEqual(route.effects[0].scope.__kOutsideClickValue, false)
  assert.equal(route.effects[0].scope.ref.type, "ref")
  assert.equal(route.effects[0].scope.callback.type, "setter")
  const deployFiles = await readdir(new URL("./fixtures/outside-click-hook/dist/assets/", import.meta.url), { recursive: true })
  assert.ok(!deployFiles.some(file => /kudzu-(?:outside|listener)/.test(file)))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runOutsideClickBrowserTest(fixture, chrome)
})

test("rejects mismatched outside-click cleanup", () => {
  const fixture = new URL("./fixtures/outside-click-hook-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/useOutsideClickAlerter\.ts:\d+:\d+ useEffect\(\) dependencies must be primitive or array Kudzu state or runtime parameter identifiers/)
})

test("rejects unattached React createRef values", () => {
  const fixture = new URL("./fixtures/react-create-ref-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React createRef\(\) must be attached exactly once to an intrinsic element/)
})

test("rejects dynamic React Router Link destinations", () => {
  const fixture = new URL("./fixtures/react-router-link-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router Link requires a static root-relative to="\/path"/)
})

test("rejects React Router NavLink active-route semantics", () => {
  const fixture = new URL("./fixtures/react-router-nav-link-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router NavLink active-route semantics cannot be erased to a native anchor/)
})

test("rejects React Router Link traversal outside base", () => {
  const fixture = new URL("./fixtures/react-router-link-traversal-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router Link requires a safe static root-relative to="\/path"/)
})

test("folds exact React Router route matches at build time", async t => {
  const fixture = new URL("./fixtures/react-router-match", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-router-match/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-router-match/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const index = await readFile(new URL("./fixtures/react-router-match/dist/index.html", import.meta.url), "utf8")
  const questions = await readFile(new URL("./fixtures/react-router-match/dist/questions/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-router-match/.kudzu/Questions.mjs", import.meta.url), "utf8")
  assert.match(index, /<h1>Answer<\/h1><p>Questions and answers<\/p>/)
  assert.match(questions, /<h1>Questions<\/h1><p><\/p>/)
  assert.doesNotMatch(index, /<script|data-k-/)
  assert.doesNotMatch(questions, /<script|data-k-/)
  assert.match(component, /__kUseRouteMatch\("\/"\)/)
  assert.doesNotMatch(component, /react-router-dom|\buseMatch\(/)
})

test("keeps build-time route matches route-owned and case-insensitive", async () => {
  const result = await renderPage(() => jsx("p", { children: __kUseRouteMatch("/QUESTIONS")?.pathname }), { styles: false, applicationRoute: "/questions" })
  assert.match(result.html, /<p>\/questions<\/p>/)
  const encoded = await renderPage(() => jsx("p", { children: __kUseRouteMatch("/about")?.pathname }), { styles: false, applicationRoute: "/%61bout" })
  assert.match(encoded.html, /<p>\/about<\/p>/)
  const encodedPattern = await renderPage(() => jsx("p", { children: __kUseRouteMatch("/%61bout") ? "match" : "miss" }), { styles: false, applicationRoute: "/%61bout" })
  assert.match(encodedPattern.html, /<p>miss<\/p>/)
  const unicodeFold = await renderPage(() => jsx("p", { children: __kUseRouteMatch("/k") ? "match" : "miss" }), { styles: false, applicationRoute: "/K" })
  assert.match(unicodeFold.html, /<p>miss<\/p>/)
  await assert.rejects(renderPage(() => null, { styles: false, applicationRoute: "/questions" }, {}, () => __kUseRouteMatch("/questions")), /useMatch is only supported in route scope/)
  await assert.rejects(renderPage(() => __kUseRouteMatch("/items/new"), { styles: false, applicationRoute: "/items/\[id\]", runtimeParams: ["id"] }), /useMatch requires a build-known route/)
})

test("rejects indirect React Router route matches", () => {
  const fixture = new URL("./fixtures/react-router-match-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /React Router useMatch must directly initialize one top-level const from one static root-relative pattern/)
})

test("rejects parameterized React Router route matches", () => {
  const fixture = new URL("./fixtures/react-router-match-pattern-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /React Router useMatch only supports an exact static root-relative pattern without params, wildcards, query, hash, or a trailing slash/)
})

test("rejects React Router route matches inside browser callbacks", () => {
  const fixture = new URL("./fixtures/react-router-match-callback-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /React Router useMatch must directly initialize one top-level const from one static root-relative pattern/)
})

test("lowers React Router imperative navigation to native document navigation", async t => {
  const fixture = new URL("./fixtures/react-router-navigate", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-router-navigate/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-router-navigate/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/react-router-navigate/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/react-router-navigate/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const item = await readFile(new URL("./fixtures/react-router-navigate/dist/items/oak/index.html", import.meta.url), "utf8")
  const login = await readFile(new URL("./fixtures/react-router-navigate/dist/login/index.html", import.meta.url), "utf8")
  assert.match(handler, /globalThis\.location\.assign\("\/app\/items\/oak\?view=full#details"\)/)
  assert.match(handler, /globalThis\.location\.replace\("\/app\/login"\)/)
  assert.doesNotMatch(component, /useRouteNavigation|useNavigate|react-router-dom/)
  assert.doesNotMatch(item, /<script/)
  assert.doesNotMatch(login, /<script/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNavigateBrowserTest(fixture, chrome)
})

test("rejects dynamic React Router imperative navigation destinations", () => {
  const fixture = new URL("./fixtures/react-router-navigate-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router useNavigate requires a static root-relative navigate\("\/path"\) destination/)
})

test("rejects indirect React Router useParams references", () => {
  const fixture = new URL("./fixtures/react-router-params-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router useParams imports may only be called directly/)
})

test("lowers writable React Router search parameters to URL signals", async t => {
  const fixture = new URL("./fixtures/react-router-search-params", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-router-search-params/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-router-search-params/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-router-search-params/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/react-router-search-params/dist/about/index.html", import.meta.url), "utf8")
  const params = await readFile(new URL("./fixtures/react-router-search-params/dist/assets/params/index.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-router-search-params/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/react-router-search-params/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /assets\/params\/index\.js/)
  assert.doesNotMatch(html, />null</)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.match(params, /location\.search.*new URLSearchParams/)
  assert.match(params, /replaceState.*pushState/)
  assert.match(params, /__kSetSearchParams/)
  assert.doesNotMatch(params, /location\.pathname|Runtime route|decodeSegment/)
  assert.match(component, /useSearchParam as __kUseSearchParam/)
  assert.doesNotMatch(component, /useQuery|react-router-dom|\buseSearchParams\(/)
  assert.deepEqual(plan.params, [])
  assert.deepEqual(plan.searchParams, [
    { name: "q", id: "p0" },
    { name: "empty", id: "p1" },
    { name: "missing", id: "p2" },
    { name: "dup", id: "p3" },
    { name: "encoded", id: "p4" }
  ])
  assert.equal(plan.searchParamsWritable, true)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSearchParamBrowserTest(fixture, chrome)
})

test("rejects indirect React Router search parameter updaters", () => {
  const fixture = new URL("./fixtures/react-router-search-params-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router search parameter setters require one synchronous inline updater with one identifier parameter/)
})

test("rejects dynamic React Router search parameter names", () => {
  const fixture = new URL("./fixtures/react-router-search-read-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router search parameters only support direct get\("static-name"\) reads/)
})

test("lowers Apache Answer numeric search-page fallbacks to reactive bindings", async t => {
  const fixture = new URL("./fixtures/react-router-search-coercion", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-router-search-coercion/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-router-search-coercion/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-router-search-coercion/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-router-search-coercion/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/react-router-search-coercion/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const negativeHtml = await readFile(new URL("./fixtures/react-router-search-coercion/dist/negative/index.html", import.meta.url), "utf8")
  const negativeHandler = await readFile(new URL("./fixtures/react-router-search-coercion/dist/assets/handlers/pages/negative.js", import.meta.url), "utf8")
  const routes = JSON.parse(await readFile(new URL("./fixtures/react-router-search-coercion/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  const plan = routes.find(route => route.route === "/")
  assert.match(html, /<main data-page="1"/)
  assert.match(component, /const __kRouterSearchParam = __kUseSearchParam\("page"\)/)
  assert.match(handler, /Number\(.+\)\|\|1/)
  assert.match(negativeHtml, /data-offset="-1"/)
  assert.match(negativeHtml, /<!--k-text:0-->-1<!--k-text-end-->/)
  assert.match(negativeHandler, /Number\(.+\)\|\|-1/)
  assert.deepEqual(plan.searchParams, [{ name: "page", id: "p0" }])
  assert.deepEqual(routes.find(route => route.route === "/negative").searchParams, [{ name: "offset", id: "p0" }])
  assert.equal(plan.bindings.length, 2)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSearchCoercionBrowserTest(fixture, chrome)
})

test("rejects broader React Router search-page coercion expressions", () => {
  const fixture = new URL("./fixtures/react-router-search-coercion-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router search parameter get\(\) must directly initialize one top-level const, appear as Number\(params\.get\("name"\)\) \|\| finiteNumber/)
})

test("lowers Apache Answer imported search-order fallbacks to reactive bindings", async t => {
  const fixture = new URL("./fixtures/react-router-search-imported-fallback", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-router-search-imported-fallback/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-router-search-imported-fallback/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-router-search-imported-fallback/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-router-search-imported-fallback/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/react-router-search-imported-fallback/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/react-router-search-imported-fallback/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /<main data-order="newest"/)
  assert.match(component, /const __kRouterSearchParam = __kUseSearchParam\("order"\)/)
  assert.match(handler, /\|\|"newest"/)
  assert.doesNotMatch(handler, /"active"|"recommend"/)
  assert.deepEqual(plan.searchParams, [{ name: "order", id: "p0" }])
  assert.equal(plan.bindings.length, 2)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSearchCoercionBrowserTest(fixture, chrome, { attribute: "order", fallback: "newest", marker: "searchImportedFallbackTest", name: "order", query: "active" })
})

test("rejects dynamic indexes in React Router imported search fallbacks", () => {
  const fixture = new URL("./fixtures/react-router-search-imported-fallback-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Router search parameter get\(\) must directly initialize one top-level const, appear as Number\(params\.get\("name"\)\) \|\| finiteNumber, or use params\.get\("name"\) \|\| importedArray\[staticIndex\]/)
})

test("lowers Apache Answer React Bootstrap Row and Col to static native layout", async t => {
  const fixture = new URL("./fixtures/react-bootstrap-layout", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-bootstrap-layout/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-bootstrap-layout/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-bootstrap-layout/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-bootstrap-layout/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/react-bootstrap-layout/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /<div class="row pt-4 mb-5"><div class="col page-main flex-auto overflow-x-hidden"><h1>Questions<\/h1><\/div><div class="col page-right-side mt-4 mt-xl-0"><aside>Welcome<\/aside><\/div><\/div>/)
  assert.doesNotMatch(html, /<script|data-k-/)
  assert.doesNotMatch(component, /react-bootstrap|\b(?:Row|Col)\b/)
  assert.deepEqual(plan.bindings, [])
})

test("rejects React Bootstrap grid props outside the proven layout shape", () => {
  const fixture = new URL("./fixtures/react-bootstrap-layout-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Bootstrap Col breakpoint "md" must be an integer literal from 1 through 12/)
})

test("rejects duplicate React Bootstrap className attributes", () => {
  const fixture = new URL("./fixtures/react-bootstrap-layout-duplicate-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React Bootstrap Row and Col accept className only once/)
})

test("lowers Apache Answer static React Bootstrap Col breakpoints", async t => {
  const fixture = new URL("./fixtures/react-bootstrap-grid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-bootstrap-grid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-bootstrap-grid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/react-bootstrap-grid/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/react-bootstrap-grid/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  assert.match(html, /<div class="row"><div class="col-md-6">Questions<\/div><\/div>/)
  assert.match(html, /<div class="row"><div class="col-xl-3 col-lg-4 col-md-6 mx-auto">Login<\/div><\/div>/)
  assert.match(html, /<div class="row"><div class="col-xl-3 col-lg-4 col-md-4 col-sm-6 col-12 mb-4">Tag<\/div><\/div>/)
  assert.doesNotMatch(`${html}\n${component}`, /<script|data-k-|react-bootstrap|\b(?:Row|Col)\b/)
})

test("directs runtime react-i18next hooks to explicit locale ownership", () => {
  const fixture = new URL("./fixtures/react-i18next-runtime-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ React i18next useTranslation\(\) depends on runtime locale resources; migrate build-known locales through getStaticPaths\(\) and props, or browser-only locale reads through an owned effect/)
  const machine = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build", "--json"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(machine.status, 0)
  const diagnostic = JSON.parse(machine.stderr).diagnostics[0]
  assert.equal(diagnostic.code, "react-i18next.runtime-locale.unsupported")
  assert.equal(diagnostic.stage, "analyze")
  assert.equal(diagnostic.compatibilityClass, "Unsupported")
  assert.match(diagnostic.suggestion, /getStaticPaths/)
  assert.equal(diagnostic.source.file, "src/pages/index.tsx")
})

test("owns Apache Answer question data across query dependency replacement", async t => {
  const fixture = new URL("./fixtures/apache-answer-browser-questions", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/apache-answer-browser-questions/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/apache-answer-browser-questions/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/apache-answer-browser-questions/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/apache-answer-browser-questions/dist/static/index.html", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/apache-answer-browser-questions/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/apache-answer-browser-questions/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /data-page="1" data-order="newest".*role="status">Loading questions/s)
  assert.match(handler, /fetch\(`\/answer\/api\/v1\/question\/\$\{.+\}\?page_size=20&page=\$\{Number\(.+\)\|\|1\}&order=\$\{.+\|\|"newest"\}`\)/)
  assert.doesNotMatch(`${html}\n${staticHtml}\n${handler}`, /\bswr\b|axios|\bqs\b|react-i18next|react-bootstrap|["']react["']/i)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  assert.deepEqual(plan.searchParams.map(entry => entry.name), ["page", "order"])
  assert.deepEqual(plan.effects[0].dependencies, ["p0", "p1"])
  assert.equal(plan.effects[0].dependencyExpressions[1][3][1], "newest")
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runApacheAnswerQuestionsBrowserTest(fixture, chrome)
})

test("owns Apache Answer authentication in shared layout state", async t => {
  const fixture = new URL("./fixtures/apache-answer-auth-ownership", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/apache-answer-auth-ownership/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/apache-answer-auth-ownership/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const publicHtml = await readFile(new URL("./fixtures/apache-answer-auth-ownership/dist/public/index.html", import.meta.url), "utf8")
  const shell = await readFile(new URL("./fixtures/apache-answer-auth-ownership/dist/assets/handlers/Shell.js", import.meta.url), "utf8")
  const login = await readFile(new URL("./fixtures/apache-answer-auth-ownership/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const settings = await readFile(new URL("./fixtures/apache-answer-auth-ownership/dist/assets/handlers/pages/settings.js", import.meta.url), "utf8")
  const plans = JSON.parse(await readFile(new URL("./fixtures/apache-answer-auth-ownership/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(shell, /localStorage\.getItem\("answer-token"\)/)
  assert.match(shell, /\/answer\/api\/v1\/user\/me/)
  assert.match(login, /FormData|answer-token|\/answer\/api\/v1\/user\/login/)
  assert.match(settings, /status!==401|answer-token|location\.replace\("\/"\)/)
  assert.doesNotMatch(`${shell}\n${login}\n${settings}`, /zustand|axios|react-router|["']react["']/)
  assert.doesNotMatch(publicHtml, /<script|data-k-/)
  assert.equal(plans.find(route => route.route === "/").states[0].lifetime, "layout")
  assert.deepEqual(plans.find(route => route.route === "/public").states, [])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runApacheAnswerAuthBrowserTest(fixture, chrome)
})

test("builds Apache Answer route shell without a browser router", async t => {
  const fixture = new URL("./fixtures/apache-answer-route-shell", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/apache-answer-route-shell/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/apache-answer-route-shell/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const questions = await readFile(new URL("./fixtures/apache-answer-route-shell/dist/questions/index.html", import.meta.url), "utf8")
  const dashboard = await readFile(new URL("./fixtures/apache-answer-route-shell/dist/admin/dashboard/index.html", import.meta.url), "utf8")
  const legal = await readFile(new URL("./fixtures/apache-answer-route-shell/dist/legal/index.html", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/apache-answer-route-shell/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(questions, /aria-label="Primary".*aria-label="Sections".*<h1>Questions<\/h1>.*Powered by Answer/s)
  assert.match(dashboard, /<h1>Admin dashboard<\/h1>/)
  assert.doesNotMatch(`${questions}\n${dashboard}\n${legal}`, /react-router|RouterProvider|data-k-nav/)
  assert.doesNotMatch(legal, /<script|data-k-/)
  assert.equal(plan.routes.length, 7)
  assert.deepEqual(plan.rewrites.map(entry => entry.pattern), ["/questions/[qid]/[slugPermalink]", "/tags/[tagName]"])
  assert.deepEqual(plan.routes.filter(route => route.params.length).map(route => route.params.map(entry => entry.name)), [["qid", "slugPermalink"], ["tagName"]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runApacheAnswerRouteShellBrowserTest(fixture, chrome)
})

test("builds Apache Answer authoring and admin mutations with native controls", async t => {
  const fixture = new URL("./fixtures/apache-answer-authoring-admin", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/apache-answer-authoring-admin/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/apache-answer-authoring-admin/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const ask = await readFile(new URL("./fixtures/apache-answer-authoring-admin/dist/questions/add/index.html", import.meta.url), "utf8")
  const legal = await readFile(new URL("./fixtures/apache-answer-authoring-admin/dist/legal/index.html", import.meta.url), "utf8")
  const askHandler = await readFile(new URL("./fixtures/apache-answer-authoring-admin/dist/assets/handlers/pages/questions/add.js", import.meta.url), "utf8")
  const adminHandler = await readFile(new URL("./fixtures/apache-answer-authoring-admin/dist/assets/handlers/pages/admin/questions.js", import.meta.url), "utf8")
  assert.match(ask, /<form.*<textarea name="body" required.*type="file" accept="\.md,text\/markdown,text\/plain".*aria-label="Preview"/s)
  assert.match(askHandler, /FormData|answer-questions|\.text\(\)/)
  assert.match(adminHandler, /answer-questions|\.filter\(/)
  assert.doesNotMatch(`${ask}\n${askHandler}\n${adminHandler}`, /react-hook-form|CodeMirror|axios|zustand|["']react["']/)
  assert.doesNotMatch(legal, /<script|data-k-/)
})

test("connects the Apache Answer authenticated authoring journey", async t => {
  const fixture = new URL("./fixtures/apache-answer-connected-authoring", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/apache-answer-connected-authoring/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/apache-answer-connected-authoring/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const output = new URL("./fixtures/apache-answer-connected-authoring/dist/", import.meta.url)
  const publicHtml = await readFile(new URL("public/index.html", output), "utf8")
  const handlerRoot = new URL("assets/handlers/", output)
  const files = await readdir(handlerRoot, { recursive: true })
  const handlers = await Promise.all(files.filter(file => file.endsWith(".js")).map(file => readFile(new URL(file, handlerRoot), "utf8")))
  const artifacts = JSON.parse(await readFile(new URL("./fixtures/apache-answer-connected-authoring/.kudzu/kudzu-artifacts.json", import.meta.url), "utf8"))
  const plan = JSON.parse(await readFile(new URL("./fixtures/apache-answer-connected-authoring/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.equal(artifacts.routes.length, 6)
  assert.deepEqual(plan.rewrites.map(entry => entry.pattern), ["/questions/[qid]/[slugPermalink]"])
  assert.doesNotMatch(handlers.join("\n"), /zustand|react-router|axios|react-hook-form|CodeMirror|["']react["']/)
  assert.doesNotMatch(publicHtml, /<script|data-k-/)
  await Promise.all(["src/Shell.tsx", "src/session.ts", "src/order.ts", "src/pages/index.tsx", "src/pages/questions.tsx", "src/pages/questions/add.tsx", "src/pages/questions/[qid]/[slugPermalink].tsx", "src/pages/admin/questions.tsx", "src/pages/public.tsx"].map(source => readFile(new URL(source, `${fixture.href}/`))))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runApacheAnswerConnectedAuthoringBrowserTest(fixture, chrome)
})

test("filters imported static collections with memoized state selectors", async t => {
  const fixture = new URL("./fixtures/imported-memo-collection", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/imported-memo-collection/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/imported-memo-collection/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/imported-memo-collection/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/imported-memo-collection/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  const staticHtml = await readFile(new URL("./fixtures/imported-memo-collection/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /\b(?:useMemo|visible)\b/)
  assert.equal(plan.states[1].internal, true)
  assert.equal(plan.lists[0].static, true)
  assert.deepEqual(plan.lists[0].selectorStates, { category: "s0" })
  assert.deepEqual(plan.lists[0].selector[0][1][2][2], ["state", "category"])
  assert.doesNotMatch(staticHtml, /<script/)
  assert.equal(existsSync(new URL("./fixtures/imported-memo-collection/dist/assets/modules/catalog.js", import.meta.url)), false)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runImportedMemoCollectionBrowserTest(fixture, chrome)
})

test("folds directly mapped imported static collections without JavaScript", async t => {
  const fixture = new URL("./fixtures/imported-static-fold", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/imported-static-fold/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/imported-static-fold/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/imported-static-fold/dist/index.html", import.meta.url), "utf8")
  assert.match(html, /<ul><li>Alpha<\/li><\/ul>/)
  assert.doesNotMatch(html, /Beta/)
  assert.doesNotMatch(html, /<script|data-k-/)
  assert.match(await readFile(new URL("./fixtures/imported-static-fold/dist/shadow/index.html", import.meta.url), "utf8"), /<li>Gamma<\/li>/)
})

test("rejects missing imported collection memo dependencies", async t => {
  const fixture = new URL("./fixtures/imported-memo-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/imported-memo-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/imported-memo-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /React useMemo\(\) must list captured state "category" as a dependency/)
})

test("compiles a Zustand-shaped store into shared layout state", async t => {
  const fixture = new URL("./fixtures/zustand-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/zustand-migration/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/zustand-migration/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const output = new URL("./fixtures/zustand-migration/dist/", import.meta.url)
  const staticHtml = await readFile(new URL("static/index.html", output), "utf8")
  const shellSource = inspectSourceResult(fixture, "src/Shell.tsx")
  const productSource = inspectSourceResult(fixture, "src/pages/index.tsx")
  const cartSource = inspectSourceResult(fixture, "src/pages/cart.tsx")
  const store = await readFile(new URL("./fixtures/zustand-migration/.kudzu/store.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/zustand-migration/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  const emitted = (await Promise.all((await readdir(output, { recursive: true })).filter(file => /\.(?:html|js)$/.test(file)).map(file => readFile(new URL(file, output), "utf8")))).join("\n")
  assert.match(store, /__kCreateSharedState\("store\.ts#useCart", "quantities", \{\}, \["add", "remove"\], "Zustand"\)/)
  assert.doesNotMatch(emitted, /(?:from\s*|import\s*\()["'](?:react|zustand)["']/)
  for (const source of [shellSource, productSource, cartSource]) assert.deepEqual(source.moduleIR.sharedStates, [{ slot: 0, identity: "store.ts#useCart", field: "quantities", initialValue: {} }])
  assert.deepEqual(productSource.moduleIR.sharedActions, [{ slot: 0, state: 0, name: "add" }])
  assert.deepEqual(cartSource.moduleIR.sharedActions, [{ slot: 0, state: 0, name: "remove" }])
  assert.deepEqual(productSource.moduleIR.handlers.flatMap(handler => handler.actions ?? []), [0])
  assert.deepEqual(cartSource.moduleIR.handlers.flatMap(handler => handler.actions ?? []), [0])
  assert.doesNotMatch(JSON.stringify([shellSource, productSource, cartSource].map(source => ({ sharedStates: source.moduleIR.sharedStates, sharedActions: source.moduleIR.sharedActions }))), /zustand|store-action|__kCreateStore/i)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  for (const route of plan.routes.filter(route => route.route !== "/static")) assert.deepEqual(route.states, [{ slot: 0, id: "ls0", name: "store.ts#useCart.quantities", initialValue: {}, lifetime: "layout" }])
  for (const route of plan.routes.filter(route => route.route !== "/static")) {
    assert.deepEqual(route.effects[0].dependencies, ["ls0"])
    assert.deepEqual(route.effects[0].dependencyExpressions, [["binary", "??", ["get", ["state", "quantities"], "oak", false], ["value", 0]]])
    assert.deepEqual(route.effects[0].dependencyStates, { quantities: "ls0" })
  }
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSharedCartBrowserTest(fixture, chrome)
})

test("records the Context and Zustand shared-action boundary", async t => {
  const contextFixture = new URL("./fixtures/context-shared-actions", import.meta.url)
  const zustandFixture = new URL("./fixtures/zustand-migration", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/context-shared-actions/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/context-shared-actions/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: contextFixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)

  const contextShell = inspectSourceResult(contextFixture, "src/Shell.tsx")
  const contextProduct = inspectSourceResult(contextFixture, "src/pages/index.tsx")
  const contextCart = inspectSourceResult(contextFixture, "src/pages/cart.tsx")
  const zustandProduct = inspectSourceResult(zustandFixture, "src/pages/index.tsx")
  const zustandCart = inspectSourceResult(zustandFixture, "src/pages/cart.tsx")
  const plan = JSON.parse(await readFile(new URL("./fixtures/context-shared-actions/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  const staticHtml = await readFile(new URL("./fixtures/context-shared-actions/dist/static/index.html", import.meta.url), "utf8")
  const emitted = (await Promise.all((await readdir(new URL("./fixtures/context-shared-actions/dist/", import.meta.url), { recursive: true })).filter(file => /\.(?:html|js)$/.test(file)).map(file => readFile(new URL(file, new URL("./fixtures/context-shared-actions/dist/", import.meta.url)), "utf8")))).join("\n")

  for (const source of [contextShell, contextProduct, contextCart]) {
    assert.deepEqual(source.moduleIR.sharedStates.map(({ slot, field }) => ({ slot, field })), [{ slot: 0, field: "quantities" }])
    assert.deepEqual(source.moduleIR.signals.map(signal => signal.reference.kind), ["shared-state"])
  }
  assert.deepEqual(contextShell.moduleIR.sharedActions, [])
  assert.deepEqual(contextProduct.moduleIR.sharedActions, [{ slot: 0, state: 0, name: "add" }])
  assert.deepEqual(contextCart.moduleIR.sharedActions, [{ slot: 0, state: 0, name: "remove" }])
  assert.deepEqual(contextProduct.moduleIR.handlers.flatMap(handler => handler.actions ?? []), [0])
  assert.deepEqual(contextCart.moduleIR.handlers.flatMap(handler => handler.actions ?? []), [0])
  for (const route of plan.routes.filter(route => route.route !== "/static")) {
    assert.deepEqual(route.states, [{ slot: 0, id: "ls0", name: "quantities", initialValue: {}, lifetime: "layout" }])
    assert.deepEqual(route.effects[0].dependencies, ["ls0"])
    assert.deepEqual(route.effects[0].dependencyExpressions, [["binary", "??", ["get", ["state", "quantities"], "oak", false], ["value", 0]]])
    assert.deepEqual(route.effects[0].dependencyStates, { quantities: "ls0" })
  }
  assert.doesNotMatch(emitted, /(?:from\s*|import\s*\()["'](?:react|zustand)["']|createContext|useContext/)
  assert.doesNotMatch(staticHtml, /<script|data-k-/)

  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSharedCartBrowserTest(contextFixture, chrome)

  const sharedBoundary = source => ({
    states: source.moduleIR.sharedStates.map(({ slot, field }) => ({ slot, field })),
    actions: source.moduleIR.sharedActions.map(({ slot, state, name }) => ({ slot, state, name })),
    handlerActions: source.moduleIR.handlers.flatMap(handler => handler.actions ?? []),
    signalKinds: source.moduleIR.signals.map(signal => signal.reference.kind),
  })
  assert.deepEqual(
    [sharedBoundary(contextProduct), sharedBoundary(contextCart)],
    [sharedBoundary(zustandProduct), sharedBoundary(zustandCart)],
    "Context actions must lower to the same package-neutral shared-state/action boundary as Zustand actions",
  )
})

test("compiles actions returned through a relative Context hook", async t => {
  const fixture = new URL("./fixtures/context-actions", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/context-actions/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/context-actions/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/context-actions/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/context-actions/dist/static/index.html", import.meta.url), "utf8")
  const handlers = await readFile(new URL("./fixtures/context-actions/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/context-actions/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const provider = await readFile(new URL("./fixtures/context-actions/.kudzu/notes.mjs", import.meta.url), "utf8")
  const source = inspectSourceResult(fixture, "src/pages/index.tsx")
  const plan = JSON.parse(await readFile(new URL("./fixtures/context-actions/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(html, /data-note="1"/)
  assert.match(html, /data-create="true" aria-label="consumer binding"/)
  assert.match(handlers, /"New"/)
  assert.match(handlers, /\.set\("notes"/)
  assert.doesNotMatch(handlers, /createContext|useContext|NotesContext/)
  assert.match(component, /setNotes: __kContext_setNotes, setActiveId/)
  assert.match(provider, /value: \{ notes, activeId, createNote, renameNote, deleteNote, selectNote, setNotes, setActiveId \}/)
  assert.deepEqual(source.moduleIR.sharedStates.map(({ slot, field }) => ({ slot, field })), [
    { slot: 0, field: "notes" },
    { slot: 1, field: "activeId" },
  ])
  assert.deepEqual(source.moduleIR.sharedActions, [
    { slot: 0, state: 0, name: "createNote" },
    { slot: 1, state: 0, name: "renameNote" },
    { slot: 2, state: 0, name: "deleteNote" },
    { slot: 3, state: 1, name: "selectNote" },
  ])
  assert.deepEqual(source.moduleIR.handlers[0].actions, [0])
  assert.deepEqual(source.moduleIR.handlers[0].signals.map(signal => signal.name), ["notes", "activeId"])
  assert.deepEqual(source.moduleIR.signals.map(signal => signal.reference.kind), ["shared-state", "shared-state"])
  assert.ok(source.componentAnalysis.owners.flatMap(owner => owner.states).every(state => state.owner.kind === "module-symbol"))
  assert.deepEqual(plan.routes[0].states.map(state => state.name), ["notes", "activeId"])
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runContextActionsBrowserTest(fixture, chrome)
})

test("preserves native SharedWorker ports through owned effect cleanup", async t => {
  const fixture = new URL("./fixtures/shared-worker", import.meta.url)
  const output = new URL("./dist/", `${fixture.href}/`)
  t.after(async () => {
    for (const directory of ["dist", ".kudzu"]) await rm(new URL(`./${directory}`, `${fixture.href}/`), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  assert.doesNotMatch(await readFile(new URL("static/index.html", output), "utf8"), /<script|data-k-/)
  const html = await readFile(new URL("index.html", output), "utf8")
  await writeFile(new URL("unsupported.html", output), html.replace("<head>", '<head><script>window.SharedWorker = undefined</script>'))
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (!chrome) return
  await writeFile(new URL("probe.html", output), '<body><script type="module" src="/probe.js"></script></body>')
  await writeFile(new URL("probe.js", output), `
const waitFor = async (test, label) => {
  for (let i = 0; i < 200; i++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error(label)
}
const open = (url = "/") => { const frame = document.createElement("iframe"); frame.src = url; document.body.append(frame); return frame }
const role = frame => frame.contentDocument?.querySelector("[data-role]")?.textContent
const toggle = frame => frame.contentDocument.querySelector("[data-toggle]").click()
try {
  const first = open()
  await waitFor(() => role(first) === "LEADER", "first-leader")
  const second = open()
  await waitFor(() => role(second) === "FOLLOWER", "second-follower")
  toggle(first)
  await waitFor(() => role(first) === undefined && role(second) === "LEADER", "cleanup-promotion")
  toggle(first)
  await waitFor(() => role(first) === "FOLLOWER", "fresh-remount")
  toggle(second)
  await waitFor(() => role(second) === undefined && role(first) === "LEADER", "surviving-port")
  toggle(first)
  await waitFor(() => role(first) === undefined, "last-release")
  toggle(second)
  await waitFor(() => role(second) === "LEADER", "empty-coordinator-rejoin")
  const unsupported = open("/unsupported.html")
  await waitFor(() => role(unsupported) === "unsupported", "native-feature-detection")
  document.body.dataset.browserTest = "pass"
} catch (error) { document.body.dataset.browserTest = "fail-" + error.message }
`)
  const port = nextBrowserPort()
  const server = spawn(process.execPath, ["-e", `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
http.createServer((request, response) => {
  const file = path.join(process.argv[1], request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(Number(process.argv[2]), "127.0.0.1")
`, output.pathname, String(port)], { stdio: "ignore" })
  try {
    await waitForServer(port)
    const result = await evaluateInChrome(chrome, `http://127.0.0.1:${port}/probe.html`, `(async () => {
      for (let i = 0; i < 800; i++) {
        if (document.body.dataset.browserTest) return document.body.dataset.browserTest
        await new Promise(resolve => setTimeout(resolve, 25))
      }
      return "timeout"
    })()`, nextBrowserPort(), new URL("./chrome-profile/", output))
    assert.equal(result, "pass")
  } finally { server.kill() }
})

test("compiles aliased Context states and actions without changing shared identities", async t => {
  const fixture = new URL("./fixtures/context-action-alias", import.meta.url)
  t.after(async () => {
    for (const directory of ["dist", ".kudzu"]) await rm(new URL(`./${directory}`, `${fixture.href}/`), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const source = inspectSourceResult(fixture, "src/pages/index.tsx")
  assert.deepEqual(source.moduleIR.sharedStates.map(state => state.field), ["notes", "activeId"])
  assert.deepEqual(source.moduleIR.sharedActions.map(action => action.name), ["createNote", "renameNote", "deleteNote", "selectNote"])
  assert.ok(source.moduleIR.signals.every(signal => signal.reference.kind === "shared-state"))
  const handlers = await readFile(new URL("./dist/assets/handlers/pages/index.js", `${fixture.href}/`), "utf8")
  assert.doesNotMatch(handlers, /createContext|useContext|NotesContext/)
  const staticHtml = await readFile(new URL("./dist/static/index.html", `${fixture.href}/`), "utf8")
  assert.doesNotMatch(staticHtml, /<script|data-k-/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runContextActionsBrowserTest(fixture, chrome)
})

test("rejects private captures in Context actions", () => {
  const fixture = new URL("./fixtures/context-actions-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/context\.tsx:\d+:\d+ Context action "increment" cannot capture private binding "incrementBy"/)
})

test("rejects Context actions whose state is not exposed", () => {
  const fixture = new URL("./fixtures/context-actions-hidden-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/context\.tsx:\d+:\d+ Context action "increment" requires exposed state field "count"/)
})

test("rejects Context setters whose state is not exposed", () => {
  const fixture = new URL("./fixtures/context-actions-setter-only-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/context\.tsx:\d+:\d+ Context Provider setter "setCount" requires exposed state "count"/)
})

test("rejects indirect Context action references", () => {
  const fixture = new URL("./fixtures/context-actions-reference-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Context actions must be called directly inside an event handler/)
})

test("aliases hidden Context action state around consumer bindings", () => {
  const fixture = new URL("./fixtures/context-actions-collision-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const source = inspectSourceResult(fixture, "src/pages/index.tsx")
  assert.deepEqual(source.moduleIR.sharedStates.map(({ slot, field }) => ({ slot, field })), [{ slot: 0, field: "count" }])
  assert.deepEqual(source.moduleIR.sharedActions, [{ slot: 0, state: 0, name: "increment" }, { slot: 1, state: 0, name: "toggle" }])
  assert.equal(source.moduleIR.signals[0].reference.kind, "shared-state")
  assert.deepEqual(source.moduleIR.handlers[0].commands, [{ operation: "add", signal: 0, value: 1 }])
  assert.deepEqual(source.moduleIR.handlers[0].actions, [0])
  assert.deepEqual(source.moduleIR.handlers.find(handler => handler.code?.includes('? 0 : 1')).actions, [1])
  assert.deepEqual(source.moduleIR.handlers.find(handler => handler.code?.includes('"ping"')).actions, [])
  assert.deepEqual(source.moduleIR.handlers.find(handler => handler.code?.includes('"ping"')).signals, [])
  assert.deepEqual(source.moduleIR.handlers.find(handler => handler.code?.includes('"shadow"')).actions, [])
})

test("rejects dynamic Context Provider values", () => {
  const fixture = new URL("./fixtures/context-actions-dynamic-provider-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/context\.tsx:\d+:\d+ Context Provider value must be one direct object literal/)
})

test("rejects multiple Context Providers", () => {
  const fixture = new URL("./fixtures/context-actions-multiple-providers-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/context\.tsx:\d+:\d+ Relative Context hooks require exactly one Provider value in the Context module/)
})

test("rejects derived Zustand selectors", async t => {
  const fixture = new URL("./fixtures/zustand-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/zustand-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/zustand-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:4:\d+ Zustand selectors must be direct arrows such as state => state\.quantities/)
})

test("rejects captured Zustand action helpers", async t => {
  const fixture = new URL("./fixtures/zustand-invalid-action", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/zustand-invalid-action/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/zustand-invalid-action/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Zustand action "add" cannot capture "increment"/)
})

test("rejects dynamic Zustand store fields", () => {
  const fixture = new URL("./fixtures/zustand-dynamic-field-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Zustand selectors must be direct arrows such as state => state\.quantities/)
})

test("rejects Zustand store initialization in keyed ownership", () => {
  const fixture = new URL("./fixtures/zustand-keyed-owner-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Derived keyed list item expressions cannot call arbitrary functions/)
})

test("rejects side-effect React imports", async t => {
  const fixture = new URL("./fixtures/landing-page-invalid-react", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/landing-page-invalid-react/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/landing-page-invalid-react/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:1:\d+ Side-effect React imports are not supported because Kudzu does not load the React runtime/)
})

test("rejects effectful React useCallback dependencies", async t => {
  const fixture = new URL("./fixtures/react-hook-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-hook-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-hook-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:4:\d+ React useCallback\(\) dependencies must be identifiers or primitive literals/)
})

test("rejects impure React useMemo expressions", async t => {
  const fixture = new URL("./fixtures/react-memo-invalid", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-memo-invalid/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-memo-invalid/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:4:\d+ React useMemo\(\) callback must return one pure expression/)
})

test("rejects asynchronous React useMemo collection callbacks", async t => {
  const fixture = new URL("./fixtures/react-memo-invalid-callback", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/react-memo-invalid-callback/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/react-memo-invalid-callback/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Rendered Array\.from\(\) mapper callback must be a synchronous arrow function with \(item\) or \(item, index\) identifier parameters/)
})

test("specializes relative imported keyed list components", async t => {
  const fixture = new URL("./fixtures/imported-lists", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/imported-lists/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/imported-lists/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/imported-lists/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/imported-lists/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handlers = await readFile(new URL("./fixtures/imported-lists/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/imported-lists/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-default-list.*class="k[0-9a-f]{8}_row" data-default="1" data-icon="\/assets\/components\/row\.svg".*OAK.*data-aliased-list.*data-named="1".*data-barrel-list.*data-named="1"/s)
  assert.equal((component.match(/__kList\(/g) ?? []).length, 3)
  assert.match(handlers, /as handler/)
  assert.match(handlers, /row-icon.*\/assets\/components\/row\.svg/s)
  assert.equal(plan.lists.length, 3)
})

test("specializes state-backed list components", async t => {
  const fixture = new URL("./fixtures/component-lists", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/component-lists/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/component-lists/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/component-lists/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/component-lists/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/component-lists/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-component-list.*data-item="1">Oak.*data-item="2">Pine/s)
  assert.equal((component.match(/__kList\(/g) ?? []).length, 1)
  assert.match(component, /function ItemList\(\{ items \}\)/)
  assert.equal(plan.lists.length, 1)
  assert.equal(plan.lists[0].state, "s0")
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runComponentListBrowserTest(fixture, chrome)
})

test("specializes relative imported state-backed list components", async t => {
  const fixture = new URL("./fixtures/imported-component-lists", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/imported-component-lists/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/imported-component-lists/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/imported-component-lists/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/imported-component-lists/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const nativeRuntime = await readRuntime("imported-component-lists", "kudzu-native.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/imported-component-lists/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-default-list.*data-named-list.*data-barrel-list/s)
  assert.equal((component.match(/__kList\(/g) ?? []).length, 3)
  assert.deepEqual(plan.lists.map(list => list.state), ["s0", "s0", "s0"])
  assert.equal(existsSync(new URL("./fixtures/imported-component-lists/dist/assets/handlers/components", import.meta.url)), false)
  assert.doesNotMatch(nativeRuntime, /handlers\/components/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runImportedComponentListBrowserTest(fixture, chrome)
})

test("rejects package imported and cyclic re-exported keyed list components", () => {
  for (const [fixture, message] of [
    ["imported-list-invalid-package", /Package import "Row" may only be referenced directly inside JSX event handlers/],
    ["imported-list-invalid-cycle", /Imported keyed list component re-export cycle/]
  ]) {
    const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL(`./fixtures/${fixture}`, import.meta.url), encoding: "utf8" })
    assert.notEqual(result.status, 0)
    assert.match(`${result.stdout}\n${result.stderr}`, message)
  }
})

test("emits only list capabilities for derived list expressions without handlers", async t => {
  const fixture = new URL("./fixtures/list-expressions", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/list-expressions/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/list-expressions/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/list-expressions/dist/index.html", import.meta.url), "utf8")
  const handlers = await readFile(new URL("./fixtures/list-expressions/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const runtime = await readRuntime("list-expressions", "kudzu-list.js")
  assert.match(html, /kudzu-list\.js/)
  assert.doesNotMatch(html, /kudzu-binding\.js|kudzu-native\.js|kudzu-serialization\.js/)
  assert.equal(await hasRuntime("list-expressions", "kudzu-native.js"), false)
  assert.equal(await hasRuntime("list-expressions", "kudzu-serialization.js"), false)
  assert.equal(await hasRuntime("list-expressions", "kudzu-style.js"), false)
  assert.match(handlers, /as listExpression/)
  assert.doesNotMatch(runtime, /data-k-list-condition|Keyed list condition marker has no end/)
})

test("shares lifecycle cleanup between conditional and list capabilities", async t => {
  const fixture = new URL("./fixtures/list-bindings", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/list-bindings/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/list-bindings/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
    cwd: fixture,
    encoding: "utf8"
  })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/list-bindings/dist/index.html", import.meta.url), "utf8")
  const shared = await readRuntime("list-bindings", "kudzu.js")
  assert.match(html, /kudzu-binding\.js/)
  assert.match(html, /kudzu-list\.js/)
  assert.match(shared, /registerMountHook|registerUnmountHook/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runListBindingsBrowserTest(fixture, chrome)
})

test("rejects unsupported keyed list expressions and duplicate initial keys", () => {
  for (const [fixture, message] of [
    ["list-invalid-shape", /rest props must be forwarded exactly once to the direct intrinsic root/],
    ["list-invalid-condition", /Keyed list item conditions must read the item/],
    ["list-invalid-browser", /identifier "window" is not allowed/],
    ["list-invalid-capture", /identifier "suffix" is not allowed/],
    ["list-invalid-expression-state", /expression state "selected" must be primitive Kudzu state/],
    ["conditional-map-index-invalid", /Conditional keyed map callbacks cannot use a map index because filtering changes index semantics/],
    ["conditional-map-fallback-invalid", /Conditional keyed map callbacks require condition \? <Element> : null/],
    ["list-invalid-computed-key", /require a direct string or numeric literal key/],
    ["list-invalid-concatenated-key", /require a direct string or numeric literal key/],
    ["list-invalid-duplicate", /Duplicate keyed list key: same/],
    ["list-invalid-fragment", /Fragments are not supported/],
    ["list-invalid-nested", /Nested keyed list collections must be a direct property of the parent item/],
    ["list-invalid-nested-computed", /Nested keyed list collections must be a direct property of the parent item/],
    ["list-invalid-nested-parent-capture", /Nested keyed list rows cannot capture the parent item/],
    ["list-invalid-nested-prototype", /owner property "constructor" is not supported/],
    ["list-invalid-component-cycle", /Keyed list component cycle: First -> Second -> First/],
    ["list-invalid-component-reference", /Keyed list component Row may only be referenced as JSX/],
    ["list-invalid-mutation", /assignments and updates are not supported/],
    ["list-invalid-mutating-method", /mutating method "sort"/],
    ["list-invalid-promise", /arbitrary method "resolve"/],
    ["list-invalid-prototype", /property "constructor" is not supported|cannot read __proto__/],
    ["list-invalid-prototype-key", /property "__proto__" is not supported/],
    ["list-invalid-spread", /item spreads are not supported/],
    ["component-rest-invalid-prototype", /component rest prop "constructor" is not supported/],
    ["list-invalid-style", /style must be an object/],
    ["component-list-invalid-mixed", /State-backed list component ItemList must receive its mapped prop from local state at every call/],
    ["list-invalid-alias-reuse", /Keyed list local "rows" must be rendered exactly once/],
    ["list-invalid-alias-use", /Keyed list local "rows" may only be used as a JSX child/],
    ["list-invalid-table", /must be wrapped in <tbody>/]
  ]) {
    const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
      cwd: new URL(`./fixtures/${fixture}`, import.meta.url),
      encoding: "utf8"
    })
    assert.notEqual(result.status, 0)
    assert.match(`${result.stdout}\n${result.stderr}`, message)
  }
})

test("specializes analyzable prop defaults and rest props in keyed rows", async t => {
  const fixture = new URL("./fixtures/keyed-component-default", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/keyed-component-default/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/keyed-component-default/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/keyed-component-default/dist/index.html", import.meta.url), "utf8")
  const component = await readFile(new URL("./fixtures/keyed-component-default/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  assert.match(html, /<li data-id="1" class="tree" data-kind="default" aria-label="Tree row" data-k-(?:on|native)-click[^>]*data-tone="quiet" title="row" style="color:forestgreen;opacity:0\.8">/)
  assert.match(html, />Oak<template data-k-list-text-end/)
  assert.match(html, /<small>static \/ typed<\/small>/)
  assert.doesNotMatch(component, /_jsx\(Row|from ["']react["']/)
  assert.match(component, /__kList\(.*className: "tree".*"data-kind": "default".*"aria-label": "Tree row".*"data-tone": "quiet"/s)
})

test("compiles mount effects to route-specific ESM", async t => {
  const fixture = new URL("./fixtures/effects", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/effects/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/effects/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/effects/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/effects/dist/static/index.html", import.meta.url), "utf8")
  const onlyHtml = await readFile(new URL("./fixtures/effects/dist/only/index.html", import.meta.url), "utf8")
  const entry = await readFile(new URL("./fixtures/effects/dist/assets/effects/index.js", import.meta.url), "utf8")
  const dynamicEntry = await readFile(new URL("./fixtures/effects/dist/assets/effects/oak/index.js", import.meta.url), "utf8")
  const handlers = await readFile(new URL("./fixtures/effects/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const plans = JSON.parse(await readFile(new URL("./fixtures/effects/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes
  assert.match(html, />Loading<.*>pending</s)
  assert.doesNotMatch(html, />Loaded<|>Oak<|>Pine</)
  assert.match(html, /kudzu-binding\.js.*kudzu-list\.js.*assets\/effects\/index\.js/s)
  assert.doesNotMatch(html, /<script[^>]+kudzu-native\.js/)
  assert.doesNotMatch(staticHtml, /<script|data-k-state/)
  assert.match(onlyHtml, /kudzu\.js.*effects\/only\/index\.js/s)
  assert.doesNotMatch(onlyHtml, /kudzu-binding\.js|kudzu-list\.js|<script[^>]+kudzu-native\.js/)
  assert.match(entry, /kudzu-effect\.js/)
  assert.match(entry, /effect0/)
  assert.match(entry, /effect1/)
  assert.match(handlers, /fetch\("\/api\/items\.json"\)/)
  assert.match(handlers, /\.set\("second"/)
  assert.notEqual(dynamicEntry, entry)
  assert.match(dynamicEntry, /handlers\/pages\/\[slug\]\.js/)
  assert.equal(plans.find(plan => plan.route === "/").effects.length, 12)
  assert.equal(plans.find(plan => plan.route === "/static").effects.length, 0)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runEffectBrowserTest(fixture, chrome)
})

test("bundles relative TypeScript Workers for inline effects", async t => {
  const fixture = new URL("./fixtures/worker-effects/", import.meta.url)
  const pageUrl = new URL("src/pages/dashboard.tsx", fixture)
  const workerUrl = new URL("src/telemetry.worker.ts", fixture)
  const chartUrl = new URL("src/chart.ts", fixture)
  const ringUrl = new URL("src/telemetry/ring.ts", fixture)
  const plainUrl = new URL("src/pages/plain.tsx", fixture)
  const configUrl = new URL("kudzu.config.mjs", fixture)
  const pageSource = await readFile(pageUrl, "utf8")
  const workerSource = await readFile(workerUrl, "utf8")
  const chartSource = await readFile(chartUrl, "utf8")
  const ringSource = await readFile(ringUrl, "utf8")
  const plainSource = await readFile(plainUrl, "utf8")
  const configSource = await readFile(configUrl, "utf8")
  const buildFixture = () => spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  const workerFiles = async () => (await readdir(new URL("dist/assets/workers/", fixture), { recursive: true })).filter(file => file.endsWith(".js")).sort()
  t.after(async () => {
    await writeFile(pageUrl, pageSource)
    await writeFile(workerUrl, workerSource)
    await writeFile(chartUrl, chartSource)
    await writeFile(ringUrl, ringSource)
    await writeFile(plainUrl, plainSource)
    await writeFile(configUrl, configSource)
    await rm(new URL(".kudzu", fixture), { recursive: true, force: true })
    await rm(new URL("dist", fixture), { recursive: true, force: true })
    await rm(new URL("public", fixture), { recursive: true, force: true })
  })

  try {
    const first = buildFixture()
    assert.equal(first.status, 0, `${first.stdout}\n${first.stderr}`)
    const sourceResult = inspectSourceResult(fixture, "src/pages/dashboard.tsx")
    assert.equal(sourceResult.moduleIR.effects.length, 1)
    assert.equal(sourceResult.moduleIR.handlers[sourceResult.moduleIR.effects[0].setup.handler].role, "effect")
    assert.deepEqual(sourceResult.moduleIR.effects[0].workers.map(worker => [worker.root, worker.source.file]), [["telemetry.worker.ts", "src/pages/dashboard.tsx"]])
    assert.equal("workerReferences" in sourceResult, false)
    const firstFiles = await workerFiles()
    assert.equal(firstFiles.length, 1)
    assert.match(firstFiles[0], /^telemetry\.worker-[A-Z0-9]+\.js$/)
    const firstWorker = await readFile(new URL(`dist/assets/workers/${firstFiles[0]}`, fixture))
    const dashboard = await readFile(new URL("dist/dashboard/index.html", fixture), "utf8")
    const plain = await readFile(new URL("dist/plain/index.html", fixture), "utf8")
    const staticHtml = await readFile(new URL("dist/static/index.html", fixture), "utf8")
    const handler = await readFile(new URL("dist/assets/handlers/pages/dashboard.js", fixture), "utf8")
    const capabilities = await Promise.all([
      readRuntime(fixture, "kudzu.js", "/dashboard"),
      readRuntime(fixture, "kudzu-effect.js", "/dashboard"),
      readNavigationRuntime(fixture, "/dashboard"),
      readFile(new URL("dist/assets/effects/dashboard/index.js", fixture))
    ])
    assert.doesNotMatch([dashboard, plain, staticHtml].join("\n"), /assets\/workers|\.worker-/)
    assert.match(handler, new RegExp(`/dash/assets/workers/${firstFiles[0].replace(".", "\\.")}`))
    assert.doesNotMatch(handler, /__kudzu_worker_|import\.meta|telemetry\.worker\.ts/)
    assert.doesNotMatch(plain, /effects\/|kudzu-effect|handlers\/pages\/dashboard/)
    assert.doesNotMatch(staticHtml, /<script|data-k-state|data-k-capability/)

    const second = buildFixture()
    assert.equal(second.status, 0, `${second.stdout}\n${second.stderr}`)
    assert.deepEqual(await workerFiles(), firstFiles)
    assert.deepEqual(await readFile(new URL(`dist/assets/workers/${firstFiles[0]}`, fixture)), firstWorker)

    const effectStart = pageSource.indexOf("  useEffect(() => {")
    const effectEnd = pageSource.indexOf("\n\n  return <main", effectStart)
    const noWorkerPage = pageSource.slice(0, effectStart) + `  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-chart]")!
    const chart = createChart(canvas)
    chart.render({ batchSize: 10, buffered: 128, generated: 130, elapsed: 0, points: [0, 1] })
    return () => chart.dispose()
  }, [])` + pageSource.slice(effectEnd)
    await writeFile(pageUrl, noWorkerPage)
    const noWorker = buildFixture()
    assert.equal(noWorker.status, 0, `${noWorker.stdout}\n${noWorker.stderr}`)
    assert.equal(existsSync(new URL("dist/assets/workers", fixture)), false)
    assert.deepEqual(await Promise.all([
      readRuntime(fixture, "kudzu.js", "/dashboard"),
      readRuntime(fixture, "kudzu-effect.js", "/dashboard"),
      readNavigationRuntime(fixture, "/dashboard"),
      readFile(new URL("dist/assets/effects/dashboard/index.js", fixture))
    ]), capabilities)

    const unusedWorkerPage = `${noWorkerPage}\nfunction UnusedWorker() {\n${pageSource.slice(effectStart, effectEnd)}\n  return null\n}\n`
    await writeFile(pageUrl, unusedWorkerPage)
    const unusedWorker = buildFixture()
    assert.equal(unusedWorker.status, 0, `${unusedWorker.stdout}\n${unusedWorker.stderr}`)
    assert.equal(inspectSourceResult(fixture, "src/pages/dashboard.tsx").moduleIR.effects.length, 2)
    assert.equal(existsSync(new URL("dist/assets/workers", fixture)), false)
    const unusedWorkerHandler = await readFile(new URL("dist/assets/handlers/pages/dashboard.js", fixture), "utf8")
    assert.match(unusedWorkerHandler, /about:blank/)
    assert.doesNotMatch(unusedWorkerHandler, /__kudzu_worker_/)
    await writeFile(pageUrl, pageSource)

    await writeFile(configUrl, configSource.replace('base: "/dash"', 'base: "/dash\\\"quoted!()[]"'))
    const quotedBase = buildFixture()
    assert.equal(quotedBase.status, 0, `${quotedBase.stdout}\n${quotedBase.stderr}`)
    const quotedHandlerUrl = new URL("dist/assets/handlers/pages/dashboard.js", fixture)
    const quotedHandler = await readFile(quotedHandlerUrl, "utf8")
    assert.ok(quotedHandler.includes(`new Worker('/dash"quoted!()[]/assets/workers/`) || quotedHandler.includes(`new Worker("/dash\\"quoted!()[]/assets/workers/`))
    const parsedHandler = spawnSync(process.execPath, ["--check", quotedHandlerUrl.pathname], { encoding: "utf8" })
    assert.equal(parsedHandler.status, 0, parsedHandler.stderr)
    await writeFile(configUrl, configSource)

    await writeFile(workerUrl, workerSource.replace("downsample(ring.snapshot(), 24)", "downsample(ring.snapshot(), 23)"))
    const changed = buildFixture()
    assert.equal(changed.status, 0, `${changed.stdout}\n${changed.stderr}`)
    assert.notDeepEqual(await workerFiles(), firstFiles)
    await writeFile(workerUrl, workerSource)

    for (const [source, message] of [
      [pageSource.replace('"../telemetry.worker.ts"', "workerPath"), /dashboard\.tsx:\d+:\d+ Relative TypeScript Worker paths must be relative string literals/],
      [pageSource.replace("telemetry.worker.ts", "telemetry.ts"), /dashboard\.tsx:\d+:\d+ Relative TypeScript Worker paths must end in \.worker\.ts/],
      [pageSource.replace("telemetry.worker.ts", "missing.worker.ts"), /dashboard\.tsx:\d+:\d+ Relative TypeScript Worker .* must resolve to an existing \.worker\.ts/],
      [pageSource.replace("../telemetry.worker.ts", "../../outside.worker.ts"), /dashboard\.tsx:\d+:\d+ Relative TypeScript Worker source must remain under src/],
      [pageSource.replace('{ type: "module" }', '{}'), /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require exactly/],
      [pageSource.replace('{ type: "module" }', '{ type: "module", name: "telemetry" }'), /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require exactly/],
      [pageSource.replace('{ type: "module" }', '{ ...workerOptions, type: "module" }'), /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require exactly/],
      [pageSource.replace("  useEffect(() => {", "  const Worker = class {} as any\n  useEffect(() => {"), /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require the unshadowed global Worker/],
      [pageSource.replace("export default function Dashboard() {", "export default function Dashboard() {\n  enum Worker { Shadowed }"), /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require the unshadowed global Worker/],
      [`namespace URL { export const shadowed = true }\n${pageSource}`, /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require the unshadowed global URL/],
      [`import Worker = require("../chart")\n${pageSource}`, /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require the unshadowed global Worker/],
      [pageSource.replace("import.meta.url", "location.href"), /dashboard\.tsx:\d+:\d+ Relative TypeScript Workers require new URL/]
    ]) {
      await writeFile(pageUrl, source)
      const invalid = buildFixture()
      assert.notEqual(invalid.status, 0)
      assert.match(`${invalid.stdout}\n${invalid.stderr}`, message)
    }
    await writeFile(pageUrl, pageSource)
    for (const source of [
      `import "../telemetry.worker.ts"\n${pageSource}`,
      `export * from "../telemetry.worker.ts"\n${pageSource}`
    ]) {
      await writeFile(pageUrl, source)
      const runtimeImport = buildFixture()
      assert.notEqual(runtimeImport.status, 0)
      assert.match(`${runtimeImport.stdout}\n${runtimeImport.stderr}`, /dashboard\.tsx:\d+:\d+ Worker source modules cannot be imported or re-exported as ordinary runtime modules.*use new Worker/)
    }
    await writeFile(pageUrl, pageSource)
    const eventSource = pageSource
      .replace("  useEffect(() => {", "  const start = () => {")
      .replace("  }, [])\n\n  return <main", "  }\n\n  return <main onClick={start}")
    await writeFile(pageUrl, eventSource)
    const eventWorker = buildFixture()
    assert.notEqual(eventWorker.status, 0)
    assert.match(`${eventWorker.stdout}\n${eventWorker.stderr}`, /dashboard\.tsx:\d+:\d+ Relative TypeScript Worker construction is only supported directly inside an inline useEffect/)
    await writeFile(pageUrl, pageSource)
    await writeFile(chartUrl, `${chartSource}\nexport function unsupportedWorkerHelper() {\n  return new Worker(new URL("./telemetry.worker.ts", import.meta.url), { type: "module" })\n}\n`)
    const helperWorker = buildFixture()
    assert.notEqual(helperWorker.status, 0)
    assert.match(`${helperWorker.stdout}\n${helperWorker.stderr}`, /chart\.ts:\d+:\d+ Relative TypeScript Worker construction is only supported directly inside an inline useEffect.*imported client helpers/)
    await writeFile(chartUrl, chartSource)
    await writeFile(plainUrl, `import { useState } from "@kudzujs/core"
import UnusedWorkerRow from "../UnusedWorkerRow"
import { Shell } from "../Shell"
export const layout = Shell
export default function Plain() {
  const [items, setItems] = useState([{ id: 1, name: "Oak" }])
  return <main><ul>{items.map(item => <UnusedWorkerRow key={item.id} item={item} />)}</ul></main>
}
`)
    const importedRow = buildFixture()
    assert.notEqual(importedRow.status, 0)
    assert.match(`${importedRow.stdout}\n${importedRow.stderr}`, /UnusedWorkerRow\.tsx:\d+:\d+ Relative TypeScript Worker construction in imported keyed-row effects is not supported/)
    await writeFile(plainUrl, plainSource)
    for (const [source, message] of [
      ['import "example-package"\n' + workerSource, /telemetry\.worker\.ts:\d+:\d+ Worker modules may only use relative runtime imports/],
      ['import "./Shell"\n' + workerSource, /Shell\.tsx:\d+:\d+ Worker modules must not contain JSX/],
      ['void import(".\/telemetry\/ring")\n' + workerSource, /telemetry\.worker\.ts:\d+:\d+ Dynamic imports are not supported in Worker modules/],
      ['import { missing } from "..\/outside"\n' + workerSource, /telemetry\.worker\.ts:\d+:\d+ Relative import "\.\.\/outside" must resolve to one TypeScript file in src/]
    ]) {
      await writeFile(workerUrl, source)
      const invalid = buildFixture()
      assert.notEqual(invalid.status, 0)
      assert.match(`${invalid.stdout}\n${invalid.stderr}`, message)
    }
    await writeFile(workerUrl, workerSource)
    for (const specifier of ["./downsample", "legacy-worker-package"]) {
      await writeFile(ringUrl, `import Legacy = require(${JSON.stringify(specifier)})\n${ringSource}`)
      const importEquals = buildFixture()
      assert.notEqual(importEquals.status, 0)
      assert.match(`${importEquals.stdout}\n${importEquals.stderr}`, /telemetry\/ring\.ts:\d+:\d+ TypeScript import-equals declarations are not supported in Worker modules/)
    }
    await writeFile(ringUrl, ringSource)
    await mkdir(new URL("public/assets/workers", fixture), { recursive: true })
    const collision = buildFixture()
    assert.notEqual(collision.status, 0)
    assert.match(`${collision.stdout}\n${collision.stderr}`, /public\/assets\/workers collides/)
    await rm(new URL("public", fixture), { recursive: true, force: true })

    const finalBuild = buildFixture()
    assert.equal(finalBuild.status, 0, `${finalBuild.stdout}\n${finalBuild.stderr}`)
    const finalWorker = (await workerFiles())[0]
    const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
    if (chrome) await runWorkerEffectBrowserTest(fixture, chrome, `/dash/assets/workers/${finalWorker}`)
  } finally {
    await writeFile(pageUrl, pageSource)
    await writeFile(workerUrl, workerSource)
    await writeFile(chartUrl, chartSource)
    await writeFile(ringUrl, ringSource)
    await writeFile(plainUrl, plainSource)
    await writeFile(configUrl, configSource)
  }
})

test("owns effects rendered inside conditional DOM", async t => {
  const fixture = new URL("./fixtures/conditional-effects", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/conditional-effects/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/conditional-effects/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/conditional-effects/dist/index.html", import.meta.url), "utf8")
  const entry = await readFile(new URL("./fixtures/conditional-effects/dist/assets/effects/index.js", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/conditional-effects/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(html, /data-k-effect=/)
  assert.match(entry, /registerMountHook/)
  assert.equal(plan.effects[0].owner, "e0")
  assert.doesNotMatch(entry, /Keyed row effect template was not emitted|\[data-k-effects\]/, "ordinary conditional effects must not ship keyed-row effect registration")
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runConditionalEffectBrowserTest(fixture, chrome)
})

test("owns effects rendered by imported keyed row components", async t => {
  const fixture = new URL("./fixtures/keyed-effects", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/keyed-effects/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/keyed-effects/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const sourceResult = inspectSourceResult(fixture, "src/pages/index.tsx")
  assert.deepEqual(sourceResult.moduleIR.effects.map(effect => [effect.ownership.kind, effect.ownership.keyedBlock, effect.itemDependencies, effect.dependencies]), [
    ["keyed", 0, ["id"], []],
    ["keyed", 0, ["name"], [{ kind: "signal", signal: 0 }]]
  ])
  assert.ok(sourceResult.moduleIR.effects.every(effect => effect.source.file === "src/EffectRow.tsx" && effect.ownership.component.name === "EffectRow" && effect.ownership.component.source.file === "src/EffectRow.tsx"))
  assert.ok(sourceResult.moduleIR.effects.every(effect => sourceResult.moduleIR.handlers[effect.setup.handler].keyedBlock === effect.ownership.keyedBlock))
  const html = await readFile(new URL("./fixtures/keyed-effects/dist/index.html", import.meta.url), "utf8")
  const entry = await readFile(new URL("./fixtures/keyed-effects/dist/assets/effects/index.js", import.meta.url), "utf8")
  const itemOnlyEntry = await readFile(new URL("./fixtures/keyed-effects/dist/assets/effects/item-only/index.js", import.meta.url), "utf8")
  const stateOnlyEntry = await readFile(new URL("./fixtures/keyed-effects/dist/assets/effects/state-only/index.js", import.meta.url), "utf8")
  const listRuntime = await readRuntime("keyed-effects", "kudzu-list.js")
  const runtime = await readRuntime("keyed-effects", "kudzu.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/keyed-effects/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  assert.match(html, /data-k-effects=/)
  assert.match(entry, /kEffectItem/)
  assert.match(entry, /import["'][^"']*kudzu-list\.js["']/, "list-owned effects wait for row ownership")
  assert.match(entry, /Keyed row effect template was not emitted/, "keyed effects retain their registration path")
  assert.match(entry, /registerListItemHook/)
  assert.match(itemOnlyEntry, /registerListItemHook/)
  assert.doesNotMatch(itemOnlyEntry, /registerCommitter|dependencyIds/)
  assert.match(listRuntime, /notifyListItem/)
  assert.match(runtime, /registerListItemHook|notifyListItem/)
  assert.match(listRuntime, /\.length<\w+\.length/)
  assert.doesNotMatch(stateOnlyEntry, /itemDependencies|listState|dependencyIds|keyed item dependency|registerListItemHook|notifyListItem/)
  assert.doesNotMatch(entry, /kRowPath|specializeRowEffect|\$k/)
  assert.doesNotMatch(listRuntime, /list-index|\.indexed|\.selector|ownershipPaths|rowReplacements|kRowPath/)
  assert.deepEqual(plan.effects.map(effect => [effect.owner, effect.list, effect.dependencies, effect.itemDependencies, effect.listState]), [["e0", true, undefined, ["id"], "s2"], ["e1", true, ["s1"], ["name"], "s2"]])
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runKeyedEffectBrowserTest(fixture, chrome)
})

test("omits keyed item notifications from state-only effect builds", async t => {
  const fixture = new URL("./fixtures/keyed-effects-state-only", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/keyed-effects-state-only/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/keyed-effects-state-only/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const output = await Promise.all([
    readFile(new URL("dist/assets/effects/index.js", `${fixture.href}/`), "utf8"),
    readRuntime("keyed-effects-state-only", "kudzu-list.js"),
    readRuntime("keyed-effects-state-only", "kudzu.js")
  ])
  assert.doesNotMatch(output.join("\n"), /itemDependencies|listState|registerListItemHook|notifyListItem|keyed item dependency/)
  assert.doesNotMatch(output.join("\n"), /\.length!==\w+\.items\.length/)
  assert.match(output[0], /registerCommitter/)
})

test("runs mount effect cleanup once on document disposal", async t => {
  const fixture = new URL("./fixtures/effect-cleanup", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/effect-cleanup/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/effect-cleanup/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const entryUrl = new URL("./fixtures/effect-cleanup/dist/assets/effects/index.js", import.meta.url)
  const entry = await readFile(entryUrl, "utf8")
  const runtime = await readRuntime("effect-cleanup", "kudzu.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/effect-cleanup/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes[0]
  assert.match(entry, /registerUnmountHook.*pagehide/s)
  assert.doesNotMatch(entry, /kudzu-list\.js/, "ordinary effects do not load list capabilities")
  assert.doesNotMatch(runtime, /registerUnmountHook/)
  assert.deepEqual(plan.effects.map(effect => effect.cleanup), [true, true, true])

  const browser = spawnSync(process.execPath, ["--input-type=module", "-e", `
const listeners = new Map()
globalThis.document = { body: { dataset: { kState: JSON.stringify([["s0", "resize"]]) } }, querySelectorAll: () => [], addEventListener() {} }
globalThis.addEventListener = (name, listener) => listeners.set(name, listener)
await import(${JSON.stringify(entryUrl.href)})
if (document.body.dataset.mountedResource !== "local") throw new Error("mount")
listeners.get("pagehide")({ persisted: true })
if (document.body.dataset.cleanup) throw new Error("persisted")
listeners.get("pagehide")({ persisted: false })
await new Promise(resolve => setTimeout(resolve, 0))
if (document.body.dataset.cleanup !== "local:1" || document.body.dataset.cleanupEvent !== "resize" || document.body.dataset.cleanupAccessor !== "resize" || document.body.dataset.cleanupMethod !== "method" || document.body.dataset.laterCleanup !== "ran") throw new Error("cleanup")
listeners.get("pagehide")({ persisted: false })
if (document.body.dataset.cleanup !== "local:1") throw new Error("repeat")
`], { encoding: "utf8" })
  assert.equal(browser.status, 0, `${browser.stdout}\n${browser.stderr}`)
})

test("reruns multiple primitive dependency effects after cleanup", async t => {
  const fixture = new URL("./fixtures/effect-dependencies", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/effect-dependencies/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/effect-dependencies/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const sourceResult = inspectSourceResult(fixture, "src/pages/index.tsx")
  const { derived, effects } = sourceResult.moduleIR
  assert.deepEqual(derived.map(entry => [entry.kind, entry.signals.map(slot => sourceResult.moduleIR.signals[slot].debugName), entry.expression]), [["expression", ["count"], ["conditional", ["binary", "===", ["binary", "%", ["state", "count"], ["value", 2]], ["value", 0]], ["value", "even"], ["value", "odd"]]]])
  const signalNames = slots => slots.map(slot => sourceResult.moduleIR.signals[slot].debugName)
  assert.deepEqual(effects.map(effect => [effect.cleanup, effect.dependencies, effect.subscriptions]), [
    [true, [{ kind: "signal", signal: 0 }, { kind: "signal", signal: 1 }], [0, 1]],
    [true, [{ kind: "signal", signal: 2 }], [2]],
    [true, [{ kind: "derived", derived: 0, sources: [0] }], [0]],
    [true, [{ kind: "signal", signal: 0 }], [0]]
  ])
  assert.deepEqual(effects.map(effect => signalNames(effect.subscriptions)), [["count", "page"], ["countAlias"], ["count"], ["count"]])
  assert.deepEqual(JSON.parse(JSON.stringify(effects)), effects)
  const entryUrl = new URL("./fixtures/effect-dependencies/dist/assets/effects/index.js", import.meta.url)
  const runtimeUrl = await runtimeAssetUrl("effect-dependencies", "kudzu-deps.js", "/")
  const entry = await readFile(entryUrl, "utf8")
  const runtime = await readFile(runtimeUrl, "utf8")
  const expressionRuntime = await readRuntime("effect-dependencies", "kudzu-collection-selector.js")
  const html = await readFile(new URL("./fixtures/effect-dependencies/dist/index.html", import.meta.url), "utf8")
  const commandHtml = await readFile(new URL("./fixtures/effect-dependencies/dist/command/index.html", import.meta.url), "utf8")
  const commandRuntime = await readRuntime("effect-dependencies", "kudzu.js", "/command")
  const plan = JSON.parse(await readFile(new URL("./fixtures/effect-dependencies/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.effects.length)
  assert.match(entry, /registerCommitter/)
  assert.match(entry, /kudzu-collection-selector/)
  assert.match(expressionRuntime, /evaluateCollectionExpression/)
  assert.match(runtime, /registerCommitter/)
  assert.match(html, /kudzu-deps\.js/)
  assert.match(html, /\/docs&amp;notes\/assets\/runtime\/[a-f0-9]+\/kudzu-deps\.js/)
  assert.match(html, /data-runtime-link="\/assets\/kudzu\.js"/)
  assert.doesNotMatch(commandHtml, /kudzu-deps\.js/)
  assert.doesNotMatch(commandRuntime, /registerCommitter/)
  assert.doesNotMatch(commandRuntime, /kState/)
  assert.match(runtime, /kState/)
  assert.deepEqual(plan.effects.map(effect => effect.dependencies), [["s0", "s1"], ["s0"], ["s0"], ["s0"]])
  assert.equal(plan.effects[2].dependencyExpressions.length, 1)

  const browser = spawnSync(process.execPath, ["--input-type=module", "-e", `
const listeners = new Map()
const stateNodes = [{ dataset: { kText: "s0", kValue: "0" }, textContent: "0" }, { dataset: { kText: "s1", kValue: "1" }, textContent: "1" }]
globalThis.document = { body: { dataset: { kState: JSON.stringify([["s2", "dependency-only"]]) } }, querySelectorAll: selector => selector === "[data-k-text]" ? stateNodes : [], addEventListener() {} }
globalThis.addEventListener = (name, listener) => listeners.set(name, listener)
await import(${JSON.stringify(entryUrl.href)})
const runtime = await import(${JSON.stringify(runtimeUrl.href)})
const initial = "|setup 0:1|second setup 0|parity setup even|named setup 0"
if (document.body.dataset.effectLog !== initial) throw new Error("initial")
runtime.applyCommands(runtime.browserState, [["add", "s1", 1]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
const pageRerun = initial + "|cleanup 0:1|setup 0:2"
if (document.body.dataset.effectLog !== pageRerun) throw new Error("second-dependency: " + document.body.dataset.effectLog)
runtime.applyCommands(runtime.browserState, [["add", "s0", 1], ["add", "s1", 1]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
const rerun = pageRerun + "|cleanup 0:2|second cleanup 0|parity cleanup even|named cleanup 0|setup 1:3|second setup 1|parity setup odd|named setup 1"
if (document.body.dataset.effectLog !== rerun) throw new Error("rerun: " + document.body.dataset.effectLog)
runtime.applyCommands(runtime.browserState, [["add", "s0", 2]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
const sameParity = rerun + "|cleanup 1:3|second cleanup 1|named cleanup 1|setup 3:3|second setup 3|named setup 3"
if (document.body.dataset.effectLog !== sameParity) throw new Error("equal-derived: " + document.body.dataset.effectLog)
runtime.applyCommands(runtime.browserState, [["set", "s1", 3]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
if (document.body.dataset.effectLog !== sameParity) throw new Error("equal-direct: " + document.body.dataset.effectLog)
listeners.get("pagehide")({ persisted: false })
await new Promise(resolve => setTimeout(resolve, 0))
if (document.body.dataset.effectLog !== sameParity + "|cleanup 3:3|parity cleanup odd|named cleanup 3|second cleanup 3") throw new Error("dispose: " + document.body.dataset.effectLog)
`], { encoding: "utf8" })
  assert.equal(browser.status, 0, `${browser.stdout}\n${browser.stderr}`)
})

test("specializes one primitive dependency effect", async t => {
  const fixture = new URL("./fixtures/effect-dependency-fast", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/effect-dependency-fast/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/effect-dependency-fast/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const entryUrl = new URL("./fixtures/effect-dependency-fast/dist/assets/effects/index.js", import.meta.url)
  const runtimeUrl = await runtimeAssetUrl("effect-dependency-fast", "kudzu-deps.js")
  const entry = await readFile(entryUrl, "utf8")
  assert.doesNotMatch(entry, /new Map|new Set|\.sort\(/)
  assert.equal(await hasRuntime("effect-dependency-fast", "kudzu.js"), false)

  const browser = spawnSync(process.execPath, ["--input-type=module", "-e", `
const listeners = new Map()
globalThis.document = { body: { dataset: { kState: JSON.stringify([["s0", "resize"]]) } }, querySelectorAll: () => [], addEventListener() {} }
globalThis.addEventListener = (name, listener) => listeners.set(name, listener)
await import(${JSON.stringify(entryUrl.href)})
const runtime = await import(${JSON.stringify(runtimeUrl.href)})
if (document.body.dataset.fastLog !== "|setup resize") throw new Error("initial")
runtime.applyCommands(runtime.browserState, [["set", "s0", "scroll"]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
if (document.body.dataset.fastLog !== "|setup resize|cleanup resize|setup scroll") throw new Error("rerun")
runtime.applyCommands(runtime.browserState, [["set", "s0", "scroll"]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
if (document.body.dataset.fastLog !== "|setup resize|cleanup resize|setup scroll") throw new Error("equal")
runtime.applyCommands(runtime.browserState, [["set", "s0", { invalid: true }]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
if (document.body.dataset.fastLog !== "|setup resize|cleanup resize|setup scroll") throw new Error("invalid")
runtime.applyCommands(runtime.browserState, [["set", "s0", "resize"]], runtime.commitDom)
await new Promise(resolve => setTimeout(resolve, 0))
if (document.body.dataset.fastLog !== "|setup resize|cleanup resize|setup scroll|cleanup scroll|setup resize") throw new Error("recovery")
`], { encoding: "utf8" })
  assert.equal(browser.status, 0, `${browser.stdout}\n${browser.stderr}`)
})

test("rejects unsupported mount effect forms", async () => {
  for (const [fixture, message] of [
    ["effect-invalid-dependencies", /dependencies must be direct state or runtime parameter identifiers/],
    ["effect-invalid-dependency-array", /dependencies must be a literal array/],
    ["effect-invalid-dependency-local", /dependencies must be primitive or array Kudzu state or runtime parameter identifiers/],
    ["effect-invalid-dependency-derived", /Rendered collection expressions cannot call arbitrary functions/],
    ["effect-invalid-callback-local", /callback must be inline or one top-level const function/],
    ["effect-invalid-dependency-object", /dependencies must be primitive or array Kudzu state or runtime parameter identifiers/],
    ["effect-invalid-cleanup", /async callbacks cannot return cleanup functions/],
    ["effect-invalid-cleanup-shape", /cleanup functions cannot declare parameters or be generators/],
    ["effect-invalid-cleanup-generator", /cleanup functions cannot declare parameters or be generators/],
    ["effect-invalid-generator", /callback cannot be a generator/],
    ["effect-invalid-named", /callback function must be anonymous/],
    ["effect-invalid-list-dependency", /src\/pages\/index\.tsx:\d+:\d+ useEffect\(\) keyed item dependencies must be direct item\.<field> properties/]
  ]) {
    const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL(`./fixtures/${fixture}`, import.meta.url), encoding: "utf8" })
    assert.notEqual(result.status, 0)
    assert.match(`${result.stdout}\n${result.stderr}`, message)
  }
  const fixture = new URL("./fixtures/effect-invalid-list-dependency/", import.meta.url)
  const sourceUrl = new URL("src/pages/index.tsx", fixture)
  const source = await readFile(sourceUrl, "utf8")
  try {
    for (const [dependency, message] of [
      ["item", /keyed item dependencies must be direct item\.<field> properties/],
      ['item["name"]', /keyed item dependencies must be direct item\.<field> properties/],
      ["item.__proto__", /keyed item property "__proto__" is not supported/]
    ]) {
      await writeFile(sourceUrl, source.replace("item.name.length", dependency))
      const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
      assert.notEqual(result.status, 0)
      assert.match(`${result.stdout}\n${result.stderr}`, message)
    }
  } finally {
    await writeFile(sourceUrl, source)
  }
})

test("does not promote effect-only builds to the shared runtime", async t => {
  const fixture = new URL("./fixtures/effect-isolation", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/effect-isolation/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/effect-isolation/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const command = await readFile(new URL("./fixtures/effect-isolation/dist/command/index.html", import.meta.url), "utf8")
  const commandModule = await readFile(new URL("./fixtures/effect-isolation/.kudzu/pages/command.mjs", import.meta.url), "utf8")
  const commandSource = inspectSourceResult(fixture, "src/pages/command.tsx")
  const runtime = await readRuntime("effect-isolation", "kudzu.js")
  const effectRuntime = await readRuntime("effect-isolation", "kudzu-effect.js")
  assert.equal(commandSource.handlerModule, undefined)
  assert.deepEqual(commandSource.moduleIR.handlers.map(handler => handler.commands), Array.from({ length: 4 }, () => [{ operation: "add", signal: 0, value: 1 }]))
  assert.equal((command.match(/data-k-on-click=/g) ?? []).length, 4)
  assert.doesNotMatch(command, /data-k-native/)
  assert.equal((commandModule.match(/__kBehavior\(/g) ?? []).length, 4)
  assert.doesNotMatch(commandModule, /__kNativeBehavior/)
  assert.equal(existsSync(new URL("./fixtures/effect-isolation/dist/assets/handlers/pages/command.js", import.meta.url)), false)
  assert.doesNotMatch(command, /effects\//)
  assert.doesNotMatch(runtime, /registerMountHook|registerCommitter/)
  assert.doesNotMatch(effectRuntime, /deserialize|kudzu-serialization/)
  assert.equal(await hasRuntime("effect-isolation", "kudzu-serialization.js"), false)
})

test("bundles package imports used only by direct event handlers", async t => {
  const fixture = new URL("./fixtures/event-package", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/event-package/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/event-package/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/event-package/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/event-package/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  assert.doesNotMatch(component, /typescript|\bts\b/)
  assert.match(handler, /5\.9\./)
})

test("bundles package imports used directly by owned effects", async t => {
  const fixture = new URL("./fixtures/effect-package", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/effect-package/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/effect-package/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/effect-package/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/effect-package/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/effect-package/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/effect-package/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /typescript|\bts\b/)
  assert.match(handler, /setup:/)
  assert.match(handler, /cleanup:/)
  assert.match(handler, /5\.9\./)
  assert.match(html, /effects\/index\.js/)
  assert.doesNotMatch(staticHtml, /<script|typescript|5\.9\./)
  assert.ok(Buffer.byteLength(handler) > 0)
  assert.ok(gzipSync(handler).length > 0)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runPackageEffectBrowserTest(fixture, chrome)
})

test("owns a package-created external UI instance", async t => {
  const fixture = new URL("./fixtures/external-ui-package", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/external-ui-package/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/external-ui-package/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/external-ui-package/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const handler = await readFile(new URL("./fixtures/external-ui-package/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/external-ui-package/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/external-ui-package/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /typed\.js|new Typed/)
  assert.match(handler, /externalUiMounts/)
  assert.match(handler, /externalUiDisposals/)
  assert.match(html, /effects\/index\.js/)
  assert.doesNotMatch(staticHtml, /<script|typed\.js|externalUi/)
  assert.ok(Buffer.byteLength(handler) > 0)
  assert.ok(gzipSync(handler).length > 0)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runExternalUiPackageBrowserTest(fixture, chrome)
})

test("owns a real CodeMirror editor lifecycle", async t => {
  const fixture = new URL("./fixtures/codemirror-editor", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/codemirror-editor/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/codemirror-editor/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/codemirror-editor/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/codemirror-editor/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  const handler = await readFile(new URL("./fixtures/codemirror-editor/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/codemirror-editor/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/codemirror-editor/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /@codemirror|EditorView/)
  assert.deepEqual(route.states.find(state => state.name === "editor")?.initialValue, { current: null })
  assert.deepEqual(route.effects.map(effect => effect.states.editor), ["s1", "s1"])
  assert.deepEqual(route.effects.map(effect => effect.scope), [{ host: { type: "ref", id: "r0" } }, {}])
  assert.match(handler, /editorMounts/)
  assert.match(handler, /editorDisposals/)
  assert.match(html, /effects\/index\.js/)
  assert.match(html, /data-k-ref="r0"/)
  assert.doesNotMatch(html, /data-k-ref="r1"/)
  assert.doesNotMatch(staticHtml, /<script|codemirror|editorMounts/)
  assert.ok(Buffer.byteLength(handler) > 0)
  assert.ok(gzipSync(handler).length > 0)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runCodeMirrorEditorBrowserTest(fixture, chrome)
})

test("loads a CodeMirror capability only when its effect owner requests it", async t => {
  const fixture = new URL("./fixtures/lazy-codemirror", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/lazy-codemirror/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/lazy-codemirror/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/lazy-codemirror/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const artifacts = JSON.parse(await readFile(new URL("./fixtures/lazy-codemirror/.kudzu/kudzu-artifacts.json", import.meta.url), "utf8"))
  const route = artifacts.routes.find(route => route.route === "/")
  const handler = await readFile(new URL(`./fixtures/lazy-codemirror/dist${route.handlers.entries[0]}`, import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/lazy-codemirror/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/lazy-codemirror/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /@codemirror|EditorView/)
  assert.match(handler, /import\("\.\.\/chunks\//)
  assert.equal(route.handlers.lazyChunks.length > 0, true)
  for (const chunk of route.handlers.lazyChunks) assert.doesNotMatch(html, new RegExp(chunk.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  assert.doesNotMatch(staticHtml, /<script|modulepreload|codemirror/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runLazyCodeMirrorBrowserTest(fixture, chrome)
})

test("lazily owns a real CodeMirror editor lifecycle", async t => {
  const fixture = new URL("./fixtures/codemirror-editor-lazy", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/codemirror-editor-lazy/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/codemirror-editor-lazy/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/codemirror-editor-lazy/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const artifacts = JSON.parse(await readFile(new URL("./fixtures/codemirror-editor-lazy/.kudzu/kudzu-artifacts.json", import.meta.url), "utf8"))
  const plan = JSON.parse(await readFile(new URL("./fixtures/codemirror-editor-lazy/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  const route = artifacts.routes.find(route => route.route === "/")
  const handler = await readFile(new URL(`./fixtures/codemirror-editor-lazy/dist${route.handlers.entries[0]}`, import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/codemirror-editor-lazy/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/codemirror-editor-lazy/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /@codemirror|EditorView/)
  assert.deepEqual(plan.routes[0].states.find(state => state.name === "editor")?.initialValue, { current: null })
  assert.deepEqual(plan.routes[0].effects.map(effect => effect.states.editor), ["s1", "s1"])
  assert.match(handler, /import\("\.\.\/chunks\//)
  assert.equal(route.handlers.lazyChunks.length, 1)
  assert.doesNotMatch(html, new RegExp(route.handlers.lazyChunks[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  assert.doesNotMatch(staticHtml, /<script|modulepreload|codemirror/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runLazyCodeMirrorEditorBrowserTest(fixture, chrome)
})

test("shares one deferred CodeMirror graph across route owners", async t => {
  const fixture = new URL("./fixtures/shared-lazy-codemirror", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/shared-lazy-codemirror/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/shared-lazy-codemirror/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const artifacts = JSON.parse(await readFile(new URL("./fixtures/shared-lazy-codemirror/.kudzu/kudzu-artifacts.json", import.meta.url), "utf8"))
  const first = artifacts.routes.find(route => route.route === "/")
  const second = artifacts.routes.find(route => route.route === "/second")
  const shared = artifacts.sharedChunks.filter(chunk => chunk.routes.includes("/") && chunk.routes.includes("/second") && first.handlers.lazyChunks.includes(chunk.path) && second.handlers.lazyChunks.includes(chunk.path))
  assert.equal(shared.length, 1)
  assert.equal(first.handlers.lazyChunks.filter(path => second.handlers.lazyChunks.includes(path)).length, 1)
  for (const path of ["index.html", "second/index.html"]) {
    const html = await readFile(new URL(`./fixtures/shared-lazy-codemirror/dist/${path}`, import.meta.url), "utf8")
    assert.doesNotMatch(html, new RegExp(shared[0].path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
  }
  const staticHtml = await readFile(new URL("./fixtures/shared-lazy-codemirror/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(staticHtml, /<script|modulepreload|codemirror/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSharedLazyCodeMirrorBrowserTest(fixture, chrome, shared[0].path)
})

test("owns a real Chart.js canvas lifecycle", async t => {
  const fixture = new URL("./fixtures/chartjs-lifecycle", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/chartjs-lifecycle/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/chartjs-lifecycle/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/chartjs-lifecycle/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/chartjs-lifecycle/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  const handler = await readFile(new URL("./fixtures/chartjs-lifecycle/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/chartjs-lifecycle/dist/index.html", import.meta.url), "utf8")
  const plainHtml = await readFile(new URL("./fixtures/chartjs-lifecycle/dist/plain/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/chartjs-lifecycle/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /chart\.js|new Chart/)
  assert.deepEqual(route.states.find(state => state.name === "chart")?.initialValue, { current: null })
  assert.deepEqual(route.effects.map(effect => effect.states.chart), ["rs0", "rs0"])
  assert.deepEqual(route.effects.map(effect => effect.scope), [{ canvas: { type: "ref", id: "rr0" } }, { canvas: { type: "ref", id: "rr0" } }])
  assert.match(handler, /chartMounts/)
  assert.match(handler, /chartDisposals/)
  assert.match(html, /effects\/index\.js/)
  assert.match(html, /data-k-ref="rr0"[^>]+role="img"[^>]+aria-label="Team activity doughnut chart"/)
  assert.doesNotMatch(plainHtml, /effects\/index\.js|chartMounts/)
  assert.doesNotMatch(staticHtml, /<script|chart\.js|chartMounts/)
  assert.ok(Buffer.byteLength(handler) > 0)
  assert.ok(gzipSync(handler).length > 0)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runChartJsLifecycleBrowserTest(fixture, chrome)
})

test("owns a real GSAP landing animation lifecycle", async t => {
  const fixture = new URL("./fixtures/gsap-lifecycle", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/gsap-lifecycle/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/gsap-lifecycle/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/gsap-lifecycle/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/gsap-lifecycle/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  const route = plan.routes.find(route => route.route === "/")
  const handler = await readFile(new URL("./fixtures/gsap-lifecycle/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/gsap-lifecycle/dist/index.html", import.meta.url), "utf8")
  const plainHtml = await readFile(new URL("./fixtures/gsap-lifecycle/dist/plain/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/gsap-lifecycle/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /from "gsap"|gsap\.context/)
  assert.deepEqual(route.effects.map(effect => effect.dependencies), [["rs1"]])
  assert.deepEqual(route.effects.map(effect => effect.scope), [{ root: { type: "ref", id: "rr0" } }])
  assert.match(handler, /3\.15\.0/)
  assert.match(handler, /gsapMounts/)
  assert.match(handler, /gsapDisposals/)
  assert.doesNotMatch(await readFile(new URL("./fixtures/gsap-lifecycle/dist/assets/effects/index.js", import.meta.url), "utf8"), /kEffects|kEffectItem/, "ordinary navigable effects must not ship keyed-row ownership")
  assert.match(html, /effects\/index\.js/)
  assert.match(html, /data-hero="true" data-k-ref="rr0"/)
  assert.match(html, /Build expressive interfaces without surrendering ownership\./)
  assert.doesNotMatch(html, /style="[^"]*(opacity|transform|visibility)/)
  assert.doesNotMatch(plainHtml, /handlers\/pages\/index\.js|gsapMounts/)
  assert.doesNotMatch(staticHtml, /<script|gsap|gsapMounts/)
  assert.ok(Buffer.byteLength(handler) > 0)
  assert.ok(gzipSync(handler).length > 0)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runGsapLifecycleBrowserTest(fixture, chrome)
})

test("owns a real SortableJS keyed drag lifecycle", async t => {
  const fixture = new URL("./fixtures/sortablejs-lifecycle", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/sortablejs-lifecycle/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/sortablejs-lifecycle/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const component = await readFile(new URL("./fixtures/sortablejs-lifecycle/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const route = JSON.parse(await readFile(new URL("./fixtures/sortablejs-lifecycle/.kudzu/kudzu-plan.json", import.meta.url), "utf8")).routes.find(route => route.route === "/")
  const handler = await readFile(new URL("./fixtures/sortablejs-lifecycle/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const html = await readFile(new URL("./fixtures/sortablejs-lifecycle/dist/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/sortablejs-lifecycle/dist/static/index.html", import.meta.url), "utf8")
  assert.doesNotMatch(component, /from "sortablejs"|Sortable\.create/)
  assert.deepEqual(route.effects.map(effect => effect.dependencies), [["s2"]])
  assert.deepEqual(route.effects.map(effect => effect.scope), [{ grid: { type: "ref", id: "r0" } }])
  assert.deepEqual(route.lists.map(list => list.keys), [["a", "b", "c"]])
  assert.match(handler, /1\.15\.7/)
  assert.match(handler, /instanceof HTMLElement/)
  assert.match(handler, /sortableMounts/)
  assert.match(handler, /sortableDisposals/)
  assert.match(html, /effects\/index\.js/)
  assert.match(html, /data-sortable-grid="true" data-k-ref="r0"/)
  assert.doesNotMatch(staticHtml, /<script|sortablejs|sortableMounts|data-k-state/)
  assert.ok(Buffer.byteLength(handler) > 0)
  assert.ok(gzipSync(handler).length > 0)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runSortableJsLifecycleBrowserTest(fixture, chrome)
})

test("rejects retained instance writes from dependency effects", () => {
  const fixture = new URL("./fixtures/codemirror-editor-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Retained instance refs require one empty-dependency mount effect or guarded lazy activation effect with one direct assignment and null-reset cleanup followed by read-only dependency effects/)
})

test("rejects retained instance writes through attached DOM refs", () => {
  const fixture = new URL("./fixtures/codemirror-editor-attached-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /JSX object refs may not assign to ref\.current/)
})

test("rejects package imports hidden behind effect helpers", () => {
  const fixture = new URL("./fixtures/effect-package-helper-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Package import "ts" may only be referenced directly inside JSX event handlers or owned effect setup\/cleanup callbacks/)
})

test("rejects package imports used during rendering", () => {
  const fixture = new URL("./fixtures/event-package-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Package import "ts" may only be referenced directly inside JSX event handlers or owned effect setup\/cleanup callbacks/)
})

test("rejects side-effect package imports", () => {
  const fixture = new URL("./fixtures/event-package-side-effect-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Side-effect package import "typescript" is not supported/)
})

test("rejects dynamic package imports", () => {
  const fixture = new URL("./fixtures/event-package-dynamic-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Dynamic import "typescript" is not supported in ordinary source modules/)
})

test("rejects lazy package imports without an activation-state guard", () => {
  const fixture = new URL("./fixtures/lazy-package-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Dynamic package import requires one direct dependency-state guard as the first effect statement/)
})

test("rejects lazy package imports inside shadowed effect calls", () => {
  const fixture = new URL("./fixtures/lazy-package-shadowed-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Dynamic import "@codemirror\/view" is not supported in ordinary source modules/)
})

test("compiles normal async JavaScript handlers to external ESM", async t => {
  const fixture = new URL("./fixtures/native", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/native/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/native/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
    cwd: fixture,
    encoding: "utf8"
  })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)

  const html = await readFile(new URL("./fixtures/native/dist/index.html", import.meta.url), "utf8")
  const handlerSource = await readFile(new URL("./fixtures/native/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const commandRuntime = await readRuntime("native", "kudzu.js")
  const nativeRuntime = await readRuntime("native", "kudzu-native.js")
  const nativeEntry = await readFile(new URL("./fixtures/native/dist/assets/native/index.js", import.meta.url), "utf8")
  const otherNativeEntry = await readFile(new URL("./fixtures/native/dist/assets/native/other/index.js", import.meta.url), "utf8")
  const serialization = await readRuntime("native", "kudzu-serialization.js")
  const plan = JSON.parse(await readFile(new URL("./fixtures/native/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  const native = plan.routes[0].events[0].native
  assert.match(html, /data-k-native-click/)
  assert.match(html, /assets\/native\/index\.js/)
  assert.doesNotMatch(html, /kudzu-binding\.js/)
  assert.match(handlerSource, /async function/)
  assert.match(handlerSource, /as handler0/)
  assert.match(handlerSource, /Math\.max/)
  assert.match(handlerSource, /Promise\.resolve/)
  assert.doesNotMatch(handlerSource, /modules\/helpers\.js/)
  assert.equal(existsSync(new URL("./fixtures/native/dist/assets/modules", import.meta.url)), false)
  assert.match(handlerSource, /\.get\("count"\)/)
  assert.match(handlerSource, /\.set\("count"/)
  assert.match(handlerSource, /\.scope\("step"\)/)
  assert.match(handlerSource, /\.scope\("increment"\)/)
  assert.doesNotMatch(commandRuntime, /createNativeContext|data-k-native/)
  assert.doesNotMatch(commandRuntime, /\["click"\]/)
  assert.match(nativeRuntime, /createNativeContext/)
  assert.match(nativeRuntime, /\["click"\]/)
  assert.doesNotMatch(nativeRuntime, /handlers\/pages/)
  assert.match(nativeEntry, /handlers\/pages\/index\.js/)
  assert.doesNotMatch(nativeEntry, /handlers\/pages\/other\/index\.js/)
  assert.match(otherNativeEntry, /handlers\/pages\/other\/index\.js/)
  assert.doesNotMatch(otherNativeEntry, /handlers\/pages\/index\.js/)
  assert.match(serialization, /as deserialize/)
  assert.doesNotMatch(handlerSource, /\beval\b|new Function/)
  assert.equal(native.scope.step, 2)
  assert.equal(native.scope.increment, 1)
  assert.equal("offset" in native.scope || "Math" in native.scope || "helpers" in native.scope, false)

  const state = new Map([["s0", 0]])
  const commits = []
  const context = createNativeContext(state, { count: "s0" }, (id, value) => commits.push([id, value]), native.scope)
  const handlers = await import(`${new URL("./fixtures/native/dist/assets/handlers/pages/index.js", import.meta.url).href}?v=${Date.now()}`)
  await handlers.handler0(context, { currentTarget: { dataset: { enabled: "yes" } } })
  await Promise.resolve()
  assert.equal(state.get("s0"), 7)
  assert.deepEqual(commits, [["s0", 6], ["s0", 7]])

  let active = true
  const releasedState = new Map([["s0", 0]])
  const releasedCommits = []
  const releasedContext = createNativeContext(releasedState, { count: "s0" }, (id, value) => releasedCommits.push([id, value]), native.scope, () => active)
  const pending = handlers.handler0(releasedContext, { currentTarget: { dataset: { enabled: "yes" } } })
  active = false
  releasedState.delete("s0")
  await pending
  await Promise.resolve()
  assert.equal(releasedState.has("s0"), false)
  assert.deepEqual(releasedCommits, [])

  globalThis.__KUDZU_CAPTURE_SETTER__ = true
  try {
    let captureActive = true
    const capturedState = new Map([["s0", 0]])
    const capturedContext = createNativeContext(capturedState, {}, () => assert.fail("inactive captured setter committed"), { update: { type: "setter", id: "s0" } }, () => captureActive)
    captureActive = false
    capturedContext.scope("update")(1)
    await Promise.resolve()
    assert.equal(capturedState.get("s0"), 0)
  } finally {
    delete globalThis.__KUDZU_CAPTURE_SETTER__
  }
})

test("compiles imported reducers to functional state updates", async t => {
  const fixture = new URL("./fixtures/reducer", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/reducer/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/reducer/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)

  const html = await readFile(new URL("./fixtures/reducer/dist/index.html", import.meta.url), "utf8")
  const lazyHtml = await readFile(new URL("./fixtures/reducer/dist/lazy/index.html", import.meta.url), "utf8")
  const staticHtml = await readFile(new URL("./fixtures/reducer/dist/static/index.html", import.meta.url), "utf8")
  const handlerSource = await readFile(new URL("./fixtures/reducer/dist/assets/handlers/pages/index.js", import.meta.url), "utf8")
  const listRuntime = await readRuntime(fixture, "kudzu-list.js")
  const compiled = await readFile(new URL("./fixtures/reducer/.kudzu/pages/index.mjs", import.meta.url), "utf8")
  const lazyCompiled = await readFile(new URL("./fixtures/reducer/.kudzu/pages/lazy.mjs", import.meta.url), "utf8")
  const plan = JSON.parse(await readFile(new URL("./fixtures/reducer/.kudzu/kudzu-plan.json", import.meta.url), "utf8"))
  assert.match(html, /data-k-native-click/)
  assert.match(html, /data-k-list=/)
  assert.match(html, /data-k-list-events=/)
  assert.match(compiled, /useReducer\(todoReducer, \[\], "todos"\)/)
  assert.match(lazyHtml, /<main>.*Prepared.*<\/main>/)
  assert.match(lazyCompiled, /useReducer\(todoReducer, \[\{\s*id: 1,\s*title: "Prepared",\s*edits: 0\s*\}\], "todos"\)/)
  assert.doesNotMatch(lazyCompiled, /from "react"/)
  assert.doesNotMatch(handlerSource, /initializeTodos/)
  assert.equal(handlerSource.match(/\.set\("todos",/g)?.length, 12)
  assert.match(handlerSource, /return \w\+1/)
  assert.match(handlerSource, /Imported/)
  assert.match(handlerSource, /\.scope\("todo"\)/)
  assert.match(html, /class="edit-toggle" data-k-set-true-click=/)
  assert.match(html, /id="imported-input" class="new-todo" data-priority="-1"/)
  assert.doesNotMatch(html, /data-item=/)
  assert.equal(existsSync(new URL("./fixtures/reducer/dist/assets/handlers/ImportedControls.js", import.meta.url)), false)
  assert.equal(existsSync(new URL("./fixtures/reducer/dist/assets/handlers/ImportedInput.js", import.meta.url)), false)
  assert.equal(existsSync(new URL("./fixtures/reducer/dist/assets/handlers/ImportedItem.js", import.meta.url)), false)
  assert.doesNotMatch(staticHtml, /<script/)
  assert.match(listRuntime, /structuredClone\(/)
  assert.match(listRuntime, /list-item/)
  assert.ok(plan.routes[0].events.some(event => event.native?.scope.todo?.type === "list-item"))
  for (const event of plan.routes[0].events.filter(event => event.native && "todos" in event.native.states)) {
    assert.equal(event.native.states.todos, "s0")
    assert.equal("dispatch" in event.native.scope || "send" in event.native.scope, false)
  }
  const editEvents = plan.routes[0].events.filter(event => ["blur", "keydown"].includes(event.event) && event.native?.scope.todo?.type === "list-item")
  assert.equal(editEvents.length, 2)
  for (const event of editEvents) assert.ok(Object.values(event.native.states).some(id => id === "s1:$k"))
  assert.equal(plan.routes[0].lists[0].rowStates[0].id.endsWith(":$k"), true)
  assert.deepEqual(plan.routes[0].lists[0].rowStates.map(state => state.initializer), [undefined, "list-item"])

  const state = new Map([["s0", []]])
  const commits = []
  const context = createNativeContext(state, { todos: "s0" }, (id, value) => commits.push([id, value]), plan.routes[0].events[0].native.scope)
  const handlers = await import(`${new URL("./fixtures/reducer/dist/assets/handlers/pages/index.js", import.meta.url).href}?v=${Date.now()}`)
  handlers.handler0(context)
  assert.deepEqual(state.get("s0"), [{ id: 1, title: "Read", edits: 0 }, { id: 2, title: "Ship", edits: 0 }])
  await Promise.resolve()
  assert.equal(commits.length, 1)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runReducerBrowserTest(fixture, chrome)
})

test("rejects dynamic lazy reducer initializers", () => {
  const fixture = new URL("./fixtures/lazy-reducer-invalid", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /src\/pages\/index\.tsx:\d+:\d+ Lazy useReducer\(\) initializer must directly return a serializable primitive, plain-object, or array literal derived only from its initial argument/)
})

test("rejects aliased keyed item state initializers", () => {
  const fixture = new URL("./fixtures/keyed-item-state-invalid-alias", import.meta.url)
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Keyed row useState\(\) must use one directly serializable primitive, plain object, or array initial value or the direct keyed item prop/)
})

test("rejects reducers that are not relative imports", async t => {
  t.after(async () => {
    await rm(new URL("./fixtures/invalid-reducer/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/invalid-reducer/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: new URL("./fixtures/invalid-reducer", import.meta.url), encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /useReducer\(\) reducers must be default or named imports from relative TypeScript modules/)
})

test("rejects package imports in reducer-dispatch child handlers", async t => {
  const fixture = new URL("./fixtures/invalid-reducer-child-import", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/invalid-reducer-child-import/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/invalid-reducer-child-import/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Imported specialized component handlers may only use relative TypeScript runtime imports/)
})

test("rejects non-literal specialized component prop defaults", async t => {
  const fixture = new URL("./fixtures/invalid-component-default", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/invalid-component-default/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/invalid-component-default/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Reducer-dispatch component prop defaults must be directly serializable primitive, plain-object, or array literals/)
})

test("rejects reducer component local state outside direct keyed rows", async t => {
  const fixture = new URL("./fixtures/invalid-reducer-row-state", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/invalid-reducer-row-state/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/invalid-reducer-row-state/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Keyed row hooks are only supported in direct keyed map rows/)
})

test("mounts direct native handlers with browser event semantics", async t => {
  const fixture = new URL("./fixtures/native-bubbling", import.meta.url)
  t.after(async () => {
    await rm(new URL("./fixtures/native-bubbling/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/native-bubbling/dist", import.meta.url), { recursive: true, force: true })
  })
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], { cwd: fixture, encoding: "utf8" })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const html = await readFile(new URL("./fixtures/native-bubbling/dist/index.html", import.meta.url), "utf8")
  const runtime = await readRuntime("native-bubbling", "kudzu-native.js")
  const nativeEntry = await readFile(new URL("./fixtures/native-bubbling/dist/assets/native/index.js", import.meta.url), "utf8")
  const bindingRuntime = await readRuntime("native-bubbling", "kudzu-binding.js")
  assert.doesNotMatch(html, /"flags":/)
  assert.match(runtime, /addEventListener/)
  assert.match(runtime, /removeEventListener/)
  assert.match(html, /data-k-text-bindings=/)
  assert.match(html, /id="object-state"><!--k-text:\d+-->28<!--k-text-end-->° <!--k-text:\d+-->Warm<!--k-text-end--><\/p>/)
  assert.doesNotMatch(html, /data-k-bind-text/)
  assert.match(bindingRuntime, /Reactive text marker has no end/)
  assert.match(nativeEntry, /\/assets\/handlers\/Parent\.js/)
  assert.match(nativeEntry, /\/assets\/handlers\/pages\/index\.js/)
  assert.doesNotMatch(html, /\[\[&quot;(?:localStorage|FileReader|alert)&quot;/)
  assert.equal(existsSync(new URL("./fixtures/native-bubbling/dist/assets/modules", import.meta.url)), false)
  assert.match(html, /id="focus-target" data-k-ref="r0"/)
  assert.doesNotMatch(runtime, /document\.addEventListener|new Proxy|dispatchNative|snapshotNativeTargets/)
  const chrome = [process.env.CHROME_BIN, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(path => path && existsSync(path))
  if (chrome) await runNativeBubblingBrowserTest(fixture, chrome)
})

test("rejects non-serializable component-scope captures by name", () => {
  const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
    cwd: new URL("./fixtures/invalid", import.meta.url),
    encoding: "utf8"
  })

  assert.notEqual(result.status, 0)
  assert.match(`${result.stdout}\n${result.stderr}`, /Native capture "helper" is not serializable: function/)
})

test("rejects unsupported imports in client helpers", async t => {
  t.after(async () => {
    await rm(new URL("./fixtures/native-invalid-helper/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/native-invalid-helper/dist", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/native-invalid-require/.kudzu", import.meta.url), { recursive: true, force: true })
    await rm(new URL("./fixtures/native-invalid-require/dist", import.meta.url), { recursive: true, force: true })
  })
  for (const [fixture, message] of [
    ["native-invalid-helper", /Package import "ts" may only be referenced directly inside JSX event handlers/],
    ["native-invalid-require", /require\(\) is not supported in imported client helpers/]
  ]) {
    const result = spawnSync(process.execPath, [new URL("../bin/kudzu.mjs", import.meta.url).pathname, "build"], {
      cwd: new URL(`./fixtures/${fixture}`, import.meta.url),
      encoding: "utf8"
    })
    assert.notEqual(result.status, 0)
    assert.match(`${result.stdout}\n${result.stderr}`, message)
  }
})

test("rejects every unsupported native capture shape", () => {
  const cycle = {}
  cycle.self = cycle
  for (const [value, reason] of [
    [() => {}, "function"],
    [Symbol("value"), "symbol"],
    [1n, "bigint"],
    [cycle, "cycle"],
    [new Date(), "Date"]
  ]) {
    assert.throws(() => nativeBehavior("module", "handler", [], [["capture", value]]), new RegExp(`Native capture "capture" is not serializable: ${reason}`))
  }
})

async function runReducerBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  document.querySelector("#add").click()
  document.querySelector("#local-add").click()
  document.querySelector("#imported-add").click()
  const input = document.querySelector("#imported-input")
  input.value = " Nested "
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  await wait()
  const titles = () => [...document.querySelectorAll("li span")].map(row => row.textContent).join(",")
  if (document.querySelector("#count").textContent !== "5 todos" || titles() !== "Read,Ship,Local,Imported,Nested" || document.querySelector("#parent-title").textContent !== "Parent") throw new Error("reducer-dom")
  const readRow = document.querySelector('[data-id="1"]')
  const editingRow = document.querySelector('[data-id="2"]')
  const readDraft = readRow.querySelector(".todo-draft")
  const shipDraft = editingRow.querySelector(".todo-draft")
  shipDraft.value = "Private Ship"
  shipDraft.dispatchEvent(new InputEvent("input", { bubbles: true }))
  readDraft.value = "Committed Read"
  readDraft.dispatchEvent(new InputEvent("input", { bubbles: true }))
  await wait()
  if (shipDraft.value !== "Private Ship" || readDraft.value !== "Committed Read" || editingRow.querySelector("span").textContent !== "Ship" || readRow.querySelector("span").textContent !== "Read") throw new Error("row-object-draft")
  editingRow.querySelector(".edit-toggle").click()
  await wait()
  let editInput = editingRow.querySelector("input.edit")
  if (document.querySelectorAll("li.editing").length !== 1 || document.querySelectorAll("input.edit").length !== 1 || !editingRow.classList.contains("editing") || !editInput || editInput.value !== "Ship" || editingRow.outerHTML.includes("$k")) throw new Error("row-editing")
  editInput.value = "Updated Ship"
  editInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  editInput.dispatchEvent(new FocusEvent("blur"))
  await wait()
  if (editingRow.classList.contains("editing") || editingRow.querySelector("input.edit") || editingRow.querySelector("span").textContent !== "Updated Ship" || editingRow.dataset.edits !== "1" || shipDraft.value !== "Private Ship") throw new Error("row-edit-submit")
  editingRow.querySelector(".edit-toggle").click()
  await wait()
  editInput = editingRow.querySelector("input.edit")
  editInput.value = "Blurred Ship"
  editInput.dispatchEvent(new FocusEvent("blur"))
  await wait()
  if (editingRow.classList.contains("editing") || editingRow.querySelector("input.edit") || editingRow.querySelector("span").textContent !== "Blurred Ship" || editingRow.dataset.edits !== "2" || shipDraft.value !== "Private Ship") throw new Error("row-edit-blur")
  editingRow.querySelector(".edit-toggle").click()
  await wait()
  editInput = editingRow.querySelector("input.edit")
  editInput.value = "Draft Ship"
  document.querySelector("#reverse").click()
  await wait()
  if (document.querySelector('[data-id="2"]') !== editingRow || !editingRow.classList.contains("editing") || editingRow.querySelector("input.edit") !== editInput || editingRow.querySelector(".todo-draft") !== shipDraft || editInput.value !== "Draft Ship" || shipDraft.value !== "Private Ship" || readDraft.value !== "Committed Read" || titles() !== "Nested,Imported,Local,Blurred Ship,Read") throw new Error("row-reorder")
  editInput.value = ""
  editInput.dispatchEvent(new FocusEvent("blur"))
  await wait()
  if (document.querySelector("#count").textContent !== "4 todos" || document.querySelector('[data-id="2"]') || shipDraft.isConnected || titles() !== "Nested,Imported,Local,Read") throw new Error("row-edit-empty-remove")
  document.querySelector("#restore").click()
  await wait()
  const restored = document.querySelector('[data-id="2"]')
  if (!restored || restored === editingRow || restored.classList.contains("editing") || restored.querySelector("input.edit") || restored.querySelector(".todo-draft") === shipDraft || restored.querySelector(".todo-draft").value !== "Restored" || restored.querySelector("span").textContent !== "Restored" || restored.dataset.edits !== "0" || document.querySelector("#count").textContent !== "5 todos") throw new Error("row-state-cleanup")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runArrayPropDraftBrowserTest(fixture, chrome, effectSync = false) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const labels = () => [...document.querySelectorAll("#selected li")].map(item => item.textContent).join(",")
try {
  await wait()
  if (labels() !== "Solar") throw new Error("initial")
  ${effectSync ? `
  document.querySelector("#add-draft").click()
  await wait()
  if (labels() !== "Solar,Wind") throw new Error("effect-commit")
  document.querySelector("#reset").click()
  await wait()
  if (labels() !== "Hydro") throw new Error("parent-reset")
  document.querySelector("#add-draft").click()
  await wait()
  if (labels() !== "Solar,Wind") throw new Error("effect-rerun")
  ` : `
  document.querySelector("#add-draft").click()
  await wait()
  if (labels() !== "Solar") throw new Error("independence")
  document.querySelector("#reset").click()
  await wait()
  if (labels() !== "Hydro") throw new Error("parent-reset")
  document.querySelector("#apply-draft").click()
  await wait()
  if (labels() !== "Solar,Wind") throw new Error("commit")
  `}
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runCustomHookAliasBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
try {
  await Promise.all([...document.querySelectorAll('script[type="module"]')].filter(script => !script.src.endsWith('/browser-test.js')).map(script => import(script.src)))
  const click = async id => { document.getElementById(id).click(); await new Promise(resolve => setTimeout(resolve, 20)) }
  const check = (first, second) => {
    if (document.getElementById("payees").textContent !== first || document.getElementById("other").textContent !== second) throw new Error("state-isolation")
  }
  await click("rename"); await click("rename"); check("First!!", "First")
  await click("other-rename"); check("First!!", "First!")
  await click("set"); check("Selected", "First!")
  await click("rename"); check("Selected!", "First!")
  await click("other-set"); check("Selected!", "Other")
  await click("reset"); check("First", "Other")
  await click("shadow"); check("Local", "Other")
  await click("collision"); check("Local suffix", "Other")
  await click("scoped"); check("Local suffix!reserved", "Other")
  await click("setter-collision"); check("LOCAL SUFFIX!RESERVED", "Other")
  await click("loop-scope"); check("LOCAL SUFFIX!RESERVED!?", "Other")
  await click("assignment"); check("LOCAL SUFFIX!RESERVED!?fallback", "Other")
  document.body.dataset.browserTest = "pass"
} catch (error) { document.body.dataset.browserTest = "fail-" + error.message }
`)
  const port = nextBrowserPort()
  const server = spawn(process.execPath, ["-e", `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
http.createServer((request, response) => {
  const file = path.join(process.argv[1], request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(Number(process.argv[2]), "127.0.0.1")
`, output.pathname, String(port)], { stdio: "ignore" })
  try {
    await waitForServer(port)
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally { server.kill() }
}

async function runParameterizedDebounceBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const type = value => {
  const input = document.querySelector("#query")
  input.value = value
  input.dispatchEvent(new InputEvent("input", { bubbles: true }))
}
try {
  await wait(20)
  type("a")
  await wait(30)
  type("ab")
  await wait(40)
  const staleOutput = document.querySelector("#debounced")
  if (staleOutput.textContent !== "") throw new Error("early-commit")
  document.querySelector("#toggle").click()
  await wait(100)
  if (staleOutput.isConnected || staleOutput.textContent !== "") throw new Error("cleanup")
  document.querySelector("#toggle").click()
  await wait(20)
  if (document.querySelector("#debounced").textContent !== "") throw new Error("fresh-remount")
  type("x")
  await wait(30)
  type("xy")
  await wait(100)
  if (document.querySelector("#debounced").textContent !== "xy") throw new Error("latest-value")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runOutsideClickBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  let html = await readFile(htmlUrl, "utf8")
  const instrumentation = `<script>
window.__outsideAdds = 0
window.__outsideRemoves = 0
const add = document.addEventListener.bind(document)
const remove = document.removeEventListener.bind(document)
document.addEventListener = (type, listener, options) => { if (type === "mousedown") window.__outsideAdds++; return add(type, listener, options) }
document.removeEventListener = (type, listener, options) => { if (type === "mousedown") window.__outsideRemoves++; return remove(type, listener, options) }
</script>`
  html = html.replace("</head>", `${instrumentation}</head>`).replace("</body>", '<script type="module" src="/browser-test.js"></script></body>')
  await writeFile(htmlUrl, html)
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const mousedown = node => node.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
try {
  await wait()
  if (window.__outsideAdds !== 1 || window.__outsideRemoves !== 0 || !document.querySelector("#results")) throw new Error("mount")
  mousedown(document.querySelector("#inside"))
  await wait()
  if (!document.querySelector("#results")) throw new Error("inside")
  mousedown(document.querySelector("#outside"))
  await wait()
  if (document.querySelector("#results")) throw new Error("outside")
  document.querySelector("#inside").click()
  await wait()
  if (!document.querySelector("#results")) throw new Error("reopen")
  const wrapper = document.querySelector("#wrapper")
  document.querySelector("#mount-toggle").click()
  await wait()
  if (wrapper.isConnected || window.__outsideRemoves !== 1) throw new Error("cleanup")
  document.querySelector("#mount-toggle").click()
  await wait()
  if (window.__outsideAdds !== 2 || !document.querySelector("#results")) throw new Error("remount")
  mousedown(document.querySelector("#outside"))
  await wait()
  if (document.querySelector("#results")) throw new Error("remounted-outside")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runCallbackRefOwnershipBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  const search = document.querySelector("#imported-search")
  search.value = "cedar"
  search.dispatchEvent(new InputEvent("input", { bubbles: true }))
  await wait()
  if (document.querySelector("#query").textContent !== "cedar") throw new Error("adapted-callback")
  const age = document.querySelector("#age-input")
  age.value = "31"
  age.dispatchEvent(new Event("change", { bubbles: true }))
  await wait()
  if (document.querySelector("#age").textContent !== "31" || age.value !== "31") throw new Error("prop-derived-initializer")
  document.querySelector("#profile-edit").click()
  await wait()
  if (document.querySelector("#profile-draft").textContent !== "Cedar" || document.querySelector("#profile").textContent !== "Pine") throw new Error("object-draft-independence")
  document.querySelector("#profile-save").click()
  await wait()
  if (document.querySelector("#profile").textContent !== "Cedar") throw new Error("object-draft-commit")
  const tooltip = document.querySelector('[role="tooltip"]')
  document.querySelector("#tooltip-trigger").dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }))
  await wait()
  if (tooltip.dataset.visible !== "true") throw new Error("nested-tooltip")
  document.querySelector("#local-button").click()
  await wait()
  document.querySelector("#imported-button").click()
  await wait()
  if (document.querySelector("#count").textContent !== "2") throw new Error("callbacks")
  if (!document.querySelector("#local-button").textContent.includes("on") || !document.querySelector("#imported-button").textContent.includes("on")) throw new Error("local-state")
  if (document.body.dataset.localEffects !== "|setup:false:local-inner|cleanup:false:local-inner|setup:true:local-inner") throw new Error("local-effects")
  if (document.body.dataset.importedEffects !== "|setup:false:imported-inner|cleanup:false:imported-inner|setup:true:imported-inner") throw new Error("imported-effects")
  if (document.querySelector("#local-button").dataset.generatedId === document.querySelector("#imported-button").dataset.generatedId) throw new Error("generated-ids")
  document.querySelector("#record-refs").click()
  await wait()
  if (document.body.dataset.refs !== "local-button,imported-button") throw new Error("mounted-refs")
  const previousLocal = document.querySelector("#local-button")
  document.querySelector("#toggle").click()
  await wait()
  document.querySelector("#record-refs").click()
  await wait()
  if (document.querySelector("#controls") || document.body.dataset.refs !== "none,none") throw new Error("removed-refs")
  if (!document.body.dataset.localEffects.endsWith("|cleanup:true:local-inner") || !document.body.dataset.importedEffects.endsWith("|cleanup:true:imported-inner")) throw new Error("removed-effects")
  document.querySelector("#set-age").click()
  await wait()
  document.querySelector("#toggle").click()
  await wait()
  document.querySelector("#record-refs").click()
  await wait()
  if (document.querySelector("#local-button") === previousLocal || document.body.dataset.refs !== "local-button,imported-button") throw new Error("remounted-refs")
  if (!document.querySelector("#local-button").textContent.includes("off") || !document.querySelector("#imported-button").textContent.includes("off")) throw new Error("remounted-state")
  if (!document.body.dataset.localEffects.endsWith("|setup:false:local-inner") || !document.body.dataset.importedEffects.endsWith("|setup:false:imported-inner")) throw new Error("remounted-effects")
  if (document.querySelector("#age-input").value !== "42") throw new Error("remounted-prop-sync")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runNativeDialogMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  await wait()
  const dialog = document.querySelector("dialog")
  const trigger = document.querySelector("#dialog-trigger")
  const confirm = document.querySelector("#dialog-confirm")
  trigger.click()
  await wait()
  if (!dialog.open || !dialog.matches(":modal")) throw new Error("open")
  if (document.activeElement !== confirm) throw new Error("initial-focus")
  confirm.click()
  await wait()
  if (dialog.open || dialog.returnValue !== "confirmed" || document.body.dataset.dialogAction !== "confirmed") throw new Error("confirm")
  if (document.activeElement !== trigger) throw new Error("restore-focus")
  trigger.click()
  await wait()
  dialog.requestClose()
  await wait()
  if (dialog.open || document.activeElement !== trigger) throw new Error("close-request")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runReactHookFormMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
try {
  await wait(50)
  const form = document.querySelector("#signup-form")
  const email = document.querySelector("#email")
  const password = document.querySelector("#password")
  const submit = document.querySelector("#signup-submit")

  form.requestSubmit()
  await wait(50)
  if (!email.validity.valueMissing || document.querySelector("#signup-error, #signup-success")) throw new Error("required-validation")

  email.value = "not-an-email"
  password.value = "long-enough"
  form.requestSubmit()
  await wait(50)
  if (!email.validity.typeMismatch || document.querySelector("#signup-error, #signup-success")) throw new Error("email-validation")

  email.value = "taken@example.com"
  form.requestSubmit()
  await Promise.resolve()
  await Promise.resolve()
  if (!submit.disabled || submit.textContent.trim() !== "Creating account") throw new Error("submitting")
  await wait(50)
  if (submit.disabled || !document.querySelector('#signup-error[role="alert"]')) throw new Error("server-error")
  if (email.getAttribute("aria-invalid") !== "true" || email.getAttribute("aria-describedby") !== "signup-error") throw new Error("error-accessibility")

  email.value = "new@example.com"
  form.requestSubmit()
  await wait(50)
  if (!document.querySelector('#signup-success[role="status"]') || document.querySelector("#signup-error")) throw new Error("success")
  if (email.getAttribute("aria-invalid") !== "false" || email.hasAttribute("aria-describedby")) throw new Error("success-accessibility")
  if (email.value !== "new@example.com" || password.value !== "long-enough" || password.minLength !== 8) throw new Error("uncontrolled-values")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runTanStackQueryMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("browser/index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
const productNames = () => [...document.querySelectorAll("#products li")].map(node => node.textContent).join(",")
try {
  if (!document.querySelector('[role="status"]')) throw new Error("initial-loading")

  document.querySelector("#refetch").click()
  await waitFor(() => productNames() === "Fresh pine", "fresh-response")
  await wait(200)
  if (productNames() !== "Fresh pine" || document.body.dataset.queryCleanup !== "|0") throw new Error("stale-response")

  document.querySelector("#refetch").click()
  await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "HTTP 500", "error-response")
  if (document.body.dataset.queryCleanup !== "|0|1") throw new Error("error-cleanup")

  document.querySelector("#refetch").click()
  await waitFor(() => productNames() === "Recovered cedar", "recovered-response")
  if (document.querySelector('[role="alert"]') || document.body.dataset.queryCleanup !== "|0|1|2") throw new Error("recovery-cleanup")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  if (url.pathname === "/api/products") {
    const query = Number(url.searchParams.get("request"))
    return setTimeout(() => {
      if (query === 2) {
        response.statusCode = 500
        return response.end("failed")
      }
      const products = query === 0 ? [{ id: 1, name: "Old oak" }] : query === 1 ? [{ id: 2, name: "Fresh pine" }] : [{ id: 3, name: "Recovered cedar" }]
      response.setHeader("content-type", "application/json")
      response.end(JSON.stringify(products))
    }, query === 0 ? 180 : 20)
  }
  const relative = url.pathname === "/browser/" ? "browser/index.html" : url.pathname.slice(1)
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/browser/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runApacheAnswerQuestionsBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
const navigate = search => {
  history.pushState(null, "", search)
  dispatchEvent(new PopStateEvent("popstate"))
}
const titles = () => [...document.querySelectorAll("#questions > li > h2")].map(node => node.textContent).join(",")
try {
  const main = document.querySelector("main")
  await waitFor(() => main.dataset.page === "2" && main.dataset.order === "active", "initial-query")
  navigate("/?page=3&order=recommend")
  await waitFor(() => titles() === "Recommended pine", "recommend-response")
  if ([...document.querySelectorAll("#questions > li li")].map(node => node.textContent).join(",") !== "compiler,static") throw new Error("nested-tags")
  await wait(200)
  if (titles() !== "Recommended pine" || main.dataset.page !== "3" || main.dataset.order !== "recommend") throw new Error("stale-response")
  navigate("/?page=4&order=recommend")
  await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "HTTP 500", "error-response")
  navigate("/?page=5&order=active")
  await waitFor(() => titles() === "Recovered cedar", "recovery-response")
  if (document.querySelector('[role="alert"]')) throw new Error("stale-error")
  document.body.dataset.answerQuestionsTest = "pass"
} catch (error) {
  document.body.dataset.answerQuestionsTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  if (url.pathname.startsWith("/answer/api/v1/question/")) {
    const page = Number(url.searchParams.get("page")), recommend = url.pathname.includes("recommend")
    return setTimeout(() => {
      if (page === 4) { response.statusCode = 500; return response.end("failed") }
      const data = page === 2
        ? [{ id: 1, title: "Stale oak", tags: [{ slug: "old", name: "old" }] }]
        : recommend
          ? [{ id: 2, title: "Recommended pine", tags: [{ slug: "compiler", name: "compiler" }, { slug: "static", name: "static" }] }]
          : [{ id: 3, title: "Recovered cedar", tags: [{ slug: "native", name: "native" }] }]
      response.setHeader("content-type", "application/json")
      response.end(JSON.stringify({ data }))
    }, page === 2 ? 180 : 20)
  }
  const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1)
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/?page=2&order=active`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-answer-questions-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runApacheAnswerAuthBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const script = '<script type="module" src="/browser-test.js"></script>'
  for (const path of ["index.html", "settings/index.html"]) {
    const url = new URL(path, output)
    await writeFile(url, (await readFile(url, "utf8")).replace("</body>", `${script}</body>`))
  }
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
const status = () => document.querySelector("[data-session-status]")?.textContent
const user = () => document.querySelector("[data-session-user]")?.textContent
try {
  const phase = sessionStorage.getItem("answer-auth-phase") || "login"
  if (phase === "login") {
    await waitFor(() => status() === "anonymous", "anonymous")
    const form = document.querySelector("form")
    form.elements.email.value = "invalid@example.com"
    form.elements.password.value = "wrong"
    form.requestSubmit()
    await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "HTTP 401", "invalid-login")
    if (status() !== "anonymous" || localStorage.getItem("answer-token")) throw new Error("invalid-session")
    form.elements.email.value = "ada@example.com"
    form.elements.password.value = "correct"
    form.requestSubmit()
    await waitFor(() => status() === "authenticated" && user() === "Ada", "valid-login")
    if (localStorage.getItem("answer-token") !== "valid-token") throw new Error("stored-token")
    document.querySelector('a[href="/settings"]').click()
    await waitFor(() => location.pathname === "/settings" && status() === "authenticated" && document.querySelector("[data-protected-user]")?.textContent === "Ada", "shared-settings")
    sessionStorage.setItem("answer-auth-phase", "restore")
    location.reload()
  } else if (phase === "restore") {
    await waitFor(() => status() === "authenticated" && user() === "Ada" && document.querySelector("[data-protected-user]")?.textContent === "Ada", "token-restore")
    sessionStorage.setItem("answer-auth-phase", "cleared")
    document.querySelector("[data-check]").click()
  } else {
    await waitFor(() => location.pathname === "/" && status() === "anonymous", "401-replacement")
    if (localStorage.getItem("answer-token")) throw new Error("401-token")
    const stats = await fetch("/answer/api/test-stats").then(response => response.json())
    if (stats.invalidLogins !== 1 || stats.validLogins !== 1 || stats.restores < 1 || stats.unauthorizedChecks !== 1) throw new Error("server-stats")
    document.body.dataset.answerAuthTest = "pass"
  }
} catch (error) {
  document.body.dataset.answerAuthTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
const stats = { invalidLogins: 0, validLogins: 0, restores: 0, unauthorizedChecks: 0 }
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  if (url.pathname === "/answer/api/v1/user/login") {
    let body = ""
    request.on("data", chunk => { body += chunk })
    return request.on("end", () => {
      if (!body.includes("ada@example.com") || !body.includes("correct")) {
        stats.invalidLogins++
        response.statusCode = 401
        return response.end("invalid")
      }
      stats.validLogins++
      response.setHeader("content-type", "application/json")
      response.end(JSON.stringify({ access_token: "valid-token", username: "Ada", is_admin: true }))
    })
  }
  if (url.pathname === "/answer/api/v1/user/me") {
    if (url.searchParams.get("check") === "1") {
      stats.unauthorizedChecks++
      response.statusCode = 401
      return response.end("expired")
    }
    if (request.headers.authorization !== "Bearer valid-token") {
      response.statusCode = 401
      return response.end("invalid")
    }
    stats.restores++
    response.setHeader("content-type", "application/json")
    return response.end(JSON.stringify({ username: "Ada", is_admin: true }))
  }
  if (url.pathname === "/answer/api/test-stats") {
    response.setHeader("content-type", "application/json")
    return response.end(JSON.stringify(stats))
  }
  const relative = url.pathname === "/" ? "index.html" : url.pathname === "/settings" ? "settings/index.html" : url.pathname.slice(1)
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=8000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-answer-auth-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runApacheAnswerRouteShellBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const script = '<script type="module" src="/browser-test.js"></script>'
  for (const path of ["questions/[qid]/[slugPermalink]/index.html", "tags/[tagName]/index.html"]) {
    const url = new URL(path, output)
    await writeFile(url, (await readFile(url, "utf8")).replace("</body>", `${script}</body>`))
  }
  await writeFile(new URL("browser-test.js", output), `
try {
  if (location.pathname.startsWith("/questions/")) {
    if (document.querySelector("[data-question-id]").textContent !== "42" || document.querySelector("h1").textContent !== "example-question" || !document.querySelector('[aria-label="Primary"]') || !document.querySelector('[aria-label="Sections"]')) throw new Error("question")
    location.assign("/tags/kudzu")
  } else {
    if (location.pathname !== "/tags/kudzu" || document.querySelector("[data-tag-name]").textContent !== "kudzu" || document.querySelector("h1").textContent !== "Tag") throw new Error("tag")
    document.body.dataset.answerRouteShellTest = "pass"
  }
} catch (error) {
  document.body.dataset.answerRouteShellTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  const relative = new RegExp("^/questions/[^/]+/[^/]+/?$").test(url.pathname)
    ? "questions/[qid]/[slugPermalink]/index.html"
    : new RegExp("^/tags/[^/]+/?$").test(url.pathname)
      ? "tags/[tagName]/index.html"
      : url.pathname === "/" ? "index.html" : url.pathname.slice(1)
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/questions/42/example-question`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-answer-route-shell-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runApacheAnswerConnectedAuthoringBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const script = '<script type="module" src="/browser-test.js"></script>'
  for (const path of ["index.html", "questions/index.html", "questions/add/index.html", "questions/[qid]/[slugPermalink]/index.html", "admin/questions/index.html"]) {
    const url = new URL(path, output)
    await writeFile(url, (await readFile(url, "utf8")).replace("</body>", `${script}</body>`))
  }
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 300; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
const waitForStats = async (test, label) => {
  for (let index = 0; index < 300; index++) {
    const stats = await fetch("/answer/api/test-stats").then(response => response.json())
    if (test(stats)) return
    await wait(10)
  }
  throw new Error(label)
}
const status = () => document.querySelector("[data-session-status]")?.textContent
try {
  const phase = sessionStorage.getItem("answer-connected-phase") || "login"
  if (phase === "login") {
    await waitFor(() => status() === "anonymous", "anonymous")
    const form = document.querySelector("form")
    form.elements.email.value = "invalid@example.com"
    form.elements.password.value = "wrong"
    form.requestSubmit()
    await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "HTTP 401", "invalid-login")
    if (localStorage.getItem("answer-token")) throw new Error("invalid-token")
    form.elements.email.value = "ada@example.com"
    form.elements.password.value = "correct"
    form.requestSubmit()
    await waitFor(() => status() === "authenticated" && localStorage.getItem("answer-token") === "valid-token", "valid-login")
    document.querySelector("[data-continue]").click()
    await waitFor(() => status() === "authenticated" && document.querySelector('[data-question="1"]'), "question-list")
    const main = document.querySelector("main")
    if (main.dataset.page !== "2" || main.dataset.order !== "active" || document.querySelector('[data-question="1"] a').textContent !== "Original question") throw new Error("query-route")
    const before = await fetch("/answer/api/test-stats").then(response => response.json())
    document.querySelector("[data-refresh]").click()
    await waitForStats(stats => stats.listReads > before.listReads, "list-refresh")
    document.querySelector('a[href="/questions/add"]').click()
    await waitFor(() => document.querySelector("form")?.elements.title, "add-navigation")
    const addForm = document.querySelector("form")
    addForm.elements.title.value = "Bad title"
    addForm.elements.body.value = "Draft stays here"
    addForm.elements.body.dispatchEvent(new InputEvent("input", { bubbles: true }))
    addForm.requestSubmit()
    await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "Title is already used", "create-validation")
    if (addForm.elements.title.value !== "Bad title" || addForm.elements.body.value !== "Draft stays here" || document.querySelector('[aria-label="Preview"] pre').textContent !== "Draft stays here") throw new Error("draft-retention")
    addForm.elements.title.value = "Connected question"
    addForm.elements.body.value = "Created body"
    addForm.elements.body.dispatchEvent(new InputEvent("input", { bubbles: true }))
    addForm.requestSubmit()
    await waitFor(() => document.querySelector("[data-created]"), "create-success")
    document.querySelector("[data-created]").click()
    await waitFor(() => status() === "authenticated" && document.querySelector('main[data-question-id="2"][data-question-slug="connected-question"]') && document.querySelector("form")?.elements.title.value === "Connected question", "created-detail")
    const detailForm = document.querySelector("form")
    detailForm.elements.title.value = "Edited question"
    detailForm.elements.title.dispatchEvent(new InputEvent("input", { bubbles: true }))
    detailForm.elements.body.value = "Edited body"
    detailForm.elements.body.dispatchEvent(new InputEvent("input", { bubbles: true }))
    detailForm.requestSubmit()
    await waitFor(() => document.querySelector('[role="status"]')?.textContent === "Question saved", "edit-mutation")
    sessionStorage.setItem("answer-connected-phase", "restored")
    location.reload()
  } else if (phase === "restored") {
    await waitFor(() => status() === "authenticated" && document.querySelector("form")?.elements.title.value === "Edited question", "edit-persistence")
    document.querySelector('a[href="/admin/questions"]').click()
    await waitFor(() => status() === "authenticated" && document.querySelectorAll("[data-admin-question]").length === 2, "admin-list")
    document.querySelector('[data-admin-question="1"] button').click()
    await waitFor(() => document.querySelectorAll("[data-admin-question]").length === 1 && document.querySelector('[data-admin-question="2"]'), "admin-delete-refresh")
    sessionStorage.setItem("answer-connected-phase", "logout")
    document.querySelector("[data-logout]").click()
  } else {
    await waitFor(() => location.pathname === "/" && status() === "anonymous", "logout")
    if (localStorage.getItem("answer-token")) throw new Error("logout-token")
    const stats = await fetch("/answer/api/test-stats").then(response => response.json())
    if (stats.invalidLogins !== 1 || stats.validLogins !== 1 || stats.creates !== 1 || stats.createFailures !== 1 || stats.edits !== 1 || stats.deletes !== 1 || stats.listReads < 2 || stats.adminReads < 2 || stats.detailReads < 2) throw new Error("server-stats")
    document.body.dataset.answerConnectedTest = "pass"
  }
} catch (error) {
  const stats = await fetch("/answer/api/test-stats").then(response => response.json()).catch(() => ({}))
  document.body.dataset.answerConnectedTest = "fail-" + error.message + "-" + JSON.stringify(stats) + "-token:" + localStorage.getItem("answer-token")
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
let questions = [{ id: 1, title: "Original question", slug: "original-question", body: "Original body", tags: [{ slug: "kudzu", name: "kudzu" }] }]
const stats = { invalidLogins: 0, validLogins: 0, restores: 0, restoreFailures: 0, listReads: 0, detailReads: 0, createFailures: 0, creates: 0, edits: 0, adminReads: 0, deletes: 0 }
const json = (response, value, status = 200) => { response.statusCode = status; response.setHeader("content-type", "application/json"); response.end(JSON.stringify(value)) }
const readBody = request => new Promise(resolve => { let body = ""; request.on("data", chunk => { body += chunk }); request.on("end", () => resolve(body)) })
http.createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost"), pathname = url.pathname
  if (pathname === "/answer/api/v1/user/login") {
    const body = await readBody(request)
    if (!body.includes("ada@example.com") || !body.includes("correct")) { stats.invalidLogins++; return json(response, { message: "invalid" }, 401) }
    stats.validLogins++
    return json(response, { access_token: "valid-token", username: "Ada", is_admin: true })
  }
  if (pathname === "/answer/api/test-stats") return json(response, stats)
  if (pathname === "/answer/api/v1/user/me") {
    if (request.headers.authorization !== "Bearer valid-token") { stats.restoreFailures++; return json(response, { message: "unauthorized" }, 401) }
    stats.restores++
    return json(response, { username: "Ada", is_admin: true })
  }
  if (pathname.startsWith("/answer/api/v1/")) {
    if (request.headers.authorization !== "Bearer valid-token") return json(response, { message: "unauthorized" }, 401)
    if (pathname === "/answer/api/v1/question/page") { stats.listReads++; return json(response, { data: questions }) }
    if (pathname === "/answer/api/v1/admin/questions") { stats.adminReads++; return json(response, { data: questions }) }
    if (pathname === "/answer/api/v1/question" && request.method === "POST") {
      const body = await readBody(request)
      if (body.includes("Bad title")) { stats.createFailures++; return json(response, { message: "Title is already used" }, 422) }
      const question = { id: 2, title: "Connected question", slug: "connected-question", body: "Created body", tags: [{ slug: "migration", name: "migration" }] }
      questions.push(question); stats.creates++; return json(response, question, 201)
    }
    const match = pathname.match(/^\\/answer\\/api\\/v1\\/question\\/(\\d+)$/)
    if (match) {
      const id = Number(match[1]), question = questions.find(entry => entry.id === id)
      if (request.method === "GET") { stats.detailReads++; return question ? json(response, question) : json(response, { message: "missing" }, 404) }
      if (request.method === "PUT") {
        const body = await readBody(request)
        if (!body.includes("Edited question")) return json(response, { message: "invalid edit" }, 422)
        question.title = "Edited question"; question.body = "Edited body"; stats.edits++; return json(response, question)
      }
      if (request.method === "DELETE") { questions = questions.filter(entry => entry.id !== id); stats.deletes++; response.statusCode = 204; return response.end() }
    }
  }
  const relative = /^\\/questions\\/[^/]+\\/[^/]+\\/?$/.test(pathname)
    ? "questions/[qid]/[slugPermalink]/index.html"
    : pathname === "/" ? "index.html" : path.extname(pathname) ? pathname.slice(1) : pathname.slice(1) + "/index.html"
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=15000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 30000 })
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-answer-connected-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runMemosFeedCrudBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const script = '<script type="module" src="/browser-test.js"></script>'
  const instrumentation = `<script>
globalThis.memoSocketStats = { instances: [], activeSockets: 0, activeListeners: 0, closes: 0, reconnectScheduled: 0, reconnectFired: 0, pendingReconnects: 0 }
class MemoSocket {
  constructor(url) { this.url = url; this.listeners = new Map(); this.closed = false; memoSocketStats.instances.push(this); memoSocketStats.activeSockets++ }
  addEventListener(name, callback) { let listeners = this.listeners.get(name); if (!listeners) this.listeners.set(name, listeners = new Set()); if (!listeners.has(callback)) { listeners.add(callback); memoSocketStats.activeListeners++ } }
  removeEventListener(name, callback) { const listeners = this.listeners.get(name); if (listeners?.delete(callback)) { memoSocketStats.activeListeners--; if (!listeners.size) this.listeners.delete(name) } }
  fire(name, event = {}) { for (const callback of [...(this.listeners.get(name) || [])]) callback(event) }
  remoteClose() { if (this.closed) return; this.closed = true; memoSocketStats.activeSockets--; this.fire("close") }
  close() { if (this.closed) return; this.closed = true; memoSocketStats.activeSockets--; memoSocketStats.closes++ }
}
globalThis.WebSocket = MemoSocket
const nativeSetTimeout = globalThis.setTimeout
const nativeClearTimeout = globalThis.clearTimeout
const reconnectTimers = new Set()
globalThis.setTimeout = (callback, delay, ...values) => {
  if (delay !== 50) return nativeSetTimeout(callback, delay, ...values)
  memoSocketStats.reconnectScheduled++; memoSocketStats.pendingReconnects++
  const timer = nativeSetTimeout(() => { if (reconnectTimers.delete(timer)) { memoSocketStats.pendingReconnects--; memoSocketStats.reconnectFired++ } callback(...values) }, delay)
  reconnectTimers.add(timer)
  return timer
}
globalThis.clearTimeout = timer => { if (reconnectTimers.delete(timer)) memoSocketStats.pendingReconnects--; return nativeClearTimeout(timer) }
</script>`
  for (const path of ["index.html", "feed/index.html"]) {
    const url = new URL(path, output)
    await writeFile(url, (await readFile(url, "utf8")).replace("<head>", `<head>${instrumentation}`).replace("</body>", `${script}</body>`))
  }
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 300; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
const waitForStats = async (test, label) => {
  for (let index = 0; index < 300; index++) {
    const stats = await fetch("/api/test-stats").then(response => response.json())
    if (test(stats)) return
    await wait(10)
  }
  throw new Error(label)
}
const status = () => document.querySelector("[data-session-status]")?.textContent
try {
  const phase = sessionStorage.getItem("memos-feed-phase") || "login"
  if (phase === "login") {
    await waitFor(() => status() === "anonymous", "anonymous")
    const login = document.querySelector("form")
    login.elements.email.value = "invalid@example.com"
    login.elements.password.value = "wrong"
    login.requestSubmit()
    await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "HTTP 401", "invalid-login")
    login.elements.email.value = "ada@example.com"
    login.elements.password.value = "correct"
    login.requestSubmit()
    await waitFor(() => status() === "authenticated" && localStorage.getItem("memos-token") === "memos-token", "valid-login")
    document.querySelector("[data-continue]").click()
    await waitFor(() => location.pathname === "/feed", "feed-navigation")
    await waitFor(() => document.querySelector('[data-memo="1"]') && document.querySelector('[data-memo="2"]'), "initial-feed")
    const memo1 = document.querySelector('[data-memo="1"]')
    const firstSocket = memoSocketStats.instances[0]
    firstSocket.fire("open")
    await waitFor(() => document.querySelector("[data-connection]").textContent === "connected", "socket-open")
    memo1.querySelector("[data-react]").click()
    await waitForStats(stats => stats.reactions === 1, "reaction-mutation")
    const livePage = [{ id: 1, content: "First memo", reactions: 1 }, { id: 2, content: "Second memo", reactions: 0 }]
    firstSocket.fire("message", { data: JSON.stringify({ version: 1, data: livePage }) })
    await waitFor(() => memo1.querySelector("[data-reactions]").textContent === "1", "reaction-event")
    firstSocket.fire("message", { data: JSON.stringify({ version: 1, data: [{ id: 1, content: "Duplicate memo", reactions: 9 }] }) })
    firstSocket.fire("message", { data: JSON.stringify({ version: 0, data: [{ id: 1, content: "Stale memo", reactions: 9 }] }) })
    await wait(20)
    if (memo1.querySelector("p").textContent !== "First memo" || memo1.querySelector("[data-reactions]").textContent !== "1") throw new Error("event-dedup")
    firstSocket.remoteClose()
    await waitFor(() => memoSocketStats.reconnectScheduled === 1, "reconnect-scheduled")
    await waitFor(() => memoSocketStats.instances.length === 2, "reconnect")
    firstSocket.fire("message", { data: JSON.stringify({ version: 2, data: [{ id: 1, content: "Old socket", reactions: 9 }] }) })
    const secondSocket = memoSocketStats.instances[1]
    secondSocket.fire("open")
    secondSocket.fire("message", { data: JSON.stringify({ version: 2, data: [{ id: 1, content: "Live refresh", reactions: 1 }, { id: 2, content: "Second memo", reactions: 0 }] }) })
    await waitFor(() => memo1.querySelector("p").textContent === "Live refresh" && document.querySelector("[data-connection]").textContent === "connected", "realtime-refresh")
    if (document.querySelector('[data-memo="1"]') !== memo1) throw new Error("realtime-identity")
    document.querySelector("[data-next]").click()
    await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "HTTP 500", "pagination-error")
    if (!memo1.isConnected || document.querySelector('[data-memo="1"]') !== memo1) throw new Error("error-identity")
    document.querySelector("[data-refresh]").click()
    await waitFor(() => document.querySelector("main").dataset.page === "2" && document.querySelector('[data-memo="3"]'), "pagination-refresh")
    if (document.querySelector('[data-memo="1"]') !== memo1) throw new Error("pagination-identity")
    const create = document.querySelector("[data-create]")
    create.elements.content.value = "Created memo"
    create.requestSubmit()
    await waitFor(() => document.querySelector('[data-memo="4"]'), "create")
    if (document.querySelector('[data-memo="1"]') !== memo1) throw new Error("create-identity")
    memo1.querySelector("[data-edit]").click()
    await waitFor(() => memo1.querySelector("p").textContent === "Edited memo", "edit")
    if (document.querySelector('[data-memo="1"]') !== memo1) throw new Error("edit-identity")
    document.querySelector('[data-memo="3"] [data-delete]').click()
    await waitFor(() => !document.querySelector('[data-memo="3"]'), "delete")
    if (document.querySelector('[data-memo="1"]') !== memo1) throw new Error("delete-identity")
    document.querySelector("[data-leave]").click()
    await waitFor(() => location.pathname === "/" && memoSocketStats.activeSockets === 0 && memoSocketStats.activeListeners === 0 && memoSocketStats.pendingReconnects === 0, "route-cleanup")
    if (memoSocketStats.reconnectScheduled !== 1 || memoSocketStats.reconnectFired !== 1) throw new Error("reconnect-counts")
    document.querySelector("[data-continue]").click()
    await waitFor(() => location.pathname === "/feed" && memoSocketStats.activeSockets === 1, "fresh-feed-owner")
    sessionStorage.setItem("memos-feed-phase", "restore")
    location.reload()
  } else if (phase === "restore") {
    await waitFor(() => status() === "authenticated" && document.querySelector('[data-memo="1"] p')?.textContent === "Edited memo" && document.querySelector('[data-memo="4"]'), "persistence")
    if (document.querySelector('[data-memo="3"]')) throw new Error("delete-persistence")
    document.querySelector("[data-leave]").click()
    await waitFor(() => location.pathname === "/" && memoSocketStats.activeSockets === 0 && memoSocketStats.activeListeners === 0 && memoSocketStats.pendingReconnects === 0, "restored-route-cleanup")
    sessionStorage.setItem("memos-feed-phase", "logout")
    document.querySelector("[data-logout]").click()
  } else {
    await waitFor(() => location.pathname === "/" && status() === "anonymous", "logout")
    if (localStorage.getItem("memos-token")) throw new Error("logout-token")
    const stats = await fetch("/api/test-stats").then(response => response.json())
    if (stats.invalidLogins !== 1 || stats.validLogins !== 1 || stats.pageFailures !== 1 || stats.creates !== 1 || stats.edits !== 1 || stats.deletes !== 1 || stats.reactions !== 1 || stats.restores < 1 || stats.feedReads < 6) throw new Error("server-stats")
    document.body.dataset.memosFeedTest = "pass"
  }
} catch (error) {
  const stats = await fetch("/api/test-stats").then(response => response.json()).catch(() => ({}))
  document.body.dataset.memosFeedTest = "fail-" + error.message + "-" + JSON.stringify(stats)
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
let memos = [{ id: 1, content: "First memo", reactions: 0 }, { id: 2, content: "Second memo", reactions: 0 }, { id: 3, content: "Third memo", reactions: 0 }]
const stats = { invalidLogins: 0, validLogins: 0, restores: 0, feedReads: 0, pageFailures: 0, creates: 0, edits: 0, deletes: 0, reactions: 0 }
let pageTwoAttempts = 0
const json = (response, value, status = 200) => { response.statusCode = status; response.setHeader("content-type", "application/json"); response.end(JSON.stringify(value)) }
const readBody = request => new Promise(resolve => { let body = ""; request.on("data", chunk => { body += chunk }); request.on("end", () => resolve(body)) })
http.createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost"), pathname = url.pathname
  if (pathname === "/api/v1/auth/signin") {
    const body = await readBody(request)
    if (!body.includes("ada@example.com") || !body.includes("correct")) { stats.invalidLogins++; return json(response, { message: "invalid" }, 401) }
    stats.validLogins++
    return json(response, { token: "memos-token", username: "Ada" })
  }
  if (pathname === "/api/test-stats") return json(response, stats)
  if (pathname === "/api/v1/user/me") {
    if (request.headers.authorization !== "Bearer memos-token") return json(response, { message: "unauthorized" }, 401)
    stats.restores++
    return json(response, { username: "Ada" })
  }
  if (pathname.startsWith("/api/v1/")) {
    if (request.headers.authorization !== "Bearer memos-token") return json(response, { message: "unauthorized" }, 401)
    if (pathname === "/api/v1/memos" && request.method === "GET") {
      stats.feedReads++
      const page = Number(url.searchParams.get("page"))
      if (page === 2 && pageTwoAttempts++ === 0) { stats.pageFailures++; return setTimeout(() => json(response, { message: "failed" }, 500), 80) }
      const ids = page === 2 ? [1, 3, 4] : [1, 2, 4]
      return setTimeout(() => json(response, { data: ids.map(id => memos.find(memo => memo.id === id)).filter(Boolean) }), 80)
    }
    if (pathname === "/api/v1/memos" && request.method === "POST") {
      await readBody(request)
      memos.push({ id: 4, content: "Created memo", reactions: 0 }); stats.creates++
      return json(response, memos.at(-1), 201)
    }
    const reaction = pathname.match(/^\\/api\\/v1\\/memos\\/(\\d+)\\/reactions$/)
    if (reaction && request.method === "POST") {
      const memo = memos.find(entry => entry.id === Number(reaction[1]))
      memo.reactions++; stats.reactions++
      return json(response, memo)
    }
    const match = pathname.match(/^\\/api\\/v1\\/memos\\/(\\d+)$/)
    if (match && request.method === "PUT") {
      const memo = memos.find(entry => entry.id === Number(match[1]))
      memo.content = "Edited memo"; stats.edits++
      return json(response, memo)
    }
    if (match && request.method === "DELETE") {
      memos = memos.filter(entry => entry.id !== Number(match[1])); stats.deletes++
      response.statusCode = 204; return response.end()
    }
  }
  const relative = pathname === "/" ? "index.html" : path.extname(pathname) ? pathname.slice(1) : pathname.slice(1) + "/index.html"
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=12000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-memos-feed-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runMemosOutlineMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const instrumentation = `<script>
globalThis.__frames = 0
globalThis.__cancellations = 0
let nextFrame = 1
const pendingFrames = new Map()
globalThis.requestAnimationFrame = callback => { const frame = nextFrame++; globalThis.__frames++; pendingFrames.set(frame, callback); return frame }
globalThis.cancelAnimationFrame = frame => { globalThis.__cancellations++; pendingFrames.delete(frame) }
globalThis.__flushFrames = () => { const callbacks = [...pendingFrames.values()]; pendingFrames.clear(); for (const callback of callbacks) callback(performance.now()) }
</script>`
  await writeFile(htmlUrl, html.replace("<head>", `<head>${instrumentation}`).replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
try {
  await wait(50)
  const tops = { overview: -20, decisions: 50, "follow-up": 150 }
  for (const [id, top] of Object.entries(tops)) Object.defineProperty(document.getElementById(id), "getBoundingClientRect", { value: () => ({ top }) })
  window.dispatchEvent(new Event("scroll"))
  globalThis.__flushFrames()
  await waitFor(() => document.querySelector('[aria-current="location"]')?.getAttribute("href") === "#decisions", "initial-frame")

  const frames = globalThis.__frames
  window.dispatchEvent(new Event("scroll"))
  window.dispatchEvent(new Event("scroll"))
  window.dispatchEvent(new Event("scroll"))
  if (globalThis.__frames !== frames + 1) throw new Error("frame-coalescing")
  globalThis.__flushFrames()
  await wait(10)

  document.querySelector('a[href="#follow-up"]').click()
  await waitFor(() => document.querySelector('[aria-current="location"]')?.getAttribute("href") === "#follow-up", "outline-click")
  if (location.hash !== "#follow-up") throw new Error("outline-hash")

  const cancellations = globalThis.__cancellations
  window.dispatchEvent(new Event("resize"))
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await wait(50)
  if (globalThis.__cancellations !== cancellations + 1) throw new Error("frame-cleanup")
  const disposedFrames = globalThis.__frames
  window.dispatchEvent(new Event("resize"))
  await wait(50)
  if (globalThis.__frames !== disposedFrames) throw new Error("listener-cleanup")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runColonniBlogMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("ko/index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const instrumentation = `<script>
globalThis.__draws = []
globalThis.__frames = 0
globalThis.__cancellations = 0
globalThis.__observes = 0
globalThis.__disconnects = 0
Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async value => { document.body.dataset.copied = value } } })
let nextFrame = 1
const pendingFrames = new Map()
globalThis.requestAnimationFrame = callback => { const frame = nextFrame++; globalThis.__frames++; pendingFrames.set(frame, callback); return frame }
globalThis.cancelAnimationFrame = frame => { globalThis.__cancellations++; pendingFrames.delete(frame) }
globalThis.__flushFrame = () => { const callbacks = [...pendingFrames.values()]; pendingFrames.clear(); for (const callback of callbacks) callback(performance.now()) }
globalThis.IntersectionObserver = class {
  constructor(callback) { globalThis.__observerCallback = callback }
  observe() { globalThis.__observes++; globalThis.__observerCallback([{ isIntersecting: true }]) }
  disconnect() { globalThis.__disconnects++ }
}
HTMLCanvasElement.prototype.getContext = () => ({
  clearRect() {},
  fillRect(x, y, width, height) { globalThis.__draws.push([x, y, width, height]) },
  fillText() {}
})
HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 5, width: 640 })
</script>`
  await writeFile(htmlUrl, html.replace("<head>", `<head>${instrumentation}`).replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
try {
  await waitFor(() => globalThis.__frames === 1 && globalThis.__observes === 1, "effect-mount")
  globalThis.__flushFrame()
  if (globalThis.__draws.at(-1)?.[0] !== 20) throw new Error("initial-draw")

  const visibleDraws = globalThis.__draws.length
  globalThis.__observerCallback([{ isIntersecting: false }])
  globalThis.__flushFrame()
  if (globalThis.__draws.length !== visibleDraws) throw new Error("hidden-draw")

  globalThis.__observerCallback([{ isIntersecting: true }])
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))
  globalThis.__flushFrame()
  if (globalThis.__draws.at(-1)?.[0] !== 28) throw new Error("keyboard-move")

  document.querySelector("canvas").dispatchEvent(new MouseEvent("click", { clientX: 55 }))
  globalThis.__flushFrame()
  if (globalThis.__draws.at(-1)?.[0] !== 50) throw new Error("click-move")

  const copy = [...document.querySelectorAll("button")].find(button => button.textContent === "Copy")
  copy.click()
  await waitFor(() => copy.textContent === "Copied", "mdx-copy")
  if (!document.body.dataset.copied?.includes("Math.sqrt")) throw new Error("clipboard-payload")

  const resultTab = [...document.querySelectorAll('[role="tab"]')].find(button => button.textContent === "Result")
  resultTab.click()
  await waitFor(() => document.body.textContent.includes("The result is five."), "mdx-tabs")
  if (resultTab.getAttribute("aria-selected") !== "true") throw new Error("tab-selection")

  const cancellations = globalThis.__cancellations
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await wait(20)
  if (globalThis.__cancellations !== cancellations + 1 || globalThis.__disconnects !== 1) throw new Error("cleanup")
  const draws = globalThis.__draws.length
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))
  document.querySelector("canvas").dispatchEvent(new MouseEvent("click", { clientX: 80 }))
  globalThis.__flushFrame()
  if (globalThis.__draws.length !== draws) throw new Error("disposed-listeners")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const relative = request.url === "/ko/" ? "ko/index.html" : request.url.slice(1)
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/ko/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runColonniLocaleDetectionBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const entryUrl = new URL("index.html", output)
  const enUrl = new URL("en/index.html", output)
  const entryHtml = await readFile(entryUrl, "utf8")
  const enHtml = await readFile(enUrl, "utf8")
  await writeFile(entryUrl, entryHtml.replace("<head>", '<head><script>localStorage.removeItem("locale");Object.defineProperty(navigator,"languages",{configurable:true,value:["en-US"]})</script>'))
  await writeFile(enUrl, enHtml.replace("</body>", '<script type="module" src="/locale-browser-test.js"></script></body>'))
  await writeFile(new URL("locale-browser-test.js", output), `
if (location.pathname === "/en" && location.search === "?from=root" && location.hash === "#section" && document.documentElement.lang === "en") document.body.dataset.localeBrowserTest = "pass"
else document.body.dataset.localeBrowserTest = "fail"
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname
  const relative = pathname === "/" ? "index.html" : pathname === "/en" || pathname === "/en/" ? "en/index.html" : pathname.slice(1)
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/?from=root#section`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /<html lang="en"/)
    assert.match(browser.stdout, /data-locale-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runExcalidrawShareMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const instrumentation = `<script>
const mode = new URLSearchParams(location.search).get("mode")
try { delete Navigator.prototype.share } catch {}
try { delete navigator.share } catch {}
if (mode === "supported") {
  Object.defineProperty(navigator, "share", { configurable: true, value: async payload => { document.body.dataset.shared = payload.url } })
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async value => { document.body.dataset.copied = value } } })
}
</script>`
  await writeFile(htmlUrl, html.replace("<head>", `<head>${instrumentation}`).replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
const mode = new URLSearchParams(location.search).get("mode")
try {
  if (mode === "unsupported") {
    await wait(100)
    if (document.querySelector("#share-room")) throw new Error("unsupported-share-button")
    document.body.dataset.browserTest = "pass-unsupported"
  } else {
    await waitFor(() => document.querySelector("#share-room"), "supported-share-button")
    document.querySelector("#share-room").click()
    await waitFor(() => document.querySelector('[role="status"]')?.textContent === "shared", "share-status")
    if (document.body.dataset.shared !== "https://draw.example.test/#room=oak,cedar") throw new Error("share-payload")
    document.querySelector("#copy-room").click()
    await waitFor(() => document.querySelector('[role="status"]')?.textContent === "copied", "copy-status")
    if (document.body.dataset.copied !== "https://draw.example.test/#room=oak,cedar") throw new Error("copy-payload")
    document.body.dataset.browserTest = "pass-supported"
  }
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    for (const mode of ["unsupported", "supported"]) {
      const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/?mode=${mode}`], { encoding: "utf8", timeout: 30000 })
      assert.ifError(browser.error)
      assert.equal(browser.status, 0, browser.stderr)
      assert.match(browser.stdout, new RegExp(`data-browser-test="pass-${mode}"`))
    }
  } finally {
    server.kill()
  }
}

async function runCalcomMediaQueryMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const bindingAsset = html.match(/src="([^"]+\/kudzu-binding\.js)"/)?.[1]
  assert.ok(bindingAsset)
  const instrumentation = `<script>
const queries = new Map()
globalThis.__mediaAdds = 0
globalThis.__mediaRemoves = 0
window.matchMedia = query => {
  if (!queries.has(query)) {
    const listeners = new Set()
    queries.set(query, {
      matches: false,
      addEventListener(type, listener) { if (type === "change") { globalThis.__mediaAdds++; listeners.add(listener) } },
      removeEventListener(type, listener) { if (type === "change" && listeners.delete(listener)) globalThis.__mediaRemoves++ },
      dispatch(value) { this.matches = value; for (const listener of [...listeners]) listener({ matches: value, media: query }) }
    })
  }
  return queries.get(query)
}
globalThis.__setMedia = (query, value) => window.matchMedia(query).dispatch(value)
</script>`
  await writeFile(htmlUrl, html.replace("<head>", `<head>${instrumentation}`).replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
await import(${JSON.stringify(bindingAsset)})
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await wait(10)
  }
  throw new Error(label)
}
try {
  await waitFor(() => globalThis.__mediaAdds === 2, "subscriptions")
  if (document.querySelector("main").dataset.layout !== "column" || document.querySelector("#visible-days").textContent.trim() !== "7 visible days") throw new Error("fallback")

  globalThis.__setMedia("(max-width: 1024px)", true)
  await waitFor(() => document.querySelector("#visible-days").textContent.trim() === "4 visible days", "tablet")
  if (document.querySelector("main").dataset.layout !== "column") throw new Error("tablet-layout")

  globalThis.__setMedia("(max-width: 768px)", true)
  await waitFor(() => document.querySelector("main").dataset.layout === "mobile", "mobile")
  globalThis.__setMedia("(max-width: 768px)", false)
  await waitFor(() => document.querySelector("main").dataset.layout === "column", "desktop")

  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => globalThis.__mediaRemoves === 2, "cleanup")
  globalThis.__setMedia("(max-width: 768px)", true)
  globalThis.__setMedia("(max-width: 1024px)", false)
  await wait(50)
  if (document.querySelector("main").dataset.layout !== "column" || document.querySelector("#visible-days").textContent.trim() !== "4 visible days") throw new Error("disposed-update")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runReleaseNotesBrowserTest(chrome) {
  const output = new URL("../dist/", import.meta.url)
  const homeUrl = new URL("index.html", output)
  const htmlUrl = new URL("releases/0.7.0/index.html", output)
  const homeHtml = await readFile(homeUrl, "utf8")
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(homeUrl, homeHtml.replace("</body>", '<script type="module" src="/home-mobile-test.js"></script></body>'))
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/release-browser-test.js"></script></body>'))
  await writeFile(new URL("home-mobile-test.js", output), `
try {
  const copy = document.querySelector(".hero-copy")
  const code = document.querySelector(".hero-code")
  if (!copy || !code || copy.getBoundingClientRect().top >= code.getBoundingClientRect().top) throw new Error("hero-order")
  document.body.dataset.homeMobileTest = "pass"
} catch (error) {
  document.body.dataset.homeMobileTest = "fail-" + error.message
}
`)
  await writeFile(new URL("release-browser-test.js", output), `
try {
  const mode = new URL(location.href).searchParams.get("mode")
  const page = document.querySelector(".release-notes")
  const hero = document.querySelector(".release-hero")
  const story = document.querySelector(".release-story")
  const features = document.querySelector(".release-feature-grid")
  if (!page || !hero || !story || features?.children.length !== 6 || !document.querySelector('a[href="#start"]')) throw new Error("content")
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth || page.getBoundingClientRect().right > innerWidth) throw new Error("overflow")
  if (mode === "mobile") {
    if (getComputedStyle(story).gridTemplateColumns.split(" ").length !== 1 || getComputedStyle(features).gridTemplateColumns.split(" ").length !== 1) throw new Error("mobile-layout")
  } else {
    if (getComputedStyle(story).gridTemplateColumns.split(" ").length !== 2 || getComputedStyle(features).gridTemplateColumns.split(" ").length !== 3) throw new Error("desktop-layout")
  }
  document.body.dataset.releaseNotesTest = "pass-" + mode
} catch (error) {
  document.body.dataset.releaseNotesTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname
  const file = path.join(root, pathname === "/" ? "index.html" : pathname.endsWith("/") ? pathname.slice(1) + "index.html" : pathname.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    for (const [mode, size] of [["desktop", "1440,1000"], ["mobile", "390,844"]]) {
      const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--window-size=${size}`, "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/releases/0.7.0/?mode=${mode}`], { encoding: "utf8", timeout: 60000 })
      assert.ifError(browser.error)
      assert.equal(browser.status, 0, browser.stderr)
      assert.match(browser.stdout, new RegExp(`data-release-notes-test="pass-${mode}"`))
    }
    const home = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--window-size=390,844", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(home.status, 0, home.stderr)
    assert.match(home.stdout, /data-home-mobile-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runDocsListBrowserTest(chrome) {
  const output = new URL("../dist/", import.meta.url)
  const htmlUrl = new URL("docs/index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/docs-test.js"></script></body>'))
  await writeFile(new URL("docs-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  await wait()
  const layout = document.querySelector(".docs-layout")
  const content = document.querySelector(".docs-content")
  const intro = document.querySelector(".docs-intro")
  const columns = document.querySelector(".docs-columns")
  if (Math.round(layout.getBoundingClientRect().width) !== document.documentElement.clientWidth || content.getBoundingClientRect().right > document.documentElement.clientWidth || document.documentElement.scrollWidth > document.documentElement.clientWidth) throw new Error("mobile-width")
  if (intro.getBoundingClientRect().right > innerWidth || getComputedStyle(columns).gridTemplateColumns.split(" ").length !== 1) throw new Error("mobile-layout")
  const items = () => [...document.querySelectorAll(".list-demo li")]
  const action = label => [...document.querySelectorAll(".list-demo-actions button")].find(button => button.textContent === label)
  action("Add").click()
  await wait()
  if (items().map(item => item.dataset.id).join(",") !== "1,2,3" || !items()[2].textContent.includes("Vine 3")) throw new Error("add")
  action("Reverse").click()
  await wait()
  if (items().map(item => item.dataset.id).join(",") !== "3,2,1") throw new Error("reverse")
  items()[0].querySelector("button").click()
  await wait()
  if (items().map(item => item.dataset.id).join(",") !== "2,1") throw new Error("remove")
  action("Create").click()
  await wait()
  if (items().map(item => item.dataset.id).join(",") !== "1,2" || items().map(item => item.querySelector("span").textContent).join(",") !== "Oak,Pine") throw new Error("create")
  document.body.dataset.docsListTest = "pass"
} catch (error) {
  document.body.dataset.docsListTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const relative = request.url === "/docs/" ? "docs/index.html" : request.url.slice(1)
  const file = path.join(root, relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1", () => console.log("ready"))
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: ["ignore", "pipe", "pipe"] })
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("navigation group server did not start")), 5000)
    server.stdout.once("data", () => { clearTimeout(timeout); resolve() })
    server.once("exit", code => { clearTimeout(timeout); reject(new Error(`navigation group server exited ${code}`)) })
  })
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--window-size=390,844", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/docs/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-docs-list-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runNavigationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  for (const route of ["product", "cart", "chart", "broken", "items/[id]", "items/new"]) {
    const htmlUrl = new URL(`${route}/index.html`, output)
    const html = await readFile(htmlUrl, "utf8")
    await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  }
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
const counts = new Map()
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  if (url.pathname === "/request-count") {
    response.setHeader("content-type", "application/json")
    return response.end(JSON.stringify(counts.get(url.searchParams.get("url")) || 0))
  }
  if (url.pathname === "/reset-counts") {
    counts.clear()
    return response.end("ok")
  }
  const key = url.pathname + url.search
  counts.set(key, (counts.get(key) || 0) + 1)
  if (url.pathname === "/shop/broken" && request.headers["sec-fetch-mode"] !== "navigate") {
    response.setHeader("content-type", "text/html")
    const html = fs.readFileSync(path.join(root, "product/index.html"), "utf8").replace(/data-k-application="[^"]+"/, 'data-k-application="wrong"')
    return response.end(html)
  }
  const relative = url.pathname.replace(/^\\/shop\\/?/, "")
  let file = path.join(root, !relative || relative.endsWith("/") ? relative + "index.html" : path.extname(relative) ? relative : relative + "/index.html")
  if (!fs.existsSync(file) && /^\\/shop\\/items\\/[^/]+\\/?$/.test(url.pathname)) file = path.join(root, "items/[id]/index.html")
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=7000", "--dump-dom", `http://127.0.0.1:${port}/shop/product?initial=1`], { encoding: "utf8", timeout: 30000 })
    assert.ifError(browser.error)
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
    await fetch(`http://127.0.0.1:${port}/reset-counts`)
    const runtimeBrowser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/shop/items/oak?direct=1`], { encoding: "utf8", timeout: 20000 })
    assert.equal(runtimeBrowser.status, 0, runtimeBrowser.stderr)
    assert.match(runtimeBrowser.stdout, /data-runtime-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runNavigationGroupsBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  for (const route of ["alpha", "items/[id]", "beta", "gamma", "outside"]) {
    const htmlUrl = new URL(`${route}/index.html`, output)
    const html = await readFile(htmlUrl, "utf8")
    await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  }
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2]), counts = new Map()
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  if (url.pathname === "/request-count") {
    response.setHeader("content-type", "application/json")
    return response.end(JSON.stringify(counts.get(url.searchParams.get("path")) || 0))
  }
  counts.set(url.pathname, (counts.get(url.pathname) || 0) + 1)
  const relative = url.pathname.replace(/^\\/app\\/?/, "")
  let file = path.join(root, !relative || relative.endsWith("/") ? relative + "index.html" : path.extname(relative) ? relative : relative + "/index.html")
  if (!fs.existsSync(file) && /^\\/app\\/items\\/[^/]+\\/?$/.test(url.pathname)) file = path.join(root, "items/[id]/index.html")
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  const send = () => fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
  if (file.endsWith("/styles/item.css")) setTimeout(send, 150)
  else send()
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    for (const route of ["alpha", "beta", "outside"]) {
      const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/app/${route}`], { encoding: "utf8", timeout: 20000 })
      assert.equal(browser.status, 0, browser.stderr)
      assert.match(browser.stdout, /data-navigation-groups-test="pass"/)
    }
  } finally {
    server.kill()
  }
}

async function runOwnedNavigationEffectBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  for (const route of ["", "other/"]) {
    const htmlUrl = new URL(`${route}index.html`, output)
    const html = await readFile(htmlUrl, "utf8")
    await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  }
  await writeFile(new URL("browser-test.js", output), `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error(label)
}
const click = selector => document.querySelector(selector).click()
const count = (log, value) => log.split(value).length - 1
const pagehide = persisted => {
  const event = new Event("pagehide")
  Object.defineProperty(event, "persisted", { value: persisted })
  dispatchEvent(event)
}
try {
  const originalLayout = document.querySelector("[data-layout]")
  await waitFor(() => document.body.dataset.layoutLog === "|setup 0" && document.body.dataset.rowLog === "|mount Oak|dep Oak:0|mount Pine|dep Pine:0", "initial")
  if (document.body.dataset.routeLog || document.querySelector("[data-resource]")) throw new Error("hidden-initial")
  click("[data-count]")
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.body.dataset.routeLog) throw new Error("hidden-dependency")
  click("[data-open]")
  await waitFor(() => document.body.dataset.routeLog === "|setup 1:true", "open")
  click("[data-count]")
  await waitFor(() => document.body.dataset.routeLog === "|setup 1:true|cleanup 1:true|setup 2:true", "dependency")
  document.body.ownedResolvers[0]("stale-dependency")
  await new Promise(resolve => setTimeout(resolve, 0))
  if (document.querySelector("[data-result]").textContent !== "pending") throw new Error("dependency-stale-setter")
  click("[data-close]")
  await waitFor(() => document.body.dataset.routeLog.endsWith("|cleanup 2:true"), "close")
  click("[data-count]")
  await new Promise(resolve => setTimeout(resolve, 50))
  if (!document.body.dataset.routeLog.endsWith("|cleanup 2:true")) throw new Error("closed-dependency")
  click("[data-open]")
  await waitFor(() => document.body.dataset.routeLog.endsWith("|setup 3:true"), "reopen")
  const beforeRows = document.body.dataset.rowLog
  click("[data-add]")
  await waitFor(() => document.body.dataset.rowLog === beforeRows + "|mount Elm|dep Elm:0", "row-add")
  click("[data-reorder]")
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.body.dataset.rowLog !== beforeRows + "|mount Elm|dep Elm:0") throw new Error("row-reorder")
  click("[data-update]")
  await waitFor(() => document.body.dataset.rowLog.endsWith("|dep-clean Oak:0|dep Red oak:0"), "row-update")
  click("[data-remove]")
  await waitFor(() => document.body.dataset.rowLog.endsWith("|unmount Pine:true|dep-clean Pine:0"), "row-remove")
  click('a[href="/other"]')
  await waitFor(() => document.querySelector('[data-route="other"]'), "other")
  if (document.querySelector("[data-layout]") !== originalLayout || !document.body.dataset.routeLog.endsWith("|cleanup 3:true")) throw new Error("route-departure")
  if (!document.body.dataset.routeCleanup.endsWith("|done 3")) throw new Error("route-cleanup-await")
  if (!document.body.dataset.rowLog.includes("|unmount Oak:true") || !document.body.dataset.rowLog.includes("|unmount Elm:true") || count(document.body.dataset.rowLog, "|unmount Pine:true") !== 1) throw new Error("row-departure")
  click("[data-layout-version]")
  await waitFor(() => document.body.dataset.layoutLog === "|setup 0|cleanup 0|setup 1", "layout-transition")
  history.back()
  await waitFor(() => document.querySelector('[data-route="home"]') && count(document.body.dataset.rowLog, "|mount Oak") === 2, "back")
  if (document.querySelector("[data-layout]") !== originalLayout || document.body.dataset.routeLog.includes("|setup 0")) throw new Error("back-lifetimes")
  document.body.ownedResolvers[2]("stale-route")
  await new Promise(resolve => setTimeout(resolve, 0))
  if (document.querySelector("[data-result]").textContent !== "pending") throw new Error("route-stale-setter")
  click("[data-open]")
  await waitFor(() => document.body.ownedResolvers.length === 4, "fresh-open")
  document.body.ownedResolvers[3]("fresh")
  await waitFor(() => document.querySelector("[data-result]").textContent === "fresh", "fresh-setter")
  history.forward()
  await waitFor(() => document.querySelector('[data-route="other"]'), "forward")
  history.back()
  await waitFor(() => document.querySelector('[data-route="home"]') && count(document.body.dataset.rowLog, "|mount Oak") === 3, "cached-revisit")
  if (count(document.body.dataset.rowLog, "|mount Pine") !== 3) throw new Error("fresh-row-records")
  const beforeRevisitUpdate = count(document.body.dataset.rowLog, "|dep-clean Oak:0")
  click("[data-update]")
  await waitFor(() => count(document.body.dataset.rowLog, "|dep-clean Oak:0") === beforeRevisitUpdate + 1, "revisit-row-update")
  if (count(document.body.dataset.rowLog, "|dep Red oak:0") !== 2) throw new Error("accumulated-row-hooks")
  const beforePersisted = [document.body.dataset.layoutLog, document.body.dataset.routeLog, document.body.dataset.rowLog, document.body.dataset.disposeOrder].join(";")
  pagehide(true)
  await new Promise(resolve => setTimeout(resolve, 0))
  if ([document.body.dataset.layoutLog, document.body.dataset.routeLog, document.body.dataset.rowLog, document.body.dataset.disposeOrder].join(";") !== beforePersisted) throw new Error("persisted")
  click("[data-open]")
  await waitFor(() => document.querySelector("[data-resource]"), "final-open")
  pagehide(false)
  await waitFor(() => document.body.dataset.disposeOrder.endsWith("|route|layout"), "pagehide-order")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const relative = request.url.split("?")[0].replace(/^\\//, "")
  const file = path.join(root, !relative ? "index.html" : path.extname(relative) ? relative : relative + "/index.html")
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1", () => console.log("ready"))
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: ["ignore", "pipe", "pipe"] })
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("owned navigation effect server did not start")), 5000)
    server.stdout.once("data", () => { clearTimeout(timeout); resolve() })
    server.once("exit", code => { clearTimeout(timeout); reject(new Error(`owned navigation effect server exited ${code}`)) })
  })
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=7000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 20000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runWorkerEffectBrowserTest(fixture, chrome, workerPath) {
  const output = new URL("dist/", fixture)
  const dashboardUrl = new URL("dashboard/index.html", output)
  const plainUrl = new URL("plain/index.html", output)
  const dashboardHtml = await readFile(dashboardUrl, "utf8")
  const plainHtml = await readFile(plainUrl, "utf8")
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2]), counts = new Map()
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  if (url.pathname === "/request-count") {
    response.setHeader("content-type", "application/json")
    return response.end(JSON.stringify(counts.get(url.searchParams.get("path")) || 0))
  }
  counts.set(url.pathname, (counts.get(url.pathname) || 0) + 1)
  const relative = url.pathname.replace(/^\\/dash\\/?/, "")
  const file = path.join(root, !relative || relative.endsWith("/") ? relative + "index.html" : path.extname(relative) ? relative : relative + "/index.html")
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  const stream = () => fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
  if (url.pathname === "/dash/dashboard" && counts.get(url.pathname) === 1) return setTimeout(stream, 1500)
  stream()
}).listen(port, "127.0.0.1", () => console.log("ready"))
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: ["ignore", "pipe", "pipe"] })
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Worker effect server did not start")), 5000)
    server.stdout.once("data", () => { clearTimeout(timeout); resolve() })
    server.once("exit", code => { clearTimeout(timeout); reject(new Error(`Worker effect server exited ${code}`)) })
  })
  try {
    const real = await evaluateInChrome(chrome, `http://127.0.0.1:${port}/dash/dashboard`, `
      (async () => {
        let canvas
        for (let index = 0; index < 100 && !canvas; index++) {
          canvas = document.querySelector("[data-chart]")
          if (!canvas) await new Promise(resolve => setTimeout(resolve, 20))
        }
        if (!canvas) throw new Error("chart did not load")
        for (let index = 0; index < 300 && Number(canvas.dataset.generated ?? 0) < 1130 && !canvas.dataset.workerError; index++) await new Promise(resolve => setTimeout(resolve, 20))
        return { ...canvas.dataset }
      })()
    `, port + 1, new URL(".chrome-worker-profile", output))
    assert.notEqual(real.workerError, "true")
    assert.ok(Number(real.generated) >= 1130, `generated ${real.generated ?? "missing"}, elapsed ${real.elapsed ?? "missing"}, worker error ${real.workerError ?? "none"}`)
    assert.equal(real.batchSize, "10")
    assert.equal(real.buffered, "128")
    assert.equal(real.points, "24")
    const elapsed = Number(real.elapsed), generated = Number(real.generated), renders = Number(real.renders)
    const rate = (generated - 130) * 1000 / elapsed
    assert.ok(rate >= 700 && rate <= 1300, `logical rate ${rate}`)
    assert.ok(renders >= 2 && renders <= elapsed / 40 + 2, `render cadence ${renders}`)
    assert.equal(await fetch(`http://127.0.0.1:${port}/request-count?path=${encodeURIComponent(workerPath)}`).then(response => response.json()), 1)

    const fakeWorker = `<script>
globalThis.workerStats = { starts: 0, terminations: 0, listeners: 0, listenerAdds: 0, listenerRemoves: 0, messages: 0, maxBuffered: 0, batchSize: 0, urls: [], removedMessages: [] }
globalThis.Worker = class {
  constructor(url, options) {
    this.listeners = new Map([["message", new Set()], ["error", new Set()]])
    this.generated = 0
    this.ticks = 0
    workerStats.starts++
    workerStats.urls.push([String(url), options && options.type])
    this.timer = setInterval(() => {
      this.generated += 10
      if (++this.ticks % 5) return
      const data = { batchSize: 10, buffered: Math.min(128, this.generated), generated: this.generated, elapsed: this.generated, points: new Array(24).fill(0) }
      workerStats.messages++
      workerStats.maxBuffered = Math.max(workerStats.maxBuffered, data.buffered)
      workerStats.batchSize = data.batchSize
      for (const listener of this.listeners.get("message")) listener({ data })
    }, 10)
  }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name)
    if (listeners && !listeners.has(listener)) {
      listeners.add(listener)
      workerStats.listeners++
      workerStats.listenerAdds++
    }
  }
  removeEventListener(name, listener) {
    const listeners = this.listeners.get(name)
    if (listeners?.delete(listener)) {
      workerStats.listeners--
      workerStats.listenerRemoves++
      if (name === "message") workerStats.removedMessages.push(listener)
    }
  }
  terminate() {
    if (!this.timer) return
    clearInterval(this.timer)
    this.timer = 0
    workerStats.terminations++
  }
}
document.documentElement.dataset.workerStartsBeforeMount = String(workerStats.starts)
</script>`
    await writeFile(dashboardUrl, dashboardHtml.replace('<script type="module"', `${fakeWorker}<script type="module"`).replace("</body>", '<script type="module" src="/fake-worker-test.js"></script></body>'))
    await writeFile(plainUrl, plainHtml)
    await writeFile(new URL("fake-worker-test.js", output), `
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const click = selector => document.querySelector(selector).click()
const route = name => document.querySelector('[data-route="' + name + '"]')
try {
  await waitFor(() => workerStats.starts === 1 && Number(document.querySelector("[data-chart]").dataset.renders) > 0, "initial mount")
  if (document.documentElement.dataset.workerStartsBeforeMount !== "0") throw new Error("started before mount")
  if (workerStats.urls[0][0] !== ${JSON.stringify(workerPath)} || workerStats.urls[0][1] !== "module") throw new Error("base URL")
  const oldCanvas = document.querySelector("[data-chart]")
  click("[data-plain-link]")
  await waitFor(() => route("plain") && workerStats.terminations === 1 && workerStats.listeners === 0, "first cleanup")
  const renders = oldCanvas.dataset.renders
  workerStats.removedMessages.at(-1)({ data: { batchSize: 10, buffered: 128, generated: 999, elapsed: 999, points: [] } })
  if (oldCanvas.dataset.renders !== renders || oldCanvas.dataset.disposed !== "true") throw new Error("stale/disposed render")
  history.back()
  await waitFor(() => route("dashboard") && workerStats.starts === 2, "back ownership")
  const backCanvas = document.querySelector("[data-chart]")
  history.forward()
  await waitFor(() => route("plain") && workerStats.terminations === 2, "forward cleanup")
  if (backCanvas.dataset.disposed !== "true") throw new Error("back chart disposal")
  history.back()
  await waitFor(() => route("dashboard") && workerStats.starts === 3, "cached ownership")
  const cachedCanvas = document.querySelector("[data-chart]")
  click("[data-plain-link]")
  await waitFor(() => route("plain") && workerStats.terminations === 3, "cached cleanup")
  if (cachedCanvas.dataset.disposed !== "true") throw new Error("cached chart disposal")
  Object.assign(workerStats, { starts: 0, terminations: 0, listeners: 0, listenerAdds: 0, listenerRemoves: 0, messages: 0, maxBuffered: 0, batchSize: 0, urls: [], removedMessages: [] })
  let renderTotal = 0
  const oldCanvases = []
  for (let cycle = 1; cycle <= 30; cycle++) {
    click("[data-dashboard-link]")
    await waitFor(() => route("dashboard") && workerStats.starts === cycle && Number(document.querySelector("[data-chart]").dataset.renders) > 0, "cycle mount " + cycle)
    const canvas = document.querySelector("[data-chart]")
    oldCanvases.push(canvas)
    click("[data-plain-link]")
    await waitFor(() => route("plain") && workerStats.terminations === cycle && workerStats.listeners === 0, "cycle cleanup " + cycle)
    renderTotal += Number(canvas.dataset.renders)
    if (canvas.dataset.disposed !== "true") throw new Error("cycle chart disposal " + cycle)
  }
  if (workerStats.starts !== 30 || workerStats.terminations !== 30 || workerStats.messages < 30) throw new Error("cycle totals")
  if (workerStats.listenerAdds !== 60 || workerStats.listenerRemoves !== 60 || workerStats.messages !== renderTotal || oldCanvases.some(canvas => canvas.dataset.disposed !== "true")) throw new Error("listener/render/disposal totals")
  if (workerStats.maxBuffered > 128 || workerStats.batchSize !== 10) throw new Error("bounded batches")
  document.body.dataset.workerBrowserTest = "pass"
} catch (error) {
  document.body.dataset.workerBrowserTest = "fail-" + error.message
}
`)
    const fake = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=12000", "--dump-dom", `http://127.0.0.1:${port}/dash/dashboard`], { encoding: "utf8", timeout: 30000 })
    assert.equal(fake.status, 0, fake.stderr)
    assert.match(fake.stdout, /data-worker-browser-test="pass"/)
  } finally {
    await writeFile(dashboardUrl, dashboardHtml)
    await writeFile(plainUrl, plainHtml)
    server.kill()
  }
}

async function evaluateInChrome(chrome, url, expression, port, profile) {
  await mkdir(profile, { recursive: true })
  const browser = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${profile.pathname}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" })
  try {
    let target
    for (let index = 0; index < 100 && !target; index++) {
      try {
        const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json())
        target = targets.find(entry => entry.type === "page" && entry.url === "about:blank")
      } catch {}
      if (!target) await new Promise(resolve => setTimeout(resolve, 50))
    }
    if (!target) throw new Error("Chrome DevTools target did not start")
    const cdp = new CDP(target.webSocketDebuggerUrl)
    let timer, loaderId, resolveLoaded
    const loadedIds = new Set()
    const onLoad = event => {
      const message = JSON.parse(event.data)
      if (message.method !== "Page.lifecycleEvent" || message.params.name !== "load") return
      loadedIds.add(message.params.loaderId)
      if (message.params.loaderId === loaderId) resolveLoaded()
    }
    try {
      await cdp.send("Page.enable")
      await cdp.send("Page.setLifecycleEventsEnabled", { enabled: true })
      const loaded = new Promise((resolve, reject) => {
        resolveLoaded = resolve
        timer = setTimeout(() => reject(new Error("Worker document did not load")), 15000)
      })
      cdp.socket.addEventListener("message", onLoad)
      await Promise.all([loaded, cdp.send("Page.navigate", { url }).then(result => {
        assert.equal(result.errorText, undefined)
        assert.ok(result.loaderId)
        loaderId = result.loaderId
        if (loadedIds.has(loaderId)) resolveLoaded()
      })])
      return await evaluate(cdp, expression)
    } finally {
      clearTimeout(timer)
      cdp.socket.removeEventListener("message", onLoad)
      cdp.socket.close()
    }
  } finally {
    browser.kill()
    if (browser.exitCode === null) await Promise.race([
      new Promise(resolve => browser.once("exit", resolve)),
      new Promise(resolve => setTimeout(resolve, 2000))
    ])
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

async function runConditionalBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  const control = action => document.querySelector('[data-action="' + action + '"]')
  const context = document.querySelector("[data-context]")
  context.click()
  await wait()
  if (document.body.dataset.theme !== "light") throw new Error("context-handler-initial")
  control("theme").click()
  await wait()
  if (context.textContent !== "dark" || context.className !== "theme-dark" || document.querySelector('[data-theme="nested"]').textContent !== "nested" || document.querySelector('[data-theme="default"]').textContent !== "default") throw new Error("context-update")
  context.click()
  await wait()
  if (document.body.dataset.theme !== "dark") throw new Error("context-handler-update")
  const outerCounter = document.querySelector('[data-counter="outer"]')
  const nestedCounter = document.querySelector('[data-counter="nested"]')
  outerCounter.querySelector("[data-context-double]").click()
  await wait()
  if (outerCounter.querySelector("span").textContent !== "2" || outerCounter.dataset.value !== "2" || nestedCounter.querySelector("span").textContent !== "10") throw new Error("object-context-double")
  outerCounter.querySelector("[data-context-functional]").click()
  await wait()
  if (outerCounter.querySelector("span").textContent !== "3") throw new Error("object-context-functional")
  document.querySelector("[data-context-destructured]").click()
  await wait()
  if (outerCounter.querySelector("span").textContent !== "4" || document.querySelector("[data-context-destructured]").textContent !== "4") throw new Error("object-context-destructured")
  nestedCounter.querySelector("[data-context-double]").click()
  await wait()
  if (nestedCounter.querySelector("span").textContent !== "12" || outerCounter.querySelector("span").textContent !== "4") throw new Error("object-context-nested")
  if (document.querySelector("[data-block-local]").textContent !== "Block closed" || document.querySelector("[data-early]").textContent !== "Early closed" || document.querySelector("[data-assigned]").textContent !== "Assigned closed" || document.querySelector("[data-nested-early]").textContent !== "Nested closed") throw new Error("statement-conditions-initial")
  control("hidden").click()
  await wait()
  control("open").click()
  await wait()
  let section = document.querySelector("main > section")
  if (!section || section.className !== "new" || section.dataset.count !== "0" || section.getAttribute("aria-live") !== "off" || section.querySelector("input").value !== "0" || section.querySelector("select").value !== "zero" || section.querySelector("u").textContent !== "1" || !document.body.textContent.includes("Child open") || !document.body.textContent.includes("Visible text") || !document.body.textContent.includes("Local open") || document.querySelector("td").textContent !== "Open row") throw new Error("open")
  if (document.querySelector("[data-block-local]").textContent !== "Block open" || document.querySelector("[data-early]").textContent !== "Early open" || document.querySelector("[data-assigned]").textContent !== "Assigned open" || document.querySelector("[data-nested-early]").textContent !== "Nested zero") throw new Error("statement-conditions-open")
  if (document.querySelector("[data-remaining]").textContent !== "2 remaining") throw new Error("scalar-branch-initial")
  section.querySelectorAll("button")[0].click()
  await wait()
  section = document.querySelector("main > section")
  if (section.className !== "grown" || section.dataset.count !== "1" || section.getAttribute("aria-live") !== "polite" || section.querySelector("span").textContent !== "1" || section.querySelector("select").value !== "positive" || !section.textContent.includes("Positive")) throw new Error("grow")
  if (document.querySelector("[data-remaining]").textContent !== "1 remaining") throw new Error("scalar-branch-update")
  if (document.querySelector("[data-nested-early]").textContent !== "Nested positive") throw new Error("statement-conditions-nested")
  if (!section.querySelector("mark")) throw new Error("and")
  section.querySelector("[data-uncontrolled]").value = "changed"
  control("close").click()
  await wait()
  if (document.querySelector("main > section") || !document.body.textContent.includes("Closed state") || document.body.textContent.includes("Local open")) throw new Error("close")
  if (document.querySelector("[data-block-local]").textContent !== "Block closed" || document.querySelector("[data-early]").textContent !== "Early closed" || document.querySelector("[data-assigned]").textContent !== "Assigned closed" || document.querySelector("[data-nested-early]").textContent !== "Nested closed") throw new Error("statement-conditions-close")
  control("open").click()
  await wait()
  section = document.querySelector("main > section")
  if (section.querySelector("span").textContent !== "1" || section.dataset.count !== "1" || section.querySelector("[data-uncontrolled]").value !== "") throw new Error("persist")
  section.querySelectorAll("button")[1].click()
  await wait()
  if (document.querySelector("main > section span").textContent !== "2") throw new Error("async")
  if (document.querySelector("[data-remaining]").textContent !== "Done") throw new Error("scalar-branch-replace")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}

`)

  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runContextActionsBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  document.querySelector("[data-create]").click()
  await wait()
  let rows = document.querySelectorAll("[data-note]")
  if (rows.length !== 2 || document.querySelector("[data-active]").textContent !== "2") throw new Error("create")
  rows[1].querySelector("[data-rename]").click()
  await wait()
  rows = document.querySelectorAll("[data-note]")
  if (rows[1].querySelector("[data-select]").textContent !== "New!") throw new Error("rename")
  rows[0].querySelector("[data-select]").click()
  await wait()
  if (document.querySelector("[data-active]").textContent !== "1") throw new Error("select")
  rows[0].querySelector("[data-delete]").click()
  await wait()
  rows = document.querySelectorAll("[data-note]")
  if (rows.length !== 1 || rows[0].dataset.note !== "2" || document.querySelector("[data-active]").textContent !== "0") throw new Error("delete")
  if (document.querySelector("[data-setter]")) {
    document.querySelector("[data-setter]").click()
    await wait()
    if (document.querySelector("[data-active]").textContent !== "7" || document.querySelector("[data-mirrored]").textContent !== "7") throw new Error("aliased-setter-sharing")
    document.querySelector("[data-action-only]").click()
    await wait()
    if (document.querySelector("[data-active]").textContent !== "0" || document.querySelector("[data-mirrored]").textContent !== "0") throw new Error("action-only-sharing")
  }
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)

  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runSvgStructureBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const click = selector => document.querySelector(selector).click()
const SVG = "http://www.w3.org/2000/svg"
try {
  const dots = () => [...document.querySelectorAll("[data-dot]")]
  await waitFor(() => dots().length === 2 && document.querySelector("[data-visible]"), "initial")
  if ([document.querySelector("[data-visible]"), ...dots(), ...dots().flatMap(dot => [...dot.children])].some(node => node.namespaceURI !== SVG)) throw new Error("initial-namespace")
  const oak = document.querySelector('[data-dot="1"]')
  click("[data-toggle]")
  await waitFor(() => document.querySelector("[data-hidden]"), "hidden")
  if (document.querySelector("[data-hidden]").namespaceURI !== SVG || document.querySelector("[data-visible]")) throw new Error("conditional-namespace")
  click("[data-toggle]")
  await waitFor(() => document.querySelector("[data-visible]"), "visible")
  click("[data-add]")
  await waitFor(() => dots().length === 3, "add")
  if (document.querySelector('[data-dot="3"]').namespaceURI !== SVG) throw new Error("added-namespace")
  click("[data-rename]")
  await waitFor(() => document.querySelector('[data-dot="1"] text').textContent === "Red oak", "rename")
  if (document.querySelector('[data-dot="1"] circle').getAttribute("fill") !== "crimson") throw new Error("attribute")
  click("[data-reorder]")
  await waitFor(() => dots().map(dot => dot.dataset.dot).join(",") === "3,2,1", "reorder")
  if (dots().at(-1) !== oak) throw new Error("identity")
  click("[data-remove]")
  await waitFor(() => dots().map(dot => dot.dataset.dot).join(",") === "3,1", "remove")
  document.body.dataset.svgStructureTest = "pass"
} catch (error) {
  document.body.dataset.svgStructureTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-svg-structure-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runCalculatedCollectionsBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const points = () => [...document.querySelectorAll("[data-point]")]
const ids = () => points().map(point => point.dataset.point).join(",")
const click = phase => document.querySelector('[data-phase="' + phase + '"]').click()
try {
  await waitFor(() => ids() === "a,b", "initial")
  const alpha = document.querySelector('[data-point="a"]')
  const tooltip = document.querySelector("#point-tooltip")
  if (alpha.namespaceURI !== "http://www.w3.org/2000/svg") throw new Error("namespace")
  await waitFor(() => {
    alpha.dispatchEvent(new FocusEvent("focus"))
    return tooltip.textContent === "Alpha" && !tooltip.hidden && alpha.getAttribute("aria-current") === "true" && alpha.getAttribute("class") === "point selected" && document.querySelector('[data-point="b"]').getAttribute("aria-current") === "false"
  }, "focus-tooltip")
  click(1)
  await waitFor(() => ids() === "a,c,b" && alpha.getAttribute("cx") === "15", "insert")
  if (document.querySelector('[data-point="a"]') !== alpha || alpha.getAttribute("cy") !== "25" || alpha.getAttribute("aria-label") !== "Alpha moved" || document.querySelector("[data-total]").textContent !== "11") throw new Error("first-update")
  if (document.querySelector('[data-point="c"]').namespaceURI !== "http://www.w3.org/2000/svg") throw new Error("insert-namespace")
  const gamma = document.querySelector('[data-point="c"]')
  gamma.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }))
  await waitFor(() => tooltip.textContent === "Gamma" && gamma.getAttribute("aria-current") === "true" && gamma.getAttribute("class") === "point selected" && alpha.getAttribute("aria-current") === "false" && alpha.getAttribute("class") === "point ", "keyboard-tooltip")
  click(2)
  await waitFor(() => ids() === "c,a", "reorder")
  if (points().at(-1) !== alpha || alpha.getAttribute("cx") !== "20" || alpha.getAttribute("aria-label") !== "Alpha reordered" || gamma.getAttribute("aria-current") !== "true" || document.querySelector('[data-point="b"]')) throw new Error("reorder-update")
  alpha.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  await waitFor(() => document.body.dataset.selected === "Alpha reordered" && tooltip.textContent === "Alpha reordered" && alpha.getAttribute("aria-current") === "true" && gamma.getAttribute("aria-current") === "false", "latest-handler")
  click(3)
  await waitFor(() => ids() === "a", "remove")
  if (points()[0] !== alpha || alpha.getAttribute("cy") !== "35" || alpha.getAttribute("aria-label") !== "Alpha final" || document.querySelector("[data-total]").textContent !== "13") throw new Error("final-update")
  alpha.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  await waitFor(() => tooltip.textContent === "Alpha final", "final-keyboard-tooltip")
  document.body.dataset.calculatedCollectionsTest = "pass"
} catch (error) {
  document.body.dataset.calculatedCollectionsTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-calculated-collections-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runListBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  const click = action => document.querySelector('[data-action="' + action + '"]').click()
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  document.querySelector("[data-static] [data-finish]").click()
  document.querySelector("[data-static] [data-remove]").click()
  await wait()
  if (document.body.dataset.staticFinish !== "yes" || document.body.dataset.staticRemove !== "yes") throw new Error("component-normal-callbacks")
  const initialOak = document.querySelector('[data-id="1"]')
  if (initialOak.querySelector("span").textContent !== "OAK tree" || initialOak.className !== "active" || initialOak.getAttribute("aria-label") !== "Oak item" || initialOak.style.opacity !== "1" || initialOak.style.borderWidth !== "1px" || initialOak.style.getPropertyValue("--tone") !== "warm" || initialOak.querySelector("small").style.color !== "brown") throw new Error("initial-derived")
  if (!initialOak.querySelector("[data-finish]") || initialOak.querySelector("[data-and]") || document.querySelector('[data-id="2"] [data-status]').textContent !== "Pine complete" || !document.querySelector('[data-id="2"] [data-and]')) throw new Error("initial-condition")
  click("add")
  await wait()
  if (document.querySelectorAll("[data-list] > li").length !== 3 || !document.body.textContent.includes("ELM tree") || document.querySelectorAll("tbody > tr").length !== 3) throw new Error("add")
  document.querySelector('[data-id="3"] [data-finish]').click()
  await wait()
  if (document.querySelector('[data-id="3"] [data-status]').textContent !== "Elm complete") throw new Error("new-condition-handler")
  let movedOnUpdate = false
  const observer = new MutationObserver(() => { movedOnUpdate = true })
  observer.observe(document.querySelector("[data-list]"), { childList: true })
  click("rename")
  await wait()
  observer.disconnect()
  const oak = document.querySelector('[data-id="1"]')
  const pineTable = document.querySelector('[data-row="2"]')
  if (movedOnUpdate) throw new Error("update-moved")
  if (oak.querySelector("span").textContent !== "RED OAK tree") throw new Error("update-text")
  if (oak.querySelector("small").textContent !== "Red oak" || oak.querySelector("[data-status]").textContent !== "Red oak complete" || !oak.querySelector("[data-and]")) throw new Error("update-branch")
  if (oak.className !== "done" || oak.getAttribute("aria-label") !== "Red oak item" || oak.style.opacity !== "0.5" || oak.style.borderWidth !== "2px" || oak.style.getPropertyValue("--tone") !== "hot" || oak.querySelector("small").style.color !== "brown") throw new Error("update-attributes")
  if (!oak.querySelector("[data-remove]").dataset.kNativeClick.includes("Red oak") || document.querySelector('[data-row="1"] td').textContent !== "Red oak") throw new Error("update-metadata")
  oak.querySelector("input").value = "preserved"
  click("reorder")
  await Promise.resolve()
  let ordered = [...document.querySelectorAll("[data-list] > li")]
  if (ordered.map(node => node.dataset.id).join(",") !== "3,2,1" || ordered[2] !== oak || oak.querySelector("input").value !== "preserved") throw new Error("move")
  if ([...document.querySelectorAll("tbody > tr")].map(node => node.dataset.row).join(",") !== "3,2,1") throw new Error("simple-move")
  click("reorder")
  await Promise.resolve()
  ordered = [...document.querySelectorAll("[data-list] > li")]
  if (ordered.map(node => node.dataset.id).join(",") !== "1,2,3" || ordered[0] !== oak || oak.querySelector("input").value !== "preserved") throw new Error("rapid-move-restore")
  click("reorder")
  await Promise.resolve()
  ordered = [...document.querySelectorAll("[data-list] > li")]
  if (ordered.map(node => node.dataset.id).join(",") !== "3,2,1" || ordered[2] !== oak) throw new Error("rapid-move-repeat")
  oak.querySelector("[data-remove]").click()
  await wait()
  if (document.querySelector('[data-id="1"]') || document.querySelector('[data-row="1"]') || document.querySelectorAll("[data-list] > li").length !== 2) throw new Error("item-remove")
  document.querySelector('[data-id="3"] [data-remove]').click()
  await wait()
  if (document.querySelector('[data-id="3"]') || document.querySelectorAll("[data-list] > li").length !== 1) throw new Error("new-item-handler")
  click("add")
  await wait()
  click("append-many")
  await wait()
  const appended = [...document.querySelectorAll("[data-list] > li")]
  if (appended.map(node => node.dataset.id).join(",") !== "2,3,4,5") throw new Error("bulk-append")
  const hostileRow = document.querySelector('[data-row="5"]')
  if ([...document.querySelectorAll("tbody > tr")].map(node => node.dataset.row).join(",") !== "2,3,4,5" || document.querySelector('[data-row="2"]') !== pineTable || hostileRow.querySelector("td").textContent !== "<img src=x onerror=alert(1)>&" || hostileRow.title !== '\" onmouseover=\"alert(1)' || hostileRow.querySelector("img")) throw new Error("simple-bulk-append")
  const appendedTableRow = document.querySelector('[data-row="4"]')
  click("update-appended")
  await wait()
  if (document.querySelector('[data-row="4"]') !== appendedTableRow || appendedTableRow.querySelector("td").textContent !== "White ash" || appendedTableRow.title !== "bright") throw new Error("simple-bulk-lazy-update")
  click("reorder")
  await wait()
  if ([...document.querySelectorAll("tbody > tr")].map(node => node.dataset.row).join(",") !== "5,4,3,2" || document.querySelector('[data-row="4"]') !== appendedTableRow) throw new Error("simple-bulk-lazy-reorder")
  click("remove-appended")
  await wait()
  if (appendedTableRow.isConnected || [...document.querySelectorAll("tbody > tr")].map(node => node.dataset.row).join(",") !== "5,3,2") throw new Error("simple-bulk-lazy-remove")
  click("reorder")
  await wait()
  appended.at(-1).querySelector("[data-remove]").click()
  await wait()
  if (document.querySelector('[data-id="5"]')) throw new Error("bulk-latest-handler")
  runtimeError = ""
  const beforeInvalid = [...document.querySelectorAll("[data-list] > li")].map(node => node.dataset.id).join(",")
  click("invalidate-retained")
  await wait()
  if (!runtimeError.includes("JSON-safe values") || [...document.querySelectorAll("[data-list] > li")].map(node => node.dataset.id).join(",") !== beforeInvalid) throw new Error("invalid-retained")
  click("repair-retained")
  await wait()
  runtimeError = ""
  click("duplicate")
  await wait()
  const beforeDuplicate = [...document.querySelectorAll("[data-list] > li")].map(node => node.dataset.id).join(",")
  if (!runtimeError.includes("Duplicate keyed list key: 2") || [...document.querySelectorAll("[data-list] > li")].map(node => node.dataset.id).join(",") !== beforeDuplicate) throw new Error("duplicate")
  const mixed = document.querySelector("[data-mixed-list]")
  const mixedText = () => [...mixed.querySelectorAll(":scope > li")].map(node => node.textContent).join(",")
  if (mixedText() !== "Numeric,String") throw new Error("mixed-key-initial")
  click("update-mixed")
  await wait()
  if (mixedText() !== "Numeric updated,String updated") throw new Error("mixed-key-update")
  runtimeError = ""
  let mixedWrites = 0
  const mixedObserver = new MutationObserver(records => { mixedWrites += records.length })
  mixedObserver.observe(mixed, { childList: true, characterData: true, subtree: true })
  click("invalidate-mixed-late")
  await wait()
  mixedObserver.disconnect()
  if (!runtimeError.includes("JSON-safe values") || mixedWrites || mixedText() !== "Numeric updated,String updated") throw new Error("invalid-late-partial-write")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}

`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runRenderedCollectionBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const click = action => document.querySelector('[data-action="' + action + '"]').click()
const rows = selector => [...document.querySelectorAll(selector + " > li")]
try {
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  const stable = rows("[data-stable]")
  const reused = rows("[data-reused]")
  const imported = rows("[data-imported]")
  const sorted = rows("[data-sorted]")
  const positional = rows("[data-positional]")
  const conditionalAlpha = rows("[data-conditional-and]")[0]
  const conditionalTernary = rows("[data-conditional-ternary]")
  if (stable.map(node => node.dataset.id).join(",") !== "a,c" || reused.map(node => node.dataset.id).join(",") !== "a,c" || imported.map(node => node.dataset.id).join(",") !== "a,c" || positional.map(node => node.dataset.id).join(",") !== "a,c" || conditionalAlpha?.dataset.id !== "a" || conditionalTernary.map(node => node.dataset.id).join(",") !== "a,c") throw new Error("initial")
  click("select-c")
  await wait()
  const conditionalGamma = rows("[data-conditional-and]")[0]
  if (conditionalGamma?.dataset.id !== "c" || conditionalGamma === conditionalAlpha) throw new Error("conditional-and-switch")
  click("select-a")
  await wait()
  const conditionalAlphaAgain = rows("[data-conditional-and]")[0]
  if (conditionalAlphaAgain?.dataset.id !== "a" || conditionalAlphaAgain === conditionalAlpha) throw new Error("conditional-and-remount")
  if (rows("[data-page]").map(node => node.dataset.id).join(",") !== "a,b") throw new Error("page-initial")
  click("page-next")
  await wait()
  if (rows("[data-page]").map(node => node.dataset.id).join(",") !== "c") throw new Error("page-next")
  click("page-previous")
  await wait()
  if (rows("[data-page]").map(node => node.dataset.id).join(",") !== "a,b") throw new Error("page-previous")
  click("search")
  await wait()
  const initialSearchResults = rows("[data-search-results]")
  if (rows("[data-search]").map(node => node.dataset.id).join(",") !== "c" || document.querySelector("[data-search-count]").textContent !== "1 articles" || rows("[data-search-results]").map(node => node.dataset.id).join(",") !== "c") throw new Error("search")
  click("search-none")
  await wait()
  if (document.querySelector("[data-search-count]").textContent !== "0 articles" || !document.querySelector("[data-search-empty]") || document.querySelector("[data-search-results]")) throw new Error("search-empty")
  click("search-clear")
  await wait()
  if (rows("[data-search]").map(node => node.dataset.id).join(",") !== "a,b,c" || document.querySelector("[data-search-count]").textContent !== "3 articles" || rows("[data-search-results]").map(node => node.dataset.id).join(",") !== "a,b,c" || rows("[data-search-results]")[2] === initialSearchResults[0]) throw new Error("search-clear")
  stable[1].querySelector("[data-pick]").click()
  await wait()
  if (document.body.dataset.pick !== "1:Gamma") throw new Error("initial-index-handler")
  click("show")
  await wait()
  const shownStable = rows("[data-stable]")
  const shownReused = rows("[data-reused]")
  const shownImported = rows("[data-imported]")
  const shownPositional = rows("[data-positional]")
  if (shownStable[0] !== stable[0] || shownStable[2] !== stable[1] || shownStable.map(node => node.dataset.id).join(",") !== "a,b,c") throw new Error("stable-insert")
  if (shownReused[0] !== reused[0] || shownReused[2] !== reused[1] || shownReused.map(node => node.dataset.id).join(",") !== "a,b,c") throw new Error("reused-insert")
  if (shownImported[0] !== imported[0] || shownImported[2] !== imported[1] || shownImported.map(node => node.dataset.id).join(",") !== "a,b,c") throw new Error("imported-insert")
  if (shownPositional[0] !== positional[0] || shownPositional[1] !== positional[1] || shownPositional.map(node => node.dataset.id).join(",") !== "a,b,c") throw new Error("positional-insert")
  const shownConditionalTernary = rows("[data-conditional-ternary]")
  if (shownConditionalTernary[0] !== conditionalTernary[0] || shownConditionalTernary[2] !== conditionalTernary[1] || shownConditionalTernary.map(node => node.dataset.id).join(",") !== "a,b,c") throw new Error("conditional-ternary-insert")
  if (shownStable[2].querySelector("span").textContent !== "2:Gamma" || shownPositional[1].querySelector("span").textContent !== "1:Beta") throw new Error("index-content")
  const shownBranch = shownStable[2].querySelector("[data-index-branch]")
  shownBranch?.click()
  await wait()
  if (!shownBranch || shownBranch.textContent !== "2:Gamma" || document.body.dataset.branch !== "2:Gamma") throw new Error("index-condition-entry")
  shownStable[2].querySelector("[data-pick]").click()
  shownPositional[1].querySelector("[data-pick]").click()
  await wait()
  if (document.body.dataset.pick !== "2:Gamma" || document.body.dataset.position !== "1:Beta") throw new Error("latest-index-handler")
  click("reverse")
  await wait()
  const reversedStable = rows("[data-stable]")
  const reversedReused = rows("[data-reused]")
  const reversedImported = rows("[data-imported]")
  const reversedPositional = rows("[data-positional]")
  if (reversedStable[0] !== stable[1] || reversedStable[2] !== stable[0] || reversedStable.map(node => node.dataset.id).join(",") !== "c,b,a") throw new Error("stable-reorder")
  if (reversedReused[0] !== reused[1] || reversedReused[2] !== reused[0] || reversedReused.map(node => node.dataset.id).join(",") !== "c,b,a") throw new Error("reused-reorder")
  if (reversedImported[0] !== imported[1] || reversedImported[2] !== imported[0] || reversedImported.map(node => node.dataset.id).join(",") !== "c,b,a") throw new Error("imported-reorder")
  if (rows("[data-sorted]").some((node, index) => node !== sorted[index]) || rows("[data-sorted]").map(node => node.dataset.id).join(",") !== "a,b,c") throw new Error("sorted-reorder")
  if (reversedPositional[0] !== positional[0] || reversedPositional[1] !== positional[1] || reversedPositional.map(node => node.dataset.id).join(",") !== "c,b,a") throw new Error("positional-reorder")
  const reversedConditionalTernary = rows("[data-conditional-ternary]")
  if (reversedConditionalTernary[0] !== conditionalTernary[1] || reversedConditionalTernary[2] !== conditionalTernary[0] || reversedConditionalTernary.map(node => node.dataset.id).join(",") !== "c,b,a") throw new Error("conditional-ternary-reorder")
  const reenteredBranch = reversedStable[2].querySelector("[data-index-branch]")
  reenteredBranch?.click()
  await wait()
  if (!reenteredBranch || reenteredBranch.textContent !== "2:Alpha" || document.body.dataset.branch !== "2:Alpha") throw new Error("index-condition-reentry")
  click("remove")
  await wait()
  if (rows("[data-stable]").map(node => node.dataset.id).join(",") !== "c,a" || rows("[data-reused]").map(node => node.dataset.id).join(",") !== "c,a" || rows("[data-imported]").map(node => node.dataset.id).join(",") !== "c,a" || rows("[data-sorted]").map(node => node.dataset.id).join(",") !== "a,c" || rows("[data-positional]").map(node => node.dataset.id).join(",") !== "c,a") throw new Error("remove")
  click("add-child")
  await wait()
  if (document.querySelector('[data-group="empty"] span')?.textContent !== "0:Zulu" || document.querySelector('[data-group="empty"] [data-conditional-children] i')?.dataset.id !== "z" || [...document.querySelectorAll("[data-flat] > i")].map(node => node.dataset.id).join(",") !== "z,x") throw new Error("optional-add")
  const flatBefore = document.querySelector("[data-flat]").textContent
  click("duplicate")
  await wait()
  if (!runtimeError.includes("Duplicate keyed list key: same") || document.querySelector("[data-flat]").textContent !== flatBefore) throw new Error("duplicate-flat-key")
  document.body.dataset.renderedCollectionTest = "pass"
} catch (error) {
  document.body.dataset.renderedCollectionTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=4000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-rendered-collection-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runNestedListBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const click = action => document.querySelector('[data-action="' + action + '"]').click()
const categories = () => [...document.querySelectorAll("[data-categories] > [data-category]")]
const items = category => [...category.querySelectorAll(":scope > [data-items] > [data-item]")]
const groups = item => [...item.querySelectorAll(":scope > [data-groups] > [data-group]")]
const options = group => [...group.querySelectorAll(":scope > [data-options] > [data-option]")]
const badges = item => [...item.querySelectorAll(":scope > [data-badges] > [data-badge]")]
const badgeCopies = item => [...item.querySelectorAll(":scope > [data-badge-copy] > [data-badge-copy]")]
try {
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  await wait()
  const spa = document.querySelector('[data-category="c1"]')
  const dining = document.querySelector('[data-category="c2"]')
  const sauna = spa.querySelector('[data-item="a1"]')
  const massage = spa.querySelector('[data-item="a2"]')
  const morning = sauna.querySelector('[data-group="g1"]')
  const tea = morning.querySelector('[data-option="o1"]')
  if (categories().map(node => node.dataset.category).join(",") !== "c1,c2" || items(spa).map(node => node.dataset.item).join(",") !== "a1,a2") throw new Error("initial")
  if (groups(sauna).map(node => node.dataset.group).join(",") !== "g1" || morning.querySelector("[data-group-title]").textContent !== "Morning") throw new Error("deep-initial")
  if (options(morning).map(node => node.dataset.option).join(",") !== "o1" || tea.textContent !== "Tea") throw new Error("recursive-initial")
  const hot = sauna.querySelector('[data-badge="b1"]')
  const hotCopy = sauna.querySelector('[data-badge-copy="b1"]')
  if (badges(sauna).map(node => node.dataset.badge).join(",") !== "b1,b2" || badgeCopies(sauna).map(node => node.dataset.badgeCopy).join(",") !== "b1,b2") throw new Error("sibling-initial")
  sauna.querySelector("[data-uncontrolled]").value = "preserved"
  click("update")
  await wait()
  if (document.querySelector('[data-category="c1"]') !== spa || spa.querySelector('[data-item="a1"]') !== sauna) throw new Error("update-remounted")
  if (spa.querySelector("h2").textContent !== "Wellness" || spa.querySelector("footer").textContent !== "Wellness" || spa.querySelector("[data-kind]").textContent !== "Other kind") throw new Error("outer-update")
  if (sauna.querySelector("[data-title]").textContent !== "Sauna Plus" || sauna.querySelector("[data-price]").textContent !== "25") throw new Error("child-update")
  if (sauna.querySelector('[data-group="g1"]') !== morning || morning.querySelector("[data-group-title]").textContent !== "Late Morning") throw new Error("deep-update")
  if (morning.querySelector('[data-option="o1"]') !== tea || tea.textContent !== "Green Tea") throw new Error("recursive-update")
  if (massage.querySelector("[data-title]").textContent !== "Massage" || massage.querySelector("[data-price]").textContent !== "30") throw new Error("unchanged-child-update")
  click("parent-reorder")
  await wait()
  if (categories()[0] !== dining || categories()[1] !== spa || spa.querySelector('[data-item="a1"]') !== sauna) throw new Error("parent-reorder")
  click("child-reorder")
  await wait()
  if (items(spa)[0] !== massage || items(spa)[1] !== sauna || sauna.querySelector("[data-uncontrolled]").value !== "preserved") throw new Error("child-reorder")
  sauna.querySelector("[data-select]").click()
  await wait()
  if (document.body.dataset.selected !== "Sauna Plus|25") throw new Error("latest-event")
  click("group-add")
  await wait()
  const weekend = sauna.querySelector('[data-group="g4"]')
  if (!weekend || groups(sauna).map(node => node.dataset.group).join(",") !== "g1,g4") throw new Error("deep-add")
  weekend.querySelector("[data-group-select]").click()
  await wait()
  if (document.body.dataset.group !== "Weekend") throw new Error("deep-latest-event")
  click("group-reorder")
  await wait()
  if (groups(sauna)[0] !== weekend || groups(sauna)[1] !== morning) throw new Error("deep-reorder")
  click("option-add")
  await wait()
  const water = morning.querySelector('[data-option="o5"]')
  if (!water || options(morning).map(node => node.dataset.option).join(",") !== "o1,o5") throw new Error("recursive-add")
  water.click()
  await wait()
  if (document.body.dataset.option !== "Water") throw new Error("recursive-latest-event")
  click("option-reorder")
  await wait()
  if (options(morning)[0] !== water || options(morning)[1] !== tea) throw new Error("recursive-reorder")
  click("badge-update")
  await wait()
  if (sauna.querySelector('[data-badge="b1"]') !== hot || hot.textContent !== "Very Hot" || sauna.querySelector('[data-badge-copy="b1"]') !== hotCopy || hotCopy.textContent !== "Very Hot") throw new Error("sibling-update")
  click("badge-add")
  await wait()
  const dry = sauna.querySelector('[data-badge="b5"]')
  const dryCopy = sauna.querySelector('[data-badge-copy="b5"]')
  if (!dry || !dryCopy || badges(sauna).map(node => node.dataset.badge).join(",") !== "b1,b2,b5" || badgeCopies(sauna).map(node => node.dataset.badgeCopy).join(",") !== "b1,b2,b5") throw new Error("sibling-add")
  click("badge-reorder")
  await wait()
  if (badges(sauna)[0] !== dry || badges(sauna)[2] !== hot || badgeCopies(sauna)[0] !== dryCopy || badgeCopies(sauna)[2] !== hotCopy) throw new Error("sibling-reorder")
  click("child-remove")
  await wait()
  if (spa.querySelector('[data-item="a2"]') || spa.querySelector('[data-item="a1"]') !== sauna) throw new Error("child-remove")
  click("child-readd")
  await wait()
  const readded = spa.querySelector('[data-item="a2"]')
  if (!readded || readded === massage || readded.querySelector("[data-title]").textContent !== "Massage Re-added") throw new Error("child-readd")
  readded.querySelector("[data-select]").click()
  await wait()
  if (document.body.dataset.selected !== "Massage Re-added|35") throw new Error("readded-event")
  click("parent-remove")
  await wait()
  if (spa.isConnected || sauna.isConnected || document.querySelector('[data-category="c1"]')) throw new Error("parent-remove")
  click("parent-readd")
  await wait()
  const restored = document.querySelector('[data-category="c1"]')
  if (!restored || restored === spa || restored.querySelector('[data-item="a3"] [data-title]')?.textContent !== "Facial" || restored.querySelector('[data-group="g5"] [data-group-title]')?.textContent !== "Anytime" || restored.querySelector('[data-option="o6"]')?.textContent !== "Mask") throw new Error("parent-readd")
  const childStarts = [...document.querySelectorAll("template[data-k-list]")].filter(start => JSON.parse(start.dataset.kList).ownerField)
  if (!childStarts.length || childStarts.some(start => start.content.firstElementChild)) throw new Error("shared-child-prototype")
  if (runtimeError) throw new Error("runtime-" + runtimeError)
  document.body.dataset.nestedListTest = "pass"
} catch (error) {
  document.body.dataset.nestedListTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=4000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-nested-list-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runNestedIndexedOptionalBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const click = action => document.querySelector('[data-action="' + action + '"]').click()
const rows = () => [...document.querySelectorAll("[data-children] > [data-child]")]
try {
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  await wait()
  const alpha = document.querySelector('[data-child="a"]')
  const beta = document.querySelector('[data-child="b"]')
  if (runtimeError || document.querySelector("[data-optional-child]") || !alpha || !beta || alpha.querySelector("span").textContent !== "0:Alpha" || !alpha.querySelector("[data-first]") || beta.querySelector("span").textContent !== "1:Beta") throw new Error(runtimeError ? "runtime-" + runtimeError : "initial")
  click("reverse")
  await wait()
  if (runtimeError || rows()[0] !== beta || rows()[1] !== alpha || beta.querySelector("span").textContent !== "0:Beta" || !beta.querySelector("[data-first]") || alpha.querySelector("span").textContent !== "1:Alpha" || alpha.querySelector("[data-first]")) throw new Error(runtimeError ? "runtime-" + runtimeError : "reorder")
  alpha.click()
  await wait()
  if (document.body.dataset.selected !== "1:Alpha") throw new Error("reorder-handler")
  click("update")
  await wait()
  if (rows()[1] !== alpha || alpha.querySelector("span").textContent !== "1:Alpha updated") throw new Error("update")
  alpha.click()
  await wait()
  if (document.body.dataset.selected !== "1:Alpha updated") throw new Error("update-handler")
  document.body.dataset.nestedIndexedOptionalTest = "pass"
} catch (error) {
  document.body.dataset.nestedIndexedOptionalTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-nested-indexed-optional-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runNestedComponentListBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const listAsset = html.match(/src="([^"]+\/kudzu-list\.js)"/)?.[1]
  assert.ok(listAsset)
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const local = id => document.querySelector('[data-local-item="' + id + '"]')
const imported = id => document.querySelector('[data-imported-item="' + id + '"]')
const localItems = () => [...document.querySelectorAll("[data-local-item]")]
const importedItems = () => [...document.querySelectorAll("[data-imported-item]")]
try {
  await import(${JSON.stringify(listAsset)})
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  window.addEventListener("unhandledrejection", event => { runtimeError = event.reason?.message || String(event.reason) })
  const localSauna = local("a1")
  const importedSauna = imported("a1")
  const localMassage = local("a2")
  const importedMassage = imported("a2")
  if (localSauna?.title !== "Sauna" || localSauna?.querySelector("[data-direct]")?.textContent !== "Sauna" || localSauna?.querySelector("[data-range]")?.textContent !== "a1: Sauna") throw new Error("initial-local-markers")
  if (importedSauna?.title !== "Sauna" || importedSauna?.querySelector("[data-direct]")?.textContent !== "Sauna" || importedSauna?.querySelector("[data-range]")?.textContent !== "a1: Sauna") throw new Error("initial-imported-markers")
  const initialDeep = localSauna?.querySelector("[data-deep]")
  if (!initialDeep || initialDeep.textContent !== "Sauna" || localSauna.querySelector("[data-featured]")?.textContent !== "SaunaFeatured" || importedSauna?.querySelector("[data-status]")?.textContent !== "Sauna0Available") throw new Error("initial-available")
  if (localMassage?.querySelector("[data-status]") || importedMassage?.querySelector("[data-status]")?.textContent !== "Massage0Unavailable") throw new Error("initial-unavailable")
  await wait()
  if (importedSauna.querySelector("[data-status]").dataset.effect !== "status:Sauna:0") throw new Error("nested-hook-effect")
  document.querySelector('[data-action="update"]').click()
  await wait()
  if (local("a1") !== localSauna || imported("a1") !== importedSauna) throw new Error("update-remounted")
  if (localSauna.querySelector("[data-label]").textContent !== "SAUNA PLUS" || localSauna.querySelector("[data-status]")) throw new Error("local-update")
  if (localSauna.title !== "Sauna Plus" || localSauna.querySelector("[data-direct]").textContent !== "Sauna Plus" || localSauna.querySelector("[data-range]").textContent !== "a1: Sauna Plus") throw new Error("local-marker-update")
  if (importedSauna.title !== "Sauna Plus" || importedSauna.querySelector("[data-direct]").textContent !== "Sauna Plus" || importedSauna.querySelector("[data-range]").textContent !== "a1: Sauna Plus") throw new Error("imported-marker-update")
  if (importedSauna.querySelector("[data-label]").textContent !== "SAUNA PLUS" || importedSauna.querySelector("[data-status]")?.textContent !== "Sauna Plus0Unavailable" || importedSauna.querySelector("[data-status]")?.title !== "Sauna Plus") throw new Error("imported-update")
  localSauna.querySelector("[data-select]").click()
  importedSauna.querySelector("[data-select]").click()
  importedSauna.querySelector("[data-status]").click()
  await wait()
  if (document.body.dataset.localSelected !== "Sauna Plus" || document.body.dataset.importedSelected !== "Sauna Plus" || document.body.dataset.importedStatus !== "status:Sauna Plus" || importedSauna.querySelector("[data-status]").dataset.effect !== "status:Sauna Plus:1") throw new Error("latest-handler")
  document.querySelector('[data-action="restore"]').click()
  await wait()
  const restoredDeep = localSauna.querySelector("[data-deep]")
  if (local("a1") !== localSauna || imported("a1") !== importedSauna || localSauna.title !== "Sauna Restored" || localSauna.querySelector("[data-range]").textContent !== "a1: Sauna Restored" || !restoredDeep || restoredDeep === initialDeep || restoredDeep.textContent !== "Sauna Restored" || importedSauna.querySelector("[data-status]")?.textContent !== "Sauna Restored1Available" || importedSauna.querySelector("[data-status]")?.title !== "Sauna Restored") throw new Error("condition-reentry")
  importedSauna.querySelector("[data-status]").click()
  await wait()
  if (document.body.dataset.importedStatus !== "status:Sauna Restored") throw new Error("reentered-handler")
  document.querySelector('[data-action="reverse"]').click()
  await wait()
  if (localItems()[0] !== localMassage || localItems()[1] !== localSauna || importedItems()[0] !== importedMassage || importedItems()[1] !== importedSauna) throw new Error("reverse")
  document.querySelector('[data-action="add"]').click()
  await wait()
  const localFacial = local("a3")
  const importedFacial = imported("a3")
  if (localFacial?.title !== "Facial" || localFacial?.querySelector("[data-range]")?.textContent !== "a3: Facial" || !localFacial?.querySelector("strong[data-status]") || importedFacial?.querySelector("[data-status]")?.textContent !== "Facial0Available") throw new Error("added-condition")
  document.querySelector('[data-action="hide-added"]').click()
  await wait()
  if (local("a3") !== localFacial || imported("a3") !== importedFacial || localFacial.querySelector("[data-status]") || importedFacial.querySelector("[data-status]")?.textContent !== "Facial0Unavailable" || importedFacial.querySelector("[data-range]")?.textContent !== "a3: Facial") throw new Error("added-condition-update")
  if (runtimeError) throw new Error("runtime-" + runtimeError)
  document.body.dataset.nestedComponentListTest = "pass"
} catch (error) {
  document.body.dataset.nestedComponentListTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=4000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-nested-component-list-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runFlatKeyedRowHooksBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  window.addEventListener("unhandledrejection", event => { runtimeError = event.reason?.message || String(event.reason) })
  const row = document.querySelector('[data-row="b"]')
  row.querySelector("[data-toggle]").click()
  await wait()
  if (row.querySelector("[data-toggle]").getAttribute("aria-pressed") !== "true" || row.querySelector("[data-status]").textContent !== "Saved" || runtimeError) throw new Error(runtimeError || "state")
  document.querySelector("[data-remove]").click()
  await wait()
  if (document.querySelector("li")) throw new Error("remove")
  document.querySelector("[data-readd]").click()
  await wait()
  const readded = document.querySelector('[data-row="c"]')
  if (!readded || readded === row || readded.querySelector("[data-toggle]").getAttribute("aria-pressed") !== "false" || readded.querySelector("[data-status]").textContent !== "Save") throw new Error("readd-reset")
  readded.querySelector("[data-toggle]").click()
  await wait()
  if (readded.querySelector("[data-status]").textContent !== "Saved" || runtimeError) throw new Error(runtimeError || "readd-state")
  document.body.dataset.flatKeyedRowHooksTest = "pass"
} catch (error) {
  document.body.dataset.flatKeyedRowHooksTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-flat-keyed-row-hooks-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runKeyedRowHooksBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 60))
const click = action => document.querySelector('[data-action="' + action + '"]').click()
const parent = id => document.querySelector('[data-parent="' + id + '"]')
const row = (parentId, site, itemId) => parent(parentId).querySelector('[data-site="' + site + '"] [data-row="' + site + ':' + parentId + ':' + itemId + '"]')
const count = node => node.querySelector("[data-count]").textContent
try {
  await wait()
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  window.addEventListener("unhandledrejection", event => { runtimeError = event.reason?.message || String(event.reason) })
  const p1 = parent("p1")
  let p2 = parent("p2")
  const one = row("p1", "primary", "shared")
  const two = row("p2", "primary", "shared")
  const positionalFirst = parent("p1").querySelector('[data-site="positional"] li')
  if (!one || !two || one === two || one.querySelector("input").dataset.effectCount !== "0") throw new Error("initial")
  one.querySelector("[data-increment]").click()
  two.querySelector("[data-increment]").click()
  two.querySelector("[data-increment]").click()
  positionalFirst.querySelector("[data-increment]").click()
  p1.querySelector("[data-parent-increment]").click()
  await wait()
  if (count(one) !== "1" || one.querySelector("[data-meta]").textContent !== "1" || one.querySelector("[data-label-count]").textContent !== "1" || count(two) !== "2") throw new Error("isolated-state-" + [count(one), one.querySelector("[data-meta]").textContent, one.querySelector("[data-label-count]").textContent, count(two)].join("-"))
  if (p1.querySelector("[data-parent-visits]").textContent !== "1" || p1.querySelector("[data-parent-active]").textContent !== "inactive") throw new Error("parent-state")
  const secondRef = two.querySelector("input").getAttribute("data-k-ref")
  const beforeHideSecond = document.body.dataset.effectLog
  click("hide-second")
  await wait()
  if (p2.isConnected || document.querySelector('[data-k-ref="' + secondRef + '"]') || !document.body.dataset.effectLog.slice(beforeHideSecond.length).includes("cleanup:primary:p2:shared:Two shared:2")) throw new Error("conditional-parent-unmount")
  click("show-second")
  await wait()
  const remountedP2 = parent("p2")
  const remountedTwo = row("p2", "primary", "shared")
  if (!remountedP2 || remountedP2 === p2 || !remountedTwo || remountedTwo === two || count(remountedTwo) !== "0" || remountedTwo.querySelector("input").dataset.effectCount !== "0") throw new Error("conditional-parent-remount")
  p2 = remountedP2
  one.querySelector("[data-focus]").click()
  await wait()
  if (document.activeElement !== one.querySelector("input") || document.body.dataset.refRead !== "primary:p1:shared") throw new Error("ref")
  click("parent-reorder")
  await wait()
  if (parent("p1") !== p1 || parent("p2") !== p2 || row("p1", "primary", "shared") !== one || count(one) !== "1") throw new Error("parent-reorder")
  click("child-reorder")
  await wait()
  if (row("p1", "primary", "shared") !== one || count(one) !== "1" || [...parent("p1").querySelectorAll('[data-site="primary"] li')].at(-1) !== one) throw new Error("child-reorder")
  click("positional-reorder")
  await wait()
  const positionalAfter = parent("p1").querySelector('[data-site="positional"] li')
  if (positionalAfter !== positionalFirst || count(positionalAfter) !== "1" || positionalAfter.dataset.row !== "positional:p1:last") throw new Error("positional-ownership")
  const beforeRename = document.body.dataset.effectLog
  click("rename")
  await wait()
  const renameLog = document.body.dataset.effectLog.slice(beforeRename.length)
  if (!renameLog.includes("cleanup:primary:p1:shared:One shared:1") || !renameLog.includes("mount:primary:p1:shared:One renamed:1") || renameLog.includes("primary:p2")) throw new Error("effect-rerun")
  const removedInputRef = one.querySelector("input").getAttribute("data-k-ref")
  const beforeRemove = document.body.dataset.effectLog
  click("remove")
  await wait()
  if (one.isConnected || document.querySelector('[data-k-ref="' + removedInputRef + '"]') || !document.body.dataset.effectLog.slice(beforeRemove.length).includes("cleanup:primary:p1:shared:One renamed:1")) throw new Error("remove")
  click("readd")
  await wait()
  const readded = row("p1", "primary", "shared")
  if (!readded || readded === one || count(readded) !== "0" || readded.querySelector("[data-meta]").textContent !== "0" || readded.querySelector("[data-label-count]").textContent !== "0" || readded.querySelector("input").dataset.effectCount !== "0") throw new Error("readd-reset")
  if (runtimeError) throw new Error("runtime-" + runtimeError)
  document.body.dataset.keyedRowHooksTest = "pass"
} catch (error) {
  document.body.dataset.keyedRowHooksTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-keyed-row-hooks-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runNonKeyedChildStateBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const runtimeAsset = html.match(/src="([^"]+\/kudzu\.js)"/)?.[1]
  assert.ok(runtimeAsset)
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const toggle = id => document.querySelector('[data-toggle="' + id + '"]')
try {
  const { browserState } = await import(${JSON.stringify(runtimeAsset)})
  await wait()
  const localA = toggle("local-a")
  const localB = toggle("local-b")
  const importedA = toggle("imported-a")
  const importedB = toggle("imported-b")
  localA.click()
  await wait()
  if (!localA.textContent.includes("on") || !localB.textContent.includes("off")) throw new Error("local-state-coupled")
  importedB.click()
  await wait()
  if (!importedA.textContent.includes("off") || !importedB.textContent.includes("on")) throw new Error("imported-state-coupled")
  document.querySelector('[data-action="show"]').click()
  await wait()
  const first = document.querySelector("[data-owned]")
  const descriptor = [...document.querySelectorAll("template[data-k-if]")].map(node => JSON.parse(node.dataset.kIf)).find(entry => entry.owned)
  const ownedId = descriptor.owned.true[0][0]
  if (!first || first.textContent !== "Owned: 0" || browserState.get(ownedId)?.value !== 0) throw new Error("initial-owned-state")
  first.click()
  await wait()
  if (first.textContent !== "Owned: 1" || browserState.get(ownedId)?.value !== 1) throw new Error("owned-update")
  document.querySelector('[data-action="hide"]').click()
  await wait()
  if (document.querySelector("[data-owned]") || browserState.has(ownedId)) throw new Error("owned-unmount")
  document.querySelector('[data-action="show"]').click()
  await wait()
  const second = document.querySelector("[data-owned]")
  if (!second || second === first || second.textContent !== "Owned: 0" || browserState.get(ownedId)?.value !== 0) throw new Error("owned-remount")
  document.body.dataset.nonKeyedChildStateTest = "pass"
} catch (error) {
  document.body.dataset.nonKeyedChildStateTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=4000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-non-keyed-child-state-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runPrimitivePropDependencyBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  await wait()
  if (document.body.dataset.propLog !== "|mount Local:1|mount Imported:1") throw new Error("initial-effects:" + document.body.dataset.propLog)
  document.querySelector('[data-action="show"]').click()
  await wait()
  if (document.body.dataset.propLog !== "|mount Local:1|mount Imported:1|mount Conditional:1") throw new Error("conditional-mount:" + document.body.dataset.propLog)
  document.querySelector('[data-action="increment"]').click()
  await wait()
  const statuses = [...document.querySelectorAll("[data-status]")].map(node => node.textContent).join("|")
  if (statuses !== "Local: 2|Imported: 2|Conditional: 2") throw new Error("bindings:" + statuses)
  const expected = "|mount Local:1|mount Imported:1|mount Conditional:1|cleanup Local:1|cleanup Imported:1|cleanup Conditional:1|mount Local:2|mount Imported:2|mount Conditional:2"
  if (document.body.dataset.propLog !== expected) throw new Error("dependency-effects:" + document.body.dataset.propLog)
  document.querySelector('[data-action="hide"]').click()
  await wait()
  if (document.querySelector('[data-status="Conditional"]') || document.body.dataset.propLog !== expected + "|cleanup Conditional:2") throw new Error("conditional-cleanup:" + document.body.dataset.propLog)
  document.body.dataset.primitivePropDependencyTest = "pass"
} catch (error) {
  document.body.dataset.primitivePropDependencyTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-primitive-prop-dependency-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runObjectPropComponentBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => document.body.dataset.messageRuns === "3", "initial-effects")
  const sections = [...document.querySelectorAll("[data-instance]")]
  const messages = sections.map(section => section.querySelector('[data-message="message-1"]'))
  document.querySelector("#rename").click()
  await waitFor(() => [...document.querySelectorAll("[data-label]")].every(node => node.dataset.label === "Support" && node.querySelector("h2").textContent === "Support"), "rename")
  if (document.body.dataset.messageRuns !== "3" || document.body.dataset.messageCleanups) throw new Error("rename-effects")
  if (sections.some((section, index) => !section.isConnected || section.querySelector('[data-message="message-1"]') !== messages[index])) throw new Error("rename-identity")
  document.querySelector("#add-message").click()
  await waitFor(() => document.querySelectorAll('[data-message="message-2"]').length === 3 && document.body.dataset.messageRuns === "6" && document.body.dataset.messageCleanups === "3", "message-update")
  if (sections.some((section, index) => section.querySelector('[data-message="message-1"]') !== messages[index])) throw new Error("message-identity")
  document.querySelector("#toggle").click()
  await waitFor(() => !document.querySelector('[data-instance="conditional"]') && document.body.dataset.messageCleanups === "4", "conditional-cleanup")
  if (document.querySelector('[data-instance="first"]') !== sections[0] || document.querySelector('[data-instance="second"]') !== sections[1]) throw new Error("retained-sections")
  document.querySelector("#toggle").click()
  await waitFor(() => document.querySelector('[data-instance="conditional"]') && document.body.dataset.messageRuns === "7", "conditional-remount")
  if (document.querySelector('[data-instance="conditional"]') === sections[2]) throw new Error("stale-conditional")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.messageCleanups === "7", "dispose")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.body.dataset.messageCleanups !== "7") throw new Error("repeat-dispose")
  document.body.dataset.objectPropComponentTest = "pass"
} catch (error) {
  document.body.dataset.objectPropComponentTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-object-prop-component-test", value: "pass" }],
  })
}

async function runReactShapedIntegrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 60))
const click = action => document.querySelector('[data-action="' + action + '"]').click()
const projections = selector => [...document.querySelectorAll(selector + " > li")]
const item = id => document.querySelector('[data-primary] [data-item="' + id + '"]')
try {
  let runtimeError = ""
  window.addEventListener("error", event => { runtimeError = event.error?.message || event.message })
  window.addEventListener("unhandledrejection", event => { runtimeError = event.reason?.message || String(event.reason) })
  await wait()
  const stable = projections("[data-stable]")
  const positional = projections("[data-positional]")
  const alpha = item("a")
  const secondary = projections("[data-secondary]")
  if (stable.map(node => node.dataset.projection).join(",") !== "a,c" || positional.map(node => node.dataset.projection).join(",") !== "a,c") throw new Error("initial-projections")
  if (!alpha?.querySelector("[data-featured] [data-latest]") || secondary.map(node => node.dataset.secondaryItem).join(",") !== "x,y") throw new Error("initial-nested")
  click("show")
  await wait()
  const shownStable = projections("[data-stable]")
  const shownPositional = projections("[data-positional]")
  if (shownStable[0] !== stable[0] || shownStable[2] !== stable[1] || shownStable.map(node => node.dataset.projection).join(",") !== "a,b,c") throw new Error("stable-filter")
  if (shownPositional[0] !== positional[0] || shownPositional[1] !== positional[1] || shownPositional[1].dataset.projection !== "b") throw new Error("positional-filter")
  alpha.querySelector("[data-increment]").click()
  alpha.querySelector("[data-focus]").click()
  await wait()
  if (alpha.querySelector("[data-count]").textContent !== "1" || alpha.querySelector("[data-changes]").textContent !== "1" || document.activeElement !== alpha.querySelector("input") || document.body.dataset.ref !== "a") throw new Error("row-hooks")
  click("reverse")
  await wait()
  const reversedStable = projections("[data-stable]")
  const reversedPositional = projections("[data-positional]")
  if (reversedStable[0] !== stable[1] || reversedStable[2] !== stable[0] || reversedStable.map(node => node.dataset.projection).join(",") !== "c,b,a") throw new Error("stable-reorder")
  if (reversedPositional[0] !== positional[0] || reversedPositional[1] !== positional[1] || reversedPositional.map(node => node.dataset.projection).join(",") !== "c,b,a") throw new Error("positional-reorder")
  if (item("a") !== alpha || alpha.querySelector("[data-count]").textContent !== "1" || projections("[data-secondary]").some((node, index) => node !== secondary[index])) throw new Error("independent-siblings")
  click("branch")
  await wait()
  if (alpha.querySelector("[data-featured]") || alpha.querySelector("[data-status]")?.textContent !== "Standard") throw new Error("branch-exit")
  const beforeRename = document.body.dataset.effects
  click("rename")
  await wait()
  const renameEffects = document.body.dataset.effects.slice(beforeRename.length)
  if (!renameEffects.includes("cleanup:a:Alpha:1") || !renameEffects.includes("mount:a:Alpha latest:1")) throw new Error("effect-dependency")
  click("branch")
  await wait()
  const latest = alpha.querySelector("[data-latest]")
  latest?.click()
  await wait()
  if (!latest || latest.textContent !== "Alpha latest" || document.body.dataset.latest !== "Alpha latest") throw new Error("branch-reentry")
  const ref = alpha.querySelector("input").getAttribute("data-k-ref")
  const beforeRemove = document.body.dataset.effects
  click("remove")
  await wait()
  if (alpha.isConnected || document.querySelector('[data-k-ref="' + ref + '"]') || !document.body.dataset.effects.slice(beforeRemove.length).includes("cleanup:a:Alpha latest:1")) throw new Error("row-removal")
  click("readd")
  await wait()
  const readded = item("a")
  if (!readded || readded === alpha || readded.querySelector("[data-count]").textContent !== "0" || readded.querySelector("[data-changes]").textContent !== "0" || readded.querySelector("input").dataset.effectCount !== "0") throw new Error("row-readd")
  if (projections("[data-secondary]").some((node, index) => node !== secondary[index]) || runtimeError) throw new Error(runtimeError ? "runtime-" + runtimeError : "sibling-lifecycle")
  document.body.dataset.reactShapedIntegrationTest = "pass"
} catch (error) {
  document.body.dataset.reactShapedIntegrationTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=6000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-react-shaped-integration-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runLandingPageMigrationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/preview/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  const toggle = document.querySelector("#menu-toggle")
  if (!document.querySelector("[data-hero]") || document.querySelectorAll("[data-features] article").length !== 2 || toggle.getAttribute("aria-expanded") !== "false" || document.querySelector("#mobile-menu")) throw new Error("initial")
  toggle.click()
  await wait()
  if (toggle.textContent.trim() !== "Close menu" || toggle.getAttribute("aria-expanded") !== "true" || !document.querySelector("#mobile-menu")) throw new Error("open")
  toggle.click()
  await wait()
  if (toggle.textContent.trim() !== "Open menu" || toggle.getAttribute("aria-expanded") !== "false" || document.querySelector("#mobile-menu")) throw new Error("close")
  document.body.dataset.landingMigrationTest = "pass"
} catch (error) {
  document.body.dataset.landingMigrationTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const pathname = request.url.startsWith("/preview") ? request.url.slice("/preview".length) : request.url
  const file = path.join(root, pathname === "/" ? "index.html" : pathname.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/preview/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-landing-migration-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runReactViteAppBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("<head>", '<head><script>localStorage.setItem("kudzu-counter", "4")</script>').replace("</body>", '<script type="module" src="/app/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  const counter = document.querySelector("#counter")
  const secondary = document.querySelector("#secondary")
  const reset = document.querySelector("#reset")
  const copy = document.querySelector("#copy")
  const menu = document.querySelector("#menu")
  await wait()
  if (counter.textContent.trim() !== "Count 4") throw new Error("storage-restore")
  counter.click()
  await wait()
  if (counter.textContent.trim() !== "Count 5" || document.querySelector("#doubled").textContent.trim() !== "Double 10" || document.querySelector("#summary").textContent.trim() !== "Summary 15 / 15" || location.search !== "?count=5" || localStorage.getItem("kudzu-counter") !== "5") throw new Error("member-state")
  counter.click()
  await wait()
  if (counter.textContent.trim() !== "Count 6" || document.querySelector("#doubled").textContent.trim() !== "Double 12" || document.querySelector("#summary").textContent.trim() !== "Summary 18 / 14" || document.querySelector("#status").textContent !== "changed" || location.search !== "?count=6" || localStorage.getItem("kudzu-counter") !== "6") throw new Error("callback-state")
  secondary.click()
  await wait()
  if (secondary.textContent.trim() !== "Secondary 12" || counter.textContent.trim() !== "Count 6") throw new Error("callback-owner")
  reset.click()
  await wait()
  if (counter.textContent.trim() !== "Count 0" || document.querySelector("#doubled").textContent.trim() !== "Double 0" || document.querySelector("#summary").textContent.trim() !== "Summary 0 / 20" || document.querySelector("#status").textContent !== "ready" || document.querySelector("#offset").textContent !== "-1" || document.querySelector("#selection").textContent !== "" || location.search !== "?count=6" || localStorage.getItem("kudzu-counter") !== "0") throw new Error("custom-hook-reset")
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async value => { document.body.dataset.clipboardText = value } } })
  copy.click()
  await wait()
  if (document.body.dataset.clipboardText !== "0" || document.querySelector("#status").textContent !== "copied") throw new Error("clipboard-success")
  navigator.clipboard.writeText = async () => { throw new Error("denied") }
  copy.click()
  await wait()
  if (document.querySelector("#status").textContent !== "copy failed") throw new Error("clipboard-failure")
  const input = document.querySelector("#draft")
  input.value = "first"
  input.dispatchEvent(new Event("input", { bubbles: true }))
  await new Promise(resolve => setTimeout(resolve, 20))
  input.value = "second"
  input.dispatchEvent(new Event("input", { bubbles: true }))
  await new Promise(resolve => setTimeout(resolve, 120))
  if (document.querySelector("#debounced").textContent !== "second" || document.body.dataset.debounceCommit !== "second") throw new Error("debounce-latest")
  input.value = "cancelled"
  input.dispatchEvent(new Event("input", { bubbles: true }))
  document.querySelector("#editor-toggle").click()
  await new Promise(resolve => setTimeout(resolve, 120))
  if (document.querySelector("#debounced-editor") || document.body.dataset.debounceCommit !== "second") throw new Error("debounce-cleanup")
  document.querySelector("#editor-toggle").click()
  await wait()
  if (document.querySelector("#debounced").textContent !== "") throw new Error("debounce-remount")
  let flash = document.querySelector("#error-flash")
  flash.click()
  await new Promise(resolve => setTimeout(resolve, 30))
  flash.click()
  await new Promise(resolve => setTimeout(resolve, 80))
  if (flash.textContent !== "Error" || document.body.dataset.errorFlashCount) throw new Error("timer-replacement")
  await new Promise(resolve => setTimeout(resolve, 60))
  if (flash.textContent !== "Ready" || document.body.dataset.errorFlashCount !== "1") throw new Error("timer-latest")
  flash.click()
  document.querySelector("#flash-toggle").click()
  await new Promise(resolve => setTimeout(resolve, 140))
  if (document.querySelector("#error-flash") || document.body.dataset.errorFlashCount !== "1") throw new Error("timer-cleanup")
  document.querySelector("#flash-toggle").click()
  await wait()
  flash = document.querySelector("#error-flash")
  if (flash.textContent !== "Ready") throw new Error("timer-remount")
  flash.click()
  await new Promise(resolve => setTimeout(resolve, 140))
  if (flash.textContent !== "Ready" || document.body.dataset.errorFlashCount !== "2") throw new Error("timer-remount-fire")
  const pulse = document.querySelector("#pulse")
  pulse.click()
  await wait()
  if (pulse.textContent !== "Ready") throw new Error("timer-default-arrow")
  const firstItem = document.querySelector('#memo-items [data-item="a"]')
  document.querySelector("#show-items").click()
  await wait()
  const items = [...document.querySelectorAll("#memo-items [data-item]")]
  if (items.map(item => item.dataset.item).join(",") !== "a,b" || items[0] !== firstItem) throw new Error("memo-collection")
  menu.click()
  await wait()
  if (menu.textContent.trim() !== "Close" || menu.getAttribute("aria-expanded") !== "true" || !document.querySelector("nav") || !document.querySelector("#memo-items").classList.contains("open")) throw new Error("aliased-state")
  document.body.dataset.reactViteAppTest = "pass"
} catch (error) {
  document.body.dataset.reactViteAppTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const pathname = request.url.startsWith("/app") ? request.url.slice("/app".length) : request.url
  const file = path.join(root, pathname === "/" ? "index.html" : pathname.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/app/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-react-vite-app-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runSharedCartBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const waitFor = async predicate => {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error("timeout")
}
try {
  const header = document.querySelector("[data-cart-header]")
  await waitFor(() => document.body.dataset.quantityLog === "|0")
  document.querySelector("[data-add]").click()
  await waitFor(() => document.querySelector("[data-cart-count]").textContent === "2" && document.body.dataset.quantityLog === "|0|2" && document.body.dataset.quantityCleanup === "|0")
  document.querySelector('a[href="/cart"]').click()
  await waitFor(() => document.querySelector('[data-route="cart"]') && document.querySelector("[data-oak-quantity]").textContent === "2")
  if (document.querySelector("[data-cart-header]") !== header || document.body.dataset.quantityLog !== "|0|2" || document.body.dataset.quantityCleanup !== "|0") throw new Error("shared-state")
  document.querySelector("[data-remove]").click()
  await waitFor(() => document.querySelector("[data-cart-count]").textContent === "0" && document.querySelector("[data-oak-quantity]").textContent === "0" && document.body.dataset.quantityLog === "|0|2|0" && document.body.dataset.quantityCleanup === "|0|2")
  document.querySelector('a[href="/"]').click()
  await waitFor(() => document.querySelector('[data-route="product"]'))
  if (document.querySelector("[data-cart-header]") !== header || document.querySelector("[data-cart-count]").textContent !== "0") throw new Error("layout-lifetime")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.quantityCleanup === "|0|2|0")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.body.dataset.quantityCleanup !== "|0|2|0") throw new Error("layout-cleanup")
  document.body.dataset.sharedCartTest = "pass"
} catch (error) {
  document.body.dataset.sharedCartTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname
  const file = path.join(root, pathname === "/" ? "index.html" : path.extname(pathname) ? pathname.slice(1) : pathname.slice(1) + "/index.html")
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-shared-cart-test="pass"/, browser.stdout.match(/<div class="error-code">([^<]+)/)?.[1] ?? browser.stderr)
  } finally {
    server.kill()
  }
}

async function runImportedMemoCollectionBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const waitFor = async predicate => {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error("timeout")
}
try {
  const rows = () => [...document.querySelectorAll("[data-product]")]
  const oak = rows()[0]
  const lamp = rows()[1]
  document.querySelector('[data-category="field"]').click()
  await waitFor(() => rows().length === 1)
  if (rows()[0] !== oak || lamp.isConnected) throw new Error("filter-identity")
  document.querySelector('[data-category="all"]').click()
  await waitFor(() => rows().length === 2)
  if (rows()[0] !== oak || rows()[1] === lamp || rows().map(row => row.dataset.product).join(",") !== "oak,lamp") throw new Error("restore-identity")
  document.body.dataset.importedMemoCollectionTest = "pass"
} catch (error) {
  document.body.dataset.importedMemoCollectionTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-imported-memo-collection-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runComponentListBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const click = action => document.querySelector('[data-action="' + action + '"]').click()
try {
  const list = () => [...document.querySelectorAll("[data-component-list] > li")]
  if (list().map(node => node.dataset.item).join(",") !== "1,2") throw new Error("initial")
  click("add")
  await wait()
  if (list().map(node => node.textContent).join(",") !== "Oak,Pine,Elm") throw new Error("add")
  const oak = list()[0]
  click("rename")
  await wait()
  if (list()[0] !== oak || oak.textContent !== "Red oak") throw new Error("update")
  click("reorder")
  await wait()
  if (list().map(node => node.dataset.item).join(",") !== "3,2,1" || list()[2] !== oak) throw new Error("reorder")
  click("remove")
  await wait()
  if (list().map(node => node.dataset.item).join(",") !== "3,1") throw new Error("remove")
  document.body.dataset.componentListTest = "pass"
} catch (error) {
  document.body.dataset.componentListTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-component-list-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runImportedComponentListBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const click = action => document.querySelector('[data-action="' + action + '"]').click()
const selectors = ["[data-default-list]", "[data-named-list]", "[data-barrel-list]"]
const rows = selector => [...document.querySelectorAll(selector + " > [data-item]")]
try {
  if (selectors.some(selector => rows(selector).map(node => node.dataset.item).join(",") !== "1,2")) throw new Error("initial")
  if (rows("[data-default-list]")[0].getAttribute("aria-label") !== "OAK") throw new Error("specialized-expression")
  const oaks = selectors.map(selector => rows(selector)[0])
  click("add")
  await wait()
  if (selectors.some(selector => rows(selector).map(node => node.textContent).join(",") !== "Oak,Pine,Elm")) throw new Error("add")
  click("rename")
  await wait()
  if (selectors.some((selector, index) => rows(selector)[0] !== oaks[index] || oaks[index].textContent !== "Red oak") || oaks[0].getAttribute("aria-label") !== "RED OAK") throw new Error("update")
  click("reorder")
  await wait()
  if (selectors.some((selector, index) => rows(selector).map(node => node.dataset.item).join(",") !== "3,2,1" || rows(selector)[2] !== oaks[index])) throw new Error("reorder")
  click("remove")
  await wait()
  if (selectors.some(selector => rows(selector).map(node => node.dataset.item).join(",") !== "3,1")) throw new Error("remove")
  document.body.dataset.importedComponentListTest = "pass"
} catch (error) {
  document.body.dataset.importedComponentListTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=2000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-imported-component-list-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runListBindingsBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  const click = action => document.querySelector('[data-action="' + action + '"]').click()
  click("toggle")
  await wait()
  if (document.querySelector("li")) throw new Error("remove")
  click("add")
  await wait()
  click("toggle")
  await wait()
  if ([...document.querySelectorAll("li")].map(node => node.textContent).join(",") !== "Oak,Pine") throw new Error("remount")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}

`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runEffectBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 100))
try {
  await wait()
  const main = document.querySelector("main")
  if (main.dataset.label !== "Loaded" || main.querySelector("h1").textContent !== "Loaded") throw new Error("text-attribute")
  if (!main.querySelector("[data-ready]") || main.querySelector("[data-second]").textContent !== "complete") throw new Error("condition-setter-reference")
  if (main.querySelector("[data-after-failure]").textContent !== "continued") throw new Error("failure-isolation")
  if ([...main.querySelectorAll("[data-items] li")].map(node => node.textContent).join(",") !== "Oak,Pine") throw new Error("list")
  if (document.body.dataset.shadowedSetter !== "local") throw new Error("setter-shadow")
  if (document.body.dataset.shorthandState !== "shorthand") throw new Error("shorthand-state-setter")
  if (document.body.dataset.catchShadow !== "catch" || document.body.dataset.forShadow !== "for" || document.body.dataset.varShadow !== "var") throw new Error("lexical-shadow")
  if (document.body.dataset.switchShadow !== "switch") throw new Error("switch-shadow")
  if (document.body.dataset.outerCapture !== "outer" || document.body.dataset.innerShadow !== "inner") throw new Error("nested-capture-shadow")
  if (document.body.dataset.laterCapture !== "later" || main.querySelector("[data-later-state]").textContent !== "after") throw new Error("deferred-capture")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const onlyUrl = new URL("only/index.html", output)
  const onlyHtml = await readFile(onlyUrl, "utf8")
  await writeFile(onlyUrl, onlyHtml.replace("</body>", '<script type="module" src="/only-browser-test.js"></script></body>'))
  await writeFile(new URL("only-browser-test.js", output), `
await new Promise(resolve => setTimeout(resolve, 50))
document.body.dataset.browserTest = document.querySelector("[data-only]").textContent === "after" ? "pass" : "fail-effect-only"
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const relative = request.url === "/" ? "index.html" : request.url.slice(1)
  const file = path.join(root, relative.endsWith("/") ? relative + "index.html" : relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".json") ? "application/json" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
    const effectOnly = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/only/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(effectOnly.status, 0, effectOnly.stderr)
    assert.match(effectOnly.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runDerivedCalculationBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 100))
try {
  await wait()
  const buttons = [...document.querySelectorAll("main button")]
  const output = document.querySelector("output")
  const cart = buttons.at(-1)
  if (document.body.dataset.variant !== "black-m" || document.body.dataset.variantRuns !== "1" || output.textContent !== "20,000" || cart.disabled) throw new Error("initial")
  buttons[0].click()
  await wait()
  if (document.body.dataset.variantRuns !== "1") throw new Error("object-is")
  buttons[1].click()
  await wait()
  if (document.body.dataset.variant !== "ivory-m" || document.body.dataset.variantRuns !== "2" || output.textContent !== "20,000" || !cart.disabled) throw new Error("ivory-medium")
  buttons[2].click()
  await wait()
  if (document.body.dataset.variant !== "ivory-s" || document.body.dataset.variantRuns !== "3" || output.textContent !== "19,000" || cart.disabled) throw new Error("ivory-small")
  document.body.dataset.derivedCalculationTest = "pass"
} catch (error) {
  document.body.dataset.derivedCalculationTest = "fail-" + error.message
}
`)
  const preferenceHtmlUrl = new URL("preference/index.html", output)
  const preferenceHtml = await readFile(preferenceHtmlUrl, "utf8")
  await writeFile(preferenceHtmlUrl, preferenceHtml.replace("</body>", '<script type="module" src="/preference-browser-test.js"></script></body>'))
  await writeFile(new URL("preference-browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 100))
const button = name => [...document.querySelectorAll("main button")].find(node => node.textContent === name)
try {
  await wait()
  const cart = document.querySelector("[data-purchase]")
  if (document.body.dataset.preferenceRuns !== "1" || cart.disabled || document.querySelector("[data-preference]").textContent !== "Black") throw new Error("initial")
  button("Black").click()
  await wait()
  if (document.body.dataset.preferenceRuns !== "1" || document.body.dataset.preferenceCleanups) throw new Error("same-state")
  button("Ivory").click()
  await wait()
  if (document.body.dataset.preferenceRuns !== "2" || document.body.dataset.preferenceCleanups !== "1" || !cart.disabled) throw new Error("changed-value")
  button("Small").click()
  await wait()
  if (document.body.dataset.preferenceRuns !== "2" || document.body.dataset.preferenceCleanups !== "1" || document.querySelector("[data-price]").textContent !== "19,000") throw new Error("unchanged-selected-value")
  button("Black").click()
  await wait()
  if (document.body.dataset.preferenceRuns !== "2" || !cart.disabled) throw new Error("unavailable-preferred-size")
  button("Medium").click()
  await wait()
  if (document.body.dataset.preferenceRuns !== "3" || document.body.dataset.preferenceCleanups !== "2" || cart.disabled) throw new Error("restored-value")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await wait()
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await wait()
  if (document.body.dataset.preferenceCleanups !== "3") throw new Error("dispose-once")
  document.body.dataset.staticCalculationTest = "pass"
} catch (error) { document.body.dataset.staticCalculationTest = "fail-" + error.message }
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const relative = request.url === "/" ? "index.html" : request.url.slice(1)
  const file = path.join(root, relative.endsWith("/") ? relative + "index.html" : relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=4000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-derived-calculation-test="pass"/)
    const preference = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=4000", "--dump-dom", `http://127.0.0.1:${port}/preference/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(preference.status, 0, preference.stderr)
    assert.match(preference.stdout, /data-static-calculation-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runMercuryDerivedBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 100))
try {
  await wait()
  const buttons = [...document.querySelectorAll("main button")]
  const revenue = document.querySelector("[data-revenue]")
  const profit = document.querySelector("[data-profit]")
  const rows = () => [...document.querySelectorAll("[data-year]")]
  const first = rows()[0]
  const second = rows()[1]
  if (document.body.dataset.totalProfit !== "462" || revenue.textContent !== "2310" || profit.textContent !== "462" || rows().length !== 2) throw new Error("initial")
  buttons[0].click()
  await wait()
  if (revenue.textContent !== "4620" || profit.textContent !== "924" || rows()[0] !== first || rows()[1] !== second) throw new Error("inputs")
  buttons[3].click()
  await wait()
  const third = rows()[2]
  if (rows().length !== 3 || rows()[0] !== first || rows()[1] !== second || !third || revenue.textContent !== "7282" || profit.textContent !== "1456") throw new Error("append")
  buttons[4].click()
  await wait()
  if (rows().length !== 2 || third.isConnected) throw new Error("remove")
  buttons[3].click()
  await wait()
  if (rows().length !== 3 || rows()[2] === third || rows()[0] !== first || rows()[1] !== second) throw new Error("restore")
  document.body.dataset.mercuryDerivedTest = "pass"
} catch (error) {
  document.body.dataset.mercuryDerivedTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const relative = request.url === "/" ? "index.html" : request.url.slice(1)
  const file = path.join(root, relative.endsWith("/") ? relative + "index.html" : relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-mercury-derived-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runConditionalEffectBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const runtimeAsset = html.match(/src="([^"]+\/kudzu\.js)"/)?.[1]
  assert.ok(runtimeAsset)
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  await wait()
  const control = action => document.querySelector('[data-action="' + action + '"]')
  if (document.body.dataset.effectLog || document.querySelector("[data-resource]")) throw new Error("hidden-mounted")
  control("count").click()
  await wait()
  if (document.body.dataset.effectLog) throw new Error("hidden-rerun")
  control("open").click()
  await wait()
  if (document.body.dataset.effectLog !== "|setup 1") throw new Error("open")
  control("count").click()
  await wait()
  if (document.body.dataset.effectLog !== "|setup 1|cleanup 1|setup 2") throw new Error("mounted-rerun")
  document.body.effectResolvers[0]("stale")
  await wait()
  if (document.querySelector("[data-result]").textContent !== "pending") throw new Error("stale-setter")
  control("close").click()
  await wait()
  if (document.body.dataset.effectLog !== "|setup 1|cleanup 1|setup 2|cleanup 2") throw new Error("close")
  control("count").click()
  await wait()
  if (document.body.dataset.effectLog !== "|setup 1|cleanup 1|setup 2|cleanup 2") throw new Error("closed-rerun")
  control("open").click()
  await wait()
  if (document.body.dataset.effectLog !== "|setup 1|cleanup 1|setup 2|cleanup 2|setup 3") throw new Error("reopen")
  const runtime = await import(${JSON.stringify(runtimeAsset)})
  runtime.unmountDom(document)
  runtime.unmountDom(document)
  await wait()
  if (document.body.dataset.effectLog !== "|setup 1|cleanup 1|setup 2|cleanup 2|setup 3|cleanup 3") throw new Error("dispose")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runKeyedEffectBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  const runtimeAsset = html.match(/src="([^"]+\/kudzu\.js)"/)?.[1]
  assert.ok(runtimeAsset)
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  throw new Error(label)
}
try {
  const control = action => document.querySelector('[data-action="' + action + '"]')
  const runtime = await import(${JSON.stringify(runtimeAsset)})
  const notifications = []
  runtime.registerListItemHook("s2", root => notifications.push(root.dataset.row))
  const errors = []
  const originalError = console.error
  console.error = error => { errors.push(String(error)); originalError(error) }
  await wait()
  let expected = "|mount OAK:true|dep Oak:old:0|mount PINE:true|dep Pine:old:0"
  if (document.body.dataset.effectLog !== expected) throw new Error("initial:" + document.body.dataset.effectLog)
  control("add").click()
  await wait()
  expected += "|mount ELM:true|dep Elm:old:0"
  if (document.body.dataset.effectLog !== expected) throw new Error("add")
  if (notifications.length) throw new Error("add-notification")
  control("reorder").click()
  await wait()
  if (document.body.dataset.effectLog !== expected) throw new Error("reorder")
  if (notifications.length) throw new Error("reorder-notification")
  control("unrelated").click()
  await wait()
  if (document.body.dataset.effectLog !== expected) throw new Error("unrelated")
  if (notifications.join() !== "1") throw new Error("changed-root-notification:" + notifications)
  const stale = document.body.rowResolvers[1]
  control("invalid").click()
  await wait()
  if (document.body.dataset.effectLog !== expected || !errors.some(error => error.includes('keyed item dependency "name" must remain a JSON-safe primitive'))) throw new Error("invalid-dependency")
  control("update").click()
  expected += "|dep-clean Oak:0"
  await waitFor(() => document.body.dataset.effectLog === expected, "async-cleanup-start")
  control("invalid").click()
  await wait()
  if (document.body.dataset.effectLog !== expected) throw new Error("invalid-during-cleanup")
  control("update").click()
  await wait()
  expected += "|dep Red oak:latest:0"
  if (document.body.dataset.effectLog !== expected) throw new Error("update:" + document.body.dataset.effectLog)
  stale("stale")
  await wait()
  if (document.querySelector("[data-result]").textContent !== "pending") throw new Error("stale-setter")
  document.body.rowResolvers[1]("fresh")
  await wait()
  if (document.querySelector("[data-result]").textContent !== "fresh") throw new Error("fresh-setter")
  control("mixed").click()
  expected += "|dep-clean Red oak:0|dep-clean Pine:0|dep-clean Elm:0|dep Red oak:latest:1|dep White pine:old:1|dep Elm:old:1"
  await waitFor(() => document.body.dataset.effectLog === expected, "mixed-dependency-complete")
  if (document.body.dataset.effectLog !== expected) throw new Error("mixed-dependency")
  control("remove-two").click()
  await wait()
  expected += "|unmount PINE|dep-clean White pine:1"
  if (document.body.dataset.effectLog !== expected) throw new Error("remove")
  control("close").click()
  await wait()
  expected += "|unmount ELM|dep-clean Elm:1|unmount OAK|dep-clean Red oak:1"
  if (document.body.dataset.effectLog !== expected) throw new Error("conditional-close:" + document.body.dataset.effectLog)
  control("open").click()
  await wait()
  expected += "|mount ELM:true|dep Elm:old:1|mount RED OAK:true|dep Red oak:latest:1"
  if (document.body.dataset.effectLog !== expected) throw new Error("conditional-open")
  control("remove-three").click()
  await wait()
  expected += "|unmount ELM|dep-clean Elm:1"
  runtime.unmountDom(document)
  runtime.unmountDom(document)
  await wait()
  expected += "|unmount RED OAK|dep-clean Red oak:1"
  if (document.body.dataset.effectLog !== expected) throw new Error("dispose:" + document.body.dataset.effectLog)
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runResourceBrowserScenarios(fixture, chrome, { setup = "", script, scenarios, virtualTime = 5000 }) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  let html = await readFile(htmlUrl, "utf8")
  if (setup) html = html.replace("</head>", `<script>${setup}</script></head>`)
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), script)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname
  const file = path.join(root, pathname === "/" ? "index.html" : path.extname(pathname) ? pathname.slice(1) : pathname.slice(1) + "/index.html")
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    for (const scenario of scenarios) {
      const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--virtual-time-budget=${virtualTime}`, "--dump-dom", `http://127.0.0.1:${port}${scenario.path}`], { encoding: "utf8", timeout: 15000 })
      assert.equal(browser.status, 0, browser.stderr)
      assert.match(browser.stdout, new RegExp(`${scenario.attribute}="${scenario.value}"`), browser.stderr)
    }
  } finally {
    server.kill()
  }
}

async function runTerminalResourceBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
globalThis.__terminalResolvers = []
globalThis.__terminalCounts = { close: 0, resume: 0, remove: 0 }
globalThis.__kTerminalOpen = () => new Promise(resolve => globalThis.__terminalResolvers.push(resolve))
globalThis.__terminalHandle = () => ({
  close() { globalThis.__terminalCounts.close += 1 },
  resume() { globalThis.__terminalCounts.resume += 1 }
})
const remove = window.removeEventListener.bind(window)
window.removeEventListener = (name, callback, options) => {
  if (name === "pagehide" || name === "pageshow") globalThis.__terminalCounts.remove += 1
  return remove(name, callback, options)
}
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const mode = new URL(location.href).searchParams.get("mode")
try {
  await waitFor(() => globalThis.__terminalResolvers.length === 1, "acquire")
  const resolve = globalThis.__terminalResolvers.shift()
  if (mode === "normal") {
    resolve(globalThis.__terminalHandle())
    await waitFor(() => document.querySelector("p").textContent === "ready", "ready")
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }))
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))
    await waitFor(() => globalThis.__terminalCounts.resume === 1, "resume")
    if (globalThis.__terminalCounts.close !== 0) throw new Error("persisted-close")
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
    await waitFor(() => globalThis.__terminalCounts.close === 1 && globalThis.__terminalCounts.remove === 2, "dispose")
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
    await new Promise(resolve => setTimeout(resolve, 50))
    if (globalThis.__terminalCounts.close !== 1 || globalThis.__terminalCounts.remove !== 2) throw new Error("repeat")
  } else {
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
    await waitFor(() => globalThis.__terminalCounts.remove === 2, "late-dispose")
    resolve(globalThis.__terminalHandle())
    await waitFor(() => globalThis.__terminalCounts.close === 1, "late-close")
    if (document.querySelector("p").textContent !== "starting") throw new Error("late-status")
  }
  document.body.dataset.terminalResourceTest = mode + "-pass"
} catch (error) {
  document.body.dataset.terminalResourceTest = mode + "-fail-" + error.message
}
`,
    scenarios: [
      { path: "/?mode=normal", attribute: "data-terminal-resource-test", value: "normal-pass" },
      { path: "/?mode=late", attribute: "data-terminal-resource-test", value: "late-pass" },
    ],
  })
}

async function runWebSocketResourceBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
class FakeSocket {
  static instances = []
  constructor(url) {
    this.url = url
    this.listeners = new Map()
    this.closeCount = 0
    FakeSocket.instances.push(this)
  }
  addEventListener(name, callback) { this.listeners.set(name, callback) }
  removeEventListener(name, callback) { if (this.listeners.get(name) === callback) this.listeners.delete(name) }
  close() { this.closeCount += 1 }
  fire(name) { this.listeners.get(name)?.() }
}
globalThis.WebSocket = FakeSocket
globalThis.__sockets = FakeSocket.instances
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 150; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => globalThis.__sockets.length === 1, "first")
  const header = document.querySelector("[data-socket-header]")
  const first = globalThis.__sockets[0]
  const staleFirstOpen = first.listeners.get("open")
  first.fire("open")
  await waitFor(() => document.querySelector("[data-socket-status]").textContent === "general: connected", "first-open")
  document.querySelector("[data-change-room]").click()
  await waitFor(() => globalThis.__sockets.length === 2 && first.closeCount === 1 && first.listeners.size === 0, "replace")
  const second = globalThis.__sockets[1]
  if (!second.url.endsWith("/rooms/support")) throw new Error("support-url")
  staleFirstOpen()
  if (document.querySelector("[data-socket-status]").textContent !== "support: connecting") throw new Error("stale-replacement")
  const staleSecondError = second.listeners.get("error")
  second.fire("open")
  await waitFor(() => document.querySelector("[data-socket-status]").textContent === "support: connected", "second-open")
  document.querySelector('a[href="/other"]').click()
  await waitFor(() => document.querySelector('[data-route="other"]') && second.closeCount === 1 && second.listeners.size === 0, "route-release")
  if (document.querySelector("[data-socket-header]") !== header) throw new Error("layout")
  staleSecondError()
  if (!document.querySelector('[data-route="other"]')) throw new Error("stale-route")
  history.back()
  await waitFor(() => document.querySelector("[data-socket-status]") && globalThis.__sockets.length === 3, "remount")
  const third = globalThis.__sockets[2]
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => third.closeCount === 1 && third.listeners.size === 0, "dispose")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (third.closeCount !== 1) throw new Error("repeat")
  document.body.dataset.websocketResourceTest = "pass"
} catch (error) {
  document.body.dataset.websocketResourceTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-websocket-resource-test", value: "pass" }],
    virtualTime: 7000,
  })
}

async function runLupinRealtimeRoomBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
globalThis.__realtime = { draws: [], cancels: 0, fetches: [] }
class FakeSocket {
  static instances = []
  constructor(url) {
    this.url = url
    this.listeners = new Map()
    this.closeCount = 0
    FakeSocket.instances.push(this)
  }
  addEventListener(name, callback) { this.listeners.set(name, callback) }
  removeEventListener(name, callback) { if (this.listeners.get(name) === callback) this.listeners.delete(name) }
  close() { this.closeCount += 1 }
  fire(name, event = {}) { this.listeners.get(name)?.(event) }
}
globalThis.WebSocket = FakeSocket
globalThis.__sockets = FakeSocket.instances
HTMLCanvasElement.prototype.getContext = () => ({
  clearRect() {},
  fillText(value) { globalThis.__realtime.draws.push(String(value)) },
})
let nextFrame = 1
const pendingFrames = new Map()
globalThis.requestAnimationFrame = callback => {
  const frame = nextFrame++
  pendingFrames.set(frame, callback)
  return frame
}
globalThis.cancelAnimationFrame = frame => {
  globalThis.__realtime.cancels += 1
  pendingFrames.delete(frame)
}
globalThis.__flushFrames = () => {
  const callbacks = [...pendingFrames.values()]
  pendingFrames.clear()
  for (const callback of callbacks) callback(performance.now())
}
globalThis.fetch = async (url, options) => {
  globalThis.__realtime.fetches.push({ url, options })
  return { ok: true }
}
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => globalThis.__sockets.length === 1, "first-socket")
  const first = globalThis.__sockets[0]
  if (!first.url.endsWith("/rooms/office")) throw new Error("socket-url")
  first.fire("open")
  await waitFor(() => document.querySelector("[data-connection]").dataset.connection === "connected", "connected")
  const retained = document.querySelector('[data-participant="player-1"]')
  first.fire("message", { data: JSON.stringify({
    room: "office",
    phase: "playing",
    participants: [
      { id: "player-1", name: "Lupin", score: 1 },
      { id: "player-2", name: "Sloth", score: 2 },
    ],
  }) })
  await waitFor(() => document.querySelectorAll("[data-participant]").length === 2 && document.querySelector("[data-connection]").textContent.includes("playing"), "snapshot")
  if (document.querySelector('[data-participant="player-1"]') !== retained) throw new Error("row-identity")
  globalThis.__flushFrames()
  await waitFor(() => globalThis.__realtime.draws.includes("2") && globalThis.__realtime.cancels >= 1, "canvas-update")
  document.querySelector("button").click()
  await waitFor(() => document.body.dataset.command === "sent" && globalThis.__realtime.fetches.length === 1, "command")
  const command = globalThis.__realtime.fetches[0]
  if (command.url !== "/commands/ready" || JSON.parse(command.options.body).room !== "office") throw new Error("command-payload")
  const staleMessage = first.listeners.get("message")
  first.fire("close")
  await waitFor(() => globalThis.__sockets.length === 2 && first.listeners.size === 0, "reconnect")
  staleMessage({ data: JSON.stringify({ room: "stale", phase: "stale", participants: [] }) })
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.querySelector("h1").textContent !== "office") throw new Error("stale-message")
  const second = globalThis.__sockets[1]
  second.fire("open")
  await waitFor(() => document.querySelector("[data-connection]").dataset.connection === "connected", "reconnected")
  const cancels = globalThis.__realtime.cancels
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => second.closeCount === 1 && second.listeners.size === 0 && globalThis.__realtime.cancels > cancels, "dispose")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (second.closeCount !== 1) throw new Error("repeat-dispose")
  document.body.dataset.lupinRealtimeTest = "pass"
} catch (error) {
  document.body.dataset.lupinRealtimeTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-lupin-realtime-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runLupinLobbyBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
const mode = new URL(location.href).searchParams.get("mode")
if (mode) {
  localStorage.setItem("lupin-mode", mode)
  localStorage.removeItem("lupin-calls")
}
class FakeSocket {
  static instances = []
  constructor(url) {
    this.url = url
    this.listeners = new Map()
    this.closeCount = 0
    FakeSocket.instances.push(this)
  }
  addEventListener(name, callback) { this.listeners.set(name, callback) }
  removeEventListener(name, callback) { if (this.listeners.get(name) === callback) this.listeners.delete(name) }
  close() { this.closeCount += 1 }
  fire(name, event = {}) { this.listeners.get(name)?.(event) }
}
globalThis.WebSocket = FakeSocket
globalThis.__sockets = FakeSocket.instances
globalThis.fetch = async (url, options) => {
  const calls = JSON.parse(localStorage.getItem("lupin-calls") ?? "[]")
  calls.push({ url, body: JSON.parse(options.body) })
  localStorage.setItem("lupin-calls", JSON.stringify(calls))
  const currentMode = localStorage.getItem("lupin-mode")
  const value = url === "/createRoom" ? { ok: true, id: "new-room" }
    : url === "/join" && currentMode === "fail" ? { ok: false, error: "이미 사용 중인 이름입니다." }
    : url === "/join" ? { ok: true, token: "new-token" }
    : { ok: true }
  return { json: async () => value }
}
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  const query = new URL(location.href).searchParams
  const mode = localStorage.getItem("lupin-mode")
  const room = query.get("room")
  if (room) {
    const calls = JSON.parse(localStorage.getItem("lupin-calls") ?? "[]")
    const expectedRoom = mode === "create" ? "new-room" : "oak"
    const expectedUrls = mode === "create" ? ["/createRoom", "/join"] : ["/enter", "/join"]
    if (room !== expectedRoom || calls.map(call => call.url).join() !== expectedUrls.join()) throw new Error("navigation-sequence")
    if (calls.at(-1).body.name !== "루팡" || calls.at(-1).body.roomId !== expectedRoom) throw new Error("join-payload")
    if (mode === "create" && (calls[0].body.roomName !== "점심방" || calls[0].body.type !== "stopwatch")) throw new Error("create-payload")
    if (localStorage.getItem("sw-tok-" + expectedRoom) !== "new-token") throw new Error("token")
    document.body.dataset.lupinLobbyTest = "pass"
  } else {
    await waitFor(() => globalThis.__sockets.length === 1, "socket")
    const socket = globalThis.__sockets[0]
    if (!socket.url.endsWith("/lobby")) throw new Error("socket-url")
    socket.fire("message", { data: JSON.stringify({ rooms: [
      { id: "oak", name: "점심 내기", type: "stopwatch", locked: false, players: 1, spectators: 0, playing: false },
      { id: "pine", name: "비밀 회의", type: "race", locked: true, players: 2, spectators: 1, playing: true },
    ] }) })
    await waitFor(() => document.querySelectorAll("[data-room]").length === 2 && !document.body.textContent.includes("아직 열린 방이 없습니다."), "rooms")
    const retained = document.querySelector('[data-room="oak"]')
    socket.fire("message", { data: JSON.stringify({ rooms: [
      { id: "oak", name: "점심 내기", type: "stopwatch", locked: false, players: 3, spectators: 0, playing: true },
      { id: "pine", name: "비밀 회의", type: "race", locked: true, players: 2, spectators: 1, playing: true },
    ] }) })
    await waitFor(() => retained.textContent.includes("3명") && retained.textContent.includes("진행 중"), "room-update")
    if (document.querySelector('[data-room="oak"]') !== retained) throw new Error("room-identity")
    if (!document.querySelector('[data-room="pine"] button').disabled) throw new Error("locked-room")
    const name = document.querySelector("#player-name")
    name.value = "루팡"
    name.dispatchEvent(new Event("input", { bubbles: true }))
    if (mode === "create") {
      document.querySelector("#room-name").value = "점심방"
      document.querySelector("form").requestSubmit()
    } else {
      retained.querySelector("button").click()
    }
    if (mode === "fail") {
      await waitFor(() => document.querySelector('[role="alert"]')?.textContent === "이미 사용 중인 이름입니다.", "join-error")
      const calls = JSON.parse(localStorage.getItem("lupin-calls") ?? "[]")
      if (calls.map(call => call.url).join() !== "/enter,/join" || location.search.includes("room=")) throw new Error("failed-join-sequence")
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
      await waitFor(() => socket.closeCount === 1 && socket.listeners.size === 0, "cleanup")
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
      await new Promise(resolve => setTimeout(resolve, 30))
      if (socket.closeCount !== 1) throw new Error("repeat-cleanup")
      document.body.dataset.lupinLobbyTest = "pass"
    }
  }
} catch (error) {
  document.body.dataset.lupinLobbyTest = "fail-" + error.message
}
`,
    scenarios: [
      { path: "/?mode=create", attribute: "data-lupin-lobby-test", value: "pass" },
      { path: "/?mode=join", attribute: "data-lupin-lobby-test", value: "pass" },
      { path: "/?mode=fail", attribute: "data-lupin-lobby-test", value: "pass" },
    ],
    virtualTime: 8000,
  })
}

async function runLupinStopwatchBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
globalThis.__stopwatch = { calls: [], cancels: 0 }
class FakeSocket {
  static instances = []
  constructor(url) {
    this.url = url
    this.listeners = new Map()
    this.closeCount = 0
    FakeSocket.instances.push(this)
  }
  addEventListener(name, callback) { this.listeners.set(name, callback) }
  removeEventListener(name, callback) { if (this.listeners.get(name) === callback) this.listeners.delete(name) }
  close() { this.closeCount += 1 }
  fire(name, event = {}) { this.listeners.get(name)?.(event) }
}
globalThis.WebSocket = FakeSocket
globalThis.__sockets = FakeSocket.instances
let nextFrame = 1
const pendingFrames = new Map()
globalThis.requestAnimationFrame = callback => {
  const frame = nextFrame++
  pendingFrames.set(frame, callback)
  return frame
}
globalThis.cancelAnimationFrame = frame => {
  globalThis.__stopwatch.cancels += 1
  pendingFrames.delete(frame)
}
globalThis.__pendingFrames = pendingFrames
globalThis.__flushFrames = () => {
  const callbacks = [...pendingFrames.values()]
  pendingFrames.clear()
  for (const callback of callbacks) callback(performance.now())
}
globalThis.fetch = async (url, options) => {
  globalThis.__stopwatch.calls.push({ url, body: JSON.parse(options.body) })
  return { ok: true }
}
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => globalThis.__sockets.length === 1, "socket")
  const first = globalThis.__sockets[0]
  if (!first.url.includes("/events?room=office&name=Lupin&role=player")) throw new Error("socket-url")
  const timerButton = [...document.querySelectorAll("button")].find(button => button.textContent === "시작")
  const resetButton = [...document.querySelectorAll("button")].find(button => button.textContent === "초기화")
  timerButton.click()
  await waitFor(() => timerButton.textContent === "스탑" && globalThis.__pendingFrames.size === 1 && globalThis.__stopwatch.calls.length === 1, "start")
  if (globalThis.__stopwatch.calls[0].url !== "/running" || globalThis.__stopwatch.calls[0].body.running !== true) throw new Error("running-command")
  await new Promise(resolve => setTimeout(resolve, 60))
  globalThis.__flushFrames()
  await waitFor(() => document.querySelector("output").textContent !== "0.00", "timer-frame")
  timerButton.click()
  await waitFor(() => timerButton.textContent === "시작" && globalThis.__stopwatch.calls.length === 2 && globalThis.__stopwatch.cancels >= 1, "record")
  const record = globalThis.__stopwatch.calls[1]
  if (record.url !== "/record" || record.body.time !== document.querySelector("output").textContent) throw new Error("record-command")
  const retained = document.querySelector('[data-user="루팡"]')
  first.fire("message", { data: JSON.stringify({
    type: "stopwatch",
    roomName: "점심 내기",
    users: [
      { name: "루팡", records: ["1.23", "2.34"], running: false, score: 12 },
      { name: "대리", records: ["3.45", "4.56"], running: false, score: 30 },
    ],
    done: true,
    losers: ["루팡"],
  }) })
  await waitFor(() => document.querySelectorAll("[data-user]").length === 2 && document.querySelector('[role="status"]')?.textContent.includes("루팡"), "snapshot")
  if (document.querySelector('[data-user="루팡"]') !== retained || !retained.textContent.includes("1.23") || !retained.textContent.includes("12")) throw new Error("scoreboard")
  resetButton.click()
  await waitFor(() => globalThis.__stopwatch.calls.length === 3, "reset")
  if (globalThis.__stopwatch.calls[2].url !== "/reset") throw new Error("reset-command")
  first.fire("close")
  await waitFor(() => globalThis.__sockets.length === 2 && first.listeners.size === 0, "reconnect")
  const second = globalThis.__sockets[1]
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => second.closeCount === 1 && second.listeners.size === 0, "dispose")
  document.body.dataset.lupinStopwatchTest = "pass"
} catch (error) {
  document.body.dataset.lupinStopwatchTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-lupin-stopwatch-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runLupinRoomSocialBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
globalThis.__social = { calls: [] }
class FakeSocket {
  static instances = []
  constructor(url) {
    this.url = url
    this.listeners = new Map()
    this.closeCount = 0
    FakeSocket.instances.push(this)
  }
  addEventListener(name, callback) { this.listeners.set(name, callback) }
  removeEventListener(name, callback) { if (this.listeners.get(name) === callback) this.listeners.delete(name) }
  close() { this.closeCount += 1 }
  fire(name, event = {}) { this.listeners.get(name)?.(event) }
}
globalThis.WebSocket = FakeSocket
globalThis.__sockets = FakeSocket.instances
globalThis.fetch = async (url, options) => {
  globalThis.__social.calls.push({ url, body: JSON.parse(options.body) })
  return { ok: true, json: async () => ({ ok: true, token: "role-token" }) }
}
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => globalThis.__sockets.length === 1, "player-socket")
  const first = globalThis.__sockets[0]
  if (!first.url.endsWith("role=player")) throw new Error("player-url")
  first.fire("message", { data: JSON.stringify({ roomName: "점심 내기", chat: [{ name: "대리", msg: "시작합니다", time: "12:00" }], spectators: ["과장"] }) })
  await waitFor(() => document.body.textContent.includes("시작합니다") && document.body.textContent.includes("과장"), "social-snapshot")
  const input = document.querySelector("#chat-message")
  input.value = "안녕하세요"
  input.dispatchEvent(new Event("input", { bubbles: true }))
  document.querySelector("form").requestSubmit()
  await waitFor(() => globalThis.__social.calls.length === 1 && input.value === "", "chat")
  if (globalThis.__social.calls[0].url !== "/chat" || globalThis.__social.calls[0].body.msg !== "안녕하세요") throw new Error("chat-command")
  const staleMessage = first.listeners.get("message")
  ;[...document.querySelectorAll("button")].find(button => button.textContent === "관전으로 전환").click()
  await waitFor(() => globalThis.__sockets.length === 2 && first.closeCount === 1 && first.listeners.size === 0, "spectator-replacement")
  const second = globalThis.__sockets[1]
  if (!second.url.endsWith("role=spectator") || globalThis.__social.calls[1].url !== "/leave") throw new Error("spectator-command")
  second.fire("message", { data: JSON.stringify({ roomName: "관전 화면", chat: [], spectators: ["Lupin"] }) })
  await waitFor(() => document.querySelector("h1").textContent === "관전 화면", "spectator-snapshot")
  staleMessage({ data: JSON.stringify({ roomName: "stale", chat: [], spectators: [] }) })
  await new Promise(resolve => setTimeout(resolve, 30))
  if (document.querySelector("h1").textContent !== "관전 화면") throw new Error("stale-player-message")
  ;[...document.querySelectorAll("button")].find(button => button.textContent === "플레이어로 참여").click()
  await waitFor(() => globalThis.__sockets.length === 3 && second.closeCount === 1 && second.listeners.size === 0, "player-replacement")
  const third = globalThis.__sockets[2]
  if (!third.url.endsWith("role=player") || globalThis.__social.calls[2].url !== "/join") throw new Error("join-command")
  if (localStorage.getItem("sw-tok-office") !== "role-token") throw new Error("join-token")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => third.closeCount === 1 && third.listeners.size === 0, "dispose")
  document.body.dataset.lupinSocialTest = "pass"
} catch (error) {
  document.body.dataset.lupinSocialTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-lupin-social-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runLupinPrivateRoomBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
const mode = new URL(location.href).searchParams.get("mode")
if (mode) {
  localStorage.setItem("private-mode", mode)
  localStorage.removeItem("private-calls")
}
globalThis.fetch = async (url, options) => {
  const calls = JSON.parse(localStorage.getItem("private-calls") ?? "[]")
  const body = JSON.parse(options.body)
  calls.push({ url, body })
  localStorage.setItem("private-calls", JSON.stringify(calls))
  const retry = localStorage.getItem("private-mode") === "player" && url === "/enter" && calls.filter(call => call.url === "/enter").length === 1
  return { json: async () => retry ? { ok: false, error: "비밀번호가 일치하지 않습니다." } : url === "/join" ? { ok: true, token: "private-token" } : { ok: true } }
}
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  const query = new URL(location.href).searchParams
  const room = query.get("room")
  const mode = localStorage.getItem("private-mode")
  if (room) {
    const calls = JSON.parse(localStorage.getItem("private-calls") ?? "[]")
    const expected = mode === "player" ? "/enter,/enter,/join" : "/enter"
    if (room !== "secret" || query.get("role") !== mode || calls.map(call => call.url).join() !== expected) throw new Error("private-sequence")
    if (!calls.every(call => call.body.roomId === "secret") || calls[0].body.password !== "wrong") throw new Error("private-payload")
    if (mode === "player" && localStorage.getItem("sw-tok-secret") !== "private-token") throw new Error("private-token")
    if (mode === "spectator" && localStorage.getItem("sw-tok-secret")) throw new Error("spectator-token")
    document.body.dataset.lupinPrivateTest = "pass"
  } else {
    const name = document.querySelector("#private-name")
    name.value = "루팡"
    name.dispatchEvent(new Event("input", { bubbles: true }))
    const action = [...document.querySelectorAll('[data-room="secret"] button')].find(button => button.textContent === (mode === "player" ? "플레이" : "관전"))
    action.click()
    await waitFor(() => document.querySelector('[role="dialog"]'), "dialog")
    const password = document.querySelector("#room-password")
    password.value = "wrong"
    password.dispatchEvent(new Event("input", { bubbles: true }))
    document.querySelector('[role="dialog"] form').requestSubmit()
    if (mode === "player") {
      await waitFor(() => document.querySelector('[role="alert"]')?.textContent.includes("일치하지"), "password-error")
      password.value = "secret-value"
      password.dispatchEvent(new Event("input", { bubbles: true }))
      document.querySelector('[role="dialog"] form').requestSubmit()
    }
  }
} catch (error) {
  document.body.dataset.lupinPrivateTest = "fail-" + error.message
}
`,
    scenarios: [
      { path: "/?mode=player", attribute: "data-lupin-private-test", value: "pass" },
      { path: "/?mode=spectator", attribute: "data-lupin-private-test", value: "pass" },
    ],
    virtualTime: 8000,
  })
}

async function runLupinGameCapabilityBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
globalThis.__game = { calls: [], draws: [], cancels: 0 }
class FakeSocket {
  static instances = []
  constructor(url) {
    this.url = url
    this.listeners = new Map()
    this.closeCount = 0
    FakeSocket.instances.push(this)
  }
  addEventListener(name, callback) { this.listeners.set(name, callback) }
  removeEventListener(name, callback) { if (this.listeners.get(name) === callback) this.listeners.delete(name) }
  close() { this.closeCount += 1 }
  fire(name, event = {}) { this.listeners.get(name)?.(event) }
}
globalThis.WebSocket = FakeSocket
globalThis.__sockets = FakeSocket.instances
let nextFrame = 1
const pendingFrames = new Map()
globalThis.requestAnimationFrame = callback => {
  const frame = nextFrame++
  pendingFrames.set(frame, callback)
  return frame
}
globalThis.cancelAnimationFrame = frame => {
  globalThis.__game.cancels += 1
  pendingFrames.delete(frame)
}
globalThis.__flushFrames = () => {
  const callbacks = [...pendingFrames.values()]
  pendingFrames.clear()
  for (const callback of callbacks) callback(performance.now())
}
HTMLCanvasElement.prototype.getContext = () => ({
  fillStyle: "#000",
  fillRect(x, y, width, height) { globalThis.__game.draws.push([x, y, width, height, this.fillStyle]) },
})
HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 10, top: 20 })
HTMLCanvasElement.prototype.setPointerCapture = pointerId => { globalThis.__game.captured = pointerId }
HTMLCanvasElement.prototype.releasePointerCapture = pointerId => { globalThis.__game.released = pointerId }
Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async value => { globalThis.__game.copied = value } } })
globalThis.prompt = (label, value) => { globalThis.__game.prompted = [label, value]; return value }
globalThis.fetch = async (url, options) => {
  globalThis.__game.calls.push({ url, body: JSON.parse(options.body) })
  return { ok: true, json: async () => ({ word: "회의" }) }
}
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 200; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => globalThis.__sockets.length === 1 && document.querySelector('[role="status"]')?.textContent.includes("회의"), "mount")
  const first = globalThis.__sockets[0]
  if (globalThis.__game.calls[0].url !== "/drawInfo") throw new Error("private-api")
  first.fire("message", { data: JSON.stringify({ phase: "playing", players: [{ id: "p1", name: "루팡", x: 30, y: 40, score: 7 }] }) })
  await waitFor(() => document.querySelector('[data-player="p1"]')?.textContent.includes("7") && document.querySelector("[data-phase]").dataset.phase === "playing", "snapshot")
  globalThis.__flushFrames()
  if (!globalThis.__game.draws.some(draw => draw[0] === 30 && draw[1] === 40 && draw[2] === 4)) throw new Error("frame-draw")
  first.fire("message", { data: JSON.stringify({ e: "draw", seg: { x: 11, y: 12, color: "#f00" } }) })
  if (!globalThis.__game.draws.some(draw => draw[0] === 11 && draw[1] === 12 && draw[4] === "#f00")) throw new Error("delta-draw")
  const answer = document.querySelector("#game-answer")
  answer.focus()
  answer.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }))
  answer.value = "ㅎ"
  answer.dispatchEvent(new Event("input", { bubbles: true }))
  document.querySelector("form").requestSubmit()
  await new Promise(resolve => setTimeout(resolve, 30))
  if (globalThis.__game.calls.length !== 1) throw new Error("ime-premature-submit")
  answer.value = "회의"
  answer.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }))
  await new Promise(resolve => setTimeout(resolve, 30))
  document.querySelector("form").requestSubmit()
  await waitFor(() => globalThis.__game.calls.length === 2 && answer.value === "", "ime-submit")
  if (globalThis.__game.calls[1].url !== "/answer" || globalThis.__game.calls[1].body.answer !== "회의") throw new Error("ime-payload")
  if (answer.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true }))) throw new Error("paste-guard")
  if (answer.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true }))) throw new Error("drop-guard")
  document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: String.fromCharCode(96) }))
  await waitFor(() => document.querySelector('[aria-label="화면 숨기기"]') && document.title === "회의록", "panic-shortcut")
  document.querySelector('[aria-label="화면 숨기기"] button').click()
  await waitFor(() => !document.querySelector('[aria-label="화면 숨기기"]') && document.title === "Kudzu", "panic-restore")
  const copy = [...document.querySelectorAll("button")].find(button => button.textContent === "초대 링크 복사")
  copy.click()
  await waitFor(() => globalThis.__game.copied === location.href && [...document.querySelectorAll('[role="status"]')].some(node => node.textContent === "링크 복사됨"), "clipboard")
  navigator.clipboard.writeText = async () => { throw new Error("denied") }
  copy.click()
  await waitFor(() => globalThis.__game.prompted?.[0] === "링크 복사" && [...document.querySelectorAll('[role="status"]')].some(node => node.textContent === "직접 복사"), "clipboard-fallback")
  const canvas = document.querySelector("canvas")
  canvas.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7 }))
  canvas.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, buttons: 1, clientX: 25, clientY: 38 }))
  canvas.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowLeft" }))
  canvas.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 7 }))
  await waitFor(() => globalThis.__game.calls.length === 4, "input-commands")
  const draw = globalThis.__game.calls[2]
  const key = globalThis.__game.calls[3]
  if (draw.url !== "/draw" || draw.body.seg.x !== 15 || draw.body.seg.y !== 18) throw new Error("pointer-command")
  if (key.url !== "/input" || key.body.key !== "ArrowLeft") throw new Error("keyboard-command")
  if (globalThis.__game.captured !== 7 || globalThis.__game.released !== 7) throw new Error("pointer-capture")
  const staleMessage = first.listeners.get("message")
  first.fire("close")
  await waitFor(() => globalThis.__sockets.length === 2 && first.listeners.size === 0, "reconnect")
  staleMessage({ data: JSON.stringify({ phase: "stale", players: [] }) })
  await new Promise(resolve => setTimeout(resolve, 30))
  if (document.querySelector("[data-phase]").dataset.phase !== "playing") throw new Error("stale-message")
  const second = globalThis.__sockets[1]
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => second.closeCount === 1 && second.listeners.size === 0 && globalThis.__game.cancels === 1, "dispose")
  document.body.dataset.lupinGameCapabilityTest = "pass"
} catch (error) {
  document.body.dataset.lupinGameCapabilityTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-lupin-game-capability-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runPackageEffectBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => document.body.dataset.effectPackage?.startsWith("setup:5.9."), "setup")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.effectPackage?.startsWith("cleanup:5.9."), "cleanup")
  const cleanup = document.body.dataset.effectPackage
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.body.dataset.effectPackage !== cleanup) throw new Error("repeat")
  document.body.dataset.packageEffectTest = "pass"
} catch (error) {
  document.body.dataset.packageEffectTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-package-effect-test", value: "pass" }],
  })
}

async function runExternalUiPackageBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => document.querySelector("[data-typed-message]")?.textContent === "Alpha" && document.body.dataset.externalUiMounts === "1", "initial-mount")
  document.querySelector("[data-update-message]").click()
  await waitFor(() => document.querySelector("[data-typed-message]")?.textContent === "Beta" && document.body.dataset.externalUiMounts === "2" && document.body.dataset.externalUiDisposals === "1", "dependency-replacement")
  document.querySelector("[data-toggle-message]").click()
  await waitFor(() => !document.querySelector("[data-typed-message]") && document.body.dataset.externalUiDisposals === "2", "conditional-disposal")
  document.querySelector("[data-toggle-message]").click()
  await waitFor(() => document.querySelector("[data-typed-message]")?.textContent === "Beta" && document.body.dataset.externalUiMounts === "3", "conditional-remount")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.externalUiDisposals === "3", "document-disposal")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.body.dataset.externalUiDisposals !== "3") throw new Error("repeat-disposal")
  document.body.dataset.externalUiPackageTest = "pass"
} catch (error) {
  document.body.dataset.externalUiPackageTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-external-ui-package-test", value: "pass" }],
  })
}

async function runCodeMirrorEditorBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "Alpha" && document.body.dataset.editorMounts === "1", "initial-mount")
  const editor = document.querySelector(".cm-editor")
  const content = document.querySelector(".cm-content")
  if (content.getAttribute("aria-label") !== "Markdown editor") throw new Error("accessible-name")
  document.querySelector("[data-update-editor]").click()
  await waitFor(() => content.textContent === "Beta" && document.querySelector("[data-editor-value]").textContent === "Beta", "application-update")
  if (document.querySelector(".cm-editor") !== editor || document.body.dataset.editorMounts !== "1") throw new Error("retained-update")
  content.focus()
  document.execCommand("selectAll")
  document.execCommand("insertText", false, "Gamma")
  await waitFor(() => document.querySelector("[data-editor-value]").textContent === "Gamma", "editor-update")
  if (document.querySelector(".cm-editor") !== editor || document.activeElement !== content) throw new Error("editor-identity")
  document.querySelector("[data-fail-editor]").click()
  await waitFor(() => document.querySelector('[role="alert"]'), "update-error")
  if (content.textContent !== "Gamma" || document.querySelector(".cm-editor") !== editor) throw new Error("error-retention")
  document.querySelector("[data-update-editor]").click()
  await waitFor(() => content.textContent === "Beta" && !document.querySelector('[role="alert"]'), "error-recovery")
  document.querySelector("[data-toggle-editor]").click()
  await waitFor(() => !document.querySelector(".cm-editor") && document.body.dataset.editorDisposals === "1", "conditional-disposal")
  document.querySelector("[data-toggle-editor]").click()
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "Alpha" && document.body.dataset.editorMounts === "2", "conditional-remount")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.editorDisposals === "2", "document-disposal")
  document.body.dataset.codeMirrorEditorTest = "pass"
} catch (error) {
  document.body.dataset.codeMirrorEditorTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-code-mirror-editor-test", value: "pass" }],
    virtualTime: 6000,
  })
}

async function runLazyCodeMirrorBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 150; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const chunkRequests = () => performance.getEntriesByType("resource").filter(entry => entry.name.includes("/chunks/") && entry.name.endsWith(".js")).length
try {
  if (chunkRequests() !== 0 || document.querySelector(".cm-editor")) throw new Error("eager-load")
  document.querySelector("[data-toggle-lazy-editor]").click()
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "Lazy editor" && document.body.dataset.lazyEditorMounts === "1" && !document.querySelector('[role="alert"]'), "lazy-mount")
  if (chunkRequests() !== 1) throw new Error("lazy-request")
  document.querySelector("[data-toggle-lazy-editor]").click()
  await waitFor(() => !document.querySelector(".cm-editor") && document.body.dataset.lazyEditorDisposals === "1", "owner-cleanup")
  document.querySelector("[data-toggle-lazy-editor]").click()
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "Lazy editor" && document.body.dataset.lazyEditorMounts === "2", "cached-remount")
  if (chunkRequests() !== 1) throw new Error("duplicate-load")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.lazyEditorDisposals === "2", "document-cleanup")
  document.body.dataset.lazyCodeMirrorTest = "pass"
} catch (error) {
  document.body.dataset.lazyCodeMirrorTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-lazy-code-mirror-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runLazyCodeMirrorEditorBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 150; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const chunkRequests = () => performance.getEntriesByType("resource").filter(entry => entry.name.includes("/chunks/") && entry.name.endsWith(".js")).length
try {
  if (chunkRequests() !== 0 || document.querySelector(".cm-editor")) throw new Error("eager-load")
  document.querySelector("[data-toggle-lazy-editor]").click()
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "Alpha" && document.body.dataset.lazyEditorMounts === "1", "lazy-mount")
  if (chunkRequests() !== 1) throw new Error("lazy-request")
  const editor = document.querySelector(".cm-editor")
  const content = document.querySelector(".cm-content")
  if (content.getAttribute("aria-label") !== "Markdown editor") throw new Error("accessible-name")
  document.querySelector("[data-update-lazy-editor]").click()
  await waitFor(() => content.textContent === "Beta" && document.querySelector("[data-lazy-editor-value]").textContent === "Beta", "application-update")
  if (document.querySelector(".cm-editor") !== editor || document.body.dataset.lazyEditorMounts !== "1") throw new Error("retained-update")
  content.focus()
  document.execCommand("selectAll")
  document.execCommand("insertText", false, "Gamma")
  await waitFor(() => document.querySelector("[data-lazy-editor-value]").textContent === "Gamma", "editor-update")
  document.querySelector("[data-fail-lazy-editor]").click()
  await waitFor(() => document.querySelector('[role="alert"]'), "update-error")
  if (content.textContent !== "Gamma" || document.querySelector(".cm-editor") !== editor) throw new Error("error-retention")
  document.querySelector("[data-update-lazy-editor]").click()
  await waitFor(() => content.textContent === "Beta" && !document.querySelector('[role="alert"]'), "error-recovery")
  document.querySelector("[data-toggle-lazy-editor]").click()
  await waitFor(() => !document.querySelector(".cm-editor") && document.body.dataset.lazyEditorDisposals === "1", "conditional-disposal")
  document.querySelector("[data-toggle-lazy-editor]").click()
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "Alpha" && document.body.dataset.lazyEditorMounts === "2", "conditional-remount")
  if (document.querySelector(".cm-editor") === editor || chunkRequests() !== 1) throw new Error("cached-fresh-remount")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.lazyEditorDisposals === "2", "document-disposal")
  document.body.dataset.lazyCodeMirrorEditorTest = "pass"
} catch (error) {
  document.body.dataset.lazyCodeMirrorEditorTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-lazy-code-mirror-editor-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runSharedLazyCodeMirrorBrowserTest(fixture, chrome, sharedChunk) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 150; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const chunkRequests = () => performance.getEntriesByType("resource").filter(entry => new URL(entry.name).pathname === ${JSON.stringify(sharedChunk)}).length
try {
  if (chunkRequests() !== 0 || document.querySelector(".cm-editor")) throw new Error("eager-load")
  document.querySelector("[data-toggle-shared-editor]").click()
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "First editor" && document.body.dataset.sharedLazyMounts === "1", "first-owner-mount")
  if (chunkRequests() !== 1) throw new Error("first-owner-request")
  document.querySelector("[data-toggle-shared-editor]").click()
  await waitFor(() => !document.querySelector(".cm-editor") && document.body.dataset.sharedLazyDisposals === "1", "first-owner-disposal")
  document.querySelector("[data-second-page]").click()
  await waitFor(() => document.querySelector('[data-shared-lazy-page="second"]'), "second-route")
  if (chunkRequests() !== 1 || document.querySelector(".cm-editor")) throw new Error("route-prefetch")
  document.querySelector("[data-toggle-shared-editor]").click()
  await waitFor(() => document.querySelector(".cm-content")?.textContent === "Second editor" && document.body.dataset.sharedLazyMounts === "2", "second-owner-mount")
  if (chunkRequests() !== 1) throw new Error("duplicate-fetch")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.sharedLazyDisposals === "2", "document-disposal")
  document.body.dataset.sharedLazyCodeMirrorTest = "pass"
} catch (error) {
  document.body.dataset.sharedLazyCodeMirrorTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-shared-lazy-code-mirror-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runChartJsLifecycleBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 150; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const route = name => document.querySelector('[data-route="' + name + '"]')
try {
  await waitFor(() => document.querySelector("[data-chart]")?.dataset.value === "3" && document.body.dataset.chartMounts === "1", "initial-mount")
  const first = document.querySelector("[data-chart]")
  const firstId = first.dataset.chartId
  if (first.getAttribute("role") !== "img" || first.getAttribute("aria-label") !== "Team activity doughnut chart") throw new Error("accessibility")
  document.querySelector("[data-update-chart]").click()
  await waitFor(() => first.dataset.value === "4" && document.querySelector("[data-chart-value]").textContent === "4", "data-update")
  if (document.querySelector("[data-chart]") !== first || first.dataset.chartId !== firstId || document.body.dataset.chartMounts !== "1") throw new Error("retained-instance")
  window.dispatchEvent(new Event("resize"))
  await waitFor(() => first.dataset.resizes === "1", "resize")
  document.querySelector("[data-plain-link]").click()
  await waitFor(() => route("plain") && document.body.dataset.chartDisposals === "1", "route-disposal")
  const resizes = first.dataset.resizes
  window.dispatchEvent(new Event("resize"))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (first.dataset.resizes !== resizes || first.dataset.disposed !== "true") throw new Error("listener-cleanup")
  document.querySelector("[data-chart-link]").click()
  await waitFor(() => route("chart") && document.querySelector("[data-chart]")?.dataset.value === "3" && document.body.dataset.chartMounts === "2", "route-remount")
  if (document.querySelector("[data-chart]") === first) throw new Error("fresh-instance")
  document.querySelector("[data-plain-link]").click()
  await waitFor(() => route("plain") && document.body.dataset.chartDisposals === "2", "second-disposal")
  document.body.dataset.chartJsLifecycleTest = "pass"
} catch (error) {
  document.body.dataset.chartJsLifecycleTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-chart-js-lifecycle-test", value: "pass" }],
    virtualTime: 8000,
  })
}

async function runGsapLifecycleBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    setup: `
const reducedMotion = new URLSearchParams(location.search).has("reduced")
window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 16)
window.cancelAnimationFrame = clearTimeout
window.matchMedia = query => ({
  matches: reducedMotion && query === "(prefers-reduced-motion: reduce)",
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent() { return false },
})
`,
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 150; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const reduced = new URLSearchParams(location.search).has("reduced")
const route = name => document.querySelector('[data-route="' + name + '"]')
try {
  await waitFor(() => document.querySelector("[data-hero]")?.dataset.animationMode === (reduced ? "reduced" : "animated") && document.body.dataset.gsapMounts === "1", "initial-mount")
  const first = document.querySelector("[data-hero]")
  const targets = [...first.querySelectorAll("[data-reveal]")]
  if (reduced) {
    await waitFor(() => targets.every(target => getComputedStyle(target).opacity === "1" && getComputedStyle(target).visibility === "visible"), "visible-presentation")
    if (targets.some(target => target.style.opacity || target.style.transform || target.style.visibility)) throw new Error("reduced-motion-static")
    document.body.dataset.gsapLifecycleTest = "pass-reduced"
  } else {
    await waitFor(() => targets.every(target => getComputedStyle(target).opacity === "1" && getComputedStyle(target).visibility === "visible"), "animated-presentation")
    document.querySelector("[data-change-animation]").click()
    await waitFor(() => first.dataset.animationOffset === "24" && document.body.dataset.gsapMounts === "2" && document.body.dataset.gsapDisposals === "1", "dependency-replacement")
    if (document.querySelector("[data-hero]") !== first) throw new Error("dependency-identity")
    document.querySelector("[data-toggle-hero]").click()
    await waitFor(() => !document.querySelector("[data-hero]") && document.body.dataset.gsapDisposals === "2", "conditional-disposal")
    document.querySelector("[data-toggle-hero]").click()
    await waitFor(() => document.querySelector("[data-hero]")?.dataset.animationOffset === "18" && document.body.dataset.gsapMounts === "3", "conditional-remount")
    if (document.querySelector("[data-hero]") === first) throw new Error("fresh-conditional-remount")
    document.querySelector("[data-plain-link]").click()
    await waitFor(() => route("plain") && document.body.dataset.gsapDisposals === "3", "route-disposal")
    document.querySelector("[data-animation-link]").click()
    await waitFor(() => route("animation") && document.querySelector("[data-hero]")?.dataset.animationOffset === "18" && document.body.dataset.gsapMounts === "4", "route-remount")
    document.body.dataset.gsapLifecycleTest = "pass"
  }
} catch (error) {
  document.body.dataset.gsapLifecycleTest = "fail-" + error.message
}
`,
    scenarios: [
      { path: "/", attribute: "data-gsap-lifecycle-test", value: "pass" },
      { path: "/?reduced", attribute: "data-gsap-lifecycle-test", value: "pass-reduced" },
    ],
    virtualTime: 8000,
  })
}

async function runSortableJsLifecycleBrowserTest(fixture, chrome) {
  await runResourceBrowserScenarios(fixture, chrome, {
    script: `
const waitFor = async (test, label) => {
  for (let index = 0; index < 150; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
const rows = () => [...document.querySelectorAll("[data-card-id]")]
const order = () => rows().map(row => row.dataset.cardId).join(",")
try {
  await waitFor(() => order() === "a,b,c", "initial-order")
  const [alpha, beta, gamma] = rows()
  const draft = alpha.querySelector("[data-card-draft]")
  draft.value = "Private alpha"
  const keyboard = document.querySelector("[data-keyboard-reorder]")
  keyboard.focus()
  keyboard.click()
  await waitFor(() => order() === "c,a,b" && document.querySelector("[data-sort-status]").textContent === "Order updated by keyboard", "keyboard-reorder")
  if (document.body.dataset.sortableMounts || rows()[1] !== alpha || alpha.querySelector("[data-card-draft]") !== draft || draft.value !== "Private alpha" || document.activeElement !== keyboard) throw new Error("keyboard-identity")
  document.querySelector("[data-reset-order]").click()
  await waitFor(() => order() === "a,b,c" && document.querySelector("[data-sort-status]").textContent === "Order reset", "reset")
  if (rows()[0] !== alpha || rows()[1] !== beta || rows()[2] !== gamma) throw new Error("reset-identity")
  document.querySelector("[data-toggle-sorting]").click()
  await waitFor(() => document.body.dataset.sortableMounts === "1" && typeof globalThis.__sortableEnd === "function", "package-mount")
  const list = document.querySelector("[data-sortable-grid]")
  list.append(alpha)
  globalThis.__sortableEnd({ item: alpha, from: list, oldIndex: 0, newIndex: 2 })
  await waitFor(() => order() === "b,c,a" && document.querySelector("[data-sort-status]").textContent === "Order updated", "drag-reorder")
  if (rows()[0] !== beta || rows()[1] !== gamma || rows()[2] !== alpha || alpha.querySelector("[data-card-draft]") !== draft || draft.value !== "Private alpha") throw new Error("drag-identity")
  document.querySelector("[data-keyboard-reorder]").click()
  await waitFor(() => order() === "a,b,c", "keyboard-equivalent")
  delete alpha.dataset.cardId
  list.append(alpha)
  globalThis.__sortableEnd({ item: alpha, from: list, oldIndex: 0, newIndex: 2 })
  alpha.dataset.cardId = "a"
  await waitFor(() => order() === "a,b,c" && document.querySelector("[data-sort-status]").textContent === "Reorder failed; original order restored", "failure-recovery")
  if (document.querySelector(".sortable-ghost,.sortable-chosen,.sortable-drag")) throw new Error("drag-artifact")
  document.querySelector("[data-toggle-board]").click()
  await waitFor(() => !document.querySelector("[data-sortable-grid]") && document.body.dataset.sortableDisposals === "1" && !globalThis.__sortableEnd, "conditional-disposal")
  document.querySelector("[data-toggle-board]").click()
  await waitFor(() => order() === "a,b,c", "conditional-remount")
  if (rows()[0] === alpha) throw new Error("fresh-remount")
  document.querySelector("[data-toggle-sorting]").click()
  await waitFor(() => document.body.dataset.sortableMounts === "2", "second-mount")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await waitFor(() => document.body.dataset.sortableDisposals === "2", "document-disposal")
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }))
  await new Promise(resolve => setTimeout(resolve, 50))
  if (document.body.dataset.sortableDisposals !== "2") throw new Error("repeat-disposal")
  document.body.dataset.sortableJsLifecycleTest = "pass"
} catch (error) {
  document.body.dataset.sortableJsLifecycleTest = "fail-" + error.message
}
`,
    scenarios: [{ path: "/", attribute: "data-sortable-js-lifecycle-test", value: "pass" }],
    virtualTime: 9000,
  })
}

async function runNativeBubblingBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  await wait()
  document.querySelector("#focus-ref").click()
  await wait()
  if (document.activeElement?.id !== "focus-target" || document.body.dataset.ref !== "focus-target") throw new Error("object-ref")
  document.querySelector("#browser-globals").click()
  await wait()
  if (localStorage.getItem("native-global") !== "ready" || document.body.dataset.browserGlobals !== "0:function") throw new Error("browser-globals")
  if (document.querySelector("#object-state").textContent !== "28° Warm" || document.querySelector("#object-state").children.length) throw new Error("object-state-initial")
  if (document.querySelector("#object-cell").textContent !== "WARM" || document.querySelector("#object-option").textContent !== "Warm" || document.querySelector("#object-svg").textContent !== "28" || document.querySelector("#object-svg-path").getAttribute("stroke-width") !== "2" || document.querySelector("#object-svg-path").getAttribute("fill-rule") !== "evenodd" || document.querySelector("#object-condition").textContent !== "warm") throw new Error("object-context-initial")
  document.querySelector("#hide-object").click()
  await wait()
  if (document.querySelector("#object-condition") || document.querySelector("#object-state").textContent !== "0° Idle") throw new Error("object-condition-unmount")
  document.querySelector("#update-object").click()
  await wait()
  if (document.querySelector("#object-state").textContent !== "21° Cool" || document.querySelector("#object-state").children.length) throw new Error("object-state-update")
  if (document.querySelector("#object-cell").textContent !== "COOL" || document.querySelector("#object-option").textContent !== "Cool" || document.querySelector("#object-svg").textContent !== "21" || document.querySelector("#object-svg-path").getAttribute("stroke-width") !== "1.5" || document.querySelector("#object-condition").textContent !== "cool") throw new Error("object-context-update")
  let lateListenerCalled = false
  document.querySelector("#controls").addEventListener("click", () => { lateListenerCalled = true })
  document.querySelector("#controls").click()
  await wait()
  if (document.body.dataset.controls !== "controls" || document.body.dataset.order || location.hash || lateListenerCalled) throw new Error("event-controls")
  document.querySelector("#inner").click()
  await wait()
  if (document.body.dataset.order !== "inner,parent" || document.querySelector("#parent")) throw new Error("snapshot-order-currentTarget")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}

`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const file = path.join(root, request.url === "/" ? "index.html" : request.url.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runDynamicBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("posts/oak/index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/newsletter/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  await wait()
  if (document.querySelector("article strong").textContent !== "Oak body") throw new Error("raw-html")
  if (document.querySelector("[data-mounted]").textContent !== "Oak") throw new Error("mount-effect-props")
  document.querySelector("button").click()
  await wait()
  if (document.querySelector("button").textContent !== "Saved" || document.body.dataset.saved !== "Oak") throw new Error("dynamic-props")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}

`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const relative = request.url.replace(/^\\/newsletter\\/?/, "") || "index.html"
  const file = path.join(root, relative.endsWith("/") ? relative + "index.html" : relative)
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/newsletter/posts/oak/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runSearchParamBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", '<script type="module" src="/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  const expected = "vine leaf||null|first|/oak"
  await waitFor(() => document.body.dataset.effectQuery === expected, "effect")
  const main = document.querySelector("main")
  if (main.dataset.query !== "vine leaf" || main.dataset.empty !== "" || main.hasAttribute("data-missing") || main.dataset.encoded !== "/oak") throw new Error("attributes")
  if (document.querySelector("[data-query-text]").textContent !== "vine leaf" || document.querySelector("[data-empty-text]").textContent !== "" || document.querySelector("[data-missing-text]").textContent !== "" || document.querySelector("[data-duplicate-text]").textContent !== "first" || document.querySelector("[data-encoded-text]").textContent !== "/oak") throw new Error("text")
  if (document.querySelector("[data-next]").getAttribute("href") !== "/?q=next") throw new Error("link")
  document.querySelector("button").click()
  await waitFor(() => document.body.dataset.eventQuery === expected, "event")
  const initialHistory = history.length
  document.querySelector("[data-push]").click()
  await waitFor(() => document.querySelector("[data-query-text]").textContent === "pushed", "push")
  if (location.search !== "?q=pushed&empty=&dup=first&dup=second&encoded=%2Foak" || history.length !== initialHistory + 1) throw new Error("push-history")
  document.querySelector("[data-replace]").click()
  await waitFor(() => document.querySelector("[data-query-text]").textContent === "replaced", "replace")
  if (location.search !== "?q=replaced&dup=first&dup=second&encoded=%2Foak" || history.length !== initialHistory + 1 || document.querySelector("[data-empty-text]").textContent !== "") throw new Error("replace-history")
  history.back()
  await waitFor(() => document.querySelector("[data-query-text]").textContent === "vine leaf", "popstate")
  document.body.dataset.searchParamTest = "pass"
} catch (error) {
  document.body.dataset.searchParamTest = "fail-" + error.message
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const query = "?q=vine+leaf&empty=&dup=first&dup=second&encoded=%2Foak"
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/${query}`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-search-param-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runSearchCoercionBrowserTest(fixture, chrome, { attribute = "page", fallback = "1", marker = "searchCoercionTest", name = "page", query = "4" } = {}) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const htmlUrl = new URL("index.html", output)
  const html = await readFile(htmlUrl, "utf8")
  await writeFile(htmlUrl, html.replace("</body>", `<script type="module">
const waitFor = async (test, label) => {
  for (let index = 0; index < 100; index++) {
    if (test()) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(label)
}
try {
  await waitFor(() => document.querySelector("main").dataset[${JSON.stringify(attribute)}] === ${JSON.stringify(query)} && document.querySelector("output").textContent === ${JSON.stringify(query)}, "query")
  history.pushState(null, "", "/")
  dispatchEvent(new PopStateEvent("popstate"))
  await waitFor(() => document.querySelector("main").dataset[${JSON.stringify(attribute)}] === ${JSON.stringify(fallback)} && document.querySelector("output").textContent === ${JSON.stringify(fallback)}, "fallback")
  document.body.dataset[${JSON.stringify(marker)}] = "pass"
} catch (error) {
  document.body.dataset[${JSON.stringify(marker)}] = "fail-" + error.message
}
</script></body>`))
  const port = nextBrowserPort()
  const server = spawn(process.execPath, ["-e", `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname.slice(1))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/?${encodeURIComponent(name)}=${encodeURIComponent(query)}`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, new RegExp(`data-${marker.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}="pass"`))
  } finally {
    server.kill()
  }
}

async function runNavigateBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const script = '<script type="module" src="/app/browser-test.js"></script>'
  for (const path of ["index.html", "items/oak/index.html"]) {
    const url = new URL(path, output)
    await writeFile(url, (await readFile(url, "utf8")).replace("</body>", `${script}</body>`))
  }
  await writeFile(new URL("browser-test.js", output), `
if (location.pathname === "/app/items/oak") {
  if (location.search === "?view=full" && location.hash === "#details") document.body.dataset.navigateTest = "pass"
} else {
  document.querySelector("[data-open]").click()
}
`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2])
http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost")
  const relative = url.pathname.replace(/^\\/app\\/?/, "")
  const file = path.join(root, relative && path.extname(relative) ? relative : path.join(relative, "index.html"))
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=5000", "--dump-dom", `http://127.0.0.1:${port}/app/`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-navigate-test="pass"/)
  } finally {
    server.kill()
  }
}

async function runRuntimeParamsBrowserTest(fixture, chrome) {
  const output = new URL("./dist/", `${fixture.href}/`)
  const fallbackUrl = new URL("orgs/[org]/items/[id]/index.html", output)
  const html = await readFile(fallbackUrl, "utf8")
  await writeFile(fallbackUrl, html.replace("</body>", '<script type="module" src="/포털/browser-test.js"></script></body>'))
  await writeFile(new URL("browser-test.js", output), `
const wait = () => new Promise(resolve => setTimeout(resolve, 50))
try {
  await wait()
  const main = document.querySelector("main")
  const id = "550e8400-e29b-41d4-a716-446655440000"
  if (main.dataset.org !== "acme" || main.dataset.id !== id) throw new Error("attributes")
  if (main.querySelector("h1").textContent !== "acme" || main.querySelector("[data-child]").textContent !== id) throw new Error("direct-text")
  if (main.querySelector("[data-derived]").textContent !== "Item " + id + " in acme") throw new Error("derived-text")
  if (main.querySelector("[data-edit]").getAttribute("href") !== "/포털/orgs/acme/items/" + id + "/edit") throw new Error("href")
  if (main.querySelector("[data-status]").textContent !== "acme/" + id || document.body.dataset.effectParams !== "acme:" + id) throw new Error("effect")
  main.querySelector("button").click()
  await wait()
  if (document.body.dataset.eventParams !== "acme:" + id) throw new Error("event")
  document.body.dataset.browserTest = "pass"
} catch (error) {
  document.body.dataset.browserTest = "fail-" + error.message
}

`)
  const port = nextBrowserPort()
  const serverSource = `
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const root = process.argv[1], port = Number(process.argv[2]), fallback = path.join(root, "orgs/[org]/items/[id]/index.html")
http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname)
  let relative = pathname.replace(/^\\/포털\\/?/, "") || "index.html"
  let file = path.join(root, relative.endsWith("/") ? relative + "index.html" : relative)
  if (!fs.existsSync(file) && /^orgs\\/[^/]+\\/items\\/[^/]+$/.test(relative)) file = fallback
  response.setHeader("content-type", file.endsWith(".js") ? "text/javascript" : "text/html")
  fs.createReadStream(file).on("error", () => { response.statusCode = 404; response.end() }).pipe(response)
}).listen(port, "127.0.0.1")
`
  const server = spawn(process.execPath, ["-e", serverSource, output.pathname, String(port)], { stdio: "ignore" })
  await waitForServer(port)
  try {
    const id = "550e8400-e29b-41d4-a716-446655440000"
    const browser = spawnSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom", `http://127.0.0.1:${port}/포털/orgs/acme/items/${id}?view=full`], { encoding: "utf8", timeout: 15000 })
    assert.equal(browser.status, 0, browser.stderr)
    assert.match(browser.stdout, /data-browser-test="pass"/)
  } finally {
    server.kill()
  }
}

async function waitForServer(port) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const ready = await new Promise(resolve => {
      const socket = createConnection({ host: "127.0.0.1", port })
      socket.once("connect", () => { socket.destroy(); resolve(true) })
      socket.once("error", () => { socket.destroy(); resolve(false) })
    })
    if (ready) return
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error(`Browser fixture server did not start on port ${port}`)
}
