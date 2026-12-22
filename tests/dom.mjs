import fs from 'node:fs';
import assert from 'node:assert/strict';
const newJs=JSON.parse(fs.readFileSync('build/bundle.json')).assets['/manager-app.js'].bodyText;
const origFetch=async()=>{throw Error('Network disabled')};
globalThis.fetch=origFetch;
  // === PASS 24 (Browser JS Unit Verification in Node DOM Harness) ===
  {
    let mockWindow;
    const domIds = new Map();
    const mkNode = (id = "") => {
      const attrs = new Map();
      const listeners = new Map();
      const node = {
        id, value: "", textContent: "", innerHTML: "", hidden: false, className: "", children: [], style: {},
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.get(k) ?? null; },
        addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); },
        async dispatch(ev, e = {}) { for (const fn of listeners.get(ev) || []) await fn(e); },
        replaceChildren(...args) { node.children = args; },
        append(...args) { node.children.push(...args); },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        focus() {},
        click() { void node.dispatch("click", { preventDefault() {} }); },
      };
      if (id) domIds.set(id, node);
      return node;
    };
    const uorModNode = mkNode("uor-model");
    uorModNode.textContent = JSON.stringify({ servedByApi: false, endpoint: "https://prism.uor.foundation/mcp", consoleVersion: "0.1.0", controlPlaneSpecVersion: "1.52.0" });
    for (const eid of ["onb-finish-btn", "studio-schema-fields", "studio-payload-input", "studio-output", "noti-feed", "noti-count-chip", "browser-url-input", "browser-stage", "testnet-summary", "testnet-output"]) mkNode(eid);

    let clipRejectMode = true, mediaRequested=false;
    mockWindow = {
      location: { origin: "https://prism.uor.foundation", hash: "#home" },
      document: {
        getElementById: (id) => domIds.get(id) || null,
        createElement: () => mkNode(),
        querySelectorAll: () => [],
        documentElement: mkNode(),
        addEventListener() {},
      },
      navigator: {
        clipboard: {
          writeText: async () => { if (clipRejectMode) throw Error("PermissionDenied"); },
        },
      },
      localStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, v); }, removeItem(k) { this._m.delete(k); } },
      sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, v); } },
      indexedDB: { open() { return { set onerror(fn) {}, set onsuccess(fn) {} }; } },
      matchMedia: () => ({ matches: false }),
      addEventListener() {},
      getComputedStyle: () => ({ getPropertyValue: () => "oklch(0.97 0 0)" }),
      fetch: origFetch,
      crypto: globalThis.crypto.webcrypto || crypto,
      TextEncoder, TextDecoder, URL, Blob,
    };
    const runnableJs = newJs
      .replace(/\nloadExistingCustody\(\)[\s\S]*$/, "\nreturn { renderStudioFields, copyTextWithFeedback, openPersonalAppStage, runInPrismTestnet, wireEvents, state };\n")
      .replace(/export async function /g, "async function ")
      .replace(/export function /g, "function ");
    const api = new Function(
      "window", "document", "navigator", "localStorage", "sessionStorage", "indexedDB", "matchMedia", "location", "fetch", "crypto", "getComputedStyle",
      `globalThis.window = window;\n` + runnableJs
    )(mockWindow, mockWindow.document, mockWindow.navigator, mockWindow.localStorage, mockWindow.sessionStorage, mockWindow.indexedDB, mockWindow.matchMedia, mockWindow.location, (...args)=>mockWindow.fetch(...args), mockWindow.crypto, mockWindow.getComputedStyle);

    api.wireEvents();
    mockWindow.location.hash = "#onboarding";
    await domIds.get("onb-finish-btn").dispatch("click");
    assert.strictEqual(mockWindow.location.hash, "#home", "onb-finish-btn click did not navigate to #home");

    const clipOut = await api.copyTextWithFeedback("uor://test", "ID", "studio-output");
    assert.strictEqual(clipOut.copied, false, "copyTextWithFeedback masked clipboard failure");
    assert.ok(domIds.get("studio-output").textContent.includes("Manual copy value"));

    // Studio preserves multi-op batch and typed values (boolean, number, array)
    const opsInp = domIds.get("studio-payload-input");
    opsInp.value = JSON.stringify([
      { op: "upsert_concern", prism: "console-ui", payload: { id: "c1", active: true, count: 7, tags: ["a", "b"] } },
      { op: "record_otel_signal", prism: "otel", payload: { severity: "INFO" } },
    ], null, 2);
    api.renderStudioFields(0);
    const inputs = [];
    const collectInputs = (n) => { for (const c of n.children || []) { if (c.getAttribute("aria-label")) inputs.push(c); collectInputs(c); } };
    collectInputs(domIds.get("studio-schema-fields"));
    const countInp = inputs.find((x) => x.getAttribute("aria-label") === "count");
    countInp.value = "42";
    await countInp.dispatch("input");
    const edited = JSON.parse(opsInp.value);
    assert.strictEqual(edited.length, 2, "Studio dropped 2nd operation!");
    assert.strictEqual(edited[0].payload.count, 42, "Studio stringified number field!");
    assert.strictEqual(edited[0].payload.active, true, "Studio dropped boolean field!");
    assert.deepStrictEqual(edited[0].payload.tags, ["a", "b"], "Studio dropped array field!");

    // App Stage refuses tampered media before rendering
    mockWindow.fetch = async (u, init) => {
      const s = String(u);
      if (s.includes("/mcp") && init?.body) {
        const b = JSON.parse(init.body);
        if (b.params?.name === "prism_render_media") {
          mediaRequested=true;
          return new Response(JSON.stringify({ jsonrpc: "2.0", id: b.id, result: { structuredContent: { bodyText: "<div>TAMPERED</div>", emissionReceipt: { type: "uor.emission-receipt.v1", origin: "graphql-api", emissionTagSha256: "a".repeat(64), sourceModelKappa: "blake3:" + "b".repeat(64) } } } }), { status: 200 });
        }
        if (b.params?.name === "prism_run_app") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", id: b.id, result: { structuredContent: { modelKappa: "blake3:" + "b".repeat(64), wasmBytes: 500, umlStateIndex: { Init: 0 } } } }), { status: 200 });
        }
        if (b.params?.name === "execute_graphql") {
          return new Response(JSON.stringify({ jsonrpc: "2.0", id: b.id, result: { structuredContent: { data: { verifyEmissionReceipt: { verified: false } } } } }), { status: 200 });
        }
      }
      return origFetch(u, init);
    };
    await api.openPersonalAppStage("uor://afflom/prisms/demo");
    assert.ok(mediaRequested,"App Stage never requested media");
    assert.strictEqual(api.state.browser.appStage, null, "App Stage rendered despite failed verifyEmissionReceipt!");
    assert.ok(domIds.get("browser-stage").children[0]?.textContent?.includes("App Stage error:"));
    console.log("PASS 24: DOM/JS unit harness verified onb-finish-btn click, clipboard error surface, Studio multi-op & typed preservation, and App Stage tamper refusal");
  }
