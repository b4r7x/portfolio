# Troika Unicode fallback data

These six files are the `@v1.0.1` Unicode resolver responses used by the site's
Polish/Latin copy. They are vendored from
`lojjic/unicode-font-resolver/packages/data` so Troika does not contact jsDelivr
at runtime. The resolver's MIT license is in `LICENSE`.

2026-08-18: `font-files/latin/sans-serif.normal.400.woff` joined the set. The
resolver client hardcodes `latin` as its last-resort bucket and every plane0
0x00-0xFF codepoint indexes into it, so any copy codepoint the page fonts lack
(U+00AD in Fragment Mono, for one) requests that woff; without it the SPA
rewrite answered with `index.html` and Typr threw `RangeError: Offset is
outside the bounds of the DataView`, silently stalling that text's re-sync.
