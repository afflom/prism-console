// Lower named finite-state grammars to deterministic byte transitions.
// Zero is the rejecting state. The length check precedes every input read.
impl Compiler {
    #[inline(always)]
    unsafe fn language(&mut self, spec: i32, kinds: i32, policy: i32) -> R<i32> {
        let tagged=json_to_i32(g(policy,"tagged"))==1;
        let prefix = g(spec, "prefix");
        let lead = val_len(prefix);
        if json_type(prefix) != 3 || lead > num(g(policy,"maxPrefix"))? as usize || !utf8(prefix)?.is_ascii() {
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
        if min <= lead || min > max || max > num(g(policy,"maxBytes"))? as usize {
            return Err("INVALID_GRAMMAR_RANGE");
        }
        let plan=json_new_obj();
        put(plan,"kind",kinds);
        int(plan,"minimum",min);
        int(plan,"maximum",max);
        int(plan,"lead",lead);
        if lead>0 { put(plan,"prefix",prefix);int(plan,"hasPrefix",1); }
        if eq(kinds,"v"){
            int(plan,"base",self.address);
            int(plan,"capacity",max+1);
            self.address+=max+1;
            if self.address>self.limit{return Err("GRAMMAR_BUFFER_LIMIT");}
        } else if !eq(kinds,"s")&&!eq(kinds,"z"){
            return Err("INVALID_GRAMMAR_INPUT");
        }
        if tagged{
            let id=num(json_get(self.action_targets,g(self.function,"format")))? as usize;
            if id!=31+num(g(self.function,"target"))? as usize{return Err("INVALID_TAGGED_FORMAT");}
            int(plan,"payload",min-lead);
            return Ok(plan);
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
        put(plan,"table",mem_to_str(table.as_ptr(),(count+1)*256));
        int(plan,"initial",initial);
        int(plan,"finals",finals);
        if distinct>0{int(plan,"distinct",distinct);}
        let excluded=list(spec,"forbidden")?;
        if val_len(excluded)>num(g(policy,"excluded"))? as usize{return Err("GRAMMAR_EXCLUSION_LIMIT");}
        if val_len(excluded)>0{
            for i in 0..val_len(excluded){
                let item=json_at(excluded,i);
                if json_type(item)!=3||val_len(item)==0||val_len(item)>max{return Err("INVALID_GRAMMAR_EXCLUSION");}
            }
            put(plan,"excluded",excluded);
        }
        Ok(plan)
    }
}
