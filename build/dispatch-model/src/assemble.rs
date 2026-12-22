// Assemble the integer, bulk-memory and SIMD subset used by the edge kernel.
// Each function has a signature reference, a vector of locals and flat WAT instructions.
use super::*;
const LIMIT: usize = 1024 * 1024;
const OUTPUT_LIMIT: usize = 2 * LIMIT;
static mut OUTPUT: [u8; OUTPUT_LIMIT] = [0; OUTPUT_LIMIT];
static mut INPUT: [u8; LIMIT] = [0; LIMIT];
struct Writer {
    buf: &'static mut [u8],
    pos: usize,
}
impl Writer {
    fn byte(&mut self, b: u8) -> R<()> {
        if self.pos >= self.buf.len() {
            return Err("OUTPUT_LIMIT");
        }
        self.buf[self.pos] = b;
        self.pos += 1;
        Ok(())
    }
    fn uint(&mut self, mut n: u32) -> R<()> {
        while n >= 128 {
            self.byte(n as u8 | 128)?;
            n >>= 7
        }
        self.byte(n as u8)
    }
    fn signed(&mut self, mut n: i64) -> R<()> {
        loop {
            let b = (n as u8) & 127;
            n >>= 7;
            if (n == 0 && b < 64) || (n == -1 && b >= 64) {
                return self.byte(b);
            }
            self.byte(b | 128)?
        }
    }
    fn reserve(&mut self) -> R<usize> {
        let start = self.pos;
        for _ in 0..5 {
            self.byte(0)?
        }
        Ok(start)
    }
    fn finish(&mut self, start: usize) -> R<()> {
        let end = self.pos;
        self.pos = start;
        self.uint((end - start - 5) as u32)?;
        self.buf.copy_within(start + 5..end, self.pos);
        self.pos += end - start - 5;
        Ok(())
    }
    unsafe fn text(&mut self, h: i32) -> R<()> {
        if json_type(h) != 3 || val_len(h) > 256 {
            return Err("BAD_WASM_NAME");
        }
        let input = read(h)?;
        self.uint(input.len() as u32)?;
        for b in input {
            self.byte(*b)?
        }
        Ok(())
    }
    unsafe fn types(&mut self, ts: i32, locals: bool) -> R<()> {
        if json_type(ts) != 4 {
            return Err("BAD_TYPES");
        }
        let n = val_len(ts);
        let mut i = 0;
        let start = self.pos;
        self.byte(0)?;
        let mut groups = 0;
        while i < n {
            let h = json_at(ts, i);
            i += 1;
            if locals {
                let j = i;
                while i < n && val_eq(json_at(ts, i), h) != 0 {
                    i += 1
                }
                self.uint((i - j + 1) as u32)?;
            }
            self.byte(if eq(h, "i32") {
                127
            } else if eq(h, "i64") {
                126
            } else if eq(h, "v128") {
                123
            } else {
                return Err("BAD_VALUE_TYPE");
            })?;
            groups += 1;
        }
        if groups > 127 {
            return Err("TOO_MANY_TYPE_GROUPS");
        }
        self.buf[start] = groups as u8;
        Ok(())
    }
    fn instruction(&mut self, line: &str) -> R<()> {
        let mut parts = line.split(' ');
        let op = parts.next().ok_or("EMPTY_INSTRUCTION")?;
        let code = opcode(op)?;
        if code > 255 {
            self.byte((code >> 8) as u8)?;
            self.uint((code & 255) as u32)?
        } else {
            self.byte(code as u8)?
        }
        match code {
            2..=4 => self.byte(64)?,
            12 | 13 | 16 | 32..=36 | 0xfd1c => self.uint(unsigned(parts.next())?)?,
            14 => {
                let n = parts.clone().count();
                if n < 1 {
                    return Err("MISSING_BRANCH_TARGET");
                }
                self.uint((n - 1) as u32)?;
                for p in parts.by_ref() {
                    self.uint(unsigned(Some(p))?)?
                }
            }
            65 | 66 => self.signed(
                parts
                    .next()
                    .ok_or("MISSING_INTEGER")?
                    .parse::<i64>()
                    .map_err(|_| "BAD_INTEGER")?,
            )?,
            40..=62 | 0xfd00 | 0xfd0b => {
                let mut align = match code {
                    41 | 55 => 3,
                    40 | 54 | 52 | 53 | 62 => 2,
                    46 | 47 | 50 | 51 | 59 | 61 => 1,
                    0xfd00 | 0xfd0b => 4,
                    _ => 0,
                };
                let mut off = 0;
                for p in parts.by_ref() {
                    if let Some(n) = p.strip_prefix("offset=") {
                        off = unsigned(Some(n))?
                    } else if let Some(n) = p.strip_prefix("align=") {
                        let a = unsigned(Some(n))?;
                        if !a.is_power_of_two() {
                            return Err("BAD_ALIGNMENT");
                        }
                        align = a.trailing_zeros()
                    } else {
                        return Err("BAD_MEMARG");
                    }
                }
                self.uint(align)?;
                self.uint(off)?;
            }
            0xfc0a => {
                self.byte(0)?;
                self.byte(0)?
            }
            0xfc0b => self.byte(0)?,
            0xfd0c => {
                if parts.next() != Some("i32x4") {
                    return Err("BAD_VECTOR");
                }
                for _ in 0..4 {
                    let lane = parts
                        .next()
                        .and_then(|p| p.strip_prefix("0x"))
                        .ok_or("BAD_LANE")?;
                    for b in u32::from_str_radix(lane, 16)
                        .map_err(|_| "BAD_LANE")?
                        .to_le_bytes()
                    {
                        self.byte(b)?
                    }
                }
            }
            _ => {}
        }
        if parts.next().is_some() {
            return Err("EXTRA_OPERAND");
        }
        Ok(())
    }
}
fn unsigned(p: Option<&str>) -> R<u32> {
    p.ok_or("MISSING_OPERAND")?
        .parse()
        .map_err(|_| "BAD_OPERAND")
}
unsafe fn read(h: i32) -> R<&'static [u8]> {
    if json_type(h) != 3 {
        return Err("SOURCE_TEXT_REQUIRED");
    }
    let len = str_to_mem(h, INPUT.as_mut_ptr(), LIMIT);
    if len >= LIMIT {
        return Err("SOURCE_LIMIT");
    }
    Ok(&INPUT[..len])
}
pub unsafe fn compile(m: i32) -> R<(&'static [u8], usize)> {
    let mut w = Writer {
        buf: &mut OUTPUT,
        pos: 0,
    };
    for b in *b"\0asm\x01\0\0\0" {
        w.byte(b)?
    }
    let fs = list(m, "functions")?;
    for (id, key) in [
        (1, "types"),
        (2, "imports"),
        (3, "functions"),
        (5, "pages"),
        (6, "globals"),
        (7, "exports"),
        (10, "functions"),
        (11, "data"),
    ] {
        w.byte(id)?;
        let section = w.reserve()?;
        let rows = if id == 5 { 0 } else { list(m, key)? };
        let count = if id == 5 { 1 } else { val_len(rows) };
        if count == 0 {
            return Err("EMPTY_SECTION");
        }
        w.uint(count as u32)?;
        for i in 0..count {
            let row = json_at(rows, i);
            let a = json_at(row, 0);
            let b = json_at(row, 1);
            match id {
                1 => {
                    w.byte(96)?;
                    w.types(a, false)?;
                    w.types(b, false)?
                }
                2 => {
                    w.text(s("uor_host"))?;
                    w.text(a)?;
                    w.byte(0)?;
                    w.uint(num(b)?)?
                }
                3 => w.uint(num(g(row, "type"))?)?,
                5 => {
                    w.byte(0)?;
                    w.uint(num(g(m, key))?)?
                }
                6 => {
                    w.byte(127)?;
                    w.byte(1)?;
                    w.byte(65)?;
                    w.signed(num(row)? as i64)?;
                    w.byte(11)?
                }
                7 => {
                    w.text(a)?;
                    w.byte(num(b)? as u8)?;
                    w.uint(num(json_at(row, 2))?)?
                }
                10 => {
                    let start = w.reserve()?;
                    w.types(list(row, "locals")?, true)?;
                    let body =
                        core::str::from_utf8(read(g(row, "body"))?).map_err(|_| "INVALID_UTF8")?;
                    for line in body.lines() {
                        w.instruction(line)?
                    }
                    w.byte(11)?;
                    w.finish(start)?
                }
                11 => {
                    w.byte(0)?;
                    w.byte(65)?;
                    w.signed(num(a)? as i64)?;
                    w.byte(11)?;
                    let data = core::str::from_utf8(read(b)?).map_err(|_| "INVALID_UTF8")?;
                    w.uint(val_len(b) as u32)?;
                    for ch in data.chars() {
                        if ch as u32 > 255 {
                            return Err("DATA_BYTE_RANGE");
                        }
                        w.byte(ch as u8)?
                    }
                }
                _ => return Err("UNKNOWN_SECTION"),
            }
        }
        w.finish(section)?
    }
    Ok((&w.buf[..w.pos], val_len(fs)))
}
include!("opcodes.rs");

include!("component.rs");
