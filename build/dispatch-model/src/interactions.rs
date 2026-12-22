// Lower a graph of reusable effects into data for the browser adapter.
// Each event key can enter exactly one declared flow. Script text is never a model field.
use super::*;

pub(super) unsafe fn route(v: i32) -> bool {
    [
        "home",
        "browser",
        "profile",
        "explorer",
        "settings",
        "onboarding",
        "compiler",
        "testnet",
        "scm",
        "account",
        "studio",
    ]
    .iter()
    .any(|name| eq(v, name))
}

#[inline(never)]
unsafe fn effects(rows: i32, level: i32) -> i32 {
    if json_type(rows) != 4 {
        return s("ARRAY_REQUIRED");
    }
    let depth = json_to_i32(level);
    if depth > 12 || val_len(rows) > 128 {
        return s("FLOW_LIMIT");
    }
    for i in 0..val_len(rows) {
        let step = json_at(rows, i);
        let op = g(step, "effect");
        if eq(op, "branch") {
            for arm in ["yes", "no"] {
                let status = effects(g(step, arm), json_from_i32(depth + 1));
                if !eq(status, "OK") {
                    return status;
                }
            }
        } else if eq(op, "invoke") {
            let service = g(step, "service");
            if ![
                "drawer.open",
                "drawer.close",
                "drawer.render",
                "pins.persist",
                "address.resolve",
                "profile.drawer",
                "clipboard.write",
                "preferences.presence",
                "preferences.theme",
                "preferences.font",
                "preferences.persist",
                "platform.refresh",
                "catalog.subscribe",
                "browser.open",
                "app.open",
                "custody.open",
                "avatar.read",
                "profile.persist",
                "identity.compare",
                "identity.passkey",
                "account.publish",
                "account.link",
                "account.check",
                "account.enroll",
                "account.hydrate",
                "account.skip",
                "onboarding.step",
                "assistant.generate",
                "assistant.test",
                "assistant.register",
                "assistant.load",
                "compiler.rebuild",
                "workspace.edit",
                "graph.evaluate",
                "graph.verify",
                "testnet.execute",
                "scm.scope",
                "scm.drafts",
                "scm.personal",
                "scm.sign",
                "route.apply",
            ]
            .iter()
            .any(|name| eq(service, name))
            {
                return s("UNKNOWN_FLOW_SERVICE");
            }
            if json_type(g(step, "args")) != 4 {
                return s("ARRAY_REQUIRED");
            }
        } else if ![
            "prepare",
            "submit",
            "assign",
            "toggle",
            "require",
            "display",
            "notify",
            "render",
            "navigate",
            "preventDefault",
            "activate",
            "focus",
            "containFocus",
            "input",
            "clear",
            "panel",
            "pause",
            "select",
            "togglePin",
            "history",
            "bookmark",
            "profileFields",
            "include",
            "forget",
            "clearCaches",
            "download",
        ]
        .iter()
        .any(|name| eq(op, name))
        {
            return s("UNKNOWN_FLOW_EFFECT");
        }
    }
    s("OK")
}
// Keep the node handle so a successful edit updates the actual private copy.
#[inline(never)]
pub(super) unsafe fn elements(rows: i32, level: i32) -> i32 {
    let out = json_new_arr();
    let depth = json_to_i32(level);
    if depth > 40 || json_type(rows) != 4 {
        let error = json_new_obj();
        st(
            error,
            "error",
            if depth > 40 {
                "DOCUMENT_DEPTH"
            } else {
                "ARRAY_REQUIRED"
            },
        );
        json_push(out, error);
        return out;
    }
    for i in 0..val_len(rows) {
        let node = json_at(rows, i);
        if json_type(node) != 5 {
            continue;
        }
        let item = json_new_obj();
        put(item, "node", node);
        json_push(out, item);
        let children = g(node, "children");
        if children != 0 {
            let nested = elements(children, json_from_i32(depth + 1));
            for j in 0..val_len(nested) {
                json_push(out, json_at(nested, j));
            }
        }
    }
    out
}
#[inline(never)]
pub(super) unsafe fn validate(ui: i32) -> R<i32> {
    let flows = g(ui, "interactionFlows");
    let events = list(ui, "interactions")?;
    if json_type(flows) != 5 || val_len(events) == 0 || val_len(events) > 1024 {
        return Err("BAD_INTERACTION_GRAPH");
    }
    let names = json_keys(flows);
    let used = json_new_obj();
    let nodes = json_new_obj();
    let found = elements(list(ui, "document")?, json_from_i32(0));
    for i in 0..val_len(found) {
        let entry = json_at(found, i);
        if eq(g(entry, "error"), "DOCUMENT_DEPTH") {
            return Err("DOCUMENT_DEPTH");
        }
        if g(entry, "error") != 0 {
            return Err("ARRAY_REQUIRED");
        }
        let id = g(g(g(entry, "node"), "attributes"), "id");
        if id != 0 {
            if !services::safe_key(id)
                || json_get(nodes, id) != 0
                || eq(id, "@document")
                || eq(id, "@window")
            {
                return Err("DUPLICATE_ELEMENT");
            }
            json_set(nodes, id, json_new_obj());
        }
    }
    put(nodes, "@window", json_new_obj());
    put(nodes, "@document", json_new_obj());
    for i in 0..val_len(events) {
        let e = json_at(events, i);
        let id = g(e, "target");
        let event = g(e, "event");
        let op = g(e, "operation");
        let target = json_get(nodes, id);
        if target == 0 {
            return Err("UNKNOWN_EVENT_TARGET");
        }
        if json_get(target, event) != 0 {
            return Err("DUPLICATE_INTERACTION");
        }
        if !(if eq(id, "@window") {
            eq(event, "hashchange")
        } else if eq(id, "@document") {
            eq(event, "keydown")
        } else {
            ["input", "click", "change", "submit"]
                .iter()
                .any(|x| eq(event, x))
        }) {
            return Err("UNSUPPORTED_EVENT");
        }
        if json_type(json_get(flows, op)) != 5 || json_type(g(e, "parameters")) != 5 {
            return Err("UNRESOLVED_OPERATION");
        }
        if (eq(op, "navigate") || eq(op, "leaveDrawer")) && !route(g(g(e, "parameters"), "route")) {
            return Err("INVALID_ROUTE");
        }
        json_set(target, event, op);
        json_set(used, op, json_from_bool(1));
    }
    for i in 0..val_len(names) {
        let name = json_at(names, i);
        if json_get(used, name) == 0 {
            return Err("UNUSED_FLOW");
        }
        let def = json_get(flows, name);
        let body = list(def, "steps")?;
        if val_len(body) == 0 {
            return Err("EMPTY_FLOW");
        }
        for group in [body, list(def, "onFailure")?] {
            let failure = effects(group, json_from_i32(0));
            if !eq(failure, "OK") {
                for code in [
                    "ARRAY_REQUIRED",
                    "FLOW_LIMIT",
                    "UNKNOWN_FLOW_SERVICE",
                    "UNKNOWN_FLOW_EFFECT",
                ] {
                    if eq(failure, code) {
                        return Err(code);
                    }
                }
                return Err("BAD_INTERACTION_GRAPH");
            }
        }
    }
    Ok(events)
}
