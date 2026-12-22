// Lower bounded sample expressions against a 32-byte seed. A sample can
// access pixel coordinates or its index, with no calls or writable state.
impl Compiler {
    unsafe fn sample(&mut self, expr: i32, index: usize, width: usize, depth: usize) -> R<()> {
        self.nodes += 1;
        if self.nodes > 256 || depth > 12 {
            return Err("MEDIA_EXPRESSION_LIMIT");
        }
        if json_type(expr) == 2 && num(expr)? <= 255 {
            self.arg("i32.const ", num(expr)? as usize);
        } else if eq(expr, "index") {
            self.arg("local.get ", index);
        } else if width > 0 && (eq(expr, "row") || eq(expr, "column")) {
            self.arg("local.get ", index);
            self.arg("i32.const ", width);
            self.op(if eq(expr, "row") {
                "i32.div_u"
            } else {
                "i32.rem_u"
            });
        } else if json_type(expr) == 4 {
            let kind = json_at(expr, 0);
            let n = val_len(expr);
            if eq(kind, "seed") && n == 2 {
                self.sample(json_at(expr, 1), index, width, depth + 1)?;
                self.op("i32.const 31\ni32.and");
                self.arg("i32.load8_u offset=", self.limit);
            } else {
                let op = if eq(kind, "add") {
                    "i32.add"
                } else if eq(kind, "multiply") {
                    "i32.mul"
                } else if eq(kind, "subtract") {
                    "i32.sub"
                } else if eq(kind, "xor") {
                    "i32.xor"
                } else if eq(kind, "mask") {
                    "i32.and"
                } else if eq(kind, "minimum") {
                    "select"
                } else {
                    return Err("INVALID_MEDIA_OPERATOR");
                };
                if n != 3 && !(n == 4 && eq(kind, "add")) {
                    return Err("INVALID_MEDIA_ARITY");
                }
                for j in 1..n {
                    self.sample(json_at(expr, j), index, width, depth + 1)?;
                    if j == 1 {
                        continue;
                    }
                    if op == "select" {
                        let (a, b) = (self.temp(), self.temp());
                        self.arg("local.set ", b);
                        self.arg("local.set ", a);
                        for _ in 0..2 {
                            self.arg("local.get ", a);
                            self.arg("local.get ", b);
                        }
                        self.op("i32.lt_u");
                    }
                    self.op(op);
                }
            }
        } else {
            return Err("INVALID_MEDIA_EXPRESSION");
        }
        Ok(())
    }
    #[inline(always)]
    unsafe fn media_copy(&mut self, base: usize, bytes: &[u8]) -> R<()> {
        self.guest_bytes(bytes)?;
        self.arg("i32.const ", base);
        self.arg("i32.const ", bytes.len());
        self.op("call 9\ndrop");
        Ok(())
    }
    #[inline(always)]
    unsafe fn media_end(&self, i: usize, n: usize) {
        self.arg("local.get ", i);
        self.op("i32.const 1\ni32.add");
        self.arg("local.tee ", i);
        self.arg("i32.const ", n);
        self.op("i32.lt_u\nbr_if 0\nend");
    }
    #[inline(always)]
    unsafe fn media_be32(&self, ptr: usize, value: usize) {
        for j in 0..4 {
            self.arg("i32.const ", ptr + j);
            self.arg("local.get ", value);
            self.arg("i32.const ", 24 - 8 * j);
            self.op("i32.shr_u\ni32.store8");
        }
    }
    unsafe fn encode_media(&mut self, kind: i32, o: i32) -> R<()> {
        let base = self.limit;
        let dest = base + 256;
        let count = val_len(json_keys(o));
        let i = self.temp();
        let v = self.temp();
        let stop = "if\ni32.const 0\nreturn\nend";
        if eq(kind, "markup") {
            let pairs = g(o, "entities");
            let max = num(g(o, "maxBytes"))? as usize;
            let fallback = g(o, "overflow");
            if count != 3
                || val_len(json_keys(pairs)) != 5
                || max == 0
                || max > 131072
                || json_type(fallback) != 3
                || val_len(fallback) > 96
                || !utf8(fallback)?
                    .iter()
                    .all(|b| b.is_ascii_alphanumeric() || b" []_-".contains(b))
            {
                return Err("INVALID_MARKUP_RULE");
            }
            let (n, pos) = (self.temp(), self.temp());
            self.op("local.get 0");
            self.arg("i32.const ", base);
            self.arg("i32.const ", max + 1);
            self.op("call 0");
            self.arg("local.tee ", n);
            self.arg("i32.const ", max);
            self.op("i32.gt_u\nif");
            self.literal(fallback)?;
            self.op("return\nend");
            self.arg("i32.const ", base + 131080);
            self.arg("local.set ", pos);
            self.op("block\nloop");
            self.arg("local.get ", i);
            self.arg("local.get ", n);
            self.op("i32.ge_u\nbr_if 1");
            self.arg("local.get ", i);
            self.arg("i32.load8_u offset=", base);
            self.arg("local.set ", v);
            self.op("block");
            for (key, entity) in [
                ("&", "&amp;"),
                ("<", "&lt;"),
                (">", "&gt;"),
                ("\"", "&quot;"),
                ("'", "&#39;"),
            ] {
                let value = g(pairs, key);
                if !eq(value, entity)
                    && !eq(
                        value,
                        match key {
                            "&" => "&#38;",
                            "<" => "&#60;",
                            ">" => "&#62;",
                            "\"" => "&#34;",
                            _ => "&apos;",
                        },
                    )
                {
                    return Err("INVALID_MARKUP_RULE");
                }
                self.arg("local.get ", v);
                self.arg("i32.const ", key.as_bytes()[0] as usize);
                self.op("i32.eq\nif");
                self.arg("local.get ", pos);
                self.literal(value)?;
                self.arg("local.get ", pos);
                self.op("i32.const 6\ncall 0\ni32.add");
                self.arg("local.set ", pos);
                self.op("br 1\nend");
            }
            self.arg("local.get ", pos);
            self.arg("local.get ", v);
            self.op("i32.store8");
            self.arg("local.get ", pos);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ", pos);
            self.op("end");
            self.arg("local.get ", i);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ", i);
            self.op("br 0\nend\nend");
            self.arg("i32.const ", base + 131080);
            self.arg("local.get ", pos);
            self.arg("i32.const ", base + 131080);
            self.op("i32.sub\ncall 15");
            return Ok(());
        }
        if eq(kind, "digest") {
            if count != 2 || num(g(o, "bytes"))? != 32 {
                return Err("INVALID_MEDIA_DIGEST");
            }
            self.expression(g(o, "hex"), 1)?;
            self.arg("local.tee ", v);
            self.op("call 205\ni32.eqz");
            self.op(stop);
            self.arg("local.get ", v);
            self.arg("i32.const ", base);
            self.op("i32.const 65\ncall 0\ni32.const 64\ni32.ne");
            self.op(stop);
            self.op("loop");
            self.arg("local.get ", i);
            for j in 0..2 {
                self.arg("local.get ", i);
                self.op("i32.const 2\ni32.mul");
                self.arg("i32.load8_u offset=", base + j);
                self.arg("local.tee ", v);
                self.op("i32.const 87\ni32.const 48");
                self.arg("local.get ", v);
                self.op("i32.const 96\ni32.gt_u\nselect\ni32.sub");
                self.op(if j == 0 {
                    "i32.const 4\ni32.shl"
                } else {
                    "i32.or"
                });
            }
            self.arg("i32.store8 offset=", base);
            self.media_end(i, 32);
            self.arg("i32.const ", base);
            self.op("i32.const 32\ncall 21");
            return Ok(());
        }
        self.expression(g(o, "digest"), 1)?;
        self.arg("i32.const ", base);
        self.op("i32.const 33\ncall 9\ni32.const 32\ni32.ne");
        self.op(stop);
        let bytes = if eq(kind, "wave") {
            let rate = num(g(o, "sampleRate"))?;
            let samples = num(g(o, "samples"))?;
            if count != 6
                || !eq(g(o, "encoding"), "pcm8")
                || num(g(o, "channels"))? != 1
                || !(8000..=48000).contains(&rate)
                || !(1..=468).contains(&samples)
            {
                return Err("INVALID_WAVE_LAYOUT");
            }
            let mut header = *b"RIFF....WAVEfmt \x10\0\0\0\x01\0\x01\0........\x01\0\x08\0data....";
            for (at, n) in [(4, 36 + samples), (24, rate), (28, rate), (40, samples)] {
                header[at..at + 4].copy_from_slice(&n.to_le_bytes());
            }
            self.media_copy(dest, &header)?;
            self.op("loop");
            self.arg("local.get ", i);
            self.sample(g(o, "sample"), i, 0, 0)?;
            self.arg("i32.store8 offset=", dest + 44);
            self.media_end(i, samples as usize);
            44 + samples as usize
        } else if eq(kind, "midi") {
            let ticks = num(g(o, "ticksPerQuarter"))?;
            let notes = num(g(o, "notes"))? as usize;
            let duration = num(g(o, "duration"))?;
            let velocity = num(g(o, "velocity"))?;
            let scale = list(o, "scale")?;
            if count != 8
                || num(g(o, "tracks"))? != 1
                || !(1..=32767).contains(&ticks)
                || !(1..=9).contains(&notes)
                || !(1..=127).contains(&duration)
                || !(1..=127).contains(&velocity)
                || val_len(scale) != 8
            {
                return Err("INVALID_MIDI_LAYOUT");
            }
            let mut pitch = [0u8; 8];
            for j in 0..8 {
                let n = num(json_at(scale, j))?;
                if n > 127 {
                    return Err("INVALID_MIDI_LAYOUT");
                }
                pitch[j] = n as u8;
            }
            self.media_copy(base + 32, &pitch)?;
            let mut header = *b"MThd\0\0\0\x06\0\0\0\x01..MTrk\0\0\0.";
            header[12..14].copy_from_slice(&(ticks as u16).to_be_bytes());
            header[21] = (8 * notes + 4) as u8;
            self.media_copy(dest, &header)?;
            self.op("loop");
            self.sample(g(o, "degree"), i, 0, 0)?;
            self.op("i32.const 7\ni32.and");
            self.arg("i32.load8_u offset=", base + 32);
            self.arg("local.set ", v);
            for (j, n) in [0, 144, 0, velocity, duration, 128, 0, 0]
                .iter()
                .enumerate()
            {
                self.arg("local.get ", i);
                self.op("i32.const 8\ni32.mul");
                if j == 2 || j == 6 {
                    self.arg("local.get ", v);
                } else {
                    self.arg("i32.const ", *n as usize);
                }
                self.arg("i32.store8 offset=", dest + 22 + j);
            }
            self.media_end(i, notes);
            self.media_copy(dest + 22 + 8 * notes, &[0, 255, 47, 0])?;
            26 + notes * 8
        } else if eq(kind, "png") {
            self.raster(o, count, i, v, dest)?
        } else {
            return Err("INVALID_MEDIA_FORMAT");
        };
        self.arg("i32.const ", dest);
        self.arg("i32.const ", bytes);
        self.op("call 21");
        Ok(())
    }
    // The archive writer consumes one stored zlib block per RGB picture.
    // Keep all generated sizes within that writer's entry capacities.
    #[inline(always)]
    unsafe fn raster(&mut self, o: i32, count: usize, i: usize, v: usize, dest: usize) -> R<usize> {
        let width = num(g(o, "width"))? as usize;
        let height = num(g(o, "height"))? as usize;
        if count != 8
            || !eq(g(o, "filter"), "none")
            || !eq(g(o, "color"), "rgb8")
            || !(1..=64).contains(&width)
            || !(1..=64).contains(&height)
        {
            return Err("INVALID_PNG_LAYOUT");
        }
        let stride = 1 + 3 * width;
        let raw = stride * height;
        if raw + 68 > 512 {
            return Err("INVALID_PNG_LAYOUT");
        }
        let mut head = [0u8; 48];
        head[..16].copy_from_slice(b"\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR");
        head[19] = width as u8;
        head[23] = height as u8;
        head[24] = 8;
        head[25] = 2;
        head[33..37].copy_from_slice(&((raw + 11) as u32).to_be_bytes());
        head[37..44].copy_from_slice(b"IDAT\x78\x01\x01");
        head[44..46].copy_from_slice(&(raw as u16).to_le_bytes());
        head[46..48].copy_from_slice(&(!(raw as u16)).to_le_bytes());
        self.media_copy(dest, &head)?;
        self.arg("i32.const ", dest + 48);
        self.op("i32.const 0");
        self.arg("i32.const ", raw);
        self.op("memory.fill\nloop");
        self.arg("local.get ", i);
        self.op("i32.const 3\ni32.mul");
        self.arg("local.get ", i);
        self.arg("i32.const ", width);
        self.op("i32.div_u\ni32.add");
        self.arg("local.set ", v);
        for (j, field) in ["red", "green", "blue"].iter().enumerate() {
            self.arg("local.get ", v);
            self.sample(g(o, field), i, width, 0)?;
            self.arg("i32.store8 offset=", dest + 49 + j);
        }
        self.media_end(i, width * height);
        let b = self.temp();
        self.op("i32.const 0");
        self.arg("local.set ", i);
        self.op("i32.const 1");
        self.arg("local.set ", v);
        self.op("loop");
        self.arg("local.get ", b);
        self.arg("local.get ", v);
        self.arg("local.get ", i);
        self.arg("i32.load8_u offset=", dest + 48);
        self.op("i32.add\ni32.const 65521\ni32.rem_u");
        self.arg("local.tee ", v);
        self.op("i32.add\ni32.const 65521\ni32.rem_u");
        self.arg("local.set ", b);
        self.media_end(i, raw);
        self.arg("local.get ", b);
        self.op("i32.const 16\ni32.shl");
        self.arg("local.get ", v);
        self.op("i32.or");
        self.arg("local.set ", v);
        self.media_be32(dest + 48 + raw, v);
        self.media_copy(dest + 56 + raw, b"\0\0\0\0IEND")?;
        for (start, len) in [(12, 17), (37, raw + 15), (60 + raw, 4)] {
            self.arg("i32.const ",dest+start);
            self.arg("i32.const ",len);
            self.op("call 223");
            self.arg("local.set ",v);
            self.media_be32(dest + start + len, v);
        }
        Ok(68 + raw)
    }
}
