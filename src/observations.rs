// Adapt the sealed kernel's read-only test interfaces to typed model calls.
// No call index or raw address is accepted from the editable projection.
impl Compiler {
    unsafe fn observe(&mut self, args: i32, d: usize, send:bool) -> R<()> {
        let name = json_at(args, 0);
        let port = json_get(g(self.function, if send {"destinations"}else{"observers"}), name);
        if json_type(args) != 4 || !safe_key(name) || json_type(port) != 5 {
            return Err("UNDECLARED_OBSERVER");
        }
        let kind = g(port, "result");
        let tuple = eq(kind, "diagnostic");
        let pair = eq(kind, "pair");
        let payload = eq(kind, "payload");
        let replay = eq(kind, "replay");
        let checked = eq(kind, "checkedIssues");
        let issues = eq(kind, "issues") || checked;
        let presence = eq(kind, "presence");
        let frame = tuple || pair || payload || presence;
        if replay {
            self.op("global.get 3\ni32.eqz\nif\ni32.const 1\nglobal.set 3");
        }
        let out = if frame || issues || replay {
            self.temp()
        } else {
            0
        };
        if frame {
            self.op("global.get 1\ni32.const 64\ni32.sub");
            self.arg("local.tee ", out);
            self.op("global.set 1");
            if !payload {
                self.arg("local.get ", out);
            }
        }
        let mut pos = 1;
        let mut signature = [0u8; 16];
        let width = str_to_mem(g(port, "signature"), signature.as_mut_ptr(), 16);
        if width >= 16 {
            return Err("UNKNOWN_OBSERVER_INPUT");
        }
        for &tag in &signature[..width] {
            if tag == b'1' {
                self.op("i32.const 1");
                continue;
            }
            if tag == b'a' && payload {
                self.op("call 14");
                let errors = self.temp();
                self.arg("local.tee ", errors);
                self.arg("local.get ", out);
                self.arg("local.get ", errors);
                self.op("i32.store offset=52");
                continue;
            }
            if tag == b'0' {
                self.op("i32.const 0");
                continue;
            }
            if pos >= val_len(args) {
                return Err("OBSERVER_ARITY");
            }
            let input = json_at(args, pos);
            pos += 1;
            match tag {
                b'K' => {
                    // Forward a named UTF-8 port as the original pointer and byte count.
                    let field = g(input, "$input");
                    let info = json_get(self.ports, field);
                    if !safe_key(field)
                        || val_len(json_keys(input)) != 1
                        || info == 0
                        || num(json_at(info, 1))? != b's' as u32
                    {
                        return Err("INVALID_TEXT_PORT");
                    }
                    let pos = num(json_at(info, 0))? as usize;
                    self.arg("local.get ", pos);
                    self.arg("local.get ", pos + 1);
                }
                b'S' if payload => {
                    self.arg("local.get ", out);
                    self.expression(input, d + 1)?;
                    self.arg("local.get ", out);
                    self.op("i32.const 48\ncall 0");
                    let width = self.temp();
                    self.arg("local.tee ", width);
                    self.op("i32.const 48");
                    self.arg("local.get ", width);
                    self.op("i32.const 48\ni32.lt_u\nselect")
                }
                b'R' => {
                    // Two disjoint, bounded UTF-8 arguments for the existing
                    // replaceText span. Only the sealed rule binds this ABI.
                    if &signature[..width]!=b"vRR" || !eq(g(self.function,"service"),"mcp.compatibility") ||
                        g(self.function,"layouts")==0 {return Err("INVALID_TEXT_PORT");}
                    let address=self.limit+256*(pos-3);
                    let size=self.temp();
                    self.arg("i32.const ",address);
                    self.expression(input,d+1)?;
                    self.arg("i32.const ",address);
                    self.op("i32.const 256\ncall 0");
                    self.arg("local.tee ",size);
                    self.op("i32.const 256\ni32.ge_u\nif\nlocal.get 0\nreturn\nend");
                    self.arg("local.get ",size);
                }
                b's' => {
                    if json_type(input) != 3 {
                        return Err("EXPECTED_TEXT_SAMPLE");
                    }
                    self.span(input)?;
                }
                b'T' => {
                    // Pass only complete byte sequences to the markup and provenance readers.
                    self.arg("i32.const ", self.limit);
                    self.expression(input, d + 1)?;
                    let bytes = self.temp();
                    self.arg("local.tee ", bytes);
                    self.op("call 1\ni32.const 1048576\ni32.le_u\nif");
                    self.arg("local.get ", bytes);
                    self.arg("i32.const ", self.limit);
                    self.op("i32.const 1048576\ncall 9");
                    self.arg("local.set ", bytes);
                    self.op("else\ni32.const 0");
                    self.arg("local.set ", bytes);
                    self.op("end");
                    self.arg("local.get ", bytes);
                }
                b'B' => {
                    self.op("i32.const 1265552");
                    self.expression(input, d + 1)?;
                    self.op("i32.const 1265552\ni32.const 98304\ncall 9");
                }
                b'v' | b'i' => {
                    self.expression(input, d + 1)?;
                    if tag == b'i' {
                        self.op("call 12")
                    }
                }
                _ => return Err("UNKNOWN_OBSERVER_INPUT"),
            }
        }
        if pos != val_len(args) {
            return Err("OBSERVER_ARITY");
        }
        if issues {
            self.op("call 14");
            self.arg("local.tee ", out)
        }
        self.arg("call ", num(g(port, "target"))? as usize);
        if replay {
            self.arg("local.set ", out);
            self.op("i32.const 0\nglobal.set 3\nelse\ni32.const 0");
            self.arg("local.set ", out);
            self.op("end");
            self.arg("local.get ", out)
        } else if frame {
            if presence {
                self.arg("local.get ", out);
                self.op("i32.load\ncall 24");
            } else if pair {
                self.op("call 4");
                self.literal(s("authority"))?;
                self.arg("local.get ", out);
                self.op("i32.load\ncall 10");
                self.literal(s("mixed"))?;
                self.arg("local.get ", out);
                self.op("i32.load8_u offset=4\ncall 24\ncall 10");
            } else if payload {
                self.arg("local.get ", out);
                self.op("i32.load offset=52")
            } else {
                // On success the first pointer is null and the length is unspecified.
                self.arg("local.get ", out);
                self.op("i32.load");
                self.arg("local.get ", out);
                self.op("i32.load offset=4\ni32.const 0");
                self.arg("local.get ", out);
                self.op("i32.load\nselect\ncall 15");
            }
            self.arg("local.get ", out);
            self.op("i32.const 64\ni32.add\nglobal.set 1");
        } else if issues {
            if checked {
                self.op("drop")
            }
            self.arg("local.get ", out)
        } else if eq(kind,"integer") {
            self.op("call 28")
        } else if eq(kind, "boolean") {
            self.op("call 24")
        } else if !eq(kind, "value") {
            return Err("UNKNOWN_OBSERVER_RESULT");
        }
        Ok(())
    }
    unsafe fn trials(&mut self, rows: i32, d: usize) -> R<()> {
        if !eq(g(self.function, "service"), "testnet.inventory")
            || json_type(rows) != 4
            || val_len(rows) == 0
            || val_len(rows) > 256
        {
            return Err("INVALID_TESTNET_INVENTORY");
        }
        self.op("call 14");
        for i in 0..val_len(rows) {
            let row = json_at(rows, i);
            let id = g(row, "id");
            let expect = g(row, "expect");
            if val_eq(
                id,
                str_concat(s("D-"), json_stringify(json_from_i32(i as i32 + 1), 0)),
            ) == 0
                || !safe_key(g(row, "label"))
                || json_type(expect) != 5
                || val_len(json_keys(row)) != 3
            {
                return Err("INVALID_TESTNET_CASE");
            }
            self.op("call 4");
            self.literal(s("id"))?;
            self.literal(id)?;
            self.op("call 10");
            self.literal(s("caseKappa"))?;
            self.literal(digest(json_stringify(row, 1)))?;
            self.op("call 10");
            self.literal(s("caught"))?;
            self.expression(expect, d + 1)?;
            self.op("i32.const 1\ncall 24\ncall 5\ncall 24\ncall 10\ncall 18");
        }
        Ok(())
    }
}
