// Project the declarative document, style rules and interactions through the host ABI.
use super::*;
unsafe fn add(out: i32, word: &str) {
    json_push(out, s(word));
}
#[inline(always)]
unsafe fn escape(out: i32, h: i32) -> R<()> {
    let v = utf8(h)?;
    let mut last = 0;
    for (i, b) in v.iter().enumerate() {
        let word = match b {
            b'&' => "&amp;",
            b'<' => "&lt;",
            b'>' => "&gt;",
            b'"' => "&quot;",
            39 => "&#39;",
            _ => continue,
        };
        json_push(out, mem_to_str(v.as_ptr().add(last), i - last));
        add(out, word);
        last = i + 1;
    }
    json_push(out, mem_to_str(v.as_ptr().add(last), v.len() - last));
    Ok(())
}
#[inline(always)]
unsafe fn document_nodes(out: i32, rows: i32, ui: i32, fields: i32, depth: usize) -> R<()> {
    if json_type(rows) != 4 {
        return Err("ARRAY_REQUIRED");
    }
    if depth > 40 {
        return Err("DOCUMENT_DEPTH");
    }
    for i in 0..val_len(rows) {
        let n = json_at(rows, i);
        if json_type(n) == 3 {
            escape(
                out,
                if eq(n, "@@title@@") {
                    g(fields, "title")
                } else {
                    n
                },
            )?;
            continue;
        }
        if eq(g(n, "doctype"), "html") {
            add(out, "<!DOCTYPE html>");
            continue;
        }
        let tag = g(n, "element");
        let attrs = g(n, "attributes");
        let keys = json_keys(attrs);
        if val_len(tag) == 0 {
            return Err("MISSING_ELEMENT");
        }
        add(out, "<");
        json_push(out, tag);
        for j in 0..val_len(keys) {
            let name = json_at(keys, j);
            let value = json_get(attrs, name);
            add(out, " ");
            json_push(out, name);
            if (eq(name, "hidden") || eq(name, "disabled") || eq(name, "open"))
                && val_len(value) == 0
            {
                continue;
            }
            add(out, "=\"");
            if eq(value, "Source Model Kappa: @@ui@@") {
                add(out, "Source Model Kappa: ");
                json_push(out, g(fields, "ui"));
            } else {
                escape(out, value)?
            }
            add(out, "\"");
        }
        if g(n, "control") != 0 {
            if val_eq(g(n, "control"), g(attrs, "id")) == 0 {
                return Err("CONTROL_ID_MISMATCH");
            }
            bind(out, ui, g(n, "control"))?;
        }
        add(out, ">");
        if json_to_i32(g(n, "void")) == 1 {
            continue;
        }
        if json_to_i32(g(n, "machineOptions")) == 1 {
            if !eq(tag, "optgroup") {
                return Err("INVALID_MACHINE_SELECTOR");
            }
            let machines = list(ui, "builtInPrisms")?;
            for j in 0..val_len(machines) {
                let machine = json_at(machines, j);
                add(out, "<option value=\"setTransition/");
                escape(out, g(machine, "prism"))?;
                add(out, "\">");
                escape(out, g(machine, "title"))?;
                add(out, "</option>");
            }
        } else if json_to_i32(g(n, "readerOptions")) == 1 {
            if !eq(tag, "optgroup") {
                return Err("INVALID_READER_SELECTOR");
            }
            let options = list(fields, "readerLimits")?;
            for j in 0..val_len(options) {
                let entry = json_at(options, j);
                add(out, "<option value=\"setReaderLimit/");
                escape(out, g(g(g(entry, "properties"), "setting"), "const"))?;
                add(out, "\">");
                escape(out, g(entry, "title"))?;
                add(out, "</option>");
            }
        } else if json_to_i32(g(n, "runtimeOptions")) == 1 {
            if !eq(tag, "optgroup") {
                return Err("INVALID_RUNTIME_SELECTOR");
            }
            let names = json_keys(g(g(fields, "runtime"), "services"));
            for j in 0..val_len(names) {
                let name = json_at(names, j);
                add(out, "<option value=\"setProjection/");
                escape(out, name)?;
                add(out, "\">");
                escape(out, name)?;
                add(out, "</option>");
            }
        } else if json_to_i32(g(n, "configuration")) == 1 {
            let cfg = json_parse(json_stringify(g(ui, "configuration"), 0));
            put(cfg, "modelKappa", g(fields, "ui"));
            put(cfg, "testnet", g(fields, "testnet"));
            put(g(cfg, "releaseMeta"), "kernelSha256", g(fields, "sha"));
            let encoded = json_stringify(cfg, 0);
            if str_contains(encoded, s("<")) != 0 {
                return Err("UNSAFE_EMBEDDED_CONFIG");
            }
            json_push(out, encoded);
        } else {
            let parts = document_parts(
                list(n, "children")?,
                ui,
                fields,
                json_from_i32((depth + 1) as i32),
            );
            for i in 0..val_len(parts) {
                json_push(out, json_at(parts, i));
            }
        }
        add(out, "</");
        json_push(out, tag);
        add(out, ">");
    }
    Ok(())
}
#[inline(always)]
unsafe fn styles(out: i32, rows: i32, palette: i32, depth: usize) -> R<()> {
    if json_type(rows) != 4 {
        return Err("ARRAY_REQUIRED");
    }
    if depth > 16 {
        return Err("STYLE_DEPTH");
    }
    for i in 0..val_len(rows) {
        let row = json_at(rows, i);
        if g(row, "selector") != 0 {
            json_push(out, g(row, "selector"));
            add(out, " {\n");
            let parts = style_parts(
                list(row, "items")?,
                palette,
                json_from_i32((depth + 1) as i32),
            );
            for i in 0..val_len(parts) {
                json_push(out, json_at(parts, i));
            }
            add(out, "}\n");
        } else {
            json_push(out, g(row, "property"));
            add(out, ": ");
            let value = g(row, "value");
            let text = core::str::from_utf8(utf8(value)?).map_err(|_| "BAD_STYLE")?;
            if let Some(name) = text.strip_prefix("token-") {
                let (theme, key) = name.split_once('-').ok_or("BAD_TOKEN")?;
                let v = g(g(g(palette, theme), key), "$value");
                if val_len(v) == 0 {
                    return Err("MISSING_TOKEN");
                }
                json_push(out, v);
            } else {
                json_push(out, value);
            }
            if json_to_i32(g(row, "important")) == 1 {
                add(out, " !important")
            }
            add(out, ";\n");
        }
    }
    Ok(())
}
pub(super) unsafe fn render(t: i32, fields: i32, ui: i32, lib: i32) -> R<i32> {
    let role = g(t, "role");
    let drivers = g(lib, "drivers");
    let out = json_new_arr();
    if eq(role, "document") || eq(role, "stylesheet") {
        let parts = view_parts(role, ui, fields)?;
        return Ok(join(parts, 0, val_len(parts)));
    } else if eq(role, "cache") {
        add(out, "/* Source Model Kappa: ");
        json_push(out, g(fields, "ui"));
        add(out, " */\n");
        let parts=cache::worker_parts(ui, fields)?;
        for i in 0..val_len(parts) {json_push(out,json_at(parts,i));}
    } else if eq(role, "controller") {
        let parts = controller(drivers, ui, g(fields, "ui"))?;
        return Ok(join(parts, 0, val_len(parts)));
    } else if eq(role, "manifest") {
        let manifest = json_parse(json_stringify(g(ui, "manifest"), 0));
        put(manifest, "name", g(fields, "title"));
        return Ok(json_stringify(manifest, 0));
    } else if eq(role, "resource") {
        return Ok(g(t, "value"));
    } else if eq(role, "edgeHost") {
        let parts = edge_host(drivers, g(fields, "runtime"))?;
        return Ok(join(parts, 0, val_len(parts)));
    } else if eq(role, "abi") {
        return Ok(json_get(drivers, role));
    } else {
        return Err("UNKNOWN_PROJECTION");
    }
    Ok(join(out, 0, val_len(out)))
}

#[inline(never)]
unsafe fn controller(drivers: i32, ui: i32, stamp: i32) -> R<i32> {
    let out = json_new_arr();
    let items = list(drivers, "controller")?;
    let mut wired = false;
    for i in 0..val_len(items) {
        let piece = json_at(items, i);
        if json_type(piece) == 3 {
            json_push(out, piece);
        } else if eq(g(piece, "field"), "ui") {
            json_push(out, stamp);
        } else if eq(g(piece, "field"), "interactionGraph") && !wired {
            json_push(out, s("function wireEvents() {\n  installInteractions("));
            json_push(out, json_stringify(g(ui, "interactions"), 0));
            json_push(out, s(", "));
            json_push(out, json_stringify(g(ui, "interactionFlows"), 0));
            json_push(out, s(");\n}"));
            let rows = g(ui, "dynamicControls");
            let ports = g(drivers, "rowPorts");
            let keys = json_keys(ports);
            if json_type(rows) != 5
                || json_type(ports) != 5
                || val_len(keys) != 33
                || val_len(json_keys(rows)) != val_len(keys)
            {
                return Err("INCOMPLETE_ROW_BINDINGS");
            }
            for i in 0..val_len(keys) {
                let name = json_at(keys, i);
                let contract = json_get(ports, name);
                let row = json_get(rows, name);
                if json_type(row) != 5
                    || val_len(json_keys(row)) != 5
                    || ["event", "consent", "exclusive"]
                        .iter()
                        .any(|k| val_eq(g(row, k), g(contract, k)) == 0)
                    || !["notify", "studio", "onboarding", "sandbox", "account"]
                        .iter()
                        .any(|k| eq(g(row, "failure"), k))
                {
                    return Err("INVALID_ROW_BINDING");
                }
                let steps = list(row, "steps")?;
                let effects = list(contract, "allowed")?;
                let seen = json_new_obj();
                if val_len(steps) != val_len(effects) || val_len(steps) == 0 || val_len(steps) > 16
                {
                    return Err("INCOMPLETE_ROW_EFFECTS");
                }
                for j in 0..val_len(steps) {
                    let action = json_at(steps, j);
                    if json_type(action) != 3
                        || json_get(seen, action) != 0
                        || !(0..val_len(effects)).any(|n| val_eq(json_at(effects, n), action) != 0)
                    {
                        return Err("INVALID_ROW_EFFECT");
                    }
                    json_set(seen, action, json_from_bool(1));
                }
            }
            json_push(out, s("\nconst rowControls="));
            json_push(out, json_stringify(rows, 0));
            json_push(out, s(";\n"));

            wired = true;
        } else {
            return Err("BAD_CONTROLLER_PROJECTION");
        }
    }
    if !wired {
        return Err("MISSING_INTERACTION_GRAPH");
    }
    Ok(out)
}
#[inline(never)]
unsafe fn edge_host(drivers: i32, runtime: i32) -> R<i32> {
    let out = json_new_arr();
    let policy = g(runtime, "directory");
    let parts = list(drivers, "edgeHost")?;
    if val_len(parts) != 4
        || val_len(json_keys(policy)) != 7
        || !eq(g(g(policy, "grants"), "type"), "uor.capability-grant.v1")
        || !eq(g(g(policy, "grants"), "named"), "verified-subject")
        || !eq(g(g(policy, "grants"), "wildcard"), "stream")
        || val_len(json_keys(g(policy, "grants"))) != 3
        || !eq(g(policy, "type"), "prism.publisher.directory.v1")
        || !eq(g(policy, "publisher"), "uor://uor.foundation")
        || !eq(g(policy, "binding"), "PRISM_DIRECTORY")
        || !eq(g(policy, "path"), "/proposals.json")
        || !eq(
            json_stringify(g(policy, "roles"), 0),
            r#"["maintainer","contributor"]"#,
        )
        || !eq(
            json_stringify(g(policy, "issuers"), 0),
            r#"["uor://uor.foundation","uor://uor"]"#,
        )
    {
        return Err("INVALID_DIRECTORY_POLICY");
    }
    json_push(out, json_at(parts, 0));
    json_push(out, json_stringify(policy, 0));
    json_push(out, json_at(parts, 1));
    let issuer = g(runtime, "issuer");
    let discovery = g(issuer, "discovery");
    if val_len(json_keys(issuer)) != 6
        || !eq(g(issuer, "binding"), "PRISM_OPENID")
        || !eq(g(issuer, "publisher"), "uor://uor.foundation")
        || !(30..=600).contains(&num(g(issuer, "requestSeconds"))?)
        || !(10..=90).contains(&num(g(issuer, "codeSeconds"))?)
        || !(30..=900).contains(&num(g(issuer, "sessionSeconds"))?)
        || !eq(
            json_stringify(discovery, 0),
            r#"{"issuer":"https://prism.uor.foundation","authorization_endpoint":"https://prism.uor.foundation/oauth/identity/authorize","token_endpoint":"https://prism.uor.foundation/oauth/identity/token","userinfo_endpoint":"https://prism.uor.foundation/oauth/identity/userinfo","jwks_uri":"https://prism.uor.foundation/.well-known/jwks.json","scopes_supported":["openid"],"subject_types_supported":["public"],"response_types_supported":["code"],"response_modes_supported":["query"],"grant_types_supported":["authorization_code"],"token_endpoint_auth_methods_supported":["none"],"id_token_signing_alg_values_supported":["RS256","EdDSA"],"code_challenge_methods_supported":["S256"],"claims_supported":["iss","sub","aud","iat","exp","nonce","auth_time"],"request_parameter_supported":false,"request_uri_parameter_supported":false,"claims_parameter_supported":false}"#,
        )
    {
        return Err("INVALID_ISSUER_POLICY");
    }
    json_push(out, json_stringify(issuer, 0));
    json_push(out, json_at(parts, 2));
    let interop = g(runtime, "interop");
    if !eq(
        json_stringify(interop, 0),
        r#"{"type":"prism.identity.projection.v1","publisher":"uor://uor.foundation","binding":"PRISM_IDENTITY_PEER","route":"/oauth/identity/projections","audience":"https://prism.uor.foundation","namespace":"uor://uor/prisms/namespace-identity","local":"uor://prism/prisms/user","maxAgeSeconds":30,"observations":["namespace","local","peer","namespace"]}"#,
    ) {
        return Err("INVALID_INTEROP_POLICY");
    }
    json_push(out, json_stringify(interop, 0));
    json_push(out, json_at(parts, 3));
    Ok(out)
}

#[inline(always)]
unsafe fn issue(out: i32, code: &str) {
    let problem = json_new_obj();
    st(problem, "error", code);
    json_push(out, problem);
}
#[inline(never)]
unsafe fn document_parts(rows: i32, ui: i32, fields: i32, level: i32) -> i32 {
    let parts = json_new_arr();
    if let Err(code) = document_nodes(parts, rows, ui, fields, json_to_i32(level) as usize) {
        issue(parts, code);
    }
    parts
}
#[inline(never)]
unsafe fn style_parts(rows: i32, palette: i32, level: i32) -> i32 {
    let parts = json_new_arr();
    if let Err(code) = styles(parts, rows, palette, json_to_i32(level) as usize) {
        issue(parts, code);
    }
    parts
}
#[inline(never)]
unsafe fn view_parts(role: i32, ui: i32, fields: i32) -> R<i32> {
    let out = json_new_arr();
    let parts = if eq(role, "document") {
        document_parts(g(ui, "document"), ui, fields, json_from_i32(0))
    } else if eq(role, "stylesheet") {
        add(out, "/* Source Model Kappa: ");
        json_push(out, g(fields, "ui"));
        add(out, " */\n");
        style_parts(
            g(ui, "stylesheet"),
            g(g(ui, "designTokens"), "color"),
            json_from_i32(0),
        )
    } else {
        return Err("UNKNOWN_PROJECTION");
    };
    for i in 0..val_len(parts) {
        let part = json_at(parts, i);
        if json_type(part) != 3 {
            let error = g(part, "error");
            for reason in [
                "MISSING_TEXT",
                "ARRAY_REQUIRED",
                "DOCUMENT_DEPTH",
                "MISSING_ELEMENT",
                "CONTROL_ID_MISMATCH",
                "MISSING_CONTROL_BINDING",
                "EMPTY_CONTROL_BINDING",
                "INVALID_MACHINE_SELECTOR",
                "INVALID_READER_SELECTOR",
                "INVALID_RUNTIME_SELECTOR",
                "UNSAFE_EMBEDDED_CONFIG",
                "STYLE_DEPTH",
                "BAD_STYLE",
                "BAD_TOKEN",
                "MISSING_TOKEN",
                "WORKSPACE_SIZE_LIMIT",
            ] {
                if eq(error, reason) {
                    return Err(reason);
                }
            }
            return Err("INVALID_VIEW_PART");
        }
        json_push(out, part);
    }
    Ok(out)
}
