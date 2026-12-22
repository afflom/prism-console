// Lower named finite-state grammars to deterministic byte transitions.
// Zero is the rejecting state. The length check precedes every input read.
impl Compiler {
    #[inline(always)]
    unsafe fn language(&mut self, spec: i32, kinds: i32, tagged: bool) -> R<()> {
        let ptr = self.temp();
        let len = self.temp();
        let prefix = g(spec, "prefix");
        let lead = val_len(prefix);
        if json_type(prefix) != 3 || lead > 64 || !utf8(prefix)?.is_ascii() {
            return Err("INVALID_GRAMMAR_PREFIX");
        }
        let (min, max) = if tagged {
            let format = g(spec, "format");
            if val_eq(g(self.function, "format"), format) == 0 || val_len(json_keys(spec)) != 2 {
                return Err("INVALID_TAGGED_FORMAT");
            }
            let rule = json_get(g(g(self.source, "runtime"), "services"), format);
            let body = g(rule, "output");
            let lo = num(g(body, "minBytes"))? as usize;
            let hi = num(g(body, "maxBytes"))? as usize;
            if lo != hi || lo == 0 || !eq(g(rule, "action"), "recognize") {
                return Err("VARIABLE_TAGGED_FORMAT");
            }
            (lead + lo, lead + hi)
        } else {
            (
                num(g(spec, "minBytes"))? as usize,
                num(g(spec, "maxBytes"))? as usize,
            )
        };
        if min <= lead || min > max || max > 1024 {
            return Err("INVALID_GRAMMAR_RANGE");
        }
        self.op("block");
        if eq(kinds, "v") {
            self.op("local.get 0\ncall 13\ni32.const 3\ni32.ne\nbr_if 0\nlocal.get 0");
            self.arg("i32.const ", self.address);
            self.arg("local.tee ", ptr);
            self.arg("i32.const ", max + 1);
            self.op("call 0");
            self.address += max + 1;
            if self.address > self.limit {
                return Err("GRAMMAR_BUFFER_LIMIT");
            }
        } else if eq(kinds, "s") {
            self.op("local.get 0");
            self.arg("local.set ", ptr);
            self.op("local.get 1");
        } else if eq(kinds, "z") {
            self.op("i32.const 1265552");
            self.arg("local.set ", ptr);
            self.op("local.get 0");
        } else {
            return Err("INVALID_GRAMMAR_INPUT");
        }
        self.arg("local.tee ", len);
        self.arg("i32.const ", min);
        self.op("i32.lt_u\nbr_if 0");
        self.arg("local.get ", len);
        self.arg("i32.const ", max);
        self.op("i32.gt_u\nbr_if 0");
        if lead > 0 {
            self.arg("local.get ", ptr);
            self.arg("i32.const ", lead);
            self.op("call 15");
            self.literal(prefix)?;
            self.op("call 5\ni32.eqz\nbr_if 0");
        }
        if tagged {
            self.arg("local.get ", ptr);
            self.arg("i32.const ", lead);
            self.op("i32.add");
            self.arg("i32.const ", min - lead);
            self.arg("call ", 31 + num(g(self.function, "target"))? as usize);
            self.op("return\nend\ni32.const 0");
            return Ok(());
        }
        let classes = g(spec, "classes");
        let states = g(spec, "states");
        let alphabet = json_keys(classes);
        let names = json_keys(states);
        let count = val_len(names);
        let distinct = num(g(spec, "minimumDistinct"))? as usize;
        if json_type(classes) != 5
            || json_type(states) != 5
            || !(1..=30).contains(&count)
            || !(1..=32).contains(&val_len(alphabet))
            || distinct > 32
            || val_len(json_keys(spec)) != 9
        {
            return Err("INVALID_GRAMMAR");
        }
        let mut columns = [0u8; 256];
        let mut mask = 0u32;
        for i in 0..val_len(alphabet) {
            let key = json_at(alphabet, i);
            if !safe_key(key) {
                return Err("INVALID_SYMBOL_CLASS");
            }
            let symbols = json_get(classes, key);
            let mut selected = [false; 256];
            if json_type(symbols) == 3 && val_len(symbols) > 0 {
                let text = utf8(symbols)?;
                for &b in text {
                    if !b.is_ascii() || selected[b as usize] {
                        return Err("INVALID_SYMBOL_CLASS");
                    }
                    selected[b as usize] = true;
                }
            } else if json_type(symbols) == 4 && val_len(symbols) == 2 {
                let first = num(json_at(symbols, 0))? as usize;
                let last = num(json_at(symbols, 1))? as usize;
                if first > last || last > 255 {
                    return Err("INVALID_SYMBOL_CLASS");
                }
                selected[first..=last].fill(true);
            } else {
                return Err("INVALID_SYMBOL_CLASS");
            }
            for b in 0..256 {
                if !selected[b] {
                    continue;
                }
                if columns[b] != 0 {
                    return Err("OVERLAPPING_SYMBOL_CLASSES");
                }
                columns[b] = (i + 1) as u8;
                if distinct > 0 {
                    let bit = 1u32 << (b & 31);
                    if mask & bit != 0 {
                        return Err("AMBIGUOUS_DISTINCT_SYMBOL");
                    }
                    mask |= bit;
                }
            }
        }
        if distinct > mask.count_ones() as usize {
            return Err("IMPOSSIBLE_DISTINCT_COUNT");
        }
        let initial = machine::find(names, g(spec, "start")).ok_or("UNKNOWN_INITIAL_STATE")? + 1;
        let accepting = list(spec, "accept")?;
        let mut finals = 0;
        for j in 0..val_len(accepting) {
            let state =
                machine::find(names, json_at(accepting, j)).ok_or("UNKNOWN_ACCEPTING_STATE")? + 1;
            if finals & (1 << state) != 0 {
                return Err("DUPLICATE_ACCEPTING_STATE");
            }
            finals |= 1usize << state;
        }
        let mut table = [0u8; 31 * 256];
        let mut edges = [0usize; 31];
        for i in 1..=count {
            let state = json_at(names, i - 1);
            let transitions = json_get(states, state);
            if !safe_key(state) || json_type(transitions) != 5 {
                return Err("INVALID_GRAMMAR_STATE");
            }
            let keys = json_keys(transitions);
            for j in 0..val_len(keys) {
                let key = json_at(keys, j);
                let column = machine::find(alphabet, key).ok_or("UNKNOWN_SYMBOL_CLASS")? + 1;
                let next = machine::find(names, json_get(transitions, key))
                    .ok_or("UNKNOWN_GRAMMAR_STATE")?
                    + 1;
                edges[i] |= 1usize << next;
                for b in 0..256 {
                    if columns[b] as usize == column {
                        table[i * 256 + b] = next as u8;
                    }
                }
            }
        }
        let mut live = 1usize << initial;
        let mut productive = finals;
        for _ in 0..count {
            for i in 1..=count {
                if live & (1 << i) != 0 {
                    live |= edges[i];
                }
                if productive & edges[i] != 0 {
                    productive |= 1usize << i;
                }
            }
        }
        if live & productive != (1usize << (count + 1)) - 2 {
            return Err("UNUSABLE_GRAMMAR_STATE");
        }
        let base = self.temp();
        let state = self.temp();
        let pos = self.temp();
        let byte = self.temp();
        let seen = self.temp();
        self.span(mem_to_str(table.as_ptr(), (count + 1) * 256))?;
        self.op("drop");
        self.arg("local.set ", base);
        self.arg("i32.const ", initial);
        self.arg("local.set ", state);
        self.arg("i32.const ", lead);
        self.arg("local.set ", pos);
        self.op("loop");
        self.arg("local.get ", base);
        self.arg("local.get ", state);
        self.op("i32.const 8\ni32.shl\ni32.add");
        self.arg("local.get ", ptr);
        self.arg("local.get ", pos);
        self.op("i32.add\ni32.load8_u");
        self.arg("local.tee ", byte);
        self.op("i32.add\ni32.load8_u");
        self.arg("local.tee ", state);
        self.op("i32.eqz\nbr_if 1");
        if distinct > 0 {
            self.arg("local.get ", seen);
            self.op("i32.const 1");
            self.arg("local.get ", byte);
            self.op("i32.shl\ni32.or");
            self.arg("local.set ", seen);
        }
        self.arg("local.get ", pos);
        self.op("i32.const 1\ni32.add");
        self.arg("local.tee ", pos);
        self.arg("local.get ", len);
        self.op("i32.lt_u\nbr_if 0\nend");
        if distinct > 0 {
            self.arg("local.get ", seen);
            self.op("i32.popcnt");
            self.arg("i32.const ", distinct);
            self.op("i32.lt_u\nbr_if 0");
        }
        let excluded = list(spec, "forbidden")?;
        if val_len(excluded) > 32 {
            return Err("GRAMMAR_EXCLUSION_LIMIT");
        }
        if val_len(excluded) > 0 {
            self.arg("local.get ", ptr);
            self.arg("local.get ", len);
            self.op("call 15");
            self.arg("local.set ", byte);
            for i in 0..val_len(excluded) {
                let item = json_at(excluded, i);
                if json_type(item) != 3 || val_len(item) == 0 || val_len(item) > max {
                    return Err("INVALID_GRAMMAR_EXCLUSION");
                }
                self.arg("local.get ", byte);
                self.literal(item)?;
                self.op("call 16\nbr_if 0");
            }
        }
        self.arg("i32.const ", finals);
        self.arg("local.get ", state);
        self.op("i32.shr_u\ni32.const 1\ni32.and\nreturn\nend\ni32.const 0");
        Ok(())
    }
}
