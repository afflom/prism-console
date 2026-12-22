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
#[inline(never)]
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
// The bootstrap builds the same typed plan as the resident projection.
// No byte offsets, locals or emitted text are supplied by the caller.
#[inline(never)]
unsafe fn vector_plan(model:i32)->R<i32>{
    if num(g(model,"targetVectorLanes"))?!=4{return Err("UNSUPPORTED_VECTOR_WIDTH");}
    let source=g(model,"predicates");
    if val_len(json_keys(source))!=5{return Err("INCOMPLETE_VECTOR_MODEL");}
    let plans=json_new_obj();
    for (id,op) in [("query_substrate_lanes","laneCount"),("verify_graph_delta_simd","allPresent"),
        ("verify_kappa_simd","byteEquality"),("evaluate_xacml_policy_simd","anyMatchingTuple"),
        ("evaluate_completeness_simd","reachableSubset")]{
        let p=g(source,id);
        if !eq(g(p,"operator"),op){return Err("BAD_VECTOR_OPERATOR");}
        let out=json_new_obj();
        match op{
            "laneCount"=>int(out,"constant",4),
            "allPresent"=>{
                if !eq(json_stringify(g(p,"inputs"),0),r#"["parent","admission","provenance","closure"]"#){return Err("BAD_VECTOR_INPUTS");}
                let entries=json_new_arr();
                for i in 0..4{
                    let row=json_new_obj();
                    int(row,"input",i);
                    json_push(entries,row);
                }
                put(out,"present",entries);
            }
            "reachableSubset"=>{
                let max=num(g(p,"maxVertices"))? as usize;
                let nodes=json_get(model,g(p,"domain"));
                let adj=json_get(model,g(p,"relation"));
                if max>32 || json_type(nodes)!=4 || val_len(nodes)==0 || val_len(nodes)>max ||
                    json_type(adj)!=4 || val_len(nodes)!=val_len(adj) ||
                    num(json_get(model,g(p,"required")))?==0 || !eq(g(p,"result"),"missingFacetMasks"){
                    return Err("BAD_FACET_DOMAIN");
                }
                let limits=json_new_obj();
                int(limits,"lanes",4);int(limits,"bytesPerLane",4);int(limits,"limit",max);
                put(out,"closure",limits);
            }
            _=>{
                let tuple=op=="anyMatchingTuple";
                if tuple{
                    if !eq(g(p,"compare"),"equal")||!eq(g(p,"combine"),"all")||
                       !eq(json_stringify(g(p,"columns"),0),r#"["subject","resource"]"#){return Err("BAD_TUPLE_QUERY");}
                    int(out,"stride",32);
                }else if num(g(p,"bytes"))?!=32{return Err("INVALID_DIGEST_WIDTH");}
                st(out,"quantifier",if tuple{"some"}else{"every"});
                let pairs=json_new_arr();
                for i in 0..2{
                    let pair=json_new_obj();
                    let left=json_new_obj();
                    int(left,"input",if tuple{1}else{0});int(left,"offset",i*16);
                    let right=json_new_obj();
                    int(right,"input",if tuple{2+i}else{1});
                    if tuple{put(right,"broadcast",json_from_bool(1));}else{int(right,"offset",i*16);}
                    put(pair,"left",left);put(pair,"right",right);
                    json_push(pairs,pair);
                }
                put(out,"matches",pairs);
            }
        }
        put(plans,id,out);
    }
    Ok(plans)
}
// Emit a conjunction of lane comparisons. Quantification applies after
// intersection so different rows cannot jointly satisfy a tuple.
unsafe fn comparisons(out:i32,plan:i32)->R<()>{
    let some=eq(g(plan,"quantifier"),"some");
    if some{literal(out,"block\nloop\nlocal.get 0\ni32.eqz\nbr_if 1\n");}
    let pairs=list(plan,"matches")?;
    for i in 0..val_len(pairs){
        let pair=json_at(pairs,i);
        for part in ["left","right"]{
            let term=g(pair,part);
            arg(out,"local.get ",num(g(term,"input"))? as usize);
            if json_to_i32(g(term,"broadcast"))!=0{
                literal(out,"i32x4.splat\n");
            }else{
                arg(out,"i32.const ",num(g(term,"offset"))? as usize);
                literal(out,"i32.add\nv128.load align=1\n");
            }
        }
        literal(out,"i32x4.eq\n");
        if i>0{literal(out,"v128.and\n");}
    }
    if some{
        literal(out,"v128.any_true\nif\ni32.const 1\nreturn\nend\nlocal.get 1\n");
        arg(out,"i32.const ",num(g(plan,"stride"))? as usize);
        literal(out,"i32.add\nlocal.set 1\nlocal.get 0\ni32.const 1\ni32.sub\nlocal.set 0\nbr 0\nend\nend\ni32.const 0");
    }else{literal(out,"i32x4.all_true");}
    Ok(())
}
// The first pass computes transitive reachability. The second emits one missing
// mask per active vertex and stores the final closure just before the masks.
unsafe fn closure(out: i32, lanes: usize, limit: usize, width:usize) {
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
        arg(out, "i32.const ", if id == 8 { lanes } else { width * lanes });
        literal(out, "i32.add\n");
        arg(out, "local.set ", id);
    }
    literal(out, "br 0\nend\nend\nlocal.get 9");
}
#[inline(never)]
pub(super) unsafe fn lower(kernel:i32,model:i32)->R<i32>{
    let plans=vector_plan(model)?;
    let names=json_keys(plans);
    for i in 0..val_len(names){
        let name=json_at(names,i);
        let plan=json_get(plans,name);
        let f=exported(kernel,name)?;
        if !eq(g(f,"derive"),"vector")||val_eq(g(f,"predicate"),name)==0{return Err("VECTOR_ABI_MISMATCH");}
        let out=json_new_arr();
        put(f,"locals",json_new_arr());
        if g(plan,"constant")!=0{
            literal(out,"i32.const ");
            json_push(out,json_stringify(g(plan,"constant"),0));
        }else if g(plan,"matches")!=0{
            comparisons(out,plan)?;
        }else if g(plan,"present")!=0{
            let entries=list(plan,"present")?;
            for j in 0..val_len(entries){
                arg(out,"local.get ",num(g(json_at(entries,j),"input"))? as usize);
                if j==0{literal(out,"i32x4.splat\n");}else{arg(out,"i32x4.replace_lane ",j);}
            }
            literal(out,"i32x4.all_true");
        }else{
            let shape=g(plan,"closure");
            locals(f,4,1);
            closure(out,num(g(shape,"lanes"))? as usize,num(g(shape,"limit"))? as usize,num(g(shape,"bytesPerLane"))? as usize);
        }
        put(f,"body",join(out,0,val_len(out)));
    }
    Ok(kernel)
}
