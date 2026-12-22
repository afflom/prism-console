// Shared lowering of predicate graphs to the resident WASM32 SIMD ABI.
use super::*;
unsafe fn literal(out: i32, v: &str) {
    json_push(out, s(v));
}
unsafe fn arg(out: i32, line: &str, v: usize) {
    literal(out, line);
    json_push(out, json_stringify(json_from_i32(v as i32), 0));
    literal(out, "\n");
}
unsafe fn locals(f: i32, ints: usize, vectors: usize) {
    let l = json_new_arr();
    for _ in 0..ints {
        json_push(l, s("i32"));
    }
    for _ in 0..vectors {
        json_push(l, s("v128"));
    }
    put(f, "locals", l);
}
unsafe fn all_present(out: i32, n: usize) {
    for i in 0..n {
        arg(out, "local.get ", i);
        if i == 0 {
            literal(out, "i32x4.splat\n")
        } else {
            arg(out, "i32x4.replace_lane ", i)
        }
    }
    literal(out, "i32x4.all_true");
}
unsafe fn equality(out: i32, bytes: usize) {
    for offset in (0..bytes).step_by(16) {
        for p in 0..2 {
            arg(out, "local.get ", p);
            arg(out, "i32.const ", offset);
            literal(out, "i32.add\nv128.load align=1\n");
        }
        literal(out, "i32x4.eq\n");
        if offset != 0 {
            literal(out, "v128.and\n")
        }
    }
    literal(out, "i32x4.all_true");
}
unsafe fn tuple(out: i32, columns: usize) {
    literal(out, "block\nloop\nlocal.get 0\ni32.eqz\nbr_if 1\n");
    for col in 0..columns {
        literal(out, "local.get 1\n");
        arg(out, "i32.const ", col * 16);
        literal(out, "i32.add\nv128.load align=1\n");
        arg(out, "local.get ", col + 2);
        literal(out, "i32x4.splat\ni32x4.eq\n");
        if col != 0 {
            literal(out, "v128.and\n")
        }
    }
    literal(
        out,
        "v128.any_true\nif\ni32.const 1\nreturn\nend\nlocal.get 1\n",
    );
    arg(out, "i32.const ", 16 * columns);
    literal(out,"i32.add\nlocal.set 1\nlocal.get 0\ni32.const 1\ni32.sub\nlocal.set 0\nbr 0\nend\nend\ni32.const 0");
}
// The first pass computes transitive reachability. The second emits one missing
// mask per active vertex and stores the final closure just before the masks.
unsafe fn closure(out: i32, lanes: usize, limit: usize) {
    literal(out, "local.get 0\n");
    arg(out, "i32.const ", limit);
    literal(out,"i32.gt_u\nif\ni32.const 0\nreturn\nend\nlocal.get 5\nlocal.set 6\nblock\nloop\nlocal.get 3\nlocal.set 7\ni32.const 0\nlocal.set 8\nblock\nloop\nlocal.get 8\nlocal.get 0\ni32.ge_u\nbr_if 1\nlocal.get 3\ni32.const 1\nlocal.get 8\ni32.shl\ni32.and\nif\nlocal.get 4\nlocal.get 8\ni32.const 2\ni32.shl\ni32.add\ni32.load\nlocal.get 3\ni32.or\nlocal.set 3\nend\nlocal.get 8\ni32.const 1\ni32.add\nlocal.set 8\nbr 0\nend\nend\nlocal.get 3\nlocal.get 7\ni32.ne\nbr_if 0\nend\nend\nlocal.get 6\ni32.const 4\ni32.sub\nlocal.get 3\ni32.store\ni32.const 0\nlocal.set 8\ni32.const 1\nlocal.set 9\nblock\nloop\nlocal.get 8\nlocal.get 0\ni32.ge_u\nbr_if 1\nlocal.get 6\n");
    for i in 0..lanes {
        literal(
            out,
            "i32.const -1\ni32.const 0\nlocal.get 3\nlocal.get 8\ni32.shr_u\n",
        );
        arg(out, "i32.const ", 1 << i);
        literal(out, "i32.and\nselect\n");
        if i == 0 {
            literal(out, "i32x4.splat\n")
        } else {
            arg(out, "i32x4.replace_lane ", i)
        }
    }
    literal(out,"local.get 2\ni32x4.splat\nv128.and\nlocal.get 1\nv128.load align=1\nv128.andnot\nlocal.tee 10\nv128.store align=1\nlocal.get 10\nv128.any_true\nif\ni32.const 0\nlocal.set 9\nend\n");
    for id in [1, 6, 8] {
        arg(out, "local.get ", id);
        arg(out, "i32.const ", if id == 8 { lanes } else { 4 * lanes });
        literal(out, "i32.add\n");
        arg(out, "local.set ", id);
    }
    literal(out, "br 0\nend\nend\nlocal.get 9");
}
pub(super) unsafe fn lower(kernel: i32, model: i32) -> R<()> {
    let lanes = num(g(model, "targetVectorLanes"))? as usize;
    if lanes != 4 {
        return Err("UNSUPPORTED_VECTOR_WIDTH");
    }
    let predicates = g(model, "predicates");
    let exports = list(kernel, "exports")?;
    let functions = list(kernel, "functions")?;
    let imports = val_len(list(kernel, "imports")?);
    let mut count = 0;
    for i in 0..val_len(exports) {
        let ex = json_at(exports, i);
        let name = json_at(ex, 0);
        let p = json_get(predicates, name);
        if p == 0 {
            continue;
        }
        let index = num(json_at(ex, 2))? as usize;
        let f = json_at(
            functions,
            index.checked_sub(imports).ok_or("BAD_VECTOR_EXPORT")?,
        );
        if !eq(g(f, "derive"), "vector") || val_eq(g(f, "predicate"), name) == 0 {
            return Err("VECTOR_ABI_MISMATCH");
        }
        let op = g(p, "operator");
        let out = json_new_arr();
        locals(f, 0, 0);
        if eq(op, "laneCount") && eq(name, "query_substrate_lanes") {
            literal(out, "i32.const 4");
        } else if eq(op, "allPresent") && eq(name, "verify_graph_delta_simd") {
            let inputs = list(p, "inputs")?;
            if val_len(inputs) != lanes {
                return Err("BAD_VECTOR_INPUTS");
            }
            all_present(out, val_len(inputs));
        } else if eq(op, "byteEquality") && eq(name, "verify_kappa_simd") {
            let size = num(g(p, "bytes"))? as usize;
            if size != 32 {
                return Err("INVALID_DIGEST_WIDTH");
            }
            equality(out, size);
        } else if eq(op, "anyMatchingTuple") && eq(name, "evaluate_xacml_policy_simd") {
            let cols = list(p, "columns")?;
            if !eq(g(p, "compare"), "equal") || !eq(g(p, "combine"), "all") || val_len(cols) != 2 {
                return Err("BAD_TUPLE_QUERY");
            }
            tuple(out, val_len(cols));
        } else if eq(op, "reachableSubset") && eq(name, "evaluate_completeness_simd") {
            let capacity = num(g(p, "maxVertices"))? as usize;
            let nodes = json_get(model, g(p, "domain"));
            let adj = json_get(model, g(p, "relation"));
            if capacity > 32
                || val_len(nodes) == 0
                || val_len(nodes) > capacity
                || val_len(nodes) != val_len(adj)
                || num(json_get(model, g(p, "required")))? == 0
            {
                return Err("BAD_FACET_DOMAIN");
            }
            locals(f, 4, 1);
            closure(out, lanes, capacity);
        } else {
            return Err("BAD_VECTOR_OPERATOR");
        }
        put(f, "body", join(out, 0, val_len(out)));
        count += 1;
    }
    if count != 5 || val_len(json_keys(predicates)) != count {
        return Err("INCOMPLETE_VECTOR_MODEL");
    }
    Ok(())
}
