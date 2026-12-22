# 227 Directory Traversal Lab - Cybersecurity

Built by MITHAIGHAR TOUFIQ

An offline, single-page lab for directory (path) traversal: how `../` in a
file parameter escapes the intended folder, and how canonicalization plus an
allow-list check stops it. Open `index.html` in any browser - no server, no
network, no external assets.

## What it shows

- A virtual file tree with public files under `/var/www/html/public/` and
  secrets outside it (`private/config.txt`, `secret.key`, `/etc/passwd` - all
  invented contents).
- **Unsafe server:** decodes once, joins the input to the public folder,
  normalizes, and serves whatever resolves - so `../private/config.txt` and
  `../../../../etc/passwd` leak fake secrets.
- **Safe server:** decodes repeatedly until stable, canonicalizes the path,
  and requires the result to stay inside the public folder; escapes get 403
  before any file is opened.
- Presets for legitimate files, plain traversal, URL-encoded traversal,
  double encoding, the `....//` naive-filter bypass, absolute paths, a
  `..` that stays inside, and a missing file.
- Step-by-step output: decoding, joining, normalization, base check, verdict
  (200 served / 200 traversal succeeded / 403 blocked / 404 / 400), with the
  tree highlighting the resolved file.

## Safety

The tree is invented data in this page. No real file on any device is read,
and typed input is only processed as a string with HTML-escaped output.

**For learning and your own systems only. Never test other people's systems
without permission.**

## Honest limits

- Symlinks, case-insensitive filesystems and OS-specific quirks (trailing
  dots/spaces on Windows) are not modeled; real defenses should use the
  platform realpath and compare against the canonical base.
- The unsafe server decodes once like a typical framework; some stacks decode
  at multiple layers, which is exactly why the safe side decodes fully.
