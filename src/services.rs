// Lower named input and output projections to the handle ABI. The model has no
// numeric function targets, byte offsets or executable text.
use super::*;

struct Compiler {
    widths: i32,
    source: i32,
    data: i32,
    literals: i32,
    address: usize,
    limit: usize,
    symbols: i32,
    function: i32,
    current_slot: usize,
    ports: i32,
    code: i32,
    locals: i32,
    params: usize,
    nodes: usize,
    sink: usize,
    forms:i32,
    links:i32,
}
unsafe fn includes(items: i32, value: i32) -> bool {
    (0..val_len(items)).any(|i| val_eq(json_at(items, i), value) != 0)
}
pub(super) unsafe fn safe_key(name: i32) -> bool {
    json_type(name) == 3
        && val_len(name) > 0
        && !["__proto__", "constructor", "prototype"]
            .iter()
            .any(|n| eq(name, n))
}
impl Compiler {
    unsafe fn op(&self, text: &str) {
        json_push(self.code, s(text));
        json_push(self.code, s("\n"));
    }
    unsafe fn arg(&self, text: &str, n: usize) {
        json_push(self.code, s(text));
        json_push(self.code, json_stringify(json_from_i32(n as i32), 0));
        json_push(self.code, s("\n"));
    }
    unsafe fn temp(&self) -> usize {
        let index = self.params + val_len(self.locals);
        json_push(self.locals, s("i32"));
        index
    }
    unsafe fn literal(&mut self, value: i32) -> R<()> {
        self.span(value)?;
        self.op("call 15");
        Ok(())
    }
    unsafe fn span(&mut self, value: i32) -> R<()> {
        // One UTF-8 string pool in two dedicated pages. Encode each byte as a Latin-1
        // scalar for the assembler's binary data format.
        let key = str_concat(s(":"), value);
        let segment = json_get(self.literals, key);
        let (at, len) = if segment != 0 {
            (
                num(json_at(segment, 0))? as usize,
                val_len(json_at(segment, 1)),
            )
        } else {
            let raw = utf8(value)?;
            if raw.len() > 32768 || self.address + raw.len() > self.limit {
                return Err("PROJECTION_LITERAL_LIMIT");
            }
            let at = self.address;
            let mut encoded = [0u8; 65536];
            let mut count = 0;
            for &b in raw {
                if b < 128 {
                    encoded[count] = b;
                } else {
                    encoded[count] = 192 | (b >> 6);
                    count += 1;
                    encoded[count] = 128 | (b & 63);
                }
                count += 1;
            }
            let entry = json_new_arr();
            json_push(entry, json_from_i32(at as i32));
            json_push(entry, mem_to_str(encoded.as_ptr(), count));
            json_set(self.literals, key, entry);
            json_push(self.data, entry);
            self.address += raw.len();
            (at, raw.len())
        };
        self.arg("i32.const ", at);
        self.arg("i32.const ", len);
        Ok(())
    }
    unsafe fn input(&self, name: i32) -> R<()> {
        if !safe_key(name) {
            return Err("INVALID_RUNTIME_INPUT");
        }
        let info = json_get(self.ports, name);
        if info == 0 {
            return Err("UNBOUND_RUNTIME_INPUT");
        }
        let pos = num(json_at(info, 0))? as usize;
        self.arg("local.get ", pos);
        match num(json_at(info, 1))? as u8 {
            b'v' => (),
            b'd' => self.op("i32.load"),
            b'i' => self.op("call 28"),
            b'b' => self.op("call 24"),
            b't' => self.op("call 45"),
            b's' | b'S' => {
                self.arg("local.get ", pos + 1);
                self.op("call 15");
                if num(json_at(info, 1))? as u8 == b'S' {
                    self.op("i32.const 0");
                    self.arg("local.get ", pos + 1);
                    self.op("select");
                }
            }
            _ => return Err("UNSUPPORTED_PORT_TYPE"),
        }
        Ok(())
    }
    unsafe fn fields(&mut self, record: i32, d: usize) -> R<()> {
        let keys = json_keys(record);
        for i in 0..val_len(keys) {
            let k = json_at(keys, i);
            if !safe_key(k) || str_starts_with(k, s("$")) != 0 {
                return Err("INVALID_RUNTIME_PROPERTY");
            }
            let v = json_get(record, k);
            if json_type(v) == 5 && g(v, "$optional") != 0 {
                if val_len(json_keys(v)) != 1 {
                    return Err("INVALID_OPTIONAL_FIELD");
                }
                let obj = self.temp();
                let value = self.temp();
                self.arg("local.set ", obj);
                self.expression(g(v, "$optional"), d + 1)?;
                self.arg("local.tee ", value);
                self.op("if");
                self.arg("local.get ", obj);
                self.literal(k)?;
                self.arg("local.get ", value);
                self.op("call 10\ndrop\nend");
                self.arg("local.get ", obj);
            } else {
                self.literal(k)?;
                self.expression(v, d + 1)?;
                self.op("call 10");
            }
        }
        Ok(())
    }
    unsafe fn expression(&mut self, v: i32, d: usize) -> R<()> {
        self.nodes += 1;
        if self.nodes
            > (if eq(g(self.function, "service"), "testnet.inventory")
                || eq(g(self.function, "service"), "admission.evaluate")
            {
                8192
            } else {
                1024
            })
            || d > 48
        {
            return Err("RUNTIME_PROJECTION_DEPTH");
        }
        match json_type(v) {
            1 => {
                self.arg("i32.const ", json_to_i32(v) as usize);
                self.op("call 24");
                return Ok(());
            }
            2 => {
                if val_eq(v, json_from_i32(json_to_i32(v))) == 0 {
                    return Err("BAD_RUNTIME_INTEGER");
                }
                json_push(self.code, s("i32.const "));
                json_push(self.code, json_stringify(v, 0));
                self.op("\ncall 28");
                return Ok(());
            }
            3 => return self.literal(v),
            4 => {
                self.op("call 14");
                for i in 0..val_len(v) {
                    self.expression(json_at(v, i), d + 1)?;
                    self.op("call 18");
                }
                return Ok(());
            }
            5 => (),
            _ => return Err("BAD_RUNTIME_EXPRESSION"),
        }
        let keys = json_keys(v);
        let operator = json_at(keys, 0);
        if val_len(keys) == 0 || str_starts_with(operator, s("$")) == 0 {
            self.op("call 4");
            return self.fields(v, d);
        }
        if val_len(keys) != 1 {
            return Err("AMBIGUOUS_RUNTIME_EXPRESSION");
        }
        let arg = json_get(v, operator);
        let intrinsic = json_get(self.forms, operator);
        if intrinsic != 0 {
            return self.intrinsic(intrinsic, arg, d);
        }
        let mut buf = [0u8; 32];
        let len = str_to_mem(operator, buf.as_mut_ptr(), 32);
        if len >= 32 {
            return Err("BAD_RUNTIME_OPERATOR");
        }
        let op = core::str::from_utf8(&buf[..len]).map_err(|_| "BAD_RUNTIME_OPERATOR")?;
        match op {
            "$data" => {
                // A sealed constant document has no expression nodes. The
                // compiled service returns a fresh value on every invocation.
                if g(self.function,"layouts")==0 || json_type(arg)!=5 {
                    return Err("INVALID_CONSTANT_DOCUMENT");
                }
                self.literal(json_stringify(arg,1))?;
                self.op("call 6");
            }
            "$parseJson" => {
                if !eq(g(self.function,"service"),"compiler.editDecision") && !eq(g(self.function,"service"),"edge.resume") && !eq(g(self.function,"service"),"edge.discovery") && !eq(g(self.function,"service"),"graphql.releasePage") && !eq(g(self.function,"service"),"release.nextMinor") && !eq(g(self.function,"service"),"release.candidateProof") && !eq(g(self.function,"service"),"ledger.observations") && !eq(g(self.function,"service"),"identity.anonymous") && !eq(g(self.function,"service"),"request.route") {
                    return Err("INVALID_VERSION_TOKEN");
                }
                self.expression(arg,d+1)?;
                self.op("call 6");
            }
            "$tokens" => {
                let leading=eq(g(arg,"mode"),"leading");
                let fold=g(arg,"fold");
                let needle=g(arg,"contains");
                let term=utf8(needle)?;
                if val_len(json_keys(arg))!=5 || (!leading&&!eq(g(arg,"mode"),"word")) ||
                  json_type(fold)!=1 || !term.is_ascii() || term.len()>128 || (leading&&!term.is_empty()) {
                    return Err("INVALID_TOKEN_MATCH");
                }
                let scan=!term.is_empty();
                let input=self.temp();
                let members=self.temp();
                let length=self.temp();
                let width=self.temp();
                let start=self.temp();
                let matched=self.temp();
                self.expression(g(arg,"input"),d+1)?;
                self.arg("local.set ",input);
                self.expression(g(arg,"members"),d+1)?;
                self.arg("local.set ",members);
                self.arg("local.get ",input);
                self.op("i32.const 166992\ni32.const 262144\ncall 0");
                self.arg("local.tee ",length);
                self.op("i32.const 262144\ni32.gt_u\nif\ni32.const 262144");
                self.arg("local.set ",length);
                self.op("end");
                self.arg("local.get ",members);
                self.op("i32.const 84048\ni32.const 512\ncall 0");
                self.arg("local.tee ",width);
                self.op("i32.const 512\ni32.gt_u\nif\ni32.const 512");
                self.arg("local.set ",width);
                self.op("end");
                self.op("i32.const 0");
                self.arg("local.set ",matched);
                self.op("block");
                if scan {
                    self.arg("i32.const ",self.limit);
                    self.op("i32.const 166992");
                    self.arg("local.get ",length);
                    self.span(needle)?;
                    self.arg("i32.const ",json_to_i32(fold) as usize);
                    self.op("call 40");
                    self.arg("i32.const ",self.limit);
                    self.op("i32.load");
                    self.arg("local.tee ",matched);
                    self.op("br_if 0");
                }
                self.arg("i32.const ",self.limit);
                self.op("i32.const 0\ni32.store");
                if leading {
                    self.op("i32.const 0");
                    self.arg("local.set ",start);
                    self.op("block\nloop");
                    self.arg("local.get ",start);
                    self.arg("local.get ",length);
                    self.op("i32.ge_u\nbr_if 2");
                    self.arg("local.get ",start);
                    self.op("i32.load8_u offset=166992\ncall 71\nbr_if 1");
                    self.arg("local.get ",start);
                    self.op("i32.const 1\ni32.add");
                    self.arg("local.set ",start);
                    self.op("br 0\nend\nend");
                    self.arg("local.get ",start);
                    self.op("i32.eqz\nbr_if 0");
                    self.arg("i32.const ",self.limit);
                    self.arg("local.get ",start);
                    self.op("i32.store\ni32.const 166992");
                    self.arg("local.get ",length);
                    self.arg("i32.const ",self.limit);
                    self.op("call 110");
                    self.arg("i32.const ",self.limit);
                    self.op("i32.load");
                    self.arg("local.get ",length);
                    self.op("i32.ge_u\nbr_if 0");
                }else{
                    self.op("loop\ni32.const 166992");
                    self.arg("local.get ",length);
                    self.arg("i32.const ",self.limit);
                    self.op("call 42");
                    self.arg("local.tee ",start);
                    self.op("i32.const -1\ni32.eq\nbr_if 1");
                }
                self.op("i32.const 84048");
                self.arg("local.get ",width);
                self.op("i32.const 166992");
                if leading {self.arg("local.get ",start);} else {
                    self.arg("local.get ",start);
                    self.op("i32.add");
                    self.arg("i32.const ",self.limit);
                    self.op("i32.load");
                    self.arg("local.get ",start);
                    self.op("i32.sub");
                }
                self.arg("i32.const ",json_to_i32(fold) as usize);
                self.op("call 43");
                self.arg(if leading {"local.set "}else{"local.tee "},matched);
                if !leading {self.op("i32.eqz\nbr_if 0\nend");}
                self.op("end");
                self.arg("local.get ",matched);
                self.op("call 24");
            }
            "$item" => {
                if json_type(arg)!=4 || val_len(arg)!=2 {return Err("BAD_PROJECTION_ARITY");}
                self.expression(json_at(arg,0),d+1)?;
                self.expression(json_at(arg,1),d+1)?;
                self.op("call 12\ncall 20")
            }
            "$sha256Bytes" => {
                // Only digest a complete input. A prefix is not a digest of the message.
                if !eq(g(self.function,"service"),"text.digest") && !eq(g(self.function,"service"),"app.compile") {return Err("INVALID_DIGEST_PORT");}
                let (bytes,answer)=(self.temp(),self.temp());
                self.op("i32.const 0");
                self.arg("local.set ",answer);
                self.expression(arg,d+1)?;
                self.arg("local.set ",bytes);
                self.op("block");
                self.arg("local.get ",bytes);
                self.op("call 13\ni32.const 6\ni32.ne\nbr_if 0");
                self.arg("local.get ",bytes);
                self.op("call 1\ni32.const 98304\ni32.gt_u\nbr_if 0");
                self.arg("i32.const ",self.limit+98304);
                self.arg("i32.const ",self.limit);
                self.arg("local.get ",bytes);
                self.arg("i32.const ",self.limit);
                self.op("i32.const 98304\ncall 9\ncall 224");
                self.arg("i32.const ",self.limit+98304);
                self.op("i32.const 64\ncall 15");
                self.arg("local.set ",answer);
                self.op("end");
                self.arg("local.get ",answer);
            }
            "$last" => {
                let rows=self.temp();
                self.expression(arg,d+1)?;
                self.arg("local.tee ",rows);
                self.arg("local.get ",rows);
                self.op("call 1\ni32.const 1\ni32.sub\ncall 20");
            }
            "$implode" | "$canvas" | "$mediaScript" => self.render_field(op,arg,d)?,
            "$encode64" => {
                if !eq(g(self.function,"service"),"emission.stage") && !eq(g(self.function,"service"),"compiler.handoff") && !eq(g(self.function,"service"),"draft.entry") && !eq(g(self.function,"service"),"statement.signingBytes") && !eq(g(self.function,"service"),"account.statement") && !eq(g(self.function,"service"),"kernel.statement") && !eq(g(self.function,"service"),"statement.envelope") && !eq(g(self.function,"service"),"ledger.intoto") && !eq(g(self.function,"service"),"ledger.statement") && !eq(g(self.function,"service"),"release.envelopeHashes") && !eq(g(self.function,"service"),"app.compile") && !eq(g(self.function,"service"),"media.render") {
                    return Err("INVALID_STATEMENT_ENCODING");
                }
                self.expression(arg,d+1)?;
                self.op("i32.const 0\ncall 22");
            }
            "$observe" | "$send" => self.observe(arg, d, op=="$send")?,
            // The reviewed binding owns every storage location, width and
            // continuation number. Only the selected transition has effects.
            "$transition" => {
                let fields=json_at(arg,0);
                let changes=g(self.function,"changes");
                if json_type(arg)!=4 || val_len(arg)!=2 || json_type(fields)!=5 ||
                   json_type(changes)!=5 || g(self.function,"layouts")==0 {
                    return Err("INVALID_TRANSITION");
                }
                let keys=json_keys(fields);
                for i in 0..val_len(keys) {
                    let name=json_at(keys,i);
                    let port=json_get(changes,name);
                    if !safe_key(name) || port==0 {return Err("UNDECLARED_TRANSITION");}
                    let value=json_get(fields,name);
                    if eq(name,"mode") {
                        if !safe_key(value) {return Err("INVALID_CONTINUATION");}
                        self.op("i32.const 0");
                        self.arg("i32.const ",num(json_get(port,value))? as usize);
                        self.op("i32.store offset=1462436");
                    } else {
                        let kind=json_at(port,0);
                        let addr=num(json_at(port,1))? as usize;
                        if eq(kind,"body") {
                            self.op("local.get 0");
                            self.literal(s("bodyText"))?;
                            self.expression(value,d+1)?;
                            self.op("call 10\ndrop");
                        } else {
                            self.op("i32.const 0");
                            self.expression(value,d+1)?;
                            if eq(kind,"flag") || eq(kind,"word") {
                                self.op("call 12\ni32.eqz\ni32.eqz");
                            } else if eq(kind,"number"){self.op("call 12");}
                            else if !eq(kind,"handle"){return Err("INVALID_TRANSITION");}
                            self.arg(if eq(kind,"flag") {"i32.store8 offset="} else {"i32.store offset="},addr);
                        }
                    }
                }
                self.expression(json_at(arg,1),d+1)?;
            }
            "$cases" => self.trials(arg, d)?,
            "$let" => {
                if json_type(arg) != 4 || val_len(arg) < 2 || val_len(arg) > 33 {
                    return Err("INVALID_BINDINGS");
                }
                let count = val_len(arg) - 1;
                for j in 0..count {
                    let pair = json_at(arg, j);
                    if json_type(pair) != 4 || val_len(pair) != 2 {
                        return Err("INVALID_BINDINGS");
                    }
                    let index = self.temp();
                    self.expression(json_at(pair, 1), d + 1)?;
                    self.arg("local.set ", index);
                    self.bind_local(json_at(pair, 0), index, b'v')?;
                }
                self.expression(json_at(arg, count), d + 1)?;
                for j in 0..count {
                    json_del(self.ports, json_at(json_at(arg, j), 0));
                }
            }
            "$when" => {
                if json_type(arg) != 4 || val_len(arg) != 2 {
                    return Err("BAD_PROJECTION_ARITY");
                }
                let result = self.temp();
                self.op("i32.const 0");
                self.arg("local.set ", result);
                self.expression(json_at(arg, 0), d + 1)?;
                self.op("call 12\nif");
                self.expression(json_at(arg, 1), d + 1)?;
                self.arg("local.set ", result);
                self.op("end");
                self.arg("local.get ", result);
            }
            "$encodeBytes" | "$decodeText" => {
                if !eq(g(self.function, "service"),"artifact.range") {
                    return Err("INVALID_ARTIFACT_CODEC");
                }
                self.expression(arg,d+1)?;
                if op == "$decodeText" {
                    self.op("i32.const 0\ni32.const 1\ncall 19")
                } else {
                    let handle = self.temp();
                    self.arg("local.tee ",handle);
                    self.op("call 13\ni32.const 6\ni32.eq\nif");
                    self.arg("local.get ",handle);
                    self.op("i32.const 0\ncall 22");
                    self.arg("local.set ",handle);
                    self.op("else\ni32.const 0");
                    self.arg("local.set ",handle);
                    self.op("end");
                    self.arg("local.get ",handle);
                }
            }
            "$byteRange" => {
                if !eq(g(self.function,"service"),"artifact.range")
                    || json_type(arg)!=4 || val_len(arg)!=3 {
                    return Err("INVALID_ARTIFACT_SLICE");
                }
                let bytes=self.temp();
                let start=self.temp();
                let width=self.temp();
                let end=self.temp();
                let result=self.temp();
                self.expression(json_at(arg,0),d+1)?;
                self.arg("local.set ",bytes);
                for (n,slot) in [(1,start),(2,width)] {
                    self.expression(json_at(arg,n),d+1)?;
                    self.op("call 12");
                    self.arg("local.set ",slot);
                }
                self.op("i32.const 0");
                self.arg("local.set ",result);
                self.op("block");
                self.arg("local.get ",bytes);
                self.op("call 13\ni32.const 6\ni32.ne\nbr_if 0");
                self.arg("local.get ",start);
                self.arg("local.get ",bytes);
                self.op("call 1\ni32.gt_u\nbr_if 0");
                self.arg("local.get ",width);
                self.op("i32.const 0\ni32.lt_s\nbr_if 0");
                self.arg("local.get ",bytes);
                self.arg("local.get ",start);
                self.arg("local.get ",start);
                self.arg("local.get ",width);
                self.op("i32.add");
                self.arg("local.tee ",end);
                self.arg("local.get ",bytes);
                self.op("call 1");
                self.arg("local.get ",end);
                self.arg("local.get ",bytes);
                self.op("call 1\ni32.lt_u\nselect\ncall 2");
                self.arg("local.set ",result);
                self.op("end");
                self.arg("local.get ",result);
            }
            "$blocks" => {
                // Split the byte sequence without decoding fragments. Keep the
                // empty input as one zero-length block. Refuse truncation.
                let text=eq(g(self.function,"service"),"compiler.handoff");
                if json_type(arg)!=4 || (if text {
                    val_len(arg)!=3 || !eq(json_at(arg,2),"utf8") || g(self.function,"layouts")==0
                } else { (!eq(g(self.function,"service"),"compiler.chunks") && !eq(g(self.function,"service"),"emission.stage")) || val_len(arg)!=2 }) {
                    return Err("INVALID_BYTE_PARTITION");
                }
                let bytes = self.temp();
                let width = self.temp();
                let offset = self.temp();
                let output = self.temp();
                let part = self.temp();
                self.expression(json_at(arg,0),d+1)?;
                self.arg("local.set ",bytes);
                self.expression(json_at(arg,1),d+1)?;
                self.op("call 12");
                self.arg("local.set ",width);
                self.op("i32.const 0");
                self.arg("local.set ",offset);
                self.op("call 14");
                self.arg("local.set ",output);
                self.op("block");
                self.arg("local.get ",bytes);
                self.op("call 13\ni32.const 6\ni32.ne\nbr_if 0");
                self.arg("local.get ",bytes);
                self.op("call 1\ni32.const 8388608\ni32.gt_u\nbr_if 0");
                self.arg("local.get ",width);
                self.op("i32.const 1024\ni32.lt_s\nbr_if 0");
                self.arg("local.get ",width);
                self.op("i32.const 60000\ni32.gt_s\nbr_if 0\nloop");
                self.arg("local.get ",bytes);
                self.arg("local.get ",offset);
                self.arg("local.get ",offset);
                self.arg("local.get ",width);
                if text {
                    // Inspect just the byte following the proposed cut. UTF-8
                    // continuation bytes belong to the preceding scalar.
                    let end=self.temp();
                    self.op("i32.add");
                    self.arg("local.set ",end);
                    self.op("block\nloop");
                    self.arg("local.get ",end);
                    self.arg("local.get ",bytes);
                    self.op("call 1\ni32.ge_u\nbr_if 1");
                    self.arg("local.get ",end);
                    self.arg("local.get ",offset);
                    self.op("i32.le_u\nbr_if 1");
                    self.arg("local.get ",bytes);
                    self.arg("local.get ",end);
                    self.arg("local.get ",end);
                    self.op("i32.const 1\ni32.add\ncall 2");
                    self.arg("i32.const ",self.limit);
                    self.op("i32.const 1\ncall 9\ni32.const 1\ni32.ne\nif\ncall 14");
                    self.arg("local.set ",output);
                    self.op("br 4\nend");
                    self.arg("i32.const ",self.limit);
                    self.op("i32.load8_u\ni32.const 192\ni32.and\ni32.const 128\ni32.ne\nbr_if 1");
                    self.arg("local.get ",end);
                    self.op("i32.const 1\ni32.sub");
                    self.arg("local.set ",end);
                    self.op("br 0\nend\nend");
                    self.arg("local.get ",end);
                    self.op("call 2");
                } else {
                    self.op("i32.add\ncall 2");
                }
                self.arg("local.tee ",part);
                self.op("call 13\ni32.const 6\ni32.ne\nif\ncall 14");
                self.arg("local.set ",output);
                self.op("br 2\nend");
                self.arg("local.get ",output);
                self.op("call 4");
                self.literal(s("offset"))?;
                self.arg("local.get ",offset);
                self.op("call 28\ncall 10");
                self.literal(s("data"))?;
                self.arg("local.get ",part);
                self.op("call 10\ncall 18\ndrop");
                self.arg("local.get ",offset);
                if text {
                    self.arg("local.get ",part);
                    self.op("call 1\ni32.eqz\nif\ncall 14");
                    self.arg("local.set ",output);
                    self.op("br 2\nend");
                    self.arg("local.get ",part);
                    self.op("call 1");
                } else {
                    self.arg("local.get ",width);
                }
                self.op("i32.add");
                self.arg("local.tee ",offset);
                self.arg("local.get ",bytes);
                self.op("call 1\ni32.lt_s\nbr_if 0\nend\nend");
                self.arg("local.get ",output);
            }
            "$groups" => {
                if json_type(arg)!=4 || val_len(arg)!=2 {return Err("INVALID_GROUP_SIZE");}
                let width=num(json_at(arg,1))? as usize;
                if !(1..=1024).contains(&width) {return Err("INVALID_GROUP_SIZE");}
                let (rows, index, group, result)=(self.temp(),self.temp(),self.temp(),self.temp());
                self.expression(json_at(arg,0),d+1)?;
                self.arg("local.set ",rows);
                self.op("call 14");
                self.arg("local.set ",result);
                self.op("i32.const 0");
                self.arg("local.set ",index);
                self.op("block");
                self.arg("local.get ",rows);
                self.op("call 13\ni32.const 4\ni32.ne\nbr_if 0\nloop");
                self.arg("local.get ",index);
                self.arg("local.get ",rows);
                self.op("call 1\ni32.ge_u\nbr_if 1");
                self.arg("local.get ",index);
                self.arg("i32.const ",width);
                self.op("i32.rem_u\ni32.eqz\nif");
                self.arg("local.get ",result);
                self.op("call 14");
                self.arg("local.tee ",group);
                self.op("call 18\ndrop\nend");
                self.arg("local.get ",group);
                self.arg("local.get ",rows);
                self.arg("local.get ",index);
                self.op("call 20\ncall 18\ndrop");
                self.arg("local.get ",index);
                self.op("i32.const 1\ni32.add");
                self.arg("local.set ",index);
                self.op("br 0\nend\nend");
                self.arg("local.get ",result);
            }
            "$slice" | "$at" | "$sum" | "$append" | "$with" | "$without" => {
                if json_type(arg) != 4 || val_len(arg) != 2 + usize::from(op == "$slice") {
                    return Err("BAD_PROJECTION_ARITY");
                }
                self.expression(json_at(arg, 0), d + 1)?;
                let right = json_at(arg, 1);
                match op {
                    "$at" => {
                        self.arg("i32.const ", num(right)? as usize);
                        self.op("call 20")
                    }
                    "$slice" => {
                        // The string ABI supports offsets relative to either end.
                        for i in 1..3 {
                            let at = json_at(arg, i);
                            if json_type(at) != 2 || val_eq(at, json_from_i32(json_to_i32(at))) == 0
                            {
                                return Err("EXPECTED_SLICE_INTEGER");
                            }
                            json_push(self.code, s("i32.const "));
                            json_push(self.code, json_stringify(at, 0));
                            json_push(self.code, s("\n"));
                        }
                        self.op("call 2")
                    }
                    "$sum" => {
                        self.op("call 12");
                        self.expression(right, d + 1)?;
                        self.op("call 12\ni32.add\ncall 28")
                    }
                    "$with" => {
                        if json_type(right) != 5 {
                            return Err("EXPECTED_PROJECTION_RECORD");
                        }
                        self.op("call 25");
                        self.fields(right, d + 1)?;
                    }
                    _ => {
                        self.op("call 25");
                        self.expression(right, d + 1)?;
                        self.op(if op == "$append" {
                            "call 18"
                        } else {
                            "call 27"
                        });
                    }
                }
            }
            "$input" => self.input(arg)?,
            "$reduce" | "$total" | "$indexBy" | "$flatMap" | "$latest" | "$maximum" | "$closure" | "$map" | "$grow" | "$filter" | "$some" | "$every" | "$count" | "$find" => {
                self.scan(arg, d + 1, &op[1..])?
            }
            "$bitSet" => {
                if json_type(arg)!=4 || val_len(arg)!=2 {return Err("BAD_PROJECTION_ARITY");}
                let bit=self.temp();
                self.expression(json_at(arg,0),d+1)?;
                self.op("call 12");
                self.expression(json_at(arg,1),d+1)?;
                self.op("call 12");
                self.arg("local.tee ",bit);
                self.op("i32.shr_u\ni32.const 1\ni32.and");
                self.arg("local.get ",bit);
                self.op("i32.const 32\ni32.lt_u\ni32.and\ncall 24");
            }
            "$atLeast" | "$greater" => {
                if json_type(arg) != 4 || val_len(arg) != 2 {
                    return Err("BAD_PROJECTION_ARITY");
                }
                for i in 0..2 {
                    self.expression(json_at(arg, i), d + 1)?;
                    self.op("call 12")
                }
                self.op(if op == "$atLeast" {
                    "i32.ge_s\ncall 24"
                } else {
                    "i32.gt_s\ncall 24"
                })
            }
            "$suffix" => {
                if (!eq(g(self.function,"service"),"resource.resolve") && !eq(g(self.function,"service"),"oauth.exchange")) || json_type(arg)!=4 || val_len(arg)!=2 {
                    return Err("INVALID_GRANT_OFFSET");
                }
                self.expression(json_at(arg,0),d+1)?;
                self.expression(json_at(arg,1),d+1)?;
                self.op("call 12\ni32.const 2147483647\ncall 2");
            }
            "$split" => {
                if json_type(arg) != 4 || val_len(arg) != 3 {
                    return Err("BAD_PROJECTION_ARITY");
                }
                self.expression(json_at(arg, 0), d + 1)?;
                self.expression(json_at(arg, 1), d + 1)?;
                if eq(json_at(arg,2),"last") {self.op("i32.const -1");}
                else {self.arg("i32.const ", num(json_at(arg, 2))? as usize);}
                self.op("call 11")
            }
            "$validDigest" => {
                if json_type(arg) != 4 || val_len(arg) != 2 {
                    return Err("BAD_PROJECTION_ARITY");
                }
                let kind = json_at(arg, 0);
                let scratch=if eq(g(self.function,"service"),"admission.sourceMarker") || eq(g(self.function,"service"),"emission.matchChunk") {self.limit}else{1265552};
                if !eq(kind, "sha256") {
                    self.arg("i32.const ",scratch)
                }
                self.expression(json_at(arg, 1), d + 1)?;
                self.arg("i32.const ",scratch); self.op("i32.const 98304\ncall 0");
                self.op(if eq(kind, "hex64") {
                    "call 242"
                } else if eq(kind, "blake3") {
                    "call 275"
                } else if eq(kind, "sha256") {
                    "call 276"
                } else {
                    return Err("UNKNOWN_DIGEST_FORMAT");
                });
                self.op("call 24");
            }
            "$termOffset" => {
                let terms=g(g(g(self.source,"runtime"),"lexicon"),"terms");
                let mut at=0;
                let mut found=false;
                for i in 0..val_len(terms) {
                    let term=json_at(terms,i);
                    if val_eq(term,arg)!=0 {found=true;break}
                    at+=num(json_at(self.widths,i))? as usize+1;
                }
                if !found {return Err("UNKNOWN_PROJECTION_TERM");}
                self.arg("i32.const ",at);
                self.op("call 28");
            }
            "$namedResult" | "$graphField" => {
                // The response name comes from the parsed query. A model cannot
                // choose an arbitrary property for assignment on a caller's object.
                let graph=op=="$graphField";
                if !includes(g(self.function, "context"), s(if graph {"graphField"}else{"responseName"})) {
                    return Err("UNDECLARED_RUNTIME_CONTEXT");
                }
                let record = self.temp();
                let key = self.temp();
                self.op("call 4");
                self.arg("local.set ", record);
                self.op("block\ni32.const 0");
                self.arg("i32.load offset=",if graph {1462388}else{691280});
                self.arg("local.tee ", key);
                self.op("call 13\ni32.const 3\ni32.ne\nbr_if 0");
                self.arg("local.get ", key);
                self.op("call 1\ni32.eqz\nbr_if 0");
                for denied in ["__proto__", "constructor", "prototype"] {
                    self.arg("local.get ", key);
                    self.literal(s(denied))?;
                    self.op("call 5\nbr_if 0");
                }
                self.arg("local.get ", record);
                self.arg("local.get ", key);
                self.expression(arg, d + 1)?;
                self.op("call 10\ndrop\nend");
                self.arg("local.get ", record);
            }
            "$context" => {
                if !includes(g(self.function, "context"), arg) {
                    return Err("UNDECLARED_RUNTIME_CONTEXT");
                }
                if eq(arg,"metadataKind"){self.op("i32.const 0\ni32.load offset=1462424\ncall 28");return Ok(());}
                if eq(arg,"savedGraph") {self.op("i32.const 0\ni32.load offset=1462420\ni32.eqz\ni32.eqz\ncall 24");return Ok(());}
                if eq(arg,"directMode") {self.op("i32.const 0\ni32.load offset=1462320\ni32.eqz\ni32.eqz\ncall 24");return Ok(());}
                if eq(arg,"proposalRead") {self.op("i32.const 0\ni32.load offset=691372\ni32.eqz\ni32.eqz\ncall 24");return Ok(());}
                if eq(arg,"operationCode") {self.op("i32.const 0\ni32.load8_u offset=691325\ncall 28");return Ok(());}
                if eq(arg, "clock") {
                    self.op("call 30\ncall 28");
                    return Ok(());
                }
                if eq(arg, "verifiedCapability") {
                    self.op("i32.const 0\ni32.load offset=1462496\ni32.const 0\ni32.const 0\ni32.load8_u offset=1462288\nselect");
                    return Ok(());
                }
                if eq(arg, "omitAuthorization") {
                    self.op("i32.const 0\ni32.load8_u offset=1462216\ncall 24");
                    return Ok(());
                }
                for (name,offset) in [("refreshGrant",1462340),("verifiedOidc",1462236),("oauthSession",1462332),("actorDelegated",1462244),("viaResource",691312),("graphRoute",1462348),("resetCache",1462360),("cacheCleared",1462393)] {
                    if eq(arg,name) {
                        self.op("i32.const 0");
                        self.arg("i32.load8_u offset=",offset);
                        self.op("i32.const 1\ni32.and\ncall 24");
                        return Ok(());
                    }
                }
                let offset=if eq(arg,"imperativeKeys"){691288} else if eq(arg,"incomingVariables"){1462464}
                else if eq(arg,"clientRequest"){1462508}
                else if eq(arg,"pendingProof"){1462500}
                else if eq(arg,"pendingRelease"){1462184}
                else if eq(arg,"pendingUri"){1462272}
                else if eq(arg,"pendingRpc"){1462268}
                else if eq(arg,"savedQuery"){1462208}
                else if eq(arg,"savedVariables"){1462304}
                else if eq(arg,"incoming"){1462452}
                else if eq(arg,"delegationRequest"){691316}
                else if eq(arg,"actorUri"){1462212}
                else if eq(arg,"actorRole"){1462176}
                else if eq(arg,"actorOwner"){1462220}
                else if eq(arg,"publisherUri"){1462352}
                else if eq(arg,"publisherEmail"){1462240}
                else if eq(arg,"lookupUri"){1462356}
                else if eq(arg,"lookupKey"){1462280}
                else if eq(arg,"proposedAccount"){1462284}
                else if eq(arg,"providerProofs"){1462256}
                else if eq(arg,"pendingStatement"){1462160}
                else if eq(arg,"pendingPublicKey"){1462164}
                else if eq(arg,"query"){691352}
                else if eq(arg,"artifactIndex"){691292}
                else if eq(arg,"workspaceDigest"){691284}
                else if eq(arg,"variables"){691344}
                else if eq(arg,"artifactReference"){691300}
                else if eq(arg,"directGraph"){1462320}
                else if eq(arg,"graphField"){1462388}
                else if eq(arg, "responseName") {
                    691280
                } else if eq(arg, "httpRequest") {
                    691328
                } else if eq(arg, "rpcRequest") {
                    691332
                } else if eq(arg, "workspace") {
                    691336
                } else if eq(arg, "releaseState") {
                    691376
                } else if eq(arg, "admissionState") {
                    691380
                } else if eq(arg, "reader") {
                    691348
                } else if eq(arg, "resolvedKey") {
                    1462512
                } else if eq(arg, "draftParameters") {
                    1462232
                } else if eq(arg, "snapshot") {
                    691340
                } else if eq(arg, "session") {
                    691304
                } else if eq(arg, "gatewayId") {
                    691360
                } else if eq(arg, "requestId") {
                    1462484
                } else if eq(arg, "operations") {
                    1462492
                } else if eq(arg, "directory") {
                    691356
                } else if eq(arg, "publication") {
                    691364
                } else {
                    return Err("UNKNOWN_RUNTIME_CONTEXT");
                };
                self.op("i32.const 0");
                self.arg("i32.load offset=", offset)
            }
            "$model" => {
                let models = g(self.source, "models");
                if eq(g(self.function,"service"),"resource.resolve") && (eq(arg,"operatingContext") || eq(arg,"publicContracts") || eq(arg,"profileSources")) {
                    let value=if eq(arg,"operatingContext"){operating_context(self.source)?}
                    else if eq(arg,"publicContracts"){resources::project(self.source)?}
                    else {
                        let policy=g(g(self.source,"runtime"),"agentContext");
                        let names=list(policy,"profileSources")?;
                        if !eq(g(policy,"fallback"),"anonymous") || val_len(names)!=3 ||
                            !includes(names,s("certificate")) || !includes(names,s("sovereign")) || !includes(names,s("federated")) {
                            return Err("INVALID_PRINCIPAL_RESOLUTION");
                        }
                        names
                    };
                    self.literal(json_stringify(value,0))?;
                    self.op("call 6")
                } else if eq(arg,"appExports") && eq(g(self.function,"service"),"app.compile") {
                    let names=self.guest_exports()?;
                    self.literal(json_stringify(names,0))?;
                    self.op("call 6")
                } else if eq(arg, "prismIndex") {
                    self.literal(json_stringify(g(g(models, "/mcp-snapshot.json"), "prisms"), 0))?;
                    self.op("call 6")
                } else if eq(arg, "flowControl") {
                    let flow = g(models, "/artifacts/flow-control-model.json");
                    let policy = g(flow, "backpressurePolicy");
                    let low = num(g(policy, "minCredits"))?;
                    let high = num(g(policy, "maxCredits"))?;
                    let start = num(g(policy, "initialCredits"))?;
                    if low == 0
                        || low > start
                        || start > high
                        || high > 128
                        || num(g(policy, "defaultRetryAfterSec"))? == 0
                        || num(g(policy, "defaultRetryAfterSec"))?
                            > num(g(policy, "deadlineBudgetMs"))? / 1000
                        || !eq(
                            json_stringify(g(policy, "honorRfc9110RetryAfter"), 0),
                            "true",
                        )
                        || num(g(policy, "additiveIncrease"))? != 1
                        || !eq(
                            json_stringify(g(policy, "multiplicativeDecreaseFactor"), 0),
                            "0.5",
                        )
                        || !(1..=128).contains(&num(g(policy, "circuitBreakerFailureThreshold"))?)
                        || !eq(g(flow, "initialState"), "Queued")
                    {
                        return Err("INVALID_FLOW_CREDIT_POLICY");
                    }
                    self.literal(json_stringify(flow, 0))?;
                    self.op("call 6")
                } else if eq(arg, "operationVocabulary") || eq(arg, "mandatoryFacets") {
                    let schema = g(g(models, "/mcp-manifest.json"), "graphqlSchema");
                    let entries = json_get(schema, arg);
                    if json_type(entries) != 4 || val_len(entries) == 0 {
                        return Err("MISSING_GRAPH_CONTRACT");
                    }
                    self.literal(json_stringify(entries, 0))?;
                    self.op("call 6");
                } else if eq(arg, "validatorBindings") || eq(arg, "standardIds") {
                    let entries = list(g(models, CATALOG), "standards")?;
                    let pins = json_new_obj();
                    for i in 0..val_len(entries) {
                        let entry = json_at(entries, i);
                        let id = g(entry, "id");
                        if !safe_key(id) || json_get(pins, id) != 0 {
                            return Err("INVALID_STANDARD_ID");
                        }
                        let record = json_new_obj();
                        for key in ["validatorPackage", "validatorKind", "validatorIntegrity"] {
                            let value = g(entry, key);
                            if key == "validatorIntegrity"
                                && eq(g(entry, "validatorKind"), "w3c-wasm-portable-no-sign-ext")
                            {
                                continue;
                            }
                            if !safe_key(value) {
                                return Err("MISSING_VALIDATOR_BINDING");
                            }
                            put(record, key, value);
                        }
                        json_set(pins, id, record);
                    }
                    if val_len(entries) == 0 {
                        return Err("EMPTY_STANDARDS_CATALOG");
                    }
                    self.literal(json_stringify(
                        if eq(arg, "standardIds") {
                            json_keys(pins)
                        } else {
                            pins
                        },
                        0,
                    ))?;
                    self.op("call 6");
                } else if eq(arg, "closureGates") {
                    let count = g(
                        g(models, "/artifacts/agent-operating-context.json"),
                        "closureGates",
                    );
                    self.arg("i32.const ", num(count)? as usize);
                    self.op("call 28")
                } else if eq(arg, "parentRevision") {
                    self.literal(g(self.source, "parentRevision"))?
                } else if eq(arg, "specVersion") {
                    self.literal(g(self.source, "version"))?
                } else if eq(arg, "identityIssuer") {
                    self.literal(json_stringify(g(g(self.source, "runtime"), "issuer"), 0))?;
                    self.op("call 6")
                } else if eq(arg, "kernelVersion") {
                    self.literal(g(g(models, EDGE), "admissionKernelVersion"))?
                } else if [
                    "selfClientMetadata",
                    "protectedResourceMetadata",
                    "authorizationServerMetadata",
                    "openidConfiguration",
                    "jwks",
                ]
                .iter()
                .any(|k| eq(arg, k))
                {
                    let doc = json_get(g(models, "/artifacts/oauth-protocol-model.json"), arg);
                    if json_type(doc) != 5 {
                        return Err("MISSING_PROTOCOL_DEFINITION");
                    }
                    self.literal(json_stringify(doc, 0))?;
                    self.op("call 6")
                } else {
                    return Err("UNKNOWN_PROJECTION_MODEL");
                }
            }
            "$absent" => {
                if json_type(arg) != 1 || json_to_i32(arg) != 1 {
                    return Err("BAD_ABSENCE");
                }
                self.op("i32.const 0")
            }
            "$branch" => {
                if json_type(arg) != 4 || val_len(arg) != 3 {
                    return Err("BAD_PROJECTION_CHOICE");
                }
                let result = self.temp();
                self.expression(json_at(arg, 0), d + 1)?;
                self.op("call 12\nif");
                self.expression(json_at(arg, 1), d + 1)?;
                self.arg("local.set ", result);
                self.op("else");
                self.expression(json_at(arg, 2), d + 1)?;
                self.arg("local.set ", result);
                self.op("end");
                self.arg("local.get ", result);
            }
            "$octet" => {
                if !eq(g(self.function,"service"),"codec.frameLength") || g(self.function,"layouts")==0 {
                    return Err("INVALID_OCTET_PROJECTION");
                }
                let value=self.temp();
                self.expression(arg,d+1)?;
                self.op("call 12");
                self.arg("local.tee ",value);
                self.op("i32.const 255\ni32.gt_u\nif\ni32.const 0\nreturn\nend");
                self.arg("i32.const ",self.limit);
                self.arg("local.get ",value);
                self.op("i32.store8");
                self.arg("i32.const ",self.limit);
                self.op("i32.const 1\ncall 21");
            }
            "$remainder" | "$quotient" => {
                if json_type(arg) != 4 || val_len(arg) != 2 || num(json_at(arg, 1))? == 0 {
                    return Err("INVALID_INTEGER_DIVISOR");
                }
                self.expression(json_at(arg, 0), d + 1)?;
                self.op("call 12");
                self.arg("i32.const ", num(json_at(arg, 1))? as usize);
                self.op(if op=="$remainder" {"i32.rem_s\ncall 28"} else {"i32.div_s\ncall 28"})
            }
            "$refresh" | "$project" => {
                let name = json_at(arg, 0);
                let info = json_get(self.symbols, name);
                if json_type(arg) != 4
                    || !includes(g(self.function, "dependencies"), name)
                    || info == 0
                    || (op == "$refresh") != (json_to_i32(json_at(info, 3)) == 1)
                    || num(json_at(info, 1))? as usize + 1 != val_len(arg)
                {
                    return Err("INVALID_PROJECTION_DEPENDENCY");
                }
                let record = if op == "$refresh" { self.temp() } else { 0 };
                for i in 1..val_len(arg) {
                    self.expression(json_at(arg, i), d + 1)?;
                    if i == 1 && op == "$refresh" {
                        self.op("call 25");
                        self.arg("local.tee ", record);
                    }
                }
                self.arg("call ", num(json_at(info, 0))? as usize);
                if op == "$refresh" {
                    self.arg("local.get ", record);
                }
                if json_to_i32(json_at(info, 4)) == 1 {
                    self.op("call 28")
                } else if json_to_i32(json_at(info, 2)) == 1 {
                    self.op("call 24")
                }
            }
            "$all" | "$any" => {
                let ins = if op == "$any" { "i32.or" } else { "i32.and" };
                if json_type(arg) != 4 || val_len(arg) < 2 {
                    return Err("INVALID_LOGICAL_OPERANDS");
                }
                for i in 0..val_len(arg) {
                    self.expression(json_at(arg, i), d + 1)?;
                    self.op("call 12");
                    if i != 0 {
                        self.op(ins)
                    }
                }
                self.op("call 24")
            }
            "$utf8" => {
                self.op("i32.const 0\ni32.const 0\ncall 21");
                self.expression(arg, d + 1)?;
                self.op("call 3")
            }
            "$type" => {
                self.literal(s(
                    r#"["absent","boolean","integer","text","array","object","binary"]"#,
                ))?;
                self.op("call 6");
                self.expression(arg, d + 1)?;
                self.op("call 13\ncall 20")
            }
            "$size" => {
                let slot = self.temp();
                self.expression(arg, d + 1)?;
                self.arg("local.tee ", slot);
                self.op("call 23");
                self.arg("local.get ", slot);
                self.arg("local.get ", slot);
                self.op("call 13\ni32.const 5\ni32.eq\nselect\ncall 1\ncall 28")
            }
            "$trimTrailingSlash" => {
                let value = self.temp();
                let length = self.temp();
                let last = self.temp();
                self.expression(arg, d + 1)?;
                self.arg("local.tee ", value);
                self.op("call 1");
                self.arg("local.tee ", length);
                self.op("i32.const 1\ni32.sub");
                self.arg("local.set ", last);
                self.arg("local.get ", value);
                self.op("i32.const 0");
                self.arg("local.get ", last);
                self.op("call 2");
                self.arg("local.get ", value);
                self.arg("local.get ", length);
                self.op("i32.const 1\ni32.gt_s");
                self.arg("local.get ", value);
                self.arg("local.get ", last);
                self.arg("local.get ", length);
                self.op("call 2");
                self.literal(s("/"))?;
                self.op("call 5\ni32.and\nselect")
            }
            "$choose" => {
                if json_type(arg) != 4 || val_len(arg) != 3 {
                    return Err("BAD_PROJECTION_CHOICE");
                }
                for i in [1, 2, 0] {
                    self.expression(json_at(arg, i), d + 1)?;
                }
                self.op("call 12\nselect")
            }
            "$first" | "$firstText" => {
                let text = op == "$firstText";
                if json_type(arg) != 4 || val_len(arg) < 2 {
                    return Err("INVALID_FALLBACK");
                }
                self.expression(json_at(arg, 0), d + 1)?;
                for i in 1..val_len(arg) {
                    let slot = self.temp();
                    self.arg("local.tee ", slot);
                    self.expression(json_at(arg, i), d + 1)?;
                    self.arg("local.get ", slot);
                    if text {
                        self.op("call 13\ni32.const 3\ni32.eq");
                        self.arg("local.get ", slot);
                        self.op("call 1\ni32.const 0\ni32.gt_s\ni32.and")
                    }
                    self.op("select")
                }
            }
            _ => return Err("UNKNOWN_RUNTIME_OPERATOR"),
        }
        Ok(())
    }
    unsafe fn compile(&mut self, func: i32, rule: i32) -> R<()> {
        self.function = func;
        self.locals = json_new_arr();
        self.ports = json_new_obj();
        self.code = json_new_arr();
        self.nodes = 0;
        self.sink = if g(func, "sink") == 0 {
            1
        } else {
            num(g(func, "sink"))? as usize
        };
        let names = list(rule, "inputs")?;
        let kinds = g(func, "kinds");
        let n = val_len(kinds);
        if n != val_len(names) || n > 16 {
            return Err("WRONG_PROJECTION_INPUTS");
        }
        let mut tags = [0u8; 16];
        str_to_mem(kinds, tags.as_mut_ptr(), 16);
        self.params = 0;
        for i in 0..n {
            let name = json_at(names, i);
            if !safe_key(name) || json_get(self.ports, name) != 0 {
                return Err("INVALID_PROJECTION_PORT");
            }
            let pair = json_new_arr();
            json_push(pair, json_from_i32(self.params as i32));
            json_push(pair, json_from_i32(tags[i] as i32));
            json_set(self.ports, name, pair);
            self.params += if matches!(tags[i], b's' | b'S') { 2 } else { 1 };
        }
        let action = g(rule, "action");
        if val_eq(action, g(func, "action")) == 0 {
            return Err("PROJECTION_ACTION_MISMATCH");
        }
        // A compiler helper can produce instructions for the next generation.
        // Its sealed port names the permitted canonical model layouts.
        let layouts=g(func,"layouts");
        if layouts!=0 && !includes(layouts,blake3_hex(json_stringify(rule,1))) {
            return Err(if eq(g(func,"service"),"draft.entry")||eq(g(func,"service"),"draft.anchor")||eq(g(func,"service"),"draft.write") {"UNREVIEWED_DRAFT_LAYOUT"} else if eq(g(func,"service"),"capability.allowsUri") || eq(g(func,"service"),"capability.verify") || eq(g(func,"service"),"capability.covers") {"UNREVIEWED_GRANT_LAYOUT"} else if eq(g(func,"service"),"delegation.verify") || eq(g(func,"service"),"account.links") || eq(g(func,"service"),"account.handle") || eq(g(func,"service"),"syntax.handleCharacters") {"UNREVIEWED_PROFILE_LAYOUT"} else {"UNREVIEWED_COMPILER_LAYOUT"});
        }
        let output = g(rule, "output");
        // An in-place projection may refresh only its declared transient fields.
        let reset = g(func, "reset");
        if reset != 0 || g(rule, "reset") != 0 {
            if !eq(action, "extend")
                || reset == 0
                || val_eq(
                    json_stringify(reset, 0),
                    json_stringify(list(rule, "reset")?, 0),
                ) == 0
            {
                return Err("INVALID_REFRESH_FIELDS");
            }
            let keys = json_keys(output);
            if val_len(keys) + 1 != val_len(reset) {
                return Err("INVALID_REFRESH_FIELDS");
            }
            for i in 0..val_len(reset) {
                let field = json_at(reset, i);
                if !safe_key(field) || (i < val_len(keys) && val_eq(field, json_at(keys, i)) == 0) {
                    return Err("INVALID_REFRESH_FIELDS");
                }
                self.op("local.get 0");
                self.literal(field)?;
                self.op("call 27\ndrop");
            }
        }
        if eq(action, "respond") {
            self.op("i32.const 0\ni32.const 0\ni32.store offset=1462436")
        }
        if eq(action, "awaitWorkspace") {
            self.op("i32.const 0\ni32.const 2\ni32.store8 offset=691324")
        }
        if eq(action, "awaitDigest") {
            self.op("i32.const 0\ni32.const 4\ni32.store8 offset=691324")
        }
        if eq(action,"awaitEffect") {
            // Registers and continuation numbers belong to the sealed port,
            // separate from the editable effect data.
            let resume=g(func,"resume");
            let inputs=g(resume,"inputs");
            let keys=json_keys(inputs);
            for i in 0..val_len(keys) {
                let name=json_at(keys,i);
                let binding=json_get(self.ports,name);
                if !matches!(num(json_at(binding,1))? as u8,b'i'|b'v') {return Err("INVALID_CONTINUATION");}
                self.op("i32.const 0");
                self.arg("local.get ",num(json_at(binding,0))? as usize);
                self.arg("i32.store offset=",num(json_get(inputs,name))? as usize);
            }
            self.op("i32.const 0");
            if g(resume,"clear")!=0 {
                self.op("i32.const 0");
                self.arg("i32.store offset=",num(g(resume,"clear"))? as usize);
                self.op("i32.const 0");
            }
            self.arg("i32.const ",num(g(resume,"mode"))? as usize);
            self.op("i32.store offset=1462436");
        }
        if eq(action,"reviseRows") || eq(action,"extendWhen") {
            // A model revision cannot expand its write set or inject a computed property name.
            let fields=if eq(action,"reviseRows") {g(output,"set")} else {
                let parts=g(output,"$let");
                let last=json_at(parts,val_len(parts).saturating_sub(1));
                if val_len(json_keys(last))!=1 {return Err("INVALID_EXTENSION_PORT");}
                json_at(g(last,"$when"),1)
            };
            let keys=json_keys(fields);
            let allowed=list(func,"writable")?;
            if val_len(keys)!=val_len(allowed) || (0..val_len(keys)).any(|i|!includes(allowed,json_at(keys,i))) {
                return Err("INVALID_WRITE_SET");
            }
        }
        if eq(action,"route") {
            if !eq(kinds,"v") || !eq(g(func,"service"),"request.route") {return Err("INVALID_REQUEST_ROUTE");}
            let scratch=g(func,"scratch");
            let fields=json_keys(scratch);
            let (packet,route,message)=(self.temp(),self.temp(),self.temp());
            // No register belonging to a previous dispatch can survive entry.
            for i in 0..val_len(fields) {
                self.op("i32.const 0\ni32.const 0");
                self.arg("i32.store offset=",num(json_get(scratch,json_at(fields,i)))? as usize);
            }
            self.op("i32.const 0\ni32.const 0\ni32.store8 offset=691312\ni32.const 0\ni32.const 0\ni32.store16 offset=691324\ni32.const 0\nlocal.get 0\ni32.store offset=691328");
            self.expression(output,0)?;
            self.arg("local.tee ",packet);
            self.literal(s("route"))?;
            self.op("call 17");
            self.arg("local.set ",route);
            let steps=g(func,"steps");
            let keys=json_keys(steps);
            for i in 0..val_len(keys) {
                let key=json_at(keys,i);
                self.arg("local.get ",route);
                self.literal(key)?;
                self.op("call 5\nif");
                for (tag,offset) in [("boot",691324),("operation",691325)] {
                    let n=g(json_get(steps,key),tag);
                    if n!=0 {
                        self.op("i32.const 0");
                        self.arg("i32.const ",num(n)? as usize);
                        self.arg("i32.store8 offset=",offset);
                    }
                }
                self.op("end");
            }
            for field in ["session","metadata","message"] {
                self.op("i32.const 0");
                self.arg("local.get ",packet);
                self.literal(s(field))?;
                self.op("call 17");
                if field=="message" {self.arg("local.tee ",message);}
                self.arg("i32.store offset=",num(g(scratch,field))? as usize);
            }
            self.op("i32.const 0");
            self.arg("local.get ",message);
            self.literal(s("id"))?;
            self.op("call 17\ni32.store offset=691360");
            self.arg("local.get ",packet);
            self.literal(s("effect"))?;
            self.op("call 17");
        } else if eq(action,"forward") {
            let resume=g(func,"resume");
            let admission=eq(g(func,"service"),"admission.relay");
            if admission {
                if !eq(kinds,"vvvb") {return Err("INVALID_RELAY_PORT");}
                let keys=list(resume,"inputs")?;
                for i in 0..4 {
                    self.op("i32.const 0");
                    self.arg("local.get ",i);
                    self.arg(if i==3 {"i32.store8 offset="}else{"i32.store offset="},num(json_at(keys,i))? as usize);
                }
                self.op("i32.const 0");
                self.arg("i32.const ",num(g(resume,"mode"))? as usize);
                self.op("i32.store offset=1462436");
            } else {
                if !eq(kinds,"vvb") || !eq(g(func,"service"),"graphql.relay") {return Err("INVALID_RELAY_PORT");}
                self.op("i32.const 0");
                self.arg("i32.const ",num(g(resume,"direct"))? as usize);
                self.arg("i32.const ",num(g(resume,"through"))? as usize);
                self.op("local.get 2\nselect\ni32.store offset=1462436\ni32.const 0\nlocal.get 2\ni32.eqz\ni32.eqz\ni32.store offset=1462320");
            }
            self.expression(output,0)?;
            self.op("call 208");
            self.op(if admission {"call 356\ncall 357"}else{"call 405"});
        } else if eq(action,"mergeRows") {
            if !eq(kinds,"vvv") || val_len(json_keys(output))!=6 {return Err("INVALID_LIST_MERGE");}
            let (target,incoming,current,owner,index,row,changed)=
                (self.temp(),self.temp(),self.temp(),self.temp(),self.temp(),self.temp(),self.temp());
            self.op("block");
            self.expression(g(output,"target"),0)?;
            self.arg("local.tee ",target);
            self.op("call 13\ni32.const 5\ni32.ne\nbr_if 0");
            self.expression(g(output,"source"),0)?;
            self.op("call 25");
            self.arg("local.tee ",incoming);
            self.op("call 13\ni32.const 4\ni32.ne\nbr_if 0");
            self.arg("local.get ",target);
            self.literal(g(func,"list"))?;
            self.op("call 17");
            self.arg("local.tee ",current);
            self.op("call 13\ni32.const 4\ni32.ne\nif");
            self.arg("local.get ",target);
            self.literal(g(func,"list"))?;
            self.op("call 14");
            self.arg("local.tee ",current);
            self.op("call 10\ndrop\nend");
            self.expression(g(output,"owner"),0)?;
            self.arg("local.tee ",owner);
            self.op("if");
            self.arg("local.get ",target);
            self.literal(g(func,"label"))?;
            self.arg("local.get ",owner);
            self.op("call 10\ndrop\nend");
            self.bind_local(s("current"),current,b'v')?;
            self.bind_local(g(output,"as"),row,b'v')?;
            self.op("block\nloop");
            self.arg("local.get ",index);
            self.arg("local.get ",incoming);
            self.op("call 1\ni32.ge_u\nbr_if 1");
            self.arg("local.get ",incoming);
            self.arg("local.get ",index);
            self.op("call 20");
            self.arg("local.set ",row);
            self.expression(g(output,"where"),0)?;
            self.op("call 12\nif");
            self.arg("local.get ",current);
            self.expression(g(output,"select"),0)?;
            self.op("call 18\ndrop\ni32.const 1");
            self.arg("local.set ",changed);
            self.op("end");
            self.arg("local.get ",index);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ",index);
            self.op("br 0\nend\nend");
            self.arg("local.get ",target);
            self.literal(g(func,"count"))?;
            self.arg("local.get ",current);
            self.op("call 1\ncall 28\ncall 10\ndrop\nend");
            self.arg("local.get ",changed);
        } else if eq(action,"indexedFrame") {
            if !eq(kinds,"pv") || val_len(json_keys(output))!=4 || !eq(g(output,"by"),"logIndex") ||
                !eq(g(output,"ties"),"last") || !eq(json_stringify(g(output,"fields"),0),r#"["predicate","uuid"]"#) {
                return Err("INVALID_LEDGER_FRAME");
            }
            let (rows,pos,row)=(self.temp(),self.temp(),self.temp());
            self.expression(g(output,"rows"),0)?;
            self.arg("local.set ",rows);
            self.op("local.get 0\ni64.const 0\ni64.store\nlocal.get 0\ni64.const -1\ni64.store offset=8\nblock");
            self.arg("local.get ",rows);
            self.op("call 13\ni32.const 4\ni32.ne\nbr_if 0\nloop");
            self.arg("local.get ",pos);
            self.arg("local.get ",rows);
            self.op("call 1\ni32.ge_u\nbr_if 1");
            self.arg("local.get ",rows);
            self.arg("local.get ",pos);
            self.op("call 20");
            self.arg("local.tee ",row);
            self.op("if");
            self.arg("local.get ",row);
            self.literal(g(output,"by"))?;
            self.op("call 17\ncall 218\nlocal.get 0\ni64.load offset=8\ni64.ge_s\nif");
            for i in 0..2 {
                self.op("local.get 0");
                self.arg("local.get ",row);
                self.literal(json_at(g(output,"fields"),i))?;
                self.op("call 17");
                self.arg("i32.store offset=",4*i);
            }
            self.op("local.get 0");
            self.arg("local.get ",row);
            self.literal(g(output,"by"))?;
            self.op("call 17\ncall 218\ni64.store offset=8\nend\nend");
            self.arg("local.get ",pos);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ",pos);
            self.op("br 0\nend\nend");
        } else if eq(action,"checkpoint") {
            // Continuations and their write sets live on sealed ports, outside editable models.
            let artifact=eq(g(func,"service"),"artifact.resolve");
            if artifact {
                self.op("i32.const 0\nlocal.get 1\ni32.store8 offset=691312\ni32.const 0\nlocal.get 0\ni32.store offset=691300");
            } else if !includes(g(func,"context"),s("releaseState")) {return Err("UNDECLARED_RUNTIME_CONTEXT");}
            let (record,state,step)=(self.temp(),self.temp(),self.temp());
            self.expression(output,0)?;
            self.arg("local.tee ",record);
            self.literal(s("state"))?;
            self.op("call 17");
            self.arg("local.set ",state);
            self.arg("local.get ",record);
            self.literal(s("resume"))?;
            self.op("call 17");
            self.arg("local.set ",step);
            let steps=g(func,"steps");
            let labels=json_keys(steps);
            for i in 0..val_len(labels) {
                let label=json_at(labels,i);
                let spec=json_get(steps,label);
                let keys=list(spec,"writable")?;
                self.arg("local.get ",step);
                self.literal(label)?;
                self.op("call 5\nif");
                for j in 0..val_len(keys) {
                    let key=json_at(keys,j);
                    if artifact {
                        if !eq(key,"chunks") {return Err("INVALID_WRITE_SET");}
                        self.op("i32.const 0");
                    } else {
                        self.op("i32.const 0\ni32.load offset=691376");
                        self.literal(key)?;
                    }
                    self.arg("local.get ",state);
                    self.literal(key)?;
                    self.op("call 17");
                    self.op(if artifact {"i32.store offset=691308"} else {"call 10\ndrop"});
                }
                self.op("i32.const 0");
                self.arg("i32.const ",num(g(spec,"mode"))? as usize);
                self.op("i32.store8 offset=691324\nend");
            }
            self.arg("local.get ",record);
            self.literal(s("effect"))?;
            self.op("call 17");
        } else if eq(action,"reviseRows") {
            // A row can only refresh its own named fields when a related value exists.
            if !eq(kinds,"v") || val_len(json_keys(output))!=5 || json_type(g(output,"set"))!=5 {
                return Err("INVALID_ROW_REVISION");
            }
            let (index,item,selected,changed)=(self.temp(),self.temp(),self.temp(),self.temp());
            self.op("block\nlocal.get 0\ncall 13\ni32.const 4\ni32.ne\nbr_if 0\nloop");
            self.arg("local.get ",index);
            self.op("local.get 0\ncall 1\ni32.ge_u\nbr_if 1\nlocal.get 0");
            self.arg("local.get ",index);
            self.op("call 20");
            self.arg("local.set ",item);
            self.bind_local(g(output,"as"),item,b'v')?;
            self.expression(g(output,"where"),0)?;
            self.op("call 12\nif");
            self.expression(g(output,"select"),0)?;
            self.arg("local.tee ",selected);
            self.op("if");
            self.bind_local(g(output,"bind"),selected,b'v')?;
            self.arg("local.get ",item);
            self.fields(g(output,"set"),0)?;
            self.op("drop\ni32.const 1");
            self.arg("local.set ",changed);
            self.op("end\nend");
            self.arg("local.get ",index);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ",index);
            self.op("br 0\nend\nend");
            self.arg("local.get ",changed);
        } else if eq(action,"extendWhen") {
            if !eq(kinds,"v") {return Err("INVALID_EXTENSION_PORT");}
            let (patch,keys,index,key)=(self.temp(),self.temp(),self.temp(),self.temp());
            self.expression(output,0)?;
            self.arg("local.tee ",patch);
            self.op("call 23");
            self.arg("local.set ",keys);
            self.op("block\nloop");
            self.arg("local.get ",index);
            self.arg("local.get ",keys);
            self.op("call 1\ni32.ge_u\nbr_if 1\nlocal.get 0");
            self.arg("local.get ",keys);
            self.arg("local.get ",index);
            self.op("call 20");
            self.arg("local.tee ",key);
            self.arg("local.get ",patch);
            self.arg("local.get ",key);
            self.op("call 17\ncall 10\ndrop");
            self.arg("local.get ",index);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ",index);
            self.op("br 0\nend\nend");
        } else if eq(action,"awaitDelegation") {
            if !eq(g(func,"service"),"delegation.verify") || num(g(g(func,"resume"),"phase"))?!=3 ||
               val_len(json_keys(output))!=4 {return Err("INVALID_DELEGATION_PORT");}
            let entry=self.temp();
            self.op("i32.const 0\ni32.load offset=691316\ni32.eqz\nif\ncall 180\nreturn\nend");
            self.expression(g(output,"select"),0)?;
            self.arg("local.tee ",entry);
            self.op("i32.eqz\nif\ni32.const 10276\ncall 183\nreturn\nend");
            self.bind_local(g(output,"as"),entry,b'v')?;
            self.op("i32.const 0");
            self.expression(g(output,"state"),0)?;
            self.op("i32.store offset=691376\ni32.const 0\ni32.const 3\ni32.store8 offset=691324");
            self.expression(g(output,"dispatch"),0)?;
        } else if eq(action,"awaitExchange") {
            if !eq(g(func,"service"),"oauth.exchange") || num(g(g(func,"resume"),"mode"))?!=8 ||
               val_len(json_keys(output))!=4 {return Err("INVALID_EXCHANGE_PORT");}
            let bindings=list(output,"bind")?;
            let guards=list(output,"guards")?;
            if val_len(bindings)!=7 || val_len(guards)!=7 {return Err("INVALID_EXCHANGE_CONTRACT");}
            for index in 0..val_len(bindings) {
                let pair=json_at(bindings,index);
                let slot=self.temp();
                self.expression(json_at(pair,1),0)?;
                self.arg("local.set ",slot);
                self.bind_local(json_at(pair,0),slot,b'v')?;
            }
            for index in 0..val_len(guards){
                let guard=json_at(guards,index);
                self.expression(g(guard,"require"),0)?;
                self.op("call 12\ni32.eqz\nif\ni32.const 0\ni32.const 0\ni32.store offset=1462436");
                self.expression(g(guard,"deny"),0)?;
                self.op("return\nend");
            }
            for (name,offset) in [("payload",1462336),("claims",1462232),("signature",1462264),("verifier",1462296)]{
                self.op("i32.const 0");
                self.expression(g(g(output,"state"),name),0)?;
                self.arg("i32.store offset=",offset);
            }
            self.op("i32.const 0\ni32.const 8\ni32.store offset=1462436");
            self.expression(g(output,"dispatch"),0)?;
        } else if eq(action,"awaitGrant") {
            if !eq(g(func,"service"),"capability.verify") || num(g(g(func,"resume"),"mode"))?!=24 ||
               val_len(json_keys(output))!=4 {return Err("INVALID_GRANT_PORT");}
            let bindings=list(output,"bind")?;
            let guards=list(output,"guards")?;
            if val_len(bindings)!=3 || val_len(guards)!=11 {return Err("INVALID_GRANT_CONTRACT");}
            for index in 0..val_len(bindings) {
                let pair=json_at(bindings,index);
                let target=self.temp();
                self.expression(json_at(pair,1),0)?;
                self.arg("local.set ",target);
                self.bind_local(json_at(pair,0),target,b'v')?;
            }
            for index in 0..val_len(guards){
                let guard=json_at(guards,index);
                self.expression(g(guard,"require"),0)?;
                self.op("call 12\ni32.eqz\nif");
                self.span(g(guard,"deny"))?;
                self.op("call 285\nreturn\nend");
            }
            self.op("i32.const 0");
            self.expression(g(output,"claims"),0)?;
            self.op("i32.store offset=1462496\ni32.const 0\ni32.const 24\ni32.store offset=1462436");
            self.expression(g(output,"dispatch"),0)?;
        } else if eq(action,"awaitDraft") {
            if !eq(g(func,"service"),"draft.write") || num(g(g(func,"resume"),"mode"))?!=43 ||
               val_len(json_keys(output))!=4 {return Err("INVALID_DRAFT_PORT");}
            let entry=self.temp();
            self.op("local.get 2\ni32.eqz\nif\nlocal.get 1\ncall 427\nend");
            self.expression(g(output,"select"),0)?;
            self.arg("local.tee ",entry);
            self.op("i32.eqz\nif");
            self.expression(g(output,"refuse"),0)?;
            self.op("call 263\nreturn\nend");
            self.bind_local(g(output,"as"),entry,b'v')?;
            self.op("i32.const 0\nlocal.get 0\ni32.store offset=1462384\ni32.const 0\nlocal.get 1\ni32.store offset=1462364");
            self.op("i32.const 0\ni32.const 43\ni32.store offset=1462436");
            self.expression(g(output,"dispatch"),0)?;
        } else if eq(action,"awaitProof") {
            let links=eq(g(func,"service"),"account.checkLinks");
            if (!links && !eq(g(func,"service"),"account.authenticate")) || val_len(json_keys(output))!=3 ||
               num(g(g(func,"resume"),"mode"))?!=if links{66}else{61} {return Err("INVALID_PROOF_PORT");}
            let selected=self.temp();
            self.expression(g(output,"select"),0)?;
            self.arg("local.set ",selected);
            self.bind_local(g(output,"as"),selected,b'v')?;
            // Only accepted requests can change the proof continuation.
            self.arg("local.get ",selected);
            if links {
                self.op("call 13\ni32.const 4\ni32.ne\nif");
                self.arg("local.get ",selected);
                self.op("call 263\nreturn\nend");
                self.arg("local.get ",selected);
                self.op("call 1\ni32.eqz\nif\ncall 363\nreturn\nend");
                self.arg("local.get ",selected);
                self.op("call 1\ni32.const 3\ni32.gt_u\nif\ni32.const 0\nreturn\nend\ni32.const 0");
                self.arg("local.get ",selected);
                self.op("i32.store offset=1462292");
            } else {
                self.op("i32.eqz\nif\ni32.const 0\nreturn\nend\ni32.const 0\nlocal.get 1\ni32.store offset=1462248\ni32.const 0\ni32.const 5\ni32.store offset=1462228\ni32.const 0");
                self.arg("local.get ",selected);
                self.op("i32.store offset=1462164");
            }
            self.op("i32.const 0");
            self.arg("i32.const ",if links{66}else{61});
            self.op("i32.store offset=1462436");
            self.expression(g(output,"dispatch"),0)?;
        } else if eq(action,"dispatchWhen") {
            if !eq(g(func,"service"),"account.publish")||val_len(json_keys(output))!=4 {return Err("INVALID_DISPATCH_PORT");}
            let (value,answer)=(self.temp(),self.temp());
            self.expression(g(output,"select"),0)?;
            self.arg("local.tee ",value);
            self.op("if");
            self.bind_local(g(output,"as"),value,b'v')?;
            self.expression(g(output,"dispatch"),0)?;
            self.arg("local.set ",answer);
            self.op("i32.const 0");
            self.arg("i32.const ",num(g(g(func,"resume"),"mode"))? as usize);
            self.op("i32.store offset=1462436\nelse");
            self.expression(g(output,"refuse"),0)?;
            self.op("call 263");
            self.arg("local.set ",answer);
            self.op("end");
            self.arg("local.get ",answer);
        } else if eq(action,"frame") {
            // Project only the three handles in the declared statement layout.
            let slots=list(func,"slots")?;
            if val_len(slots)!=3 || !eq(json_at(slots,0),"document") ||
                !eq(json_at(slots,1),"payloadBase64") || !eq(json_at(slots,2),"paeBase64") ||
                tags[0]!=b'p' {return Err("INVALID_STATEMENT_FRAME");}
            let frame=self.temp();
            self.expression(output,0)?;
            self.arg("local.set ",frame);
            for i in 0..3 {
                self.op("local.get 0");
                self.arg("local.get ",frame);
                self.literal(json_at(slots,i))?;
                self.op("call 17");
                self.arg("i32.store offset=",4*i);
            }
        } else if eq(action,"routeReply") {
            // Each transport decision consumes the request-local route once.
            self.expression(output,0)?;
            self.op("i32.const 0\ni32.load offset=1462320\nif\ni32.const 0\ni32.const 0\ni32.store offset=1462436\nend");
            self.op("i32.const 0\ni32.const 0\ni32.store8 offset=1462348\ni32.const 0\ni32.const 0\ni32.store offset=1462388\ni32.const 0\ni32.const 0\ni32.store offset=1462320");
        } else if eq(action,"cachePolicy") {
            if val_len(json_keys(output))!=2 || !eq(g(g(output,"replace"),"op"),"cache_del") ||
                val_len(json_keys(g(output,"replace")))!=1 {return Err("INVALID_CACHE_ACTION");}
            self.expression(g(output,"when"),0)?;
            self.op("call 12\nif\ni32.const 0\ni32.const 1\ni32.store8 offset=1462393\nlocal.get 0");
            self.fields(g(output,"replace"),0)?;
            self.op("drop\nend\nlocal.get 0");
        } else if eq(action,"resumeCache") {
            self.expression(output,0)?;
            self.op("i32.const 0\ni32.const 0\ni32.store8 offset=1462393\ncall 209");
        } else if eq(action,"advanceReview") {
            let begin=eq(g(func,"service"),"release.review");
            if (!begin && !eq(g(func,"service"),"release.acknowledge")) ||
                num(g(g(func,"resume"),"phase"))? != if begin {22}else{21} {
                return Err("INVALID_REVIEW_PHASE");
            }
            let command=self.temp();
            let state=self.temp();
            self.expression(output,0)?;
            self.arg("local.tee ",command);
            self.literal(s("state"))?;
            self.op("call 17");
            self.arg("local.tee ",state);
            self.op("if\ni32.const 0");
            self.arg("local.get ",state);
            self.op("i32.store offset=691376");
            if !begin {
                let effect=self.temp();
                self.arg("local.get ",command);
                self.literal(s("dispatch"))?;
                self.op("call 17");
                self.arg("local.tee ",effect);
                self.op("if\ni32.const 0");
                self.arg("i32.const ",num(g(g(func,"resume"),"relay"))? as usize);
                self.op("i32.store8 offset=691324");
                self.arg("local.get ",effect);
                self.op("return\nend");
            }
            for field in ["promotion","candidate","parent","resume"] {
                self.arg("local.get ",command);
                self.literal(s(field))?;
                self.op("call 17");
                if field=="promotion" || field=="resume" {self.op("call 12");}
            }
            self.op("call 169\nreturn\nend");
            self.arg("local.get ",command);
        } else if eq(action,"awaitRelease") {
            let binding=list(output,"$let")?;
            let command_model=json_at(binding,1);
            if val_len(binding)!=2 || !eq(json_stringify(g(command_model,"resume"),0),r#"{"$input":"next"}"#) || !eq(json_at(g(g(command_model,"effect"),"$project"),0),"text.sha256") {return Err("INVALID_RELEASE_EFFECT");}
            let command=self.temp();
            self.expression(output,0)?;
            self.arg("local.set ",command);
            for field in ["cand","pred","isPromo"] {
                self.op("i32.const 0\ni32.load offset=691376");
                self.literal(s(field))?;
                self.arg("local.get ",command);
                self.literal(s("state"))?;
                self.op("call 17");
                self.literal(s(field))?;
                self.op("call 17\ncall 10\ndrop");
            }
            self.op("i32.const 0");
            self.arg("local.get ",command);
            self.literal(s("resume"))?;
            self.op("call 17\ncall 12\ni32.store8 offset=691324");
            self.arg("local.get ",command);
            self.literal(s("effect"))?;
            self.op("call 17");
        } else if eq(action,"mergeBy") {
            if !eq(kinds,"vtv") || val_len(json_keys(output))!=3 ||
                ["into","match","update"].iter().enumerate().any(|(i,field)|val_eq(g(output,field),json_at(names,i))==0) {
                return Err("INVALID_MERGE_INPUTS");
            }
            let (key, value, index, target, keys, field)=(self.temp(),self.temp(),self.temp(),self.temp(),self.temp(),self.temp());
            self.op("local.get 2\nlocal.get 1\ncall 45");
            self.arg("local.tee ",key);
            self.op("call 17");
            self.arg("local.set ",value);
            self.op("block");
            self.arg("local.get ",value);
            self.op("i32.eqz\nbr_if 0\nloop");
            self.arg("local.get ",index);
            self.op("local.get 0\ncall 1\ni32.ge_s\nbr_if 1\nlocal.get 0");
            self.arg("local.get ",index);
            self.op("call 20");
            self.arg("local.tee ",target);
            self.arg("local.get ",key);
            self.op("call 17");
            self.arg("local.get ",value);
            self.op("call 5\nif\nlocal.get 2\ncall 23");
            self.arg("local.set ",keys);
            self.op("i32.const 0");
            self.arg("local.set ",index);
            self.op("block\nloop");
            self.arg("local.get ",index);
            self.arg("local.get ",keys);
            self.op("call 1\ni32.ge_s\nbr_if 1");
            self.arg("local.get ",target);
            self.arg("local.get ",keys);
            self.arg("local.get ",index);
            self.op("call 20");
            self.arg("local.tee ",field);
            self.op("local.get 2");
            self.arg("local.get ",field);
            self.op("call 17\ncall 10\ndrop");
            self.arg("local.get ",index);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ",index);
            self.op("br 0\nend\nend\nreturn\nend");
            self.arg("local.get ",index);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ",index);
            self.op("br 0\nend\nend\nlocal.get 0\nlocal.get 2\ncall 18\ndrop");
        } else if eq(action, "batch") {
            self.batch(output)?;
        } else if eq(action, "recognize") || eq(action, "tagged") {
            self.language(output, kinds, eq(action, "tagged"))?;
        } else if eq(action, "variants") {
            let selectors = g(func, "selectors");
            let keys = json_keys(selectors);
            if json_type(output) != 5 || val_len(json_keys(output)) != val_len(keys) {
                return Err("INVALID_RECORD_VARIANTS");
            }
            for i in 0..val_len(keys) {
                let key = json_at(keys, i);
                let fields = json_get(output, key);
                if json_type(fields) != 5 {
                    return Err("UNKNOWN_RECORD_VARIANT");
                }
                self.arg("local.get ", n - 1);
                self.arg("i32.const ", num(json_get(selectors, key))? as usize);
                self.op("i32.eq\nif\nlocal.get 0");
                self.fields(fields, 0)?;
                self.op("drop\nreturn\nend");
            }
        } else if eq(action, "diagnose") {
            // The hidden return value is a pair of static UTF-8 spans. Only a
            // named acceptance can clear it. Unknown decisions fail closed.
            let table = json_get(g(g(self.source, "runtime"), "diagnostics"), g(func, "diagnostics"));
            let code = g(table, "code");
            let messages = g(table, "messages");
            let keys = json_keys(messages);
            if !safe_key(code) || json_type(messages) != 5 || !(1..=64).contains(&val_len(keys)) {
                return Err("INVALID_DIAGNOSTICS");
            }
            let matched = self.temp();
            let collect=json_to_i32(g(func,"collect"))==1;
            let result=if collect {self.temp()} else {0};
            self.expression(output, 0)?;
            if collect {
                self.arg("local.tee ",result);
                self.literal(s("decision"))?;
                self.op("call 17");
            }
            self.arg("local.tee ", matched);
            self.literal(s("accepted"))?;
            self.op("call 5\nif\nlocal.get 0\ni32.const 0\ni32.store");
            if collect {
                self.op("local.get 0");
                self.arg("local.get ",result);
                self.literal(s("items"))?;
                self.op("call 17\ni32.store offset=4");
            }
            self.op("return\nend");
            for i in 0..=val_len(keys) {
                let choice = i < val_len(keys);
                let override_code=if choice {json_get(g(table,"codes"),json_at(keys,i))} else {0};
                let code = if override_code!=0 {
                    if !safe_key(override_code){return Err("INVALID_DIAGNOSTICS");}
                    override_code
                } else if choice && json_to_i32(g(table, "useDecisionCode")) == 1 {
                    json_at(keys, i)
                } else { code };
                let message = if choice {
                    let name = json_at(keys, i);
                    if !safe_key(name) || eq(name, "accepted") {
                        return Err("INVALID_DIAGNOSTICS");
                    }
                    self.arg("local.get ", matched);
                    self.literal(name)?;
                    self.op("call 5\nif");
                    json_get(messages, name)
                } else {
                    s("Unknown diagnostic decision")
                };
                if !safe_key(message) { return Err("INVALID_DIAGNOSTICS"); }
                let single = json_to_i32(g(func, "messageOnly"))==1;
                for (offset, text) in [(0, if single {message} else {code}), (8, message)] {
                    if single && offset!=0 {break;}
                    self.op("local.get 0\nlocal.get 0");
                    self.span(text)?;
                    let width = self.temp();
                    self.arg("local.set ", width);
                    self.arg("i32.store offset=", offset);
                    self.arg("local.get ", width);
                    self.arg("i32.store offset=", offset + 4);
                }
                if choice { self.op("return\nend"); }
            }
        } else if eq(action, "classify") {
            let routes = g(func, "routes");
            let keys = json_keys(routes);
            let byte = num(g(func, "width"))? == 1;
            let matched = self.temp();
            self.expression(output, 0)?;
            self.arg("local.set ", matched);
            let write = if byte { "i32.store8" } else { "i32.store" };
            for i in 0..val_len(keys) {
                let name = json_at(keys, i);
                self.arg("local.get ", matched);
                self.literal(name)?;
                self.op("call 5\nif\nlocal.get 0");
                self.arg("i32.const ", num(json_get(routes, name))? as usize);
                self.op(write);
                self.op("local.get 0");
                self.arg("local.get ", matched);
                self.op("i32.store offset=4\nreturn\nend");
            }
            self.op("local.get 0\ni32.const 0\ni32.store offset=4\nlocal.get 0");
            self.op(if byte { "i32.const 0" } else { "i32.const -1" });
            self.op(write);
        } else if g(func,"formFields") != 0 {
            self.parameters(output)?;
        } else if g(func,"archive") != 0 {
            self.archive(output)?;
        } else if g(func,"encoding") != 0 {
            self.encode_media(g(func,"encoding"),output)?;
        } else if g(func,"form") != 0 {
            self.guest(g(func,"form"),output)?;
        } else if g(func,"traversal") != 0 {
            self.tree(output,g(func,"traversal"))?;
        } else if eq(action, "ensure") {
            let value = self.temp();
            let field=g(func,"field");
            if field!=0 {
                if !safe_key(field) || g(func,"layouts")==0 {return Err("INVALID_FIELD_ASSIGNMENT");}
                self.op("local.get 0");
                self.literal(field)?;
            } else {
                self.op("local.get 0\nlocal.get 1\ncall 45");
            }
            self.expression(output, 0)?;
            self.arg("local.tee ", value);
            self.op("call 10\ndrop");
            self.arg("local.get ", value);
        } else if eq(action, "pair") {
            // Legacy multi-value ABI. The hidden first input is a fixed result buffer.
            let pair = self.temp();
            self.expression(output, 0)?;
            self.arg("local.set ", pair);
            self.op("local.get 0");
            self.arg("local.get ", pair);
            self.literal(s("authority"))?;
            self.op("call 17\ni32.store\nlocal.get 0");
            self.arg("local.get ", pair);
            self.literal(s("mixed"))?;
            self.op("call 17\ncall 12\ni32.store8 offset=4");
        } else if eq(action, "assess") {
            let start = self.temp();
            self.op("local.get 1\ncall 1");
            self.arg("local.set ", start);
            self.bind_local(s("initialCount"), start, b'i')?;
            self.rules(g(output, "rules"), 0)?;
            self.expression(g(output, "result"), 0)?;
        } else if eq(action, "audit") || eq(action, "check") {
            let checked = eq(action, "check");
            if checked {
                self.op("local.get 1\ncall 1")
            }
            self.rules(output, 0)?;
            if checked {
                self.op("local.get 1\ncall 1\ni32.eq")
            }
        } else if eq(action,"result") || eq(action,"insert") || eq(action,"publishItem") || eq(action,"textResult"){
            self.typed_result(action,output)?;
        } else if eq(action,"lookup") || eq(action,"cursorLookup") || eq(action,"quantify"){
            self.search_result(action,output)?;
        } else if eq(action,"appendTo"){
            self.expression(g(output,"to"),0)?;
            self.expression(g(output,"value"),0)?;
            self.op("call 18\ndrop");
        } else if eq(action,"appendItems") {
            if json_type(output)!=4 || !(1..=8).contains(&val_len(output)) {return Err("INVALID_OUTPUT_SEQUENCE");}
            for i in 0..val_len(output){
                self.op("local.get 0");
                self.expression(json_at(output,i),0)?;
                self.op("call 18\ndrop");
            }
        } else if eq(action,"allocate") {
            if val_len(json_keys(output))!=2 || !eq(g(output,"append"),"i32") {return Err("INVALID_TEMPORARY");}
            self.expression(g(output,"index"),0)?;
            self.op("call 12\nlocal.get 0");
            self.expression(g(output,"append"),0)?;
            self.op("call 18\ndrop");
        } else if eq(action,"stamp") {
            if val_len(json_keys(output))!=2 || !eq(json_stringify(g(output,"field"),0),r#"{"$input":"field"}"#) {return Err("INVALID_STAMP_TARGET");}
            let key=self.temp();
            let tag=self.temp();
            self.op("local.get 0");
            self.expression(g(output,"field"),0)?;
            self.arg("local.tee ",key);
            self.op("call 27\ndrop\nlocal.get 0");
            self.arg("local.get ",key);
            self.expression(g(output,"value"),0)?;
            self.arg("local.tee ",tag);
            self.op("call 10\ndrop");
            self.arg("local.get ",tag);
        } else if eq(action, "supply") {
            let key = g(func, "field");
            if !safe_key(key) || val_len(json_keys(output)) != 2 || g(output, "when") == 0
                || g(output, "value") == 0
            {
                return Err("INVALID_SUPPLY_RULE");
            }
            let changed = self.temp();
            self.expression(g(output, "when"), 0)?;
            self.op("call 12
if
local.get 0");
            self.literal(key)?;
            self.expression(g(output, "value"), 0)?;
            self.op("call 10
drop
i32.const 1");
            self.arg("local.set ", changed);
            self.op("end");
            self.arg("local.get ", changed);
        } else if eq(action, "assign") || eq(action, "append") || eq(action, "extend") {
            self.op("local.get 0");
            if eq(action, "assign") {
                if json_type(output) != 4 || val_len(output) != 2 {
                    return Err("INVALID_FIELD_ASSIGNMENT");
                }
                self.expression(json_at(output, 0), 0)?;
                self.expression(json_at(output, 1), 0)?;
                self.op("call 10")
            } else if eq(action, "extend") {
                if json_type(output) != 5 {
                    return Err("EXPECTED_PROJECTION_RECORD");
                }
                self.fields(output, 0)?
            } else {
                self.expression(output, 0)?;
                self.op("call 18")
            }
            self.op("drop")
        } else {
            self.expression(output, 0)?;
            if eq(action,"resolve") {
                let outcome=self.temp();
                self.arg("local.tee ",outcome);
                self.literal(s("denied"))?;
                self.op("call 17\ncall 12\nif\ni32.const -1\nreturn\nend");
                self.arg("local.get ",outcome);
                self.literal(s("value"))?;
                self.op("call 17");
            } else if eq(action, "test") || eq(action, "integer") {
                self.op("call 12")
            }
        }
        put(func, "locals", self.locals);
        put(func, "body", join(self.code, 0, val_len(self.code)));
        Ok(())
    }
}
pub(super) unsafe fn lower(kernel: i32, source: i32) -> R<()> {
    let runtime = g(source, "runtime");
    let services = g(runtime, "services");
    if !eq(g(runtime, "type"), "prism.runtime.projections.v1") || json_type(services) != 5 {
        return Err("MISSING_SERVICE_GRAPH");
    }
    // Prevent nested Testnet telemetry from recursively launching a second verification.
    let globals = list(kernel, "globals")?;
    if val_len(globals) != 3 {
        return Err("UNKNOWN_VERIFIER_ABI");
    }
    json_push(globals, json_from_i32(0));
    let pages = num(g(kernel, "pages"))? as usize;
    let address = 65536 * pages;
    // Three literal pages and a bounded, disjoint region for document observations.
    int(kernel, "pages", pages + 19);
    let functions = list(kernel, "functions")?;
    let symbols=projection_bindings(kernel, services)?;
    let intrinsic = intrinsic_catalog(runtime);
    let links = intrinsic_bindings(kernel,g(intrinsic,"ports"))?;
    let mut compiler = Compiler {
        forms:g(intrinsic,"operators"),
        links,
        widths: list(json_at(functions,14),"widths")?,
        source,
        data: list(kernel, "data")?,
        literals: json_new_obj(),
        address,
        limit: address + 3 * 65536,
        symbols,
        function: 0,
        current_slot: 0,
        ports: 0,
        code: 0,
        locals: 0,
        params: 0,
        nodes: 0,
        sink: 1,
    };
    let imports=val_len(list(kernel,"imports")?);
    for i in 0..val_len(functions) {
        let f = json_at(functions, i);
        if eq(g(f, "derive"), "projection") {
            compiler.current_slot=imports+i;
            compiler.compile(f, json_get(services, g(f, "service")))?;
        }
    }
    flow_bindings(g(source,"models"),services)?;
    compiler.control_plane(json_at(functions, 425))?;
    Ok(())
}

include!("subjects.rs");
include!("plane.rs");

include!("contracts.rs");

include!("observations.rs");

include!("languages.rs");
include!("guest.rs");

include!("formats.rs");

include!("render.rs");

include!("parameters.rs");
include!("results.rs");

// The seed and the two cold builds consume the same model contracts.
// Keep the symbol index based on the original slot before filtering.
#[inline(never)]
unsafe fn projection_bindings(kernel:i32, services:i32)->R<i32>{
    let functions=list(kernel,"functions")?;
    let imports = val_len(list(kernel, "imports")?);
    let symbols = json_new_obj();
    let mut count = 0;
    let seen=json_new_obj();
    for i in 0..val_len(functions) {
        let f = json_at(functions, i);
        if !eq(g(f, "derive"), "projection") {
            continue;
        }
        let id=g(f,"service");
        if !safe_key(id) || json_get(seen,id)!=0 || json_get(services,id)==0 {
            return Err("INVALID_SERVICE_BINDING");
        }
        json_set(seen,id,id);
        count += 1;
        if utf8(g(f, "kinds"))?.iter().all(|&b| b == b'v')
            && (eq(g(f, "action"), "return")
                || (eq(g(f, "action"), "extend") && (g(f, "reset") != 0 || eq(g(f,"service"),"http.sessionHeaders")))
                || eq(g(f, "action"), "respond")
                || eq(g(f, "action"), "test")
                || eq(g(f, "action"), "integer")
                || eq(g(f, "action"), "recognize"))
        {
            let info = json_new_arr();
            json_push(info, json_from_i32((imports + i) as i32));
            json_push(info, json_from_i32(val_len(g(f, "kinds")) as i32));
            json_push(
                info,
                json_from_bool(
                    (eq(g(f, "action"), "test") || eq(g(f, "action"), "recognize")) as i32,
                ),
            );
            json_push(info, json_from_bool((g(f, "reset") != 0 || eq(g(f,"service"),"http.sessionHeaders")) as i32));
            json_push(info, json_from_bool(eq(g(f, "action"), "integer") as i32));
            json_set(symbols, g(f, "service"), info);
        }
    }
    if count != val_len(json_keys(services)) {
        return Err("RUNTIME_SERVICE_COUNT");
    }
    Ok(symbols)
}
#[inline(never)]
unsafe fn flow_bindings(models:i32, services:i32)->R<i32>{
    // Bind the selectable transitions to the handlers exposed by the manifest and
    // the guard relations supplied by the editable flow projection.
    let flow = g(models, "/artifacts/flow-control-model.json");
    let states = list(flow, "states")?;
    let terminal = list(flow, "terminalStates")?;
    let edges = list(flow, "transitions")?;
    let tools = list(g(models, "/mcp-manifest.json"), "tools")?;
    let mut events = 0;
    for i in 0..val_len(tools) {
        let t = json_at(tools, i);
        if eq(g(t, "name"), "prism_flow_run") {
            if events != 0 {return Err("MISSING_FLOW_TRANSITIONS");}
            let event = g(g(g(t, "inputSchema"), "properties"), "event");
            events = list(g(g(event, "properties"), "type"), "enum")?;
        }
    }
    let bindings = g(g(g(services, "flow.advance"), "output"), "$let");
    let mut guards = 0;
    for i in 0..val_len(bindings) {
        let pair = json_at(bindings, i);
        if eq(json_at(pair, 0), "guards") {
            if guards != 0 {return Err("MISSING_FLOW_TRANSITIONS");}
            guards = json_at(pair, 1);
        }
    }
    if val_len(edges) == 0
        || val_len(events) == 0
        || json_type(guards) != 5
        || !includes(states, g(flow, "initialState"))
        || val_len(terminal) == 0
    {
        return Err("MISSING_FLOW_TRANSITIONS");
    }
    for values in [states, terminal, events] {
        for i in 0..val_len(values) {
            let k = json_at(values, i);
            if !safe_key(k)
                || machine::find(values, k) != Some(i)
                || (values == terminal && !includes(states, k))
            {
                return Err("INVALID_FLOW_ALPHABET");
            }
        }
    }
    let used = json_new_obj();
    for i in 0..val_len(edges) {
        let t = json_at(edges, i);
        let from = g(t, "from");
        let event = g(t, "event");
        let guard = g(t, "guard");
        if !includes(states, from)
            || includes(terminal, from)
            || !includes(states, g(t, "to"))
            || !includes(events, event)
            || !safe_key(guard)
            || json_get(guards, guard) == 0
        {
            return Err("INVALID_FLOW_TRANSITION");
        }
        json_set(used, event, event);
        for j in 0..i {
            let other = json_at(edges, j);
            if val_eq(g(other, "from"), from) != 0
                && val_eq(g(other, "event"), event) != 0
                && val_eq(g(other, "guard"), guard) != 0
            {
                return Err("DUPLICATE_FLOW_TRANSITION");
            }
        }
    }
    if val_len(json_keys(used)) != val_len(events) {
        return Err("UNBOUND_FLOW_EVENT");
    }
    Ok(events)
}


include!("intrinsics.rs");
