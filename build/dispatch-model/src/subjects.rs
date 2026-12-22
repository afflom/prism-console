// Consumers read positional results. Resolve each typed subject against the
// workspace graph, then check its position against the sealed consumer ABI.
impl Compiler {
    unsafe fn batch(&mut self, plan: i32, layout: i32) -> R<()> {
        let ports = list(self.function, "subjects")?;
        let client = g(self.function, "client");
        if json_type(plan) != 4 || val_len(plan) != val_len(ports) + usize::from(client != 0) {
            return Err("INVALID_VERIFICATION_PLAN");
        }
        let graph = g(self.source, "graph");
        let nodes = list(graph, "nodes")?;
        let documents = g(self.source, "models");
        let names = json_keys(documents);
        let ops = json_new_arr();
        for i in 0..val_len(plan) {
            let subject = json_at(plan, i);
            if json_type(subject) != 5 {
                return Err("INVALID_VERIFICATION_SUBJECT");
            }
            let width = val_len(json_keys(subject));
            let values=json_new_obj();
            let templates=g(layout,"templates");
            let template;
            if i == val_len(ports) {
                if width != 1 || val_eq(g(subject, "client"), g(client, "name")) == 0 {
                    return Err("INVALID_REPLAY_CLIENT");
                }
                template=g(templates,"client");
                put(values,"metadata",g(client,"metadata"));
            } else {
                let path = json_at(ports, i);
                let model = g(subject, "model");
                let mut found = 0;
                if width == 1 && safe_key(model) {
                    for n in 0..val_len(names) {
                        let key = json_at(names, n);
                        if val_eq(g(json_get(documents, key), "type"), model) != 0 {
                            if found != 0 {
                                return Err("AMBIGUOUS_VERIFICATION_MODEL");
                            }
                            found = key;
                        }
                    }
                } else if width == 2 && eq(g(subject, "producer"), "console") {
                    for n in 0..val_len(nodes) {
                        let node = json_at(nodes, n);
                        if eq(g(node, "id"), "console")
                            && eq(g(node, "kind"), "process")
                            && includes(list(node, "outputs")?, g(subject, "output"))
                        {
                            if found != 0 {
                                return Err("AMBIGUOUS_VERIFICATION_OUTPUT");
                            }
                            found = g(subject, "output");
                        }
                    }
                } else if width == 1 && eq(g(subject, "evidence"), "standards") {
                    let profiles = list(g(documents, CATALOG), "prisms")?;
                    if val_len(profiles) > 0
                        && includes(list(g(graph, "handoff"), "evidence")?, path)
                        && (0..val_len(profiles))
                            .all(|j| val_eq(g(json_at(profiles, j), "witnessPath"), path) != 0)
                    {
                        found = path;
                    }
                }
                if found == 0 || val_eq(found, path) == 0 {
                    return Err("INVALID_VERIFICATION_SUBJECT");
                }
                template=g(templates,"asset");
                put(values,"resolved",found);
            }
            let op=json_new_obj();
            let keys=json_keys(template);
            for j in 0..val_len(keys){
                let key=json_at(keys,j);
                let spec=json_get(template,key);
                let v=if json_type(spec)==5{json_get(values,g(spec,"subject"))}else{spec};
                if json_type(v)!=3{return Err("INVALID_VERIFICATION_SUBJECT");}
                json_set(op,key,v);
            }
            json_push(ops,op);
        }
        let batch=json_clone(g(layout,"container"));
        json_set(batch,g(layout,"items"),ops);
        self.expression(batch,0)
    }
}
