// Only the sealed catalog selects scratch layout. Service inputs cannot supply call slots or code.
use super::*;

include!("operands.rs");
include!("context.rs");
include!("model_input.rs");
struct Compiler {
    widths: i32,
    source: i32,
    data: i32,
    literals: i32,
    address: usize,
    limit: usize,
    symbols: i32,
    function: i32,
    current_slot: usize,
    ports: i32,
    code: i32,
    locals: i32,
    params: usize,
    nodes: usize,
    sink: usize,
    cells:i32,
    forms:i32,
    actions:i32,
    state:i32,
    action_targets:i32,
    adapter_inputs:i32,
    adapter_results:i32,
    required_field:i32,
    traversal:i32,
    each:i32,
    links:i32,
}
unsafe fn includes(items: i32, value: i32) -> bool {
    (0..val_len(items)).any(|i| val_eq(json_at(items, i), value) != 0)
}
pub(super) unsafe fn safe_key(name: i32) -> bool {
    json_type(name) == 3
        && val_len(name) > 0
        && !["__proto__", "constructor", "prototype"]
            .iter()
            .any(|n| eq(name, n))
}
impl Compiler {
    unsafe fn op(&self, text: &str) {
        json_push(self.code, s(text));
        json_push(self.code, s("\n"));
    }
    unsafe fn arg(&self, text: &str, n: usize) {
        json_push(self.code, s(text));
        json_push(self.code, json_stringify(json_from_i32(n as i32), 0));
        json_push(self.code, s("\n"));
    }
    unsafe fn temp(&self) -> usize {
        let index = self.params + val_len(self.locals);
        json_push(self.locals, s("i32"));
        index
    }
    unsafe fn literal(&mut self, value: i32) -> R<()> {
        self.span(value)?;
        self.op("call 15");
        Ok(())
    }
    unsafe fn span(&mut self, value: i32) -> R<()> {
        // One UTF-8 string pool in ten dedicated pages. Encode each byte as a Latin-1
        // scalar for the assembler's binary data format.
        let key = str_concat(s(":"), value);
        let segment = json_get(self.literals, key);
        let (at, len) = if segment != 0 {
            (
                num(json_at(segment, 0))? as usize,
                val_len(json_at(segment, 1)),
            )
        } else {
            let raw = utf8(value)?;
            if raw.len() > 65536 || self.address + raw.len() > self.limit {
                return Err("PROJECTION_LITERAL_LIMIT");
            }
            let at = self.address;
            let mut encoded = [0u8; 131072];
            let mut count = 0;
            for &b in raw {
                if b < 128 {
                    encoded[count] = b;
                } else {
                    encoded[count] = 192 | (b >> 6);
                    count += 1;
                    encoded[count] = 128 | (b & 63);
                }
                count += 1;
            }
            let entry = json_new_arr();
            json_push(entry, json_from_i32(at as i32));
            json_push(entry, mem_to_str(encoded.as_ptr(), count));
            json_set(self.literals, key, entry);
            json_push(self.data, entry);
            self.address += raw.len();
            (at, raw.len())
        };
        self.arg("i32.const ", at);
        self.arg("i32.const ", len);
        Ok(())
    }
    unsafe fn input(&mut self,name:i32)->R<()>{
        self.plan(g(self.forms,"$input"),name,0)
    }
    unsafe fn fields(&mut self, record:i32, d:usize)->R<()> {
        let fields=record_fields(record)?;
        for i in 0..val_len(fields) {
            let spec=json_at(fields,i);
            let node=if json_to_i32(g(spec,"optional"))!=0{g(g(self.forms,"$optional"),"body")}else{self.required_field};
            self.expand(node,Scope{argument:0,bindings:spec,variables:json_new_obj(),depth:d})?;
        }
        Ok(())
    }
    unsafe fn expression(&mut self, v: i32, d: usize) -> R<()> {
        self.nodes += 1;
        if self.nodes
            > (if eq(g(self.function, "service"), "testnet.inventory")
                || eq(g(self.function, "service"), "admission.evaluate")
                || eq(g(self.function, "service"), "workspace.apply")
            {
                8192
            } else {
                1024
            })
            || d > 48
        {
            return Err("RUNTIME_PROJECTION_DEPTH");
        }
        match json_type(v) {
            1 => {
                self.arg("i32.const ", json_to_i32(v) as usize);
                self.op("call 24");
                return Ok(());
            }
            2 => {
                if val_eq(v, json_from_i32(json_to_i32(v))) == 0 {
                    return Err("BAD_RUNTIME_INTEGER");
                }
                json_push(self.code, s("i32.const "));
                json_push(self.code, json_stringify(v, 0));
                self.op("\ncall 28");
                return Ok(());
            }
            3 => return self.literal(v),
            4 => {
                self.op("call 14");
                for i in 0..val_len(v) {
                    self.expression(json_at(v, i), d + 1)?;
                    self.op("call 18");
                }
                return Ok(());
            }
            5 => (),
            _ => return Err("BAD_RUNTIME_EXPRESSION"),
        }
        let keys = json_keys(v);
        let operator = json_at(keys, 0);
        if val_len(keys) == 0 || str_starts_with(operator, s("$")) == 0 {
            self.op("call 4");
            return self.fields(v, d);
        }
        if val_len(keys) != 1 {
            return Err("AMBIGUOUS_RUNTIME_EXPRESSION");
        }
        let arg = json_get(v, operator);
        let intrinsic = json_get(self.forms, operator);
        if intrinsic != 0 {
            return self.intrinsic(intrinsic, arg, d);
        }
        if val_len(operator)>=32{return Err("BAD_RUNTIME_OPERATOR");}
        Err("UNKNOWN_RUNTIME_OPERATOR")
    }
    unsafe fn compile(&mut self, func: i32, rule: i32) -> R<()> {
        self.function = func;
        self.locals = json_new_arr();
        self.code = json_new_arr();
        self.nodes = 0;
        self.sink = if g(func, "sink") == 0 {
            1
        } else {
            num(g(func, "sink"))? as usize
        };
        let names = list(rule, "inputs")?;
        let kinds=g(func,"kinds");
        let layout=parameter_layout(names,kinds)?;
        self.params=num(g(layout,"arity"))? as usize;
        self.ports=g(layout,"ports");
        let action = g(rule, "action");
        if val_eq(action, g(func, "action")) == 0 {
            return Err("PROJECTION_ACTION_MISMATCH");
        }
        self.action_plan(action,rule)?;
        put(func, "locals", self.locals);
        put(func, "body", join(self.code, 0, val_len(self.code)));
        Ok(())
    }
}
#[inline(never)]
pub(super) unsafe fn lower(kernel: i32, source: i32) -> R<i32> {
    let runtime = g(source, "runtime");
    let services = g(runtime, "services");
    if !eq(g(runtime, "type"), "prism.runtime.projections.v1") || json_type(services) != 5 {
        return Err("MISSING_SERVICE_GRAPH");
    }
    // Prevent nested Testnet telemetry from recursively launching a second verification.
    let globals = list(kernel, "globals")?;
    if val_len(globals) != 3 {
        return Err("UNKNOWN_VERIFIER_ABI");
    }
    json_push(globals, json_from_i32(0));
    let pages = num(g(kernel, "pages"))? as usize;
    let address = 65536 * pages;
    // Ten literal pages and a bounded, disjoint region for document observations.
    int(kernel, "pages", pages + 26);
    let functions = list(kernel, "functions")?;
    let symbols=projection_bindings(kernel, services)?;
    let intrinsic = intrinsic_catalog(runtime);
    let links = intrinsic_bindings(kernel,g(intrinsic,"ports"))?;
    let catalog=g(g(services,"compiler.intrinsicCatalog"),"actions");
    let action_targets=json_new_obj();
    let host_count=val_len(list(kernel,"imports")?);
    for i in 0..val_len(functions) {
        let f=json_at(functions,i);
        if eq(g(f,"derive"),"projection"){
            json_set(action_targets,g(f,"service"),json_from_i32((host_count+i) as i32));
        }
    }
    let mut compiler = Compiler {
        actions:g(catalog,"actions"),
        state:g(catalog,"state"),
        action_targets,
        cells:g(kernel,"contextCells"),
        forms:g(intrinsic,"operators"),
        links,
        adapter_inputs:g(intrinsic,"adapterInputs"),
        adapter_results:g(intrinsic,"adapterResults"),
        required_field:g(intrinsic,"requiredField"),
        traversal:g(intrinsic,"traversal"),
        each:g(intrinsic,"each"),
        widths: list(json_at(functions,14),"widths")?,
        source,
        data: list(kernel, "data")?,
        literals: json_new_obj(),
        address,
        limit: address + 10 * 65536,
        symbols,
        function: 0,
        current_slot: 0,
        ports: 0,
        code: 0,
        locals: 0,
        params: 0,
        nodes: 0,
        sink: 1,
    };
    let imports=val_len(list(kernel,"imports")?);
    for i in 0..val_len(functions) {
        let f = json_at(functions, i);
        if eq(g(f, "derive"), "projection") {
            compiler.current_slot=imports+i;
            compiler.compile(f, json_get(services, g(f, "service")))?;
        }
    }
    flow_bindings(g(source,"models"),services)?;
    compiler.control_plane(json_at(functions, 425))?;
    Ok(kernel)
}

include!("subjects.rs");
include!("plane.rs");

include!("contracts.rs");

include!("adapter_inputs.rs");

include!("languages.rs");
include!("word_rules.rs");
include!("filter_span.rs");

include!("guest.rs");

include!("formats.rs");

include!("render.rs");

include!("parameters.rs");
include!("action_plans.rs");

// The seed and the two cold builds consume the same model contracts.
// Keep the symbol index based on the original slot before filtering.
#[inline(never)]
unsafe fn projection_bindings(kernel:i32, services:i32)->R<i32>{
    let functions=list(kernel,"functions")?;
    let imports = val_len(list(kernel, "imports")?);
    let symbols = json_new_obj();
    let mut count = 0;
    let seen=json_new_obj();
    for i in 0..val_len(functions) {
        let f = json_at(functions, i);
        if !eq(g(f, "derive"), "projection") {
            continue;
        }
        let id=g(f,"service");
        if !safe_key(id) || json_get(seen,id)!=0 || json_get(services,id)==0 {
            return Err("INVALID_SERVICE_BINDING");
        }
        json_set(seen,id,id);
        count += 1;
        if utf8(g(f, "kinds"))?.iter().all(|&b| b == b'v')
            && (eq(g(f, "action"), "return")
                || (eq(g(f, "action"), "extend") && (g(f, "reset") != 0 || eq(g(f,"service"),"http.sessionHeaders")))
                || eq(g(f, "action"), "respond")
                || eq(g(f, "action"), "test")
                || eq(g(f, "action"), "integer")
                || eq(g(f, "action"), "recognize"))
        {
            let info = json_new_arr();
            json_push(info, json_from_i32((imports + i) as i32));
            json_push(info, json_from_i32(val_len(g(f, "kinds")) as i32));
            json_push(
                info,
                json_from_bool(
                    (eq(g(f, "action"), "test") || eq(g(f, "action"), "recognize")) as i32,
                ),
            );
            json_push(info, json_from_bool((g(f, "reset") != 0 || eq(g(f,"service"),"http.sessionHeaders")) as i32));
            json_push(info, json_from_bool(eq(g(f, "action"), "integer") as i32));
            json_set(symbols, g(f, "service"), info);
        }
    }
    if count != val_len(json_keys(services)) {
        return Err("RUNTIME_SERVICE_COUNT");
    }
    for i in 0..val_len(functions) {
        let f=json_at(functions,i);
        if !eq(g(f,"derive"),"projection") {continue;}
        let rule=json_get(services,g(f,"service"));
        // A compiler helper can produce instructions for the next generation.
        // Its sealed port names the permitted canonical model layouts.
        let layouts=g(f,"layouts");
        if layouts!=0 && (json_type(layouts)!=4 || !includes(layouts,blake3_hex(json_stringify(rule,1)))) {
            return Err(if eq(g(f,"service"),"draft.entry")||eq(g(f,"service"),"draft.anchor")||eq(g(f,"service"),"draft.seal")||eq(g(f,"service"),"draft.write") {"UNREVIEWED_DRAFT_LAYOUT"} else if eq(g(f,"service"),"capability.allowsUri") || eq(g(f,"service"),"capability.verify") || eq(g(f,"service"),"capability.covers") {"UNREVIEWED_GRANT_LAYOUT"} else if eq(g(f,"service"),"delegation.verify") || eq(g(f,"service"),"account.links") || eq(g(f,"service"),"account.handle") || eq(g(f,"service"),"syntax.handleCharacters") {"UNREVIEWED_PROFILE_LAYOUT"} else {"UNREVIEWED_COMPILER_LAYOUT"});
        }
    }
    Ok(symbols)
}
#[inline(never)]
unsafe fn flow_bindings(models:i32, services:i32)->R<i32>{
    // Bind the selectable transitions to the handlers exposed by the manifest and
    // the guard relations supplied by the editable flow projection.
    let flow = g(models, "/artifacts/flow-control-model.json");
    let states = list(flow, "states")?;
    let terminal = list(flow, "terminalStates")?;
    let edges = list(flow, "transitions")?;
    let tools = list(g(models, "/mcp-manifest.json"), "tools")?;
    let mut events = 0;
    for i in 0..val_len(tools) {
        let t = json_at(tools, i);
        if eq(g(t, "name"), "prism_flow_run") {
            if events != 0 {return Err("MISSING_FLOW_TRANSITIONS");}
            let event = g(g(g(t, "inputSchema"), "properties"), "event");
            events = list(g(g(event, "properties"), "type"), "enum")?;
        }
    }
    let bindings = g(g(g(services, "flow.advance"), "output"), "$let");
    let mut guards = 0;
    for i in 0..val_len(bindings) {
        let pair = json_at(bindings, i);
        if eq(json_at(pair, 0), "guards") {
            if guards != 0 {return Err("MISSING_FLOW_TRANSITIONS");}
            guards = json_at(pair, 1);
        }
    }
    if val_len(edges) == 0
        || val_len(events) == 0
        || json_type(guards) != 5
        || !includes(states, g(flow, "initialState"))
        || val_len(terminal) == 0
    {
        return Err("MISSING_FLOW_TRANSITIONS");
    }
    for values in [states, terminal, events] {
        for i in 0..val_len(values) {
            let k = json_at(values, i);
            if !safe_key(k)
                || machine::find(values, k) != Some(i)
                || (values == terminal && !includes(states, k))
            {
                return Err("INVALID_FLOW_ALPHABET");
            }
        }
    }
    let used = json_new_obj();
    for i in 0..val_len(edges) {
        let t = json_at(edges, i);
        let from = g(t, "from");
        let event = g(t, "event");
        let guard = g(t, "guard");
        if !includes(states, from)
            || includes(terminal, from)
            || !includes(states, g(t, "to"))
            || !includes(events, event)
            || !safe_key(guard)
            || json_get(guards, guard) == 0
        {
            return Err("INVALID_FLOW_TRANSITION");
        }
        json_set(used, event, event);
        for j in 0..i {
            let other = json_at(edges, j);
            if val_eq(g(other, "from"), from) != 0
                && val_eq(g(other, "event"), event) != 0
                && val_eq(g(other, "guard"), guard) != 0
            {
                return Err("DUPLICATE_FLOW_TRANSITION");
            }
        }
    }
    if val_len(json_keys(used)) != val_len(events) {
        return Err("UNBOUND_FLOW_EVENT");
    }
    Ok(events)
}


include!("intrinsics.rs");

include!("expression_plans.rs");
