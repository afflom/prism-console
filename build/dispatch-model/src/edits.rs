// A checkpoint is a replayable delta, not a mutable reference to the browser's state.
use super::*;
#[inline(always)]
unsafe fn change(ui: i32, e: i32, value: i32) -> R<i32> {
    let prisms = list(ui, "builtInPrisms")?;
    for i in 0..val_len(prisms) {
        let p = json_at(prisms, i);
        if val_eq(g(p, "prism"), g(e, "prism")) == 0 {
            continue;
        }
        let uml = g(g(p, "facets"), "uml");
        if machine::find(list(uml, "states")?, value).is_none() {
            return Err("BAD_TRANSITION_TO");
        }
        let edges = list(uml, "transitions")?;
        for j in 0..val_len(edges) {
            let row = json_at(edges, j);
            if val_eq(g(row, "from"), g(e, "from")) != 0
                && val_eq(g(row, "event"), g(e, "event")) != 0
            {
                return Ok(assignment(row, s("to"), value));
            }
        }
    }
    Err("UNKNOWN_TRANSITION")
}
#[inline(never)]
pub(super) unsafe fn reader_limits(root: i32) -> R<i32> {
    let props = g(g(g(root, "graph"), "contextSchema"), "properties");
    let constraints = list(g(g(props, "edits"), "items"), "allOf")?;
    for i in 0..val_len(constraints) {
        let c = json_at(constraints, i);
        if eq(
            g(g(g(g(c, "if"), "properties"), "op"), "const"),
            "setReaderLimit",
        ) {
            return list(g(c, "then"), "oneOf");
        }
    }
    Err("READER_SCHEMA_REQUIRED")
}
#[inline(always)]
unsafe fn change_limit(root: i32, setting: i32, value: i32) -> R<i32> {
    let options = reader_limits(root)?;
    for i in 0..val_len(options) {
        let fields = g(json_at(options, i), "properties");
        if val_eq(setting, g(g(fields, "setting"), "const")) == 0 {
            continue;
        }
        let bound = g(fields, "value");
        let range = num(g(bound, "minimum"))?..=num(g(bound, "maximum"))?;
        if !range.contains(&num(value).map_err(|_| "INVALID_READER_LIMIT")?) {
            return Err("INVALID_READER_LIMIT");
        }
        let reader = str_split_get(setting, s("."), 0);
        let field = str_split_get(setting, s("."), 1);
        let rule = json_get(g(g(root, "runtime"), "spans"), reader);
        num(json_get(rule, field))?;
        return Ok(assignment(rule, field, value));
    }
    Err("UNKNOWN_READER_LIMIT")
}
// A decision can name an owner in the private working copy. No handle
// from the decision is ever returned to a caller.
#[inline(always)]
unsafe fn assignment(target: i32, key: i32, value: i32) -> i32 {
    let row = json_new_obj();
    put(row, "target", target);
    put(row, "key", key);
    put(row, "value", value);
    row
}
#[inline(never)]
unsafe fn decision(root: i32, e: i32) -> R<i32> {
    let ui = g(g(root, "models"), UI);
    let op = g(e, "op");
    let value = g(e, "value");
    let keys = json_keys(e);
    for i in 0..val_len(keys) {
        let k = json_at(keys, i);
        if !(eq(k, "op")
            || eq(k, "value")
            || ((eq(op, "setControlLabel") || eq(op, "setRoute")) && eq(k, "control"))
            || (eq(op, "setReaderLimit") && eq(k, "setting"))
            || (eq(op, "setFlowPolicy") && eq(k, "field"))
            || (eq(op, "setProjection") && (eq(k, "service") || eq(k, "path")))
            || (eq(op, "setTransition") && (eq(k, "prism") || eq(k, "event") || eq(k, "from"))))
        {
            return Err("UNSUPPORTED_EDIT_FIELD");
        }
    }
    if eq(op, "setProjection") {
        let services = g(g(root, "runtime"), "services");
        let key = g(e, "service");
        let def = json_get(services, key);
        if json_type(key) != 3 || json_type(def) != 5 || g(def, "inputs") == 0 {
            return Err("UNKNOWN_RUNTIME_SERVICE");
        }
        if json_type(value) == 0 {
            return Err("MISSING_RUNTIME_OUTPUT");
        }
        let path = g(e, "path");
        if path == 0 {
            let normalized = json_parse(json_stringify(value, 1));
            return Ok(assignment(def, s("output"), normalized));
        } else {
            let change = assignment(g(def, "output"), path, value);
            st(change, "mode", "scalar");
            return Ok(change);
        }
    } else if eq(op, "setReaderLimit") {
        return change_limit(root, g(e, "setting"), value);
    } else if eq(op, "setFlowPolicy") {
        let field = g(e, "field");
        let limits = if [
            "initialCredits",
            "minCredits",
            "maxCredits",
            "circuitBreakerFailureThreshold",
        ]
        .iter()
        .any(|key| eq(field, key))
        {
            1..=128
        } else if eq(field, "defaultRetryAfterSec") {
            1..=86400
        } else if eq(field, "deadlineBudgetMs") {
            1000..=86400000
        } else {
            return Err("INVALID_FLOW_POLICY_FIELD");
        };
        if !limits.contains(&num(value).map_err(|_| "INVALID_FLOW_POLICY_VALUE")?) {
            return Err("INVALID_FLOW_POLICY_VALUE");
        }
        let flow = g(g(root, "models"), "/artifacts/flow-control-model.json");
        return Ok(assignment(g(flow, "backpressurePolicy"), field, value));
    } else if eq(op, "setPartBytes") {
        if !(1024..=24000).contains(&num(value)?) {
            return Err("INVALID_PART_SIZE");
        }
        return Ok(assignment(
            g(g(root, "graph"), "transport"),
            s("partBytes"),
            value,
        ));
    } else {
        let bytes = utf8(value)?;
        if bytes.is_empty()
            || bytes.len() > 96
            || bytes.iter().any(|b| b.is_ascii_control() || *b == b'<')
        {
            return Err("INVALID_EDIT_TEXT");
        }
        if eq(op, "setTitle") {
            if bytes.len() > 64 {
                return Err("INVALID_TITLE");
            }
            return Ok(assignment(root, s("title"), value));
        } else if eq(op, "setClientName") {
            let protocol = g(g(root, "models"), "/artifacts/oauth-protocol-model.json");
            return Ok(assignment(
                g(protocol, "selfClientMetadata"),
                s("client_name"),
                value,
            ));
        } else if eq(op, "setControlLabel") {
            if val_len(g(e, "control")) == 0 {
                return Err("UNKNOWN_CONTROL");
            }
            let elements = interactions::elements(list(ui, "document")?, json_from_i32(0));
            let mut button = 0;
            for i in 0..val_len(elements) {
                let item = json_at(elements, i);
                if eq(g(item, "error"), "DOCUMENT_DEPTH") {
                    return Err("DOCUMENT_DEPTH");
                }
                if g(item, "error") != 0 {
                    return Err("ARRAY_REQUIRED");
                }
                let child = g(item, "node");
                if val_eq(g(child, "control"), g(e, "control")) != 0 {
                    if button != 0 {
                        return Err("DUPLICATE_ELEMENT");
                    }
                    button = child;
                }
            }
            if button == 0 {
                return Err("UNKNOWN_CONTROL");
            }
            let content = g(button, "children");
            if !eq(g(button, "element"), "button")
                || val_len(content) != 1
                || json_type(json_at(content, 0)) != 3
            {
                return Err("NOT_A_TEXT_BUTTON");
            }
            let children = json_new_arr();
            json_push(children, value);
            return Ok(assignment(button, s("children"), children));
        } else if eq(op, "setRoute") {
            if !interactions::route(value) {
                return Err("INVALID_ROUTE");
            }
            let events = list(ui, "interactions")?;
            for i in 0..val_len(events) {
                let binding = json_at(events, i);
                let op = g(binding, "operation");
                if val_eq(g(binding, "target"), g(e, "control")) != 0
                    && (eq(op, "navigate") || eq(op, "leaveDrawer"))
                {
                    return Ok(assignment(g(binding, "parameters"), s("route"), value));
                }
            }
            return Err("NOT_A_NAVIGATION_CONTROL");
        } else if eq(op, "setTransition") {
            return change(ui, e, value);
        } else {
            return Err("UNSUPPORTED_EDIT");
        }
    }
}
#[inline(never)]
unsafe fn selected(cursor: &mut core::ops::Range<usize>, target: i32, rows: i32) -> bool {
    for index in cursor {
        if val_eq(target, json_at(rows, index)) != 0 {
            return true;
        }
    }
    false
}
#[inline(never)]
unsafe fn scalar_target(root:i32,path:i32,value:i32)->R<i32>{
        // A checkpoint may change a constant without resending the entire service.
        // Walk only actual keys and existing array positions. Never create fields.
        if json_type(path) != 4 || !(1..=48).contains(&val_len(path)) {
            return Err("INVALID_PROJECTION_PATH");
        }
        let mut parent = root;
        for i in 0..val_len(path) {
            let field = json_at(path, i);
            let key = match json_type(parent) {
                4 if json_type(field) == 2 && (num(field)? as usize) < val_len(parent) => {
                    json_stringify(field, 0)
                }
                5 if json_type(field) == 3 => {
                    let keys = json_keys(parent);
                    if !selected(&mut (0..val_len(keys)), field, keys)
                        || val_len(field)==0
                        || eq(field, "__proto__")
                        || eq(field, "constructor")
                        || eq(field, "prototype")
                    {
                        return Err("INVALID_PROJECTION_PATH");
                    }
                    field
                }
                _ => return Err("INVALID_PROJECTION_PATH"),
            };
            let current = json_get(parent, key);
            if i + 1 == val_len(path) {
                if !(1..=3).contains(&json_type(current)) || json_type(current) != json_type(value)
                {
                    return Err("PROJECTION_SCALAR_TYPE");
                }
                return Ok(assignment(parent,key,value));
            }
            parent = current;
        }
    Err("INVALID_PROJECTION_PATH")
}
#[inline(never)]
unsafe fn edit_batch(chain:i32,edits:i32)->R<i32>{
    if json_type(chain)!=4 || val_len(chain)>128{return Err("HISTORY_LIMIT");}
    if edits!=0 && (json_type(edits)!=4 || !(1..=32).contains(&val_len(edits)) || val_len(chain)+val_len(edits)>128) {
        return Err("EDIT_LIMIT");
    }
    let combined=json_new_arr();
    for group in [chain,edits] {
        for i in 0..val_len(group) {json_push(combined,json_at(group,i));}
    }
    Ok(combined)
}
unsafe fn apply_one(root:i32,e:i32)->R<()> {
    let change=decision(root,e)?;
    let mode=g(change,"mode");
    let target=g(change,"target");
    let key=g(change,"key");
    let value=g(change,"value");
    if eq(mode,"scalar"){
        let edit=scalar_target(target,key,value)?;
        json_set(g(edit,"target"),g(edit,"key"),g(edit,"value"));
    } else if mode == 0 && json_type(target) == 5 && json_type(key) == 3 {
        json_set(target, key, value);
    } else {
        return Err("UNSUPPORTED_EDIT");
    }
    Ok(())
}
#[inline(never)]
unsafe fn history(root: i32, ctx: i32, base: i32) -> R<i32> {
    let prior = g(ctx, "checkpoint");
    let edits = g(ctx, "edits");
    let chain = json_new_arr();
    if prior == 0 && edits == 0 {
        if g(ctx, "checkpointBlake3") != 0 {
            return Err("CHECKPOINT_REQUIRED");
        }
        return Ok(chain);
    }
    if g(ctx, "expectedSource") == 0 {
        return Err("SOURCE_PIN_REQUIRED");
    }
    if g(ctx, "title") != 0 || g(ctx, "partBytes") != 0 {
        return Err("AMBIGUOUS_EDIT");
    }
    if prior != 0 {
        if !eq(g(prior, "type"), "prism.workspace.edit.v1")
            || val_eq(g(prior, "baseSource"), base) == 0
            || val_eq(g(prior, "parentRevision"), g(root, "parentRevision")) == 0
            || val_eq(g(ctx, "checkpointBlake3"), digest(json_stringify(prior, 1))) == 0
        {
            return Err("CHECKPOINT_MISMATCH");
        }
        let history = list(prior, "operations")?;
        if val_len(history) > 128 {
            return Err("HISTORY_LIMIT");
        }
        return Ok(history);
    }
    Ok(chain)
}
#[inline(never)]
pub(super) unsafe fn apply(root: i32, ctx: i32, base: i32, out: i32) -> R<i32> {
    let chain = history(root, ctx, base)?;
    let prior = g(ctx, "checkpoint");
    let edits = g(ctx, "edits");
    if prior == 0 && edits == 0 {
        return Ok(out);
    }
    if prior != 0 {
        for i in 0..val_len(chain) {
            apply_one(root, json_at(chain, i))?;
        }
        if val_eq(g(prior, "resultSource"), digest(json_stringify(root, 0))) == 0 {
            return Err("EDIT_REPLAY_MISMATCH");
        }
    }
    let first=val_len(chain);
    let chain=edit_batch(chain,edits)?;
    for i in first..val_len(chain) {
        apply_one(root,json_at(chain,i))?;
    }
    checkpoint(root, base, chain, out)
}
#[inline(never)]
unsafe fn checkpoint(root: i32, base: i32, chain: i32, out: i32) -> R<i32> {
    let checkpoint = json_new_obj();
    st(checkpoint, "type", "prism.workspace.edit.v1");
    put(checkpoint, "parentRevision", g(root, "parentRevision"));
    put(checkpoint, "baseSource", base);
    put(checkpoint, "operations", chain);
    put(checkpoint, "resultSource", digest(json_stringify(root, 0)));
    let canonical = json_stringify(checkpoint, 1);
    if utf8(canonical)?.len() > 16000 {
        return Err("CHECKPOINT_TOO_LARGE");
    }
    let key = digest(canonical);
    put(out, "checkpointBlake3", key);
    put(out, "checkpoint", checkpoint);
    // The authenticated draft tool performs the write, separate from this read-only tool.
    let draft_id = str_concat(s("edit-"), blake3_hex(canonical));
    for (verb, field) in [("put_artifact", "save"), ("get_artifact", "restore")] {
        let plan = json_new_obj();
        let args = json_new_obj();
        st(plan, "name", "prism_workspace_draft");
        put(plan, "arguments", args);
        st(args, "action", verb);
        put(args, "draftId", draft_id);
        st(args, "path", "/workspace/edit.json");
        int(args, "chunkIndex", 0);
        if field == "save" {
            st(args, "visibility", "private");
            int(args, "chunkCount", 1);
            st(args, "contentType", "application/json");
            put(args, "contentText", canonical);
        }
        put(out, field, plan);
    }
    Ok(out)
}
