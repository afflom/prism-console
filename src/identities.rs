// Generate the domain-separated ledger lookups. Literal storage has a distinct
// page so it cannot alias the archived data or the compiler's scratch memory.
use super::*;
unsafe fn literal(data: i32, code: i32, address: &mut usize, value: i32) -> R<()> {
    let width = val_len(value);
    if width == 0 || width > 192 || !utf8(value)?.iter().all(u8::is_ascii_graphic) {
        return Err("INVALID_IDENTITY_DOMAIN");
    }
    let segment = json_new_arr();
    json_push(segment, json_from_i32(*address as i32));
    json_push(segment, value);
    json_push(data, segment);
    for n in [*address, width] {
        json_push(code, s("i32.const "));
        json_push(code, json_stringify(json_from_i32(n as i32), 0));
        json_push(code, s("\n"));
    }
    json_push(code, s("call 15\n"));
    *address += width;
    Ok(())
}
pub(super) unsafe fn lower(kernel: i32, keys: i32, version: i32) -> R<()> {
    let pages = num(g(kernel, "pages"))? as usize;
    if pages == 0 || pages >= 32767 {
        return Err("IDENTITY_MEMORY");
    }
    let mut address = pages * 65536;
    int(kernel, "pages", pages + 1);
    let rows = list(kernel, "functions")?;
    let data = list(kernel, "data")?;
    let domains = json_new_obj();
    for i in 0..val_len(rows) {
        let f = json_at(rows, i);
        if !eq(g(f, "derive"), "identityKey") {
            continue;
        }
        let key = g(f, "key");
        let rule = json_get(keys, key);
        let domain = g(rule, "domain");
        let input = g(rule, "input");
        if val_eq(input, g(f, "argument")) == 0 {
            return Err("IDENTITY_ABI_MISMATCH");
        }
        let algorithm = g(rule, "digest");
        if json_type(rule) != 5 || json_type(domain) != 3 || json_get(domains, domain) != 0 {
            return Err("INVALID_IDENTITY_RULE");
        }
        json_set(domains, domain, key);
        let code = json_new_arr();
        if eq(input, "kernelVersion") && eq(algorithm, "blake3") && num(g(f, "type"))? == 3 {
            literal(data, code, &mut address, s("blake3:"))?;
            literal(data, code, &mut address, str_concat(domain, version))?;
            json_push(code, s("call 8\ncall 3"));
        } else if eq(algorithm, "sha256")
            && num(g(f, "type"))? == 1
            && ["owner", "handle", "namespace", "publicKey", "draftKey"]
                .iter()
                .any(|name| eq(input, name))
        {
            literal(data, code, &mut address, domain)?;
            json_push(code, s("local.get 0\ncall 3\ncall 259"));
        } else {
            return Err("UNSUPPORTED_IDENTITY_RULE");
        }
        put(f, "body", join(code, 0, val_len(code)));
    }
    if val_len(json_keys(domains)) != 7 || val_len(json_keys(keys)) != 7 {
        return Err("INCOMPLETE_IDENTITY_RULES");
    }
    Ok(())
}
