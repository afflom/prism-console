// Every machine has its own range of state ordinals. Event ordinals are local.
use super::*;
pub(super) unsafe fn find(a: i32, v: i32) -> Option<usize> {
    (0..val_len(a)).find(|i| val_eq(json_at(a, *i), v) != 0)
}
unsafe fn constant(code: i32, n: usize) {
    json_push(code, json_stringify(json_from_i32(n as i32), 0));
}
#[inline(never)]
unsafe fn machine_plan(ui:i32) -> R<i32> {
    let prisms = list(ui, "builtInPrisms")?;
    let registry = json_new_obj();
    let rows = json_new_arr();
    if val_len(prisms) == 0 || val_len(prisms) > 64 {
        return Err("BAD_MACHINE_COUNT");
    }
    for i in 0..val_len(prisms) {
        let p = json_at(prisms, i);
        let name = g(p, "prism");
        if !services::safe_key(name) || json_get(registry, name) != 0 {
            return Err("INVALID_MACHINE_ID");
        }
        let uml = g(g(p, "facets"), "uml");
        let states = list(uml, "states")?;
        let edges = list(uml, "transitions")?;
        if val_len(states) > 256
            || val_len(edges) > 256
            || find(states, g(uml, "initialState")).is_none()
        {
            return Err("INVALID_MACHINE");
        }
        for k in 0..val_len(states) {
            let node = json_at(states, k);
            if json_type(node) != 3 || val_len(node) == 0 || find(states, node) != Some(k) {
                return Err("INVALID_STATE");
            }
        }
        let events = json_new_arr();
        let base = 256 * i;
        for j in 0..val_len(edges) {
            let e = json_at(edges, j);
            let action = g(e, "event");
            if json_type(action) != 3 || val_len(action) == 0 {
                return Err("EVENT_REQUIRED");
            }
            let from = find(states, g(e, "from")).ok_or("BAD_TRANSITION_FROM")?;
            let to = find(states, g(e, "to")).ok_or("BAD_TRANSITION_TO")?;
            for k in 0..j {
                let other = json_at(edges, k);
                if val_eq(g(e, "from"), g(other, "from")) != 0
                    && val_eq(action, g(other, "event")) != 0
                {
                    return Err("AMBIGUOUS_TRANSITION");
                }
            }
            let ev = if let Some(pos) = find(events, action) {
                pos
            } else {
                json_push(events, action);
                val_len(events) - 1
            };
            let row=json_new_obj();
            int(row,"state",base+from);
            int(row,"event",ev);
            int(row,"next",base+to);
            json_push(rows,row);
        }
        let info = json_new_obj();
        put(info, "uml", uml);
        int(info, "offset", base);
        put(info, "events", events);
        json_set(registry, name, info);
    }
    let plan=json_new_obj();
    put(plan,"registry",registry);
    put(plan,"rows",rows);
    Ok(plan)
}
// The backend consumes numeric coordinates only. State names and event
// resolution are the responsibility of the sealed machine relation.
#[inline(never)]
pub(super) unsafe fn lower(kernel:i32,ui:i32)->R<i32>{
    let plan=machine_plan(ui)?;
    let registry=g(plan,"registry");
    let rows=list(plan,"rows")?;
    let code=json_new_arr();
    for i in 0..val_len(rows){
        let row=json_at(rows,i);
            json_push(code, s("local.get 0\ni32.const "));
            constant(code, num(g(row,"state"))? as usize);
            json_push(code, s("\ni32.eq\nlocal.get 1\ni32.const "));
            constant(code, num(g(row,"event"))? as usize);
            json_push(code, s("\ni32.eq\ni32.and\nif\ni32.const "));
            constant(code, num(g(row,"next"))? as usize);
            json_push(code, s("\nreturn\nend\n"));
    }
    json_push(code, s("i32.const -1"));
    let f = exported(kernel,s("workspace_transition"))?;
    if !eq(g(f, "derive"), "builtInPrisms.uml") {
        return Err("MISSING_TRANSITION_EXPORT");
    }
    put(f, "body", join(code, 0, val_len(code)));
    Ok(registry)
}
pub(super) unsafe fn run(ctx: i32, reg: i32, out: i32) -> R<i32> {
    let p = g(ctx, "prism");
    let info = json_get(reg, p);
    if info == 0 {
        return Err("UNKNOWN_PRISM");
    }
    let uml = g(info, "uml");
    let states = list(uml, "states")?;
    let state = if g(ctx, "state") == 0 {
        g(uml, "initialState")
    } else {
        g(ctx, "state")
    };
    let event = g(ctx, "event");
    let from = find(states, state).ok_or("UNKNOWN_STATE")?;
    let ev = find(g(info, "events"), event).ok_or("UNKNOWN_EVENT")?;
    let offset = json_to_i32(g(info, "offset"));
    let next = workspace_transition(offset + from as i32, ev as i32);
    if next < offset || (next - offset) as usize >= val_len(states) {
        return Err("TRANSITION_UNAVAILABLE");
    }
    put(out, "prism", p);
    put(out, "state", state);
    put(out, "event", event);
    put(out, "nextState", json_at(states, (next - offset) as usize));
    st(out, "executedBy", "workspace_transition");
    Ok(out)
}
// Execute the cross product against the running export, including missing transitions.
pub(super) unsafe fn test(reg: i32, out: i32) -> R<i32> {
    let keys = json_keys(reg);
    let cases = json_new_arr();
    let mut failed = 0;
    for i in 0..val_len(keys) {
        let id = json_at(keys, i);
        let entry = json_get(reg, id);
        let offset = json_to_i32(g(entry, "offset"));
        let events = list(entry, "events")?;
        let uml = g(entry, "uml");
        let states = list(uml, "states")?;
        let edges = list(uml, "transitions")?;
        if val_len(events) == 0 || val_len(cases) + val_len(events) * val_len(states) > 4096 {
            return Err("INVALID_TESTNET_SIZE");
        }
        for j in 0..val_len(states) {
            let from = json_at(states, j);
            for k in 0..val_len(events) {
                let event = json_at(events, k);
                let mut expected = -1;
                for n in 0..val_len(edges) {
                    let edge = json_at(edges, n);
                    if val_eq(g(edge, "from"), from) != 0 && val_eq(g(edge, "event"), event) != 0 {
                        expected =
                            offset + find(states, g(edge, "to")).ok_or("BAD_TRANSITION_TO")? as i32;
                    }
                }
                let got = workspace_transition(offset + j as i32, k as i32);
                let row = json_new_obj();
                put(row, "prism", id);
                put(row, "state", from);
                put(row, "event", event);
                put(row, "expected", json_from_i32(expected));
                put(row, "observed", json_from_i32(got));
                put(row, "pass", json_from_bool((got == expected) as i32));
                if got != expected {
                    failed += 1;
                }
                json_push(cases, row);
            }
        }
    }
    st(out, "suite", "builtInPrisms.uml");
    put(out, "cases", cases);
    int(out, "total", val_len(cases));
    int(out, "failed", failed);
    put(
        out,
        "transitionsPassed",
        json_from_bool((failed == 0) as i32),
    );
    Ok(out)
}
