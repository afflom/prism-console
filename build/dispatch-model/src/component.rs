// Emit a Preview 2 command and pure transition interface. The kernel is the
// original byte slice. No application data or host capability is imported.
static mut COMPONENT: [u8; OUTPUT_LIMIT + 65536] = [0; OUTPUT_LIMIT + 65536];
impl Writer {
    fn append(&mut self, bytes: &[u8]) -> R<()> {
        let end = self.pos + bytes.len();
        if end > self.buf.len() {
            return Err("COMPONENT_LIMIT");
        }
        self.buf[self.pos..end].copy_from_slice(bytes);
        self.pos = end;
        Ok(())
    }
    fn section(&mut self, id: u8, count: usize) -> R<usize> {
        self.byte(id)?;
        let start = self.reserve()?;
        self.uint(count as u32)?;
        Ok(start)
    }
    // Generate an unreachable function for each required UOR host import.
    unsafe fn deny_host(&mut self, k: i32) -> R<()> {
        let imports = list(k, "imports")?;
        let types = list(k, "types")?;
        let n = val_len(imports);
        if n == 0 || n > 256 {
            return Err("COMPONENT_IMPORTS");
        }
        let mut sizes = [0u8; 16];
        let mut codes = [0u8; 256];
        let mut total = 0;
        for i in 0..n {
            let entry = json_at(imports, i);
            let sig = json_at(types, num(json_at(entry, 1))? as usize);
            let params = json_at(sig, 0);
            let result = json_at(sig, 1);
            let arity = val_len(params);
            if arity > 15
                || val_len(result) != 1
                || !eq(json_at(result, 0), "i32")
                || !(0..arity).all(|j| eq(json_at(params, j), "i32"))
            {
                return Err("COMPONENT_HOST_SIGNATURE");
            }
            let slot = match sizes[..total].iter().position(|x| *x == arity as u8) {
                Some(j) => j,
                None => {
                    sizes[total] = arity as u8;
                    total += 1;
                    total - 1
                }
            };
            codes[i] = slot as u8;
        }
        self.byte(1)?;
        let module = self.reserve()?;
        self.append(b"\0asm\x01\0\0\0")?;
        let ts = self.section(1, total)?;
        for &arity in &sizes[..total] {
            self.append(&[0x60, arity])?;
            for _ in 0..arity {
                self.byte(0x7f)?
            }
            self.append(&[1, 0x7f])?;
        }
        self.finish(ts)?;
        let funcs = self.section(3, n)?;
        self.append(&codes[..n])?;
        self.finish(funcs)?;
        let exports = self.section(7, n)?;
        for i in 0..n {
            self.text(json_at(json_at(imports, i), 0))?;
            self.byte(0)?;
            self.uint(i as u32)?;
        }
        self.finish(exports)?;
        let body = self.section(10, n)?;
        for _ in 0..n {
            self.append(&[3, 0, 0, 0x0b])?
        }
        self.finish(body)?;
        self.finish(module)
    }
    fn expect_value(&mut self, n: i64) -> R<()> {
        self.byte(0x41)?;
        self.signed(n)?;
        // A mismatch returns the error variant of the command result.
        self.append(&[0x47, 4, 0x40, 0x41, 1, 0x0f, 0x0b])
    }
    unsafe fn command(&mut self, exports: i32, machines: i32, part: i32) -> R<()> {
        self.byte(1)?;
        let module = self.reserve()?;
        self.append(b"\0asm\x01\0\0\0")?;
        let ts = self.section(1, 2)?;
        self.append(&[0x60, 2, 0x7f, 0x7f, 1, 0x7f, 0x60, 0, 1, 0x7f])?;
        self.finish(ts)?;
        let uses = self.section(2, 2)?;
        for (i, key) in ["transition", "part-bytes"].iter().enumerate() {
            self.text(s("prism"))?;
            self.text(g(exports, key))?;
            self.append(&[0, i as u8])?;
        }
        self.finish(uses)?;
        let funcs = self.section(3, 1)?;
        self.byte(1)?;
        self.finish(funcs)?;
        let output = self.section(7, 1)?;
        self.text(s("run"))?;
        self.append(&[0, 2])?;
        self.finish(output)?;
        let body = self.section(10, 1)?;
        let f = self.reserve()?;
        self.append(&[0, 0x10, 1])?;
        self.expect_value(num(part)? as i64)?;
        let names = json_keys(machines);
        for i in 0..val_len(names) {
            let info = json_get(machines, json_at(names, i));
            let offset = num(g(info, "offset"))? as i64;
            let uml = g(info, "uml");
            let states = list(uml, "states")?;
            let edges = list(uml, "transitions")?;
            let events = list(info, "events")?;
            for j in 0..val_len(states) {
                for e in 0..val_len(events) {
                    let mut next = -1;
                    for t in 0..val_len(edges) {
                        let edge = json_at(edges, t);
                        if val_eq(g(edge, "from"), json_at(states, j)) != 0
                            && val_eq(g(edge, "event"), json_at(events, e)) != 0
                        {
                            next = offset
                                + (0..val_len(states))
                                    .find(|k| val_eq(json_at(states, *k), g(edge, "to")) != 0)
                                    .ok_or("COMPONENT_STATE")?
                                    as i64;
                            break;
                        }
                    }
                    self.byte(0x41)?;
                    self.signed(offset + j as i64)?;
                    self.byte(0x41)?;
                    self.signed(e as i64)?;
                    self.append(&[0x10, 0])?;
                    self.expect_value(next)?;
                }
            }
        }
        self.append(&[0x41, 0, 0x0b])?;
        self.finish(f)?;
        self.finish(body)?;
        self.finish(module)
    }
    unsafe fn interfaces(&mut self, model: i32) -> R<()> {
        // Core instances in declaration order. The guest can only call the
        // denied host. The command can only call the guest's pure exports.
        let instances = self.section(2, 3)?;
        self.append(&[0, 0, 0])?;
        for (module, import) in [(1, "uor_host"), (2, "prism")] {
            self.append(&[0, module, 1])?;
            self.text(s(import))?;
            self.append(&[0x12, module - 1])?;
        }
        self.finish(instances)?;
        let aliases = self.section(6, 3)?;
        let exports = g(model, "exports");
        for (instance, name) in [
            (1, g(exports, "transition")),
            (1, g(exports, "part-bytes")),
            (2, s("run")),
        ] {
            self.append(&[0, 0, 1, instance])?;
            self.text(name)?;
        }
        self.finish(aliases)?;
        // Lift the transition (u32, u32) -> s32, part size () -> u32,
        // and CLI command () -> result<_, _> without a memory or allocator.
        for (func, ty) in [(0, 0), (1, 1), (2, 3)] {
            let types = self.section(7, if func == 2 { 2 } else { 1 })?;
            if func == 0 {
                self.append(&[0x40, 2])?;
                for param in ["state", "event"] {
                    self.text(s(param))?;
                    self.byte(0x79)?
                }
                self.append(&[0, 0x7a])?;
            } else if func == 1 {
                self.append(&[0x40, 0, 0, 0x79])?
            } else {
                self.append(&[0x6a, 0, 0, 0x40, 0, 0, 2])?
            }
            self.finish(types)?;
            let lift = self.section(8, 1)?;
            self.append(&[0, 0, func, 0, ty])?;
            self.finish(lift)?;
        }
        let cli = self.section(5, 1)?;
        self.append(&[1, 1, 0])?;
        self.text(s("run"))?;
        self.append(&[1, 2])?;
        self.finish(cli)?;
        let public = self.section(11, 3)?;
        for (name, kind, index) in [
            (s("transition"), 1, 0),
            (s("part-bytes"), 1, 1),
            (g(model, "command"), 5, 0),
        ] {
            self.byte(0)?;
            self.text(name)?;
            self.append(&[kind, index, 0])?;
        }
        self.finish(public)
    }
}
pub unsafe fn machine_component(k: i32, graph: i32, machines: i32, core: &[u8]) -> R<i32> {
    let model = g(graph, "component");
    let exports = g(model, "exports");
    let checks = list(model, "checks")?;
    if !eq(g(model, "path"), "/artifacts/prism-machine.wasm")
        || !eq(g(model, "command"), "wasi:cli/run@0.2.0")
        || !eq(g(model, "hostAccess"), "deny")
        || val_len(json_keys(model)) != 5
        || !eq(g(exports, "transition"), "workspace_transition")
        || !eq(g(exports, "part-bytes"), "workspace_part_bytes")
        || val_len(json_keys(exports)) != 2
        || val_len(checks) != 2
        || !eq(json_at(checks, 0), "transport.partBytes")
        || !eq(json_at(checks, 1), "builtInPrisms.uml")
    {
        return Err("INVALID_MACHINE_COMPONENT");
    }
    let mut w = Writer {
        buf: &mut COMPONENT,
        pos: 0,
    };
    w.append(b"\0asm\x0d\0\x01\0")?;
    w.deny_host(k)?;
    w.byte(1)?;
    w.uint(core.len() as u32)?;
    w.append(core)?;
    w.command(exports, machines, g(g(graph, "transport"), "partBytes"))?;
    w.interfaces(model)?;
    Ok(mem_to_bytes(w.buf.as_ptr(), w.pos))
}
