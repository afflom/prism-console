impl Compiler {
    unsafe fn archive(&mut self, o: i32) -> R<()> {
        let entries = list(o, "entries")?;
        if val_len(json_keys(o)) != 4
            || val_len(entries) != 4
            || !eq(g(o, "format"), "BagIt-1.0")
            || !eq(g(o, "digest"), "sha256")
            || !eq(g(o, "compression"), "store")
        {
            return Err("INVALID_ARCHIVE_LAYOUT");
        }
        let names = [
            "bagit.txt",
            "manifest-sha256.txt",
            "data/audio/midi",
            "data/audio/wave",
            "data/image/svg+xml",
            "data/image/png",
        ];
        let binds = ["midi", "wave", "svg", "png"];
        let base = self.limit;
        let out = base + 131072;
        let pos = self.temp();
        let central = self.temp();
        let mut files = [0; 6];
        let mut offsets = [0; 6];
        let mut checks = [0; 6];
        for j in 0..6 {
            files[j] = self.temp();
            offsets[j] = self.temp();
            checks[j] = self.temp();
        }
        self.guest_bytes(b"BagIt-Version: 1.0\nTag-File-Character-Encoding: UTF-8\n")?;
        self.arg("local.set ", files[0]);
        self.op("i32.const 0\ni32.const 0\ncall 21");
        for j in 2..6 {
            let entry = json_at(entries, j - 2);
            let content = g(entry, "content");
            let binding = if j == 4 { g(content, "$utf8") } else { content };
            if val_len(json_keys(entry)) != 2
                || !eq(g(entry, "path"), names[j])
                || val_len(json_keys(content)) != 1
                || val_len(json_keys(binding)) != 1
                || !eq(g(binding, "$input"), binds[j - 2])
            {
                return Err("INVALID_ARCHIVE_MEMBER");
            }
            self.expression(content, 1)?;
            self.arg("local.tee ", files[j]);
            self.op("call 13\ni32.const 6\ni32.ne");
            self.arg("local.get ", files[j]);
            self.op("call 1\ni32.const 1\ni32.sub\ni32.const 98304\ni32.ge_u\ni32.or\nif\ni32.const 0\nreturn\nend");
            self.arg("i32.const ", base + 98304);
            self.arg("i32.const ", base);
            self.arg("local.get ", files[j]);
            self.arg("i32.const ", base);
            self.op("i32.const 98304\ncall 9\ncall 224");
            self.arg("i32.const ", base + 98304);
            self.op("i32.const 64\ncall 15\ncall 3");
            self.literal(str_concat(str_concat(s("  "), s(names[j])), s("\n")))?;
            self.op("call 3");
        }
        self.arg("local.set ", files[1]);
        self.arg("i32.const ", out);
        self.arg("local.set ", pos);
        for directory in [false, true] {
            if directory {
                self.arg("local.get ", pos);
                self.arg("local.set ", central);
            }
            for j in 0..6 {
                let header = if directory { 46 } else { 30 };
                let size = header + names[j].len();
                self.arg("local.get ", pos);
                self.op("i32.const 0");
                self.arg("i32.const ", header);
                self.op("memory.fill");
                for (at, num) in [
                    (0, if directory { 0x02014b50 } else { 0x04034b50 }),
                    (4, if directory { 0x00140014 } else { 20 }),
                    (if directory { 28 } else { 26 }, names[j].len()),
                ] {
                    self.arg("local.get ", pos);
                    self.arg("i32.const ", num);
                    self.arg("i32.store offset=", at);
                }
                self.literal(s(names[j]))?;
                self.arg("local.get ", pos);
                self.arg("i32.const ", header);
                self.op("i32.add");
                self.arg("i32.const ", names[j].len());
                self.op("call 0\ndrop");
                if directory {
                    self.arg("local.get ", pos);
                    self.arg("local.get ", offsets[j]);
                    self.op("i32.store offset=42");
                } else {
                    self.arg("local.get ", pos);
                    self.arg("i32.const ", out);
                    self.op("i32.sub");
                    self.arg("local.set ", offsets[j]);
                    self.arg("local.get ", files[j]);
                    self.arg("local.get ", pos);
                    self.arg("i32.const ", size);
                    self.op("i32.add\ni32.const 98304\ncall 9\ndrop");
                    self.arg("local.get ", pos);
                    self.arg("i32.const ", size);
                    self.op("i32.add");
                    self.arg("local.get ", files[j]);
                    self.op("call 1\ncall 223");
                    self.arg("local.set ", checks[j]);
                }
                let crc = if directory { 16 } else { 14 };
                self.arg("local.get ", pos);
                self.arg("local.get ", checks[j]);
                self.arg("i32.store offset=", crc);
                for at in [crc + 4, crc + 8] {
                    self.arg("local.get ", pos);
                    self.arg("local.get ", files[j]);
                    self.op("call 1");
                    self.arg("i32.store offset=", at);
                }
                self.arg("local.get ", pos);
                self.arg("i32.const ", size);
                self.op("i32.add");
                if !directory {
                    self.arg("local.get ", files[j]);
                    self.op("call 1\ni32.add");
                }
                self.arg("local.set ", pos);
            }
        }
        self.arg("local.get ", pos);
        self.op("i32.const 0\ni32.const 22\nmemory.fill");
        self.arg("local.get ", pos);
        self.arg("i32.const ", 0x06054b50);
        self.op("i32.store");
        self.arg("local.get ", pos);
        self.arg("i32.const ", 0x00060006);
        self.op("i32.store offset=8");
        self.arg("local.get ", pos);
        self.arg("local.get ", pos);
        self.arg("local.get ", central);
        self.op("i32.sub\ni32.store offset=12");
        self.arg("local.get ", pos);
        self.arg("local.get ", central);
        self.arg("i32.const ", out);
        self.op("i32.sub\ni32.store offset=16");
        self.arg("i32.const ", out);
        self.arg("local.get ", pos);
        self.arg("i32.const ", out - 22);
        self.op("i32.sub\ncall 21");
        Ok(())
    }
}
