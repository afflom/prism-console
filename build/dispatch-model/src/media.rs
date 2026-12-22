// A recording is resident source data. Only the catalog reference and digest
// are rendered into the feed. The asset bytes remain available over MCP.
use super::*;
pub(super) unsafe fn render(models: i32, map: i32, version: i32) -> R<()> {
    let feed = g(models, "/catalog/uor-foundation.json");
    let entries = list(feed, "items")?;
    int(feed, "totalItems", val_len(entries));
    for i in 0..val_len(entries) {
        let item = json_at(entries, i);
        if eq(g(item, "@type"), "PrismApp") {
            put(item, "softwareVersion", version);
        }
        let embeds = g(item, "embeds");
        for j in 0..val_len(embeds) {
            let object = json_at(embeds, j);
            let recording = g(object, "recording");
            if recording == 0 {
                if eq(g(object, "@type"), "PrismApp") {
                    put(object, "softwareVersion", version);
                }
                stamp(object, "kappa");
                continue;
            }
            let path = g(recording, "path");
            let mime = g(recording, "encodingFormat");
            let key = utf8(path)?;
            if !key.starts_with(b"/media/")
                || !key.ends_with(b".mp3")
                || key.len() <= 11
                || key.len() > 128
                || !key[7..key.len() - 4]
                    .iter()
                    .all(|b| b.is_ascii_alphanumeric() || *b == b'-')
                || !eq(mime, "audio/mpeg")
                || !eq(g(object, "@type"), "AudioObject")
                || val_len(g(object, "transcript")) == 0
                || json_get(map, path) != 0
            {
                return Err("INVALID_MEDIA_TARGET");
            }
            let encoded = g(recording, "bodyBase64");
            let bytes = b64_decode(encoded, 0, 0);
            if val_len(bytes) == 0
                || val_len(bytes) > MAX
                || val_eq(b64_encode(bytes, 0), encoded) == 0
            {
                return Err("INVALID_MEDIA_ENCODING");
            }
            let asset = json_new_obj();
            put(asset, "contentType", mime);
            put(asset, "bodyBase64", encoded);
            json_set(map, path, asset);
            json_del(object, s("recording"));
            put(object, "encodingFormat", mime);
            put(
                object,
                "contentUrl",
                str_concat(s("https://prism.uor.foundation"), path),
            );
            put(object, "contentDigest", digest(bytes));
            stamp(object, "kappa");
        }
        // A dispatch commits to each rendered child, including its media digest.
        stamp(item, "kappa");
    }
    Ok(())
}
#[inline(never)]
pub(super) unsafe fn body(asset: i32) -> i32 {
    let binary = g(asset, "bodyBase64");
    if binary != 0 {
        b64_decode(binary, 0, 0)
    } else {
        g(asset, "bodyText")
    }
}
