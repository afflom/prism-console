// Resource metadata and resolver cases use the same set of public projections.
use super::*;
pub(super) unsafe fn project(root: i32) -> R<i32> {
    let def = g(g(root, "runtime"), "resources");
    let models = g(root, "models");
    let ui = g(models, UI);
    let identity = g(def, "identity");
    let fields = list(def, "fields")?;
    let prefix = g(def, "namespace");
    let layer = g(g(ui, "stratification"), "layer3UserContract");
    let adr = json_get(
        g(g(models, "/mcp-snapshot.json"), "adrs"),
        g(identity, "decision"),
    );
    if !eq(g(def, "collection"), "builtInPrisms")
        || !eq(prefix, "uor://prism/prisms/")
        || val_eq(layer, g(identity, "contract")) == 0
        || !eq(
            g(identity, "projection"),
            "uor://uor/prisms/namespace-identity",
        )
        || !eq(g(adr, "pattern"), "pat.cross-os-user-interoperability")
    {
        return Err("INVALID_RESOURCE_POLICY");
    }
    let entries = list(ui, "builtInPrisms")?;
    let seen = json_new_obj();
    let result = json_new_arr();
    for i in 0..val_len(entries) {
        let row = json_at(entries, i);
        let uri = g(row, "uri");
        if str_starts_with(uri, prefix) == 0
            || json_get(seen, uri) != 0
            || json_to_i32(g(row, "builtIn")) != 1
            || val_eq(g(row, "operator"), str_concat(uri, s("/operator"))) == 0
        {
            return Err("INVALID_RESOURCE_URI");
        }
        json_set(seen, uri, row);
        let doc = json_new_obj();
        st(doc, "type", "prism.contract.v1");
        for j in 0..val_len(fields) {
            let name = json_at(fields, j);
            if ![
                "prism",
                "version",
                "title",
                "uri",
                "operator",
                "standards",
                "intentContract",
            ]
            .iter()
            .any(|k| eq(name, k))
                || json_get(doc, name) != 0
                || json_get(row, name) == 0
            {
                return Err("INVALID_RESOURCE_FIELD");
            }
            json_set(doc, name, json_get(row, name));
        }
        for key in ["uri", "prism", "title", "intentContract"] {
            if g(doc, key) == 0 {
                return Err("MISSING_RESOURCE_FIELD");
            }
        }
        if val_eq(uri, layer) != 0 {
            put(doc, "identity", identity)
        }
        put(doc, "kappa", digest(json_stringify(doc, 1)));
        json_push(result, doc);
    }
    if json_get(seen, layer) == 0 {
        return Err("USER_CONTRACT_REQUIRED");
    }
    Ok(result)
}
pub(super) unsafe fn advertise(root: i32, man: i32) -> R<()> {
    let resources = list(man, "resources")?;
    let projected = project(root)?;
    for i in 0..val_len(projected) {
        let row = json_at(projected, i);
        let uri = g(row, "uri");
        if (0..val_len(resources)).any(|j| val_eq(uri, g(json_at(resources, j), "uri")) != 0) {
            return Err("DUPLICATE_RESOURCE");
        }
        let resource = json_new_obj();
        put(resource, "uri", uri);
        put(resource, "name", g(row, "prism"));
        put(resource, "description", g(row, "title"));
        st(resource, "mimeType", MIME);
        json_push(resources, resource);
    }
    Ok(())
}
