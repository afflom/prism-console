// Consumers read positional results. Resolve each typed subject against the
// workspace graph, then check its position against the sealed consumer ABI.
impl Compiler {
    unsafe fn batch(&mut self, plan: i32) -> R<()> {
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
            let op = json_new_obj();
            if i == val_len(ports) {
                if width != 1 || val_eq(g(subject, "client"), g(client, "name")) == 0 {
                    return Err("INVALID_REPLAY_CLIENT");
                }
                st(op, "op", "fetch");
                st(op, "method", "GET");
                put(op, "url", g(client, "metadata"));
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
                st(op, "op", "fetch_cid");
                put(op, "path", found);
            }
            json_push(ops, op);
        }
        let batch = json_new_obj();
        st(batch, "op", "batch");
        put(batch, "ops", ops);
        self.expression(batch, 0)
    }
}
