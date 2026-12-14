---
name: writeups
description: How to work on the ednsQQor.github.io writeups site — add a new machine from the Obsidian vault, edit or fix an existing writeup, lock an active machine with a drand time-lock, unlock/publish it when it retires, and deploy. Use for any task about machines, writeups, the vault, images, tags, the home cards or deploying the site.
---

# Writeups site — general workflow

## Where things are

| What | Path |
|---|---|
| Jekyll repo (GitHub Pages, push to `main` = deploy) | `C:\Users\alexl\Desktop\WriteUps Page` |
| Obsidian vault (sources, one folder per machine + its `Imagenes`/`Images`) | `C:\Users\alexl\Desktop\Documentacion Maquinas\<Machine>\` |
| Writeups | `_machines/<slug>.md` (permalink `/machines/<slug>/`) |
| Public images | `assets/machines/<slug>/*.webp` |
| Scripts | `scripts/convert_obsidian.py`, `scripts/recompress.py`, `scripts/tlock_encrypt.cjs` |
| Layout / cards | `_layouts/machine.html`, `_includes/card-machine.html` |
| Styles / JS | `assets/css/style.css`, `assets/js/main.js`, `assets/js/timelock.js` |

Windows Defender quarantines `.md` files with exploit code. The repo and the vault are already excluded; if a writeup file vanishes elsewhere, add a folder exclusion in Windows Security (GUI), not PowerShell.

## Writeup template (all writeups follow it)

Body starts with the HTB link line, then top-level sections separated by `---`, detailed steps as `###`:

```
[Name](https://app.hackthebox.com/machines/Name)

## Reconnaissance
...

---

## Enumeration
...

---

## Foothold: <name the vulnerability>
...ends with user.txt

---

## Privilege escalation: <name the technique>
...ends with root

---

## Reflection
- what I learned
```

- No `# Title` H1 in the body (the layout already renders title + badges). No "Machine Information" table, no "Flags" section.
- **Always a blank line before every `---`.** `text\n---` turns the text into a heading (Setext) and pollutes the TOC.
- Code fences: use languages Rouge knows (`python`, `bash`, `sh`, `json`, `php`…). ` ```python3 ` gets no highlighting; close fences with exactly three backticks.
- Voice: the user's own plain, direct English in first-person plural ("We can see…", "We will…"). Fix typos and grammar, but **no em dashes (—) and no flowery AI phrasing** ("basically", "turns out", "neon sign", "dead end"…). Keep code blocks and technical content exactly as written.

Front matter:

```yaml
---
title: "Name"
date: 2026-10-30
os: Linux            # Linux | Windows
difficulty: Medium   # Easy | Medium | Hard | Insane
platform: HTB
tags: [tag-one, tag-two]
summary: "One or two sentences for the home card."
---
```

## Add a new machine (retired → public)

1. Write/finish the source in the vault, keeping `![[Pasted image ...]]` embeds. If proofreading, save a copy (`<Name>-proofread.md`) instead of overwriting the user's original.
2. Convert (copies images, rewrites embeds):
   `python scripts/convert_obsidian.py "<vault>\<Machine>\<file>.md" --type machine --slug <slug>`
3. Shrink images to WebP and rewrite the refs: `python scripts/recompress.py <slug>`
4. Replace the generated `TODO` front matter with the real one (above).
5. Check: `grep -c '!\[\[' _machines/<slug>.md` → 0, and `grep -nE '^#{2,3} ' _machines/<slug>.md` shows only real sections.
6. Deploy (below).

## Add a machine that is still ACTIVE (time-locked)

Do steps 1–5 above, then:

1. `node scripts/tlock_encrypt.cjs <slug> 2027-01-31T22:59:00Z` — inlines the images, encrypts body + images + tags to the drand round for that date, and rewrites `_machines/<slug>.md` as a locked writeup (adds `lock: timelock`, `unlock_date`, `unlock_round`, `cipher`; body = HTB link only).
2. **Delete `assets/machines/<slug>/`** so the screenshots are not public.
3. Deploy. The home card shows summary + tags + 🔒 LOCKED + countdown; the page decrypts itself in the browser once the date passes (`timelock.js`).

## When a locked machine retires

Unlocked pages work but are heavy and render client-side (no syntax highlighting). Convert them back to plain: redo steps 2–5 of "Add a new machine" from the vault source (that rewrites `_machines/<slug>.md` without the cipher and restores public WebP images), then deploy.

## Edit an existing writeup

- Plain writeup: edit `_machines/<slug>.md` directly, then deploy. If the change is substantial, also update the vault source so a future re-convert does not lose it.
- Locked writeup: the body lives in the cipher. Edit the vault source, re-run convert + recompress + front matter, then `tlock_encrypt.cjs` again and delete the assets folder.
- Section/heading changes: keep the template names and the blank line before `---`.

## Deploy and verify

```bash
cd "/c/Users/alexl/Desktop/WriteUps Page"
git add -A && git commit -m "<message>" && git pull --no-rebase --no-edit && git push
```

(`deploy.bat` does the same but ends with `pause`, which hangs a non-interactive shell.) GitHub Pages rebuilds in ~1–2 min. Verify with `curl` (e.g. that a new class or file is served) or the browser pane with a `?v=<x>` cache-buster; the user should Ctrl+F5, because CSS/JS/images stay cached about 10 min.

## Site bits worth knowing

- HTB profile chip on the home: `index.html` (`.htb-profile`), avatar at `assets/img/htb-avatar.png` (200×200, transparent page background, no border). Rank text is static: "Script Kiddie · Rank #998".
- `card-machine.html` branches: `status: active` → minimal locked card; `lock: timelock` → card with summary/tags/countdown/LOCKED; otherwise → RETIRED card.
- Motion: card hover lift + reveal on scroll (`initCardReveal` in `main.js`), TOC active-section slide (`.writeup-toc a.is-active`), smooth scroll. All respect `prefers-reduced-motion`.
- `timelock.js` builds its own TOC + scrollspy after decrypting and removes the `no-toc` class that `main.js` adds while the page is still empty.
