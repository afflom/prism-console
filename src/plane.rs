// Construct the synthesis response from the running kernel's public models.
// The byte wrapper is the same emission service used by the staging API.
impl Compiler {
    unsafe fn reference(&mut self, path: i32) -> R<()> {
        let name = json_at(path, 0);
        if json_type(path) != 4 || val_len(path) > 4 {
            return Err("INVALID_PLANE_REFERENCE");
        }
        if eq(name, "version") && val_len(path) == 1 {
            return self.literal(g(self.source, "version"));
        }
        let pos = if eq(name, "rules") {
            1
        } else if eq(name, "patterns") {
            2
        } else if eq(name, "catalog") {
            3
        } else if eq(name, "edge") {
            4
        } else if eq(name, "manifest") {
            6
        } else {
            return Err("UNKNOWN_PLANE_SOURCE");
        };
        self.arg("local.get ", pos);
        for i in 1..val_len(path) {
            let key = json_at(path, i);
            if !safe_key(key) {
                return Err("INVALID_PLANE_KEY");
            }
            self.literal(key)?;
            self.op("call 17");
        }
        Ok(())
    }
    unsafe fn mapped(&mut self, fields: i32, counts: bool) -> R<()> {
        let keys = json_keys(fields);
        for i in 0..val_len(keys) {
            let key = json_at(keys, i);
            if !safe_key(key) {
                return Err("INVALID_PLANE_KEY");
            }
            self.op("local.get 8");
            self.literal(key)?;
            self.reference(json_get(fields, key))?;
            if counts {
                self.op("call 1\ncall 28")
            }
            self.op("call 10\ndrop");
        }
        Ok(())
    }
    unsafe fn reject_plane(&mut self) -> R<()> {
        self.op("if");
        self.literal(s(
            r#"{"synthesized":false,"code":"REBUILD_WORKSPACE_REQUIRED"}"#,
        ))?;
        self.op("call 6\nreturn\nend");
        Ok(())
    }
    unsafe fn control_plane(&mut self, func: i32) -> R<()> {
        let def = g(g(self.source, "runtime"), "controlPlane");
        let entries = list(def, "documents")?;
        let models = g(self.source, "models");
        if !eq(g(func, "derive"), "controlPlane")
            || !eq(g(def, "type"), "prism.control-plane.v1")
            || val_len(entries) != 7
        {
            return Err("INVALID_CONTROL_PLANE");
        }
        self.code = json_new_arr();
        self.locals = json_new_arr();
        self.params = 7;
        for _ in 0..3 {
            self.temp();
        }
        // Missing model inputs, stale version pins and attempted uncompiled
        // replacements must not produce receipts for mixed revisions.
        for i in [1, 2, 3, 4, 6] {
            self.arg("local.get ", i);
            self.op("call 13\ni32.const 5\ni32.ne");
            self.reject_plane()?;
        }
        let pins = g(def, "expected");
        let names = json_keys(pins);
        for i in 0..val_len(names) {
            let k = json_at(names, i);
            self.op("local.get 0");
            self.literal(k)?;
            self.op("call 17\nlocal.tee 9\nif\nlocal.get 9");
            self.reference(json_get(pins, k))?;
            self.op("call 5\ni32.eqz");
            self.reject_plane()?;
            self.op("end")
        }
        for key in [
            "ruleTable",
            "patternsModel",
            "standardsCatalog",
            "mcpSnapshot",
            "kernelChunks",
            "kernelBundleBlake3",
        ] {
            self.op("local.get 0");
            self.literal(s(key))?;
            self.op("call 17");
            self.reject_plane()?;
        }
        self.op("call 4\nlocal.set 7");
        let seen = json_new_obj();
        for i in 0..val_len(entries) {
            let entry = json_at(entries, i);
            let path = g(entry, "path");
            let target = g(entry, "target");
            let from = g(entry, "from");
            let doc = json_get(models, path);
            if json_type(doc) != 5
                || json_get(seen, path) != 0
                || str_starts_with(target, s("uor://")) == 0
            {
                return Err("INVALID_PLANE_OUTPUT");
            }
            json_set(seen, path, entry);
            if eq(from, "edge") && eq(path, EDGE) {
                self.op("local.get 4")
            } else if eq(from, "manifest") && eq(path, MCP) {
                self.op("local.get 6")
            } else {
                let value =
                    if eq(from, "context") && eq(path, "/artifacts/agent-operating-context.json") {
                        operating_context(self.source)?
                    } else if eq(from, "model")
                        && [
                            KERNEL,
                            "/artifacts/runtime-capabilities.json",
                            "/artifacts/prism-media-projections.json",
                            "/artifacts/emission-policy.json",
                        ]
                        .iter()
                        .any(|p| eq(path, p))
                    {
                        doc
                    } else {
                        return Err("UNSUPPORTED_PLANE_OUTPUT");
                    };
                let key = g(entry, "stamp");
                if key != 0 {
                    if eq(key, "kappa") {
                        stamp(value, "kappa");
                    } else if eq(key, "modelKappa") {
                        stamp(value, "modelKappa");
                    } else {
                        return Err("INVALID_PLANE_STAMP");
                    }
                }
                self.literal(json_stringify(value, 0))?;
                self.op("call 6");
            }
            self.op("local.set 8");
            if g(entry, "fields") != 0 {
                self.mapped(g(entry, "fields"), false)?
            }
            self.op("local.get 7");
            self.literal(path)?;
            self.span(path)?;
            self.op("local.get 8");
            self.span(target)?;
            self.op("call 392\ncall 10\ndrop");
        }
        self.op("call 4\nlocal.set 8");
        for k in ["synthesized", "artifactCount", "artifacts", "evaluatedBy"] {
            self.op("local.get 8");
            self.literal(s(k))?;
            match k {
                "synthesized" => self.op("i32.const 1\ncall 24"),
                "artifactCount" => {
                    self.arg("i32.const ", val_len(entries));
                    self.op("call 28")
                }
                "artifacts" => self.op("local.get 7"),
                _ => self.literal(g(def, "evaluatedBy"))?,
            }
            self.op("call 10\ndrop")
        }
        self.mapped(g(def, "summary"), false)?;
        self.mapped(g(def, "counts"), true)?;
        self.op("local.get 8");
        put(func, "locals", self.locals);
        put(func, "body", join(self.code, 0, val_len(self.code)));
        Ok(())
    }
}
