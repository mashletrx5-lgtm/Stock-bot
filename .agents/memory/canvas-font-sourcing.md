---
name: Canvas font sourcing
description: How to reliably fetch usable TTF font files for node-canvas / @napi-rs/canvas style server-side rendering.
---

## Problem
Many popular Google Fonts families (Noto Sans, Noto Naskh Arabic, Inter, Cairo, etc.) are published in the
`google/fonts` GitHub repo as a single **variable font** file (e.g. `NotoSans[wdth,wght].ttf`), with no separate
static Bold/Regular files. Registering a variable font by path with a canvas library's font-registration API
(e.g. `GlobalFonts.registerFromPath`) does not let you select a specific weight instance — you get whatever the
default instance is, so `font: "bold ..."` styling has no reliable effect.

Also: requesting a specific weight from `fonts.googleapis.com/css?family=...:700` with an old/legacy browser
User-Agent (a common trick to force TTF instead of WOFF2) actually returns **EOT** (Embedded OpenType) files for
very old IE-style UAs, not TTF — these are silently wrong and won't load correctly.

## How to apply
1. Check whether the family has a `static/` subfolder in `google/fonts` (GitHub API:
   `api.github.com/repos/google/fonts/contents/ofl/<family>`) — families like Poppins, Amiri, Montserrat, Roboto
   ship real static per-weight files (`Poppins-Bold.ttf`, `Poppins-Regular.ttf`, etc.). Prefer these.
2. If a family only has a variable font, switch to a different family with static weights rather than fighting
   variable-font instance selection.
3. For Arabic/RTL text specifically, Amiri (static Bold/Regular) renders correctly with `@napi-rs/canvas` when
   combined with `ctx.direction = "rtl"` — proper shaping and ligatures worked out of the box in testing.
4. Always render a quick test image and visually inspect it (e.g. via an image-capable file read) before wiring
   the font into production code — silently wrong font files (like the EOT case) won't throw errors, they just
   produce blank/garbled/tofu text.
