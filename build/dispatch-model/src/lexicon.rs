include!("spans.rs");
// Build a byte-class table for each declared lexical relation. These tables are
// data in linear memory. The original scanners call the generated entry points.
use super::*;
#[inline(never)]
pub(super) unsafe fn lower(kernel: i32, runtime: i32) -> R<i32> {
    let lex = g(runtime, "lexicon");
    let rows = list(lex, "classes")?;
    let sets = g(lex, "sets");
    let fold = g(lex, "fold");
    if !(1..=8).contains(&val_len(rows)) || json_type(sets) != 5 {
        return Err("BAD_LEXICON");
    }
    let mut classes = [0u8; 256];
    let mut lower = [0u8; 256];
    for (i, b) in lower.iter_mut().enumerate() {
        *b = i as u8
    }
    let bits = json_new_obj();
    let groups = json_new_obj();
    let mut chars = [0u8; 128];
    for i in 0..val_len(rows) {
        let row = json_at(rows, i);
        let id = g(row, "id");
        let text = g(row, "characters");
        if json_type(id) != 3 || val_len(id) == 0 || json_get(bits, id) != 0 || json_type(text) != 3
        {
            return Err("LEXICON_GROUP");
        }
        let n = str_to_mem(text, chars.as_mut_ptr(), 128);
        if n == 0 || n >= 128 {
            return Err("LEXICON_RANGE");
        }
        for &c in &chars[..n] {
            if c >= 128 || classes[c as usize] != 0 {
                return Err("AMBIGUOUS_BYTE_CLASS");
            }
            classes[c as usize] = 1 << i;
        }
        json_set(bits, id, json_from_i32(1 << i));
        json_set(groups, id, text);
    }
    let from = json_get(groups, g(fold, "from"));
    let to = json_get(groups, g(fold, "to"));
    if val_len(from) == 0 || val_len(from) != val_len(to) {
        return Err("INVALID_CASE_FOLD");
    }
    let n = str_to_mem(from, chars.as_mut_ptr(), 128);
    let mut target = [0u8; 128];
    str_to_mem(to, target.as_mut_ptr(), 128);
    for i in 0..n {
        lower[chars[i] as usize] = target[i]
    }
    let fs = list(kernel, "functions")?;
    let pages = num(g(kernel, "pages"))? as usize;
    let mut address = 65536 * pages;
    let data = list(kernel, "data")?;
    // Reconstruct the compact vocabulary from the declared text. Its callers
    // use offsets, so a shorter or retired term keeps its original capacity.
    let lookup = json_at(fs, 14);
    let widths = list(lookup, "widths")?;
    let terms = list(lex, "terms")?;
    if !eq(g(lookup, "derive"), "vocabulary") || val_len(terms) != val_len(widths) {
        return Err("INCOMPLETE_VOCABULARY");
    }
    let mut buffer = [0u8; 32768];
    let mut used = 0;
    let mut span = 0;
    for i in 0..val_len(widths) {
        let value = json_at(terms, i);
        let width = num(json_at(widths, i))? as usize;
        let size = val_len(value);
        if width > 255 || used + 2 + width > buffer.len() || json_type(value) != 3 || size > width {
            return Err("INVALID_VOCABULARY_FIELD");
        }
        if size >= 128 {
            buffer[used] = 192 | (size >> 6) as u8;
            used += 1;
            buffer[used] = 128 | (size & 63) as u8;
        } else {
            buffer[used] = size as u8;
        }
        used += 1;
        if str_to_mem(value, buffer[used..].as_mut_ptr(), width + 1) != size
            || !buffer[used..used + size].iter().all(u8::is_ascii)
        {
            return Err("NON_ASCII_VOCABULARY_FIELD");
        }
        used += width;
        span += 1 + width;
    }
    let end = num(json_at(json_at(data, 0), 0))? as usize;
    if end != 65536 + span {
        return Err("VOCABULARY_LAYOUT");
    }
    let segment = json_new_arr();
    json_push(segment, json_from_i32(65536));
    json_push(segment, mem_to_str(buffer.as_ptr(), used));
    json_push(data, segment);
    put(lookup, "locals", json_new_arr());
    let mut code = str_concat(
        s("local.get 0\ni32.const "),
        json_stringify(json_from_i32(span as i32), 0),
    );
    code = str_concat(code,s("\ni32.ge_u\nif\ni32.const 0\nreturn\nend\nlocal.get 0\ni32.const 65537\ni32.add\nlocal.get 0\ni32.load8_u offset=65536\ncall 15"));
    put(lookup, "body", code);
    let mut total = 0;
    for i in 0..val_len(fs) {
        let f = json_at(fs, i);
        if !eq(g(f, "derive"), "lexicon") {
            continue;
        }
        let relation = g(f, "relation");
        let mut table = [0u8; 256];
        if eq(relation, "class") {
            table = classes
        } else if eq(relation, "fold") {
            table = lower
        } else {
            let names = json_get(sets, relation);
            if json_type(names) != 4 || val_len(names) == 0 {
                return Err("MISSING_BYTE_PREDICATE");
            }
            let mut mask = 0u8;
            for j in 0..val_len(names) {
                let bit = num(json_get(bits, json_at(names, j)))? as u8;
                if mask & bit != 0 {
                    return Err("DUPLICATE_BYTE_CLASS");
                }
                mask |= bit;
            }
            for j in 0..256 {
                table[j] = ((classes[j] & mask) != 0) as u8
            }
        }
        let mut latin = [0u8; 512];
        let mut len = 0;
        for b in table {
            if b < 128 {
                latin[len] = b
            } else {
                latin[len] = 192 | (b >> 6);
                len += 1;
                latin[len] = 128 | (b & 63)
            }
            len += 1
        }
        let segment = json_new_arr();
        json_push(segment, json_from_i32(address as i32));
        json_push(segment, mem_to_str(latin.as_ptr(), len));
        json_push(data, segment);
        put(f, "locals", json_new_arr());
        put(
            f,
            "body",
            str_concat(
                s("local.get 0\ni32.const 255\ni32.and\ni32.load8_u offset="),
                json_stringify(json_from_i32(address as i32), 0),
            ),
        );
        address += 256;
        total += 1;
    }
    if total != 6 || val_len(json_keys(sets)) != total - 2 {
        return Err("LEXICON_INCOMPLETE");
    }
    lower_spans(kernel, runtime, bits, address)?;
    int(kernel, "pages", pages + 1);
    Ok(kernel)
}
