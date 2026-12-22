#[path = "handoff.rs"]
mod handoff;
#[path = "media.rs"]
mod media;
use super::*;
const EDGE: &str = "/artifacts/edge-kernel-manifest.json";
const KERNEL: &str = "/artifacts/uor-kernel-bundle-manifest.json";
const APP: &str = "/artifacts/prism-app-bundle-manifest.json";
const UI: &str = "/artifacts/console-ui-model.json";
const CATALOG: &str = "/artifacts/standards-catalog.json";
const MCP: &str = "/mcp-manifest.json";
const MIME: &str = "application/json";
const MAX: usize = 8 * 1024 * 1024;
static mut SCRATCH: [u8; MAX] = [0; MAX];
// Link by public name. A change in compiler layout must not relocate a model
// to an unrelated internal function.
unsafe fn exported(kernel: i32, name: i32) -> R<i32> {
    let rows = list(kernel, "exports")?;
    let imports = val_len(list(kernel,"imports")?);
    for i in 0..val_len(rows) {
        let entry=json_at(rows,i);
        if val_eq(json_at(entry,0),name)!=0 && num(json_at(entry,1))?==0 {
            let n=num(json_at(entry,2))? as usize;
            if n>=imports {
                return Ok(json_at(list(kernel,"functions")?,n-imports));
            }
        }
    }
    Err("MISSING_MODEL_EXPORT")
}
unsafe fn utf8(h: i32) -> R<&'static [u8]> {
    if json_type(h) != 3 {
        return Err("MISSING_TEXT");
    }
    let n = str_to_mem(h, SCRATCH.as_mut_ptr(), MAX);
    if n >= MAX {
        return Err("WORKSPACE_SIZE_LIMIT");
    }
    Ok(&SCRATCH[..n])
}
unsafe fn asset(map: i32, path: i32, mime: i32, text: i32) -> R<()> {
    if eq(path, "/proposals.json") {
        return Err("PRIVATE_DIRECTORY_IN_BUILD");
    }
    if json_type(text) != 3 || val_len(text) == 0 || val_len(mime) == 0 || json_get(map, path) != 0
    {
        return Err("INVALID_OR_DUPLICATE_TARGET");
    }
    let item = json_new_obj();
    put(item, "contentType", mime);
    put(item, "bodyText", text);
    json_set(map, path, item);
    Ok(())
}
unsafe fn document(map: i32, path: &str, doc: i32) -> R<()> {
    if json_type(doc) != 5 {
        return Err("MODEL_MISSING");
    }
    asset(map, s(path), s(MIME), json_stringify(doc, 0))
}
unsafe fn operating_context(root: i32) -> R<i32> {
    let models = g(root, "models");
    let context = json_clone(g(models, "/artifacts/agent-operating-context.json"));
    let journeys = list(g(models, MCP), "machineJourneys")?;
    if !eq(g(g(context, "layers"), "agentProfile"), "anonymous") || val_len(journeys) == 0 {
        return Err("INVALID_AGENT_CONTEXT");
    }
    put(context, "machineJourneys", journeys);
    put(context, "workspaceGraph", g(root, "graph"));
    put(context, "specVersion", g(root, "version"));
    put(
        context,
        "admissionKernelVersion",
        g(g(models, EDGE), "admissionKernelVersion"),
    );
    json_del(context, s("kappa"));
    Ok(context)
}
unsafe fn stamp(doc: i32, key: &str) -> i32 {
    json_del(doc, s(key));
    let k = digest(json_stringify(doc, 1));
    put(doc, key, k);
    k
}
#[inline(always)]
unsafe fn bind(html: i32, model: i32, id: i32) -> R<()> {
    let binding = json_get(g(model, "elementBindings"), id);
    if json_type(binding) != 5 {
        return Err("MISSING_CONTROL_BINDING");
    }
    for name in ["opm", "uml", "prism", "pattern", "mcp", "journey", "role"] {
        let v = g(binding, name);
        if val_len(v) == 0 {
            return Err("EMPTY_CONTROL_BINDING");
        }
        let mut attr = str_concat(str_concat(s(" data-uor-"), s(name)), s("=\""));
        let raw = utf8(v)?;
        let mut from = 0;
        for (i, b) in raw.iter().enumerate() {
            let replacement = match b {
                b'&' => "&amp;",
                b'<' => "&lt;",
                b'>' => "&gt;",
                b'"' => "&quot;",
                39 => "&#39;",
                _ => continue,
            };
            attr = str_concat(attr, mem_to_str(raw.as_ptr().add(from), i - from));
            attr = str_concat(attr, s(replacement));
            from = i + 1;
        }
        attr = str_concat(attr, mem_to_str(raw.as_ptr().add(from), raw.len() - from));
        json_push(html, str_concat(attr, s("\"")));
    }
    Ok(())
}
// Balanced concatenation bounds the intermediate strings held by the handle ABI.
unsafe fn join(parts: i32, lo: usize, hi: usize) -> i32 {
    if hi == lo {
        return s("");
    }
    if hi - lo == 1 {
        return json_at(parts, lo);
    }
    let mid = (lo + hi) / 2;
    str_concat(join(parts, lo, mid), join(parts, mid, hi))
}
#[path = "cache.rs"]
mod cache;
#[path = "edits.rs"]
mod edits;

#[path = "interactions.rs"]
mod interactions;
#[path = "lexicon.rs"]
mod lexicon;
#[path = "machine.rs"]
mod machine;
#[path = "projection.rs"]
mod projection;
#[path = "resources.rs"]
mod resources;
#[path = "services.rs"]
mod services;
#[path = "vectors.rs"]
mod vectors;
// The index is a view of the declared inventory. A complete facet mask
// requires a standards mapping for every facet in the graph contract.
unsafe fn index_prisms(root: i32) -> R<i32> {
    let models = g(root, "models");
    let snapshot = g(models, "/mcp-snapshot.json");
    let inventory = list(snapshot, "prismSummaries")?;
    let names = list(g(models, "/simd-lowering-manifest.json"), "prisms")?;
    let profiles = list(g(models, CATALOG), "prisms")?;
    let facets = list(g(g(models, MCP), "graphqlSchema"), "mandatoryFacets")?;
    let context = g(models, "/artifacts/agent-operating-context.json");
    if g(context, "prismCount") != 0 || g(context, "allPrismsInSpec") != 0 {
        return Err("STALE_PRISM_SUMMARY");
    }
    let count = val_len(names);
    if g(snapshot, "prisms") != 0 || count == 0 || val_len(inventory) != count
        || val_len(profiles) != count || val_len(facets) != 12
        || num(g(g(models, CATALOG), "prismCount"))? as usize != count
    {
        return Err("INVALID_PRISM_INVENTORY");
    }
    let standards = list(g(models, CATALOG), "standards")?;
    let known = json_new_arr();
    for k in 0..val_len(standards) {
        json_push(known, g(json_at(standards, k), "id"));
    }
    let index = json_new_obj();
    let mut all_in_spec = true;
    for i in 0..count {
        let row = json_at(inventory, i);
        let name = g(row, "prism");
        let uri = str_concat(s("uor://uor/prisms/"), name);
        let profile = json_at(profiles, i);
        if json_type(name) != 3 || val_len(name) == 0 || json_get(index, name) != 0
            || val_eq(name, json_at(names, i)) == 0 || val_eq(name, g(profile, "prism")) == 0
            || val_eq(uri, g(profile, "uri")) == 0 || val_eq(uri, g(row, "uri")) == 0
            || val_eq(str_concat(uri, s("/operator")), g(row, "operator")) == 0
            || val_eq(g(root, "version"), g(row, "admissionSpecVersion")) == 0
        {
            return Err("PRISM_INVENTORY_MISMATCH");
        }
        let bindings = g(profile, "facets");
        let mut available = 0u32;
        for j in 0..val_len(facets) {
            let facet = json_at(facets, j);
            if json_type(facet) != 3 || machine::find(facets, facet) != Some(j) {
                return Err("INVALID_PRISM_FACETS");
            }
            let ids = json_get(bindings, facet);
            if json_type(ids) == 4 && val_len(ids) > 0 {
                for k in 0..val_len(ids) {
                    let id = json_at(ids, k);
                    if json_type(id) != 3 || machine::find(known, id).is_none() {
                        return Err("UNKNOWN_PRISM_STANDARD");
                    }
                }
                available |= 1 << j;
            }
        }
        let mask = num(g(row,"facetBitmask"))?;
        let complete = g(row,"complete");
        let in_spec = g(row,"inSpec");
        if mask & !available != 0 || json_type(complete) != 1 || json_type(in_spec) != 1
            || (json_to_i32(complete) == 1 && mask != (1 << val_len(facets)) - 1)
            || (json_to_i32(in_spec) == 1 && json_to_i32(complete) != 1)
        {
            return Err("INCONSISTENT_PRISM_SUMMARY");
        }
        all_in_spec &= json_to_i32(in_spec) == 1;
        json_set(index, name, row);
    }
    let answer=json_new_obj();
    put(answer, "prisms", index);
    int(answer, "prismCount", count);
    put(answer, "allPrismsInSpec", json_from_bool(all_in_spec as i32));
    Ok(answer)
}
unsafe fn install_discovery(man: i32, graph: i32) -> R<()> {
    let tools = list(man, "tools")?;
    let mut compiler = false;
    let mut draft = false;
    for i in 0..val_len(tools) {
        let t = json_at(tools, i);
        if eq(g(t, "name"), "prism_workspace_draft") {
            let props = g(g(t, "inputSchema"), "properties");
            if draft || g(props, "edits") != 0 {
                return Err("STALE_DRAFT_DISCOVERY");
            }
            let fields = g(g(graph, "contextSchema"), "properties");
            let edits = json_parse(json_stringify(g(fields, "edits"), 0));
            int(edits, "minItems", 1);
            put(props, "edits", edits);
            draft = true;
        }
        if eq(g(t, "name"), "prism_compile") {
            let props = g(g(t, "inputSchema"), "properties");
            let actions = list(g(props, "action"), "enum")?;
            json_push(actions, s("rebuild_workspace"));
            put(t,"description",str_concat(g(t,"description"),s(". rebuild_workspace compiles the resident kernel and console. context.view selects graph, model, run, testnet, edit, handoff, function, receipt, artifact, component or bundle. No release writes.")));
            // Keep other compile actions' arbitrary context objects compatible.
            let schema = g(t, "inputSchema");
            let condition = json_new_obj();
            let select = json_new_obj();
            let exact = json_new_obj();
            st(exact, "const", "rebuild_workspace");
            put(select, "action", exact);
            put(condition, "properties", select);
            let required = json_new_arr();
            json_push(required, s("action"));
            put(condition, "required", required);
            let narrowed = json_new_obj();
            put(narrowed, "context", g(graph, "contextSchema"));
            let then = json_new_obj();
            put(then, "properties", narrowed);
            put(schema, "if", condition);
            put(schema, "then", then);
            if compiler {
                return Err("DUPLICATE_COMPILER");
            }
            compiler = true;
        }
    }
    if !draft || !compiler {
        return Err("COMPILER_NOT_DISCOVERABLE");
    }
    Ok(())
}
unsafe fn emit_assets(
    root: i32,
    text: i32,
    sha: i32,
    hash: i32,
    size: usize,
    source_hash: i32,
    lib: i32,
    library_text: i32,
) -> R<(i32, i32, i32, i32)> {
    let models = g(root, "models");
    put(g(models, "/simd-lowering-manifest.json"), "sha256", sha);
    let ui = g(models, UI);
    let app = g(models, APP);
    let edge = g(models, EDGE);
    let km = g(models, KERNEL);
    let man = g(models, MCP);
    let cat = g(models, CATALOG);
    install_discovery(man, g(root, "graph"))?;
    resources::advertise(root, man)?;
    let parent = g(root, "parentRevision");
    let snapshot = g(models, "/mcp-snapshot.json");
    for view in [
        man,
        snapshot,
        g(snapshot, "workspace"),
        g(snapshot, "admissionController"),
    ] {
        if json_type(view) != 5 || val_len(parent) != 64 {
            return Err("INVALID_DISCOVERY_REVISION");
        }
        put(view, "revision", parent);
    }
    for name in [
        "/artifacts/flow-control-model.json",
        "/artifacts/admission-observer-model.json",
        "/artifacts/edge-wasm-host-model.json",
    ] {
        let model = g(models, name);
        if json_type(model) != 5 {
            return Err("MISSING_SERVICE_MODEL");
        }
        put(model, "specVersion", g(root, "version"));
        put(
            model,
            "admissionKernelVersion",
            g(edge, "admissionKernelVersion"),
        );
        stamp(model, "modelKappa");
    }
    let protocol = g(models, "/artifacts/oauth-protocol-model.json");
    stamp(protocol, "modelKappa");
    let discovery = list(g(g(root, "graph"), "discovery"), "documents")?;
    if val_len(discovery) != 4 {
        return Err("INCOMPLETE_DISCOVERY");
    }
    for i in 0..val_len(discovery) {
        let rule = json_at(discovery, i);
        let path = g(rule, "path");
        let field = g(rule, "property");
        let property = if eq(path, "/oauth-authorization-server.json") {
            "authorizationServerMetadata"
        } else if eq(path, "/oauth-protected-resource.json") {
            "protectedResourceMetadata"
        } else if eq(path, "/oauth/client-metadata.json") {
            "selfClientMetadata"
        } else if eq(path, "/.well-known/jwks.json") {
            "jwks"
        } else {
            return Err("UNSUPPORTED_DISCOVERY_DOCUMENT");
        };
        if !eq(field, property)
            || json_get(models, path) != 0
            || json_type(g(protocol, property)) != 5
        {
            return Err("INVALID_DISCOVERY_PROJECTION");
        }
        json_set(models, path, g(protocol, property));
    }
    let source = source_hash;
    let caps = g(models, "/artifacts/runtime-capabilities.json");
    stamp(caps, "modelKappa");
    let context = operating_context(root)?;
    put(models, "/artifacts/agent-operating-context.json",context);
    stamp(context, "kappa");
    let patterns = g(models, "/artifacts/uor-patterns-model.json");
    let registry = stamp(patterns, "modelKappa");
    let table = g(models, "/artifacts/uorc-rule-table-v1.json");
    put(table, "inPrismRuntimeComplete", g(caps,"inPrismRuntimeComplete"));
    put(table, "patternRegistryKappa", registry);
    let rules = stamp(table, "kappa");
    let host = g(
        g(models, "/artifacts/edge-wasm-host-model.json"),
        "modelKappa",
    );
    put(edge, "modelKappa", host);
    put(
        edge,
        "compressionModelKappa",
        g(
            g(models, "/artifacts/uor-compression-model.json"),
            "modelKappa",
        ),
    );
    put(km, "patternRegistryKappa", registry);
    for d in [edge, km] {
        put(d, "ruleTableKappa", rules);
        if json_type(d) != 5 {
            return Err("MISSING_MANIFEST");
        }
        put(d, "sha256", sha);
        put(d, "blake3", hash);
        int(d, "bytes", size);
        put(d, "sourceBlake3", source);
        st(d, "admissionSource", SOURCE);
        json_del(d, s("kernelBundleBlake3"));
    }
    let rows = list(cat, "standards")?;
    int(cat, "standardCount", val_len(rows));
    let mut found = false;
    for i in 0..val_len(rows) {
        let row = json_at(rows, i);
        if eq(g(row, "validatorKind"), "w3c-wasm-portable-no-sign-ext") {
            put(row, "validatorIntegrity", str_concat(s("sha256:"), sha));
            found = true
        }
    }
    if !found {
        return Err("MISSING_WASM_VALIDATOR");
    }
    stamp(cat, "kappa");
    let ui_hash = stamp(ui, "modelKappa");
    put(app, "modelKappa", ui_hash);
    let fields = json_new_obj();
    put(fields, "ui", ui_hash);
    let trials=g(g(g(g(g(root,"runtime"),"services"),"testnet.inventory"),"output"),"$cases");
    let policy=testnet_policy(trials,table,rules,context)?;
    put(fields, "testnet", policy);
    put(fields, "sha", sha);
    put(fields, "source", source_hash);
    put(fields, "runtime", g(root, "runtime"));
    put(fields, "readerLimits", edits::reader_limits(root)?);
    put(fields, "title", g(root, "title"));
    let map = json_new_obj();
    asset(map, s(SOURCE), s(MIME), text)?;
    media::render(models, map, g(root, "version"))?;
    let documents = json_keys(models);
    for i in 0..val_len(documents) {
        let path = json_at(documents, i);
        if !eq(path, APP) {
            asset(
                map,
                path,
                s(MIME),
                json_stringify(json_get(models, path), 0),
            )?;
        }
    }
    asset(map, s(LIBRARY), s(MIME), library_text)?;
    let targets = list(root, "projections")?;
    for i in 0..val_len(targets) {
        let t = json_at(targets, i);
        asset(
            map,
            g(t, "path"),
            g(t, "contentType"),
            projection::render(t, fields, ui, lib)?,
        )?;
    }
    let entries = json_new_obj();
    for p in [
        "/index.html",
        "/manager-app.js",
        "/sw.js",
        "/brand-theme.css",
        "/manifest.webmanifest",
    ] {
        let body = g(g(map, p), "bodyText");
        if val_len(body) == 0 {
            return Err("MISSING_APP_TARGET");
        }
        put(entries, p, digest(body))
    }
    put(app, "entries", entries);
    document(map, APP, app)?;
    for k in [
        "/artifacts/standards-conformance-witness.json",
        "/artifacts/capability-conformance-transcript.json",
    ] {
        let pending = json_new_obj();
        st(pending, "type", "uor.verification-pending.v1");
        put(pending, "allPassed", json_from_bool(0));
        put(pending, "kernelSha256", sha);
        st(
            pending,
            "reason",
            "Independent candidate verification required",
        );
        document(map, k, pending)?;
    }
    Ok((map, edge, km, app))
}
#[inline(never)]
unsafe fn output_index(assets:i32) -> i32 {
    let paths = json_keys(assets);
    let inventory = json_new_obj();
    for i in 0..val_len(paths) {
        let path = json_at(paths, i);
        json_set(inventory, path, digest(media::body(json_get(assets, path))));
    }
    inventory
}
// The identity commits to bytes and requirements. It confers no authority.
#[inline(never)]
unsafe fn review_subject(root:i32, report:i32) -> i32 {
    let o = json_new_obj();
    st(o, "type", "prism.release.subject.v1");
    for k in ["parentRevision", "sourceBlake3", "libraryBlake3", "bundleBlake3"] {
        put(o, k, g(report, k));
    }
    let policy = g(g(root,"graph"),"handoff");
    for k in ["publisher","target","evidence"] {
        put(o, k, g(policy, k));
    }
    let km = g(report, "kernel");
    put(o, "version", g(root,"version"));
    put(o, "kernelSha256", g(km,"sha256"));
    put(o, "ruleTableKappa", g(km,"ruleTableKappa"));
    put(o, "modelKappa", g(g(report,"app"),"modelKappa"));
    put(o, "componentBlake3", g(g(report,"machineComponent"),"blake3"));
    let outputs = g(report,"outputs");
    put(o, "catalogBlake3", g(outputs,CATALOG));
    put(o, "outputsBlake3", digest(json_stringify(outputs,1)));
    o
}
#[inline(never)]
unsafe fn workspace_check(args:i32,root:i32,orig:i32,library_hash:i32)->R<i32>{
    let reserved = s("\"issuedCertificates\":");
    if g(g(root, "models"), "/proposals.json") != 0
        || str_contains(json_stringify(root, 0), reserved) != 0
    {
        return Err("PRIVATE_DIRECTORY_IN_BUILD");
    }
    if !eq(g(root, "type"), "prism.workspace.source.v2") {
        return Err("WORKSPACE_SOURCE_INVALID");
    }
    let ctx = g(args, "context");
    if ctx != 0 && json_type(ctx) != 5 {
        return Err("INVALID_CONTEXT");
    }
    let keys = json_keys(ctx);
    for i in 0..val_len(keys) {
        let key = json_at(keys, i);
        if ![
            "operations",
            "summary",
            "includeUploads",
            "checkpoint",
            "checkpointBlake3",
            "edits",
            "prism",
            "state",
            "event",
            "view",
            "index",
            "expectedSource",
            "title",
            "partBytes",
            "source",
        ]
        .iter()
        .any(|k| eq(key, k))
        {
            return Err("UNSUPPORTED_WORKSPACE_FIELD");
        }
    }
    if g(ctx, "source") != 0 && !eq(g(ctx, "source"), SOURCE) {
        return Err("UNKNOWN_WORKSPACE_SOURCE");
    }
    let out = json_new_obj();
    if val_eq(g(root, "library"), library_hash) == 0 {
        return Err("RUNTIME_LIBRARY_MISMATCH");
    }
    put(out, "libraryBlake3", library_hash);
    let pin = g(ctx, "expectedSource");
    if pin != 0 && val_eq(pin, orig) == 0 {
        return Err("STALE_WORKSPACE");
    }
    if g(args, "targetVersion") != 0 && val_eq(g(args, "targetVersion"), g(root, "version")) == 0 {
        return Err("VERSION_MISMATCH");
    }
    put(out, "parentRevision", g(root, "parentRevision"));
    put(out, "baseSource", orig);
    put(out, "releaseReady", json_from_bool(0));
    Ok(out)
}
#[inline(always)]
pub unsafe fn generate(args: i32, mut text: i32, library_text: i32) -> R<i32> {
    let root = json_parse(text);
    let orig = digest(text);
    let library_hash = digest(library_text);
    let out = workspace_check(args,root,orig,library_hash)?;
    let ctx = g(args,"context");
    let view = g(ctx,"view");
    let pin = g(ctx,"expectedSource");
    let lib = json_parse(library_text);
    let kernel = g(lib, "kernel");
    // Count the unlowered library. Once the compiler has populated function
    // bodies the distinction between imported and generated code is lost.
    let models = g(root, "models");
    let caps = g(models, "/artifacts/runtime-capabilities.json");
    let table = g(models, "/artifacts/uorc-rule-table-v1.json");
    let coverage=runtime_coverage(caps,table,g(kernel,"functions"),g(lib,"handlers"))?;
    put(out, "runtimeCoverage", coverage);
    let ui = g(models, UI);
    let out = edits::apply(root, ctx, orig, out)?;
    let edited = g(out,"checkpoint")!=0;
    let edited = json_to_i32(handoff::validate(ctx, edited)?) == 1;
    if edited {
        text = json_stringify(root, 0);
    }
    let graph = g(root, "graph");
    let transport = g(graph, "transport");
    let part = g(ctx, "partBytes");
    if part != 0 {
        if pin == 0 {
            return Err("SOURCE_PIN_REQUIRED");
        }
        let n = num(part)?;
        if !(1024..=24000).contains(&n) || val_eq(json_from_i32(n as i32), part) == 0 {
            return Err("INVALID_PART_SIZE");
        }
        put(transport, "partBytes", part);
        text = json_stringify(root, 0);
    }
    let title = g(ctx, "title");
    if title != 0 {
        if pin == 0 {
            return Err("SOURCE_PIN_REQUIRED");
        }
        let raw = utf8(title)?;
        if raw.is_empty()
            || raw.len() > 64
            || !raw
                .iter()
                .all(|b| b.is_ascii_alphanumeric() || b" ._-".contains(b))
        {
            return Err("INVALID_TITLE");
        }
        put(root, "title", title);
        text = json_stringify(root, 0);
    }
    put(
        out,
        "sourceBlake3",
        if part == 0 && title == 0 && !edited {
            orig
        } else {
            digest(text)
        },
    );
    // Materialize discovery only after sealing the editable source.
    let edit_item = g(
        g(g(g(graph, "contextSchema"), "properties"), "edits"),
        "items",
    );
    let service = g(g(edit_item, "properties"), "service");
    if !eq(g(service, "type"), "string") || g(service, "enum") != 0 {
        return Err("STALE_SERVICE_DISCOVERY");
    }
    put(
        service,
        "enum",
        json_keys(g(g(root, "runtime"), "services")),
    );
    put(out, "graph", graph);
    let part_size = num(g(transport, "partBytes"))?;
    if !(1024..=24000).contains(&part_size) {
        return Err("INVALID_PART_SIZE");
    }
    // Lower the declarative transport setting into the callable kernel export.
    let f = exported(kernel,s("workspace_part_bytes"))?;
    if !eq(g(f, "derive"), "transport.partBytes") {
        return Err("MISSING_TRANSPORT_FUNCTION");
    }
    put(
        f,
        "body",
        str_concat(
            s("i32.const "),
            json_stringify(json_from_i32(part_size as i32), 0),
        ),
    );
    int(out, "servingPartBytes", workspace_part_bytes());
    let summary = index_prisms(root)?;
    let docs = g(root, "models");
    put(g(docs, "/mcp-snapshot.json"), "prisms", g(summary,"prisms"));
    let profile = g(docs,"/artifacts/agent-operating-context.json");
    put(profile,"prismCount",g(summary,"prismCount"));
    put(profile,"allPrismsInSpec",g(summary,"allPrismsInSpec"));
    services::lower(kernel, root)?;
    lexicon::lower(kernel, g(root, "runtime"))?;
    vectors::lower(kernel, g(g(root, "models"), "/simd-lowering-manifest.json"))?;
    interactions::validate(ui)?;
    let machines = machine::lower(kernel, ui)?;
    if eq(view, "run") || eq(view, "testnet") {
        if edited || title != 0 || part != 0 {
            return Err("BOOT_PREVIEW_BEFORE_EXECUTION");
        }
        if eq(view, "testnet") {
            return machine::test(machines, out);
        }
        return machine::run(ctx, machines, out);
    }
    if eq(view, "edit") {
        if !edited {
            return Err("EDITS_REQUIRED");
        }
        return Ok(out);
    }
    if eq(view, "model") {
        put(out, "runtime", g(root, "runtime"));
        put(out, "machines", machines);
        put(out, "flowPolicy", g(g(models, "/artifacts/flow-control-model.json"), "backpressurePolicy"));
        put(out, "interactions", g(ui, "interactions"));
        put(out, "interactionFlows", g(ui, "interactionFlows"));
        return Ok(out);
    }
    if eq(view, "graph") {
        put(out, "title", g(root, "title"));
        int(out, "functions", val_len(list(kernel, "functions")?));
        put(out, "exports", g(kernel, "exports"));
        put(out, "imports", g(kernel, "imports"));
        return Ok(out);
    }
    if eq(view, "function") {
        let i = num(g(ctx, "index"))? as usize;
        let f = json_at(list(kernel, "functions")?, i);
        if f == 0 {
            return Err("UNKNOWN_FUNCTION");
        }
        put(out, "function", f);
        int(out, "index", i);
        return Ok(out);
    }
    if view != 0
        && !eq(view, "handoff")
        && !eq(view, "bundle")
        && !eq(view, "receipt")
        && !eq(view, "component")
        && !eq(view, "artifact")
    {
        return Err("UNKNOWN_VIEW");
    }
    let image=assemble_image(root,text,library_text,lib,out,machines)?;
    let raw=g(image,"raw");
    let assets=g(image,"assets");
    let component=g(image,"component");
    let descriptor=g(image,"descriptor");
    let component_path=g(descriptor,"path");
    let manifest=g(image,"manifest");
    let km=g(image,"kernel");
    let app=g(image,"app");
    let n=json_to_i32(g(image,"functions")) as usize;
    put(out, "machineComponent", descriptor);
    if eq(view, "component") {
        put(out, "componentBase64", b64_encode(component, 0));
    }
    let bundle = json_new_obj();
    put(bundle, "manifest", manifest);
    put(bundle, "assets", assets);
    put(bundle, "chunkManifest", json_new_obj());
    put(bundle, "wasmBase64", b64_encode(raw, 0));
    let payload = json_stringify(bundle, 0);
    put(out, "generated", json_from_bool(1));
    int(out, "functions", n);
    put(out, "kernel", km);
    put(out, "app", app);
    let inventory = output_index(assets);
    if val_len(json_keys(inventory)) != val_len(json_keys(assets)) {
        return Err("INVALID_OUTPUT_INDEX");
    }
    put(out, "outputs", inventory);
    put(out, "bundleBlake3", digest(payload));
    let subject = review_subject(root, out);
    put(out, "reviewSubject", subject);
    put(out, "reviewSubjectBlake3", digest(json_stringify(subject, 1)));
    int(out, "bundleBytes", utf8(payload)?.len());
    if eq(view, "handoff") {
        return handoff::emit(root, ctx, out, assets);
    }
    if eq(view, "bundle") {
        put(out, "bundle", bundle)
    }
    if eq(view, "artifact") {
        let path = g(args, "path");
        let data = if eq(path, "/kernel/uor-kernel-bundle.json") {
            payload
        } else if val_eq(path, component_path) != 0 {
            component
        } else if eq(path, "/prism-edge-kernel.wasm") {
            raw
        } else {
            media::body(json_get(assets, path))
        };
        return serve_part(data,ctx,out);
    }
    Ok(out)
}
#[inline(never)]
unsafe fn assemble_image(root:i32,text:i32,library_text:i32,lib:i32,out:i32,machines:i32)->R<i32>{
    let kernel=g(lib,"kernel");
    let graph=g(root,"graph");
    let models=g(root,"models");
    let (bytes, n) = assemble::compile(kernel)?;
    let raw = mem_to_bytes(bytes.as_ptr(), bytes.len());
    let mut hex = [0u8;64];
    digest_hex(hex.as_mut_ptr(), bytes.as_ptr(), bytes.len());
    let sha = mem_to_str(hex.as_ptr(), 64);
    let hash = digest(raw);
    // The component is a reproducible compiler output. Only its descriptor
    // belongs in the edge manifest. Staging accepts standalone core modules.
    let component = assemble::machine_component(kernel, graph, machines, bytes)?;
    let spec = g(graph, "component");
    let component_path = g(spec, "path");
    let descriptor = json_new_obj();
    put(descriptor, "path", component_path);
    put(descriptor, "command", g(spec, "command"));
    put(descriptor, "blake3", digest(component));
    put(descriptor, "kernelSha256", sha);
    int(descriptor, "bytes", val_len(component));
    put(g(models, EDGE), "machineComponent", descriptor);
    let (assets, manifest, km, app) = emit_assets(
        root,
        text,
        sha,
        hash,
        bytes.len(),
        g(out, "sourceBlake3"),
        lib,
        library_text,
    )?;
    if json_get(assets, component_path) != 0 {
        return Err("DUPLICATE_COMPONENT_PATH");
    }
    let image=json_new_obj();
    put(image,"raw",raw);
    put(image,"component",component);
    put(image,"descriptor",descriptor);
    put(image,"assets",assets);
    put(image,"manifest",manifest);
    put(image,"kernel",km);
    put(image,"app",app);
    int(image,"functions",n);
    Ok(image)
}
#[inline(never)]
unsafe fn serve_part(data:i32,ctx:i32,out:i32)->R<i32>{
    if data == 0 {
        return Err("UNKNOWN_ARTIFACT");
    }
    put(out, "artifactBlake3", digest(data));
    let part = if g(ctx, "index") == 0 {
        0
    } else {
        num(g(ctx, "index"))? as usize
    };
    let bytes = if json_type(data) == 6 {
        let n = bytes_to_mem(data, SCRATCH.as_mut_ptr(), MAX);
        if n != val_len(data) {
            return Err("WORKSPACE_SIZE_LIMIT");
        }
        &SCRATCH[..n]
    } else {
        utf8(data)?
    };
    let chunk = workspace_part_bytes();
    if !(1024..=24000).contains(&chunk) {
        return Err("INVALID_SERVING_PART_SIZE");
    }
    if part >= bytes.len().div_ceil(chunk) {
        return Err("UNKNOWN_PART");
    }
    let offset = part * chunk;
    let len = chunk.min(bytes.len() - offset);
    int(out, "index", part);
    int(out, "count", bytes.len().div_ceil(chunk));
    put(
        out,
        "contentBase64",
        b64_encode(mem_to_bytes(bytes.as_ptr().add(offset), len), 0),
    );
    Ok(out)
}

#[inline(never)]
unsafe fn testnet_policy(trials:i32,table:i32,rules:i32,context:i32)->R<i32>{
    if json_type(trials)!=4{return Err("ARRAY_REQUIRED");}
    let policy=json_new_obj();
    let identifiers = json_new_arr();
    for i in 0..val_len(trials) {
        json_push(identifiers, digest(json_stringify(json_at(trials, i), 1)));
    }
    put(
        policy,
        "definitions",
        digest(json_stringify(identifiers, 0)),
    );
    int(policy, "cases", val_len(trials));
    put(policy, "ruleTableKappa", rules);
    int(policy, "ranks", val_len(list(table, "ranks")?));
    put(policy, "closureGates", g(context, "closureGates"));
    put(policy, "kernelVersion", g(table, "admissionKernelVersion"));
    Ok(policy)
}
#[inline(never)]
unsafe fn runtime_coverage(caps:i32,table:i32,definitions:i32,handlers:i32)->R<i32>{
    let complete = g(caps, "inPrismRuntimeComplete");
    let graphical = g(caps, "graphicalAuthoringOnly");
    if g(table, "inPrismRuntimeComplete") != 0 {
        return Err("DUPLICATE_RUNTIME_CLAIM");
    }
    if json_type(complete) != 1 || json_type(graphical) != 1 {
        return Err("RUNTIME_CLAIM_REQUIRED");
    }
    if json_type(definitions)!=4 || val_len(definitions)==0{return Err("ARRAY_REQUIRED");}
    if handlers!=0 && json_type(handlers)!=5{return Err("INVALID_HANDLER_INVENTORY");}
    let total = val_len(definitions);
    let mut generated = 0;
    for i in 0..total {
        let entry = json_at(definitions, i);
        if json_type(g(entry, "derive")) == 3 && val_len(g(entry,"derive"))>0
            && g(entry, "fragments") == 0 && g(entry, "body") == 0 {
            generated += 1;
        }
    }
    let inherited = if handlers == 0 { 0 } else { val_len(json_keys(handlers)) };
    if (val_eq(complete, json_from_bool(1)) != 0 || val_eq(graphical, json_from_bool(1)) != 0)
        && (total != generated || inherited != 0) {
        return Err("UNSUPPORTED_RUNTIME_CLAIM");
    }
    let coverage = json_new_obj();
    int(coverage, "modeledFunctions", generated);
    int(coverage, "importedOrMixed", total-generated);
    int(coverage, "inheritedHandlers", inherited);
    put(coverage, "inPrismRuntimeComplete", complete);
    put(coverage, "graphicalAuthoringOnly", graphical);
    Ok(coverage)
}
