# Maintaining the manual

## Edit local pages

The checked-in files under `content/` are the manual’s source. Edit the article
directly and run `npm test`. The build and publishing workflow use the files
from this repository with Astro. There is no historical import step.

| Location | Content |
| --- | --- |
| `content/manual/` | Canonical sections and articles, stored by their published path |
| `content/reference/` | Fclose, Pexec, appl_init and Ssystem, with their historical text and ptOS parameters, targets and sources |
| `content/native/` | Native GEMDOS calls, their ABI data and any historical material included on the same page |

For example, edit
`content/manual/subsystems/gemdos/file-functions/fcntl.html` to change the
command descriptions or the ptOS XFS notes. Edit `content/reference/pexec.html` to change
the main Pexec reference, including its ptOS availability and mode table. Each
file begins with a JSON metadata comment. Its HTML templates hold the body,
facts, notes and calling convention excerpts. Annotate facts with `data-label`
and keep their order in the file. The file name provides the article slug.
A file’s path inside `content/manual/` determines its URL. The `index` flag
marks a chapter or section index. Set `sectionOrder` for direct links in a
chapter’s overview. Set `relatedOrder` when sibling articles have a specific
reading order. `src/data/manual-structure.ts` defines the grouped chapter
indexes. Old bookmarks use `src/data/legacy-redirects.json`. Use canonical links
and keep slugs, heading IDs and anchors stable.

Adapted historical passages are marked with
`<!-- BEGIN_TOS.HYP <commit> <source-path> -->` and `<!-- END_TOS.HYP -->`.
Use the [project naming conventions](https://github.com/kelihlodversson/ptOS/blob/master/doc/design-book.md#project-names) for titles and prose.
Put ptOS additions outside those blocks. Keep code examples, identifiers,
register assignments, calling conventions and historical availability intact
unless an edit is supported by evidence. Check the affected links, targets and
print layout in the preview.

## Sources, licensing and editorial review

The pinned `freemint/tos.hyp` commit is recorded in `src/data/sources.json`
and on [Sources and Licensing](https://docs.ptos.dev/sources/) alongside the
upstream foreword and license. Make editorial corrections in the canonical
article. Run `npm run review:translations` to flag possible German text
and broken encoding, or add `-- fcntl` to review an individual article. The
report shows text for editorial review and leaves the sources untouched.

The original illustrations in `public/source/tos.hyp/bilder/gif/` keep their
published URLs. Check asset licensing and provenance before adding a figure.
The screen palette follows the TOS desktop colors used on ptos.dev.

## GFA BASIC reference

The site cites *The GFA-Basic Compendium* at [BAFO](http://bafo.free.fr/).
The source metadata records the supplied PDF fingerprint and the credited
authors. The PDF identifies the hypertext port as rights reserved, so the
site includes factual call forms, page citations and original explanations.
It links to the source from the GFA BASIC guide and attribution page.

Update `src/data/gfa-builtins.json` after checking each built-in name and
argument order against the cited PDF page. Keep runtime notes where the
compendium describes a dummy binding or reports a compiler limitation.
For legacy BIOS, XBIOS and GEMDOS calls, document a raw GFA BASIC call form
only when the 68k assembler binding establishes the trap, opcode and stack
shape. A raw call form describes argument marshalling. Compatibility remains
scoped to the documented target and OS.

## Native references and ABI figures

Add page-specific material to the appropriate file in `content/`.
The evidence baseline is the exact commit pinned in `src/data/sources.json`
from ptOS `master`, alongside the pinned ParaTOS `main` and ptLibc `master` commits.
Use the ptOS submodule pin for interfaces specific to the integrated ptLibc revision. Cite the
implementation, public header, configuration and corresponding test where
available. Scope compatibility notes to the native kernel, host backend or
guest interface the source verifies.

```sh
git clone https://github.com/kelihlodversson/pTOS.git .upstream/pTOS
git -C .upstream/pTOS fetch origin master
git clone https://github.com/kelihlodversson/pt-libc.git .upstream/pt-libc
pt_libc_integration=$(node -p "require('./src/data/sources.json').ptLibcIntegration.revision")
git -C .upstream/pt-libc fetch origin "$pt_libc_integration"
git clone https://github.com/SapionAps/ParaTos.git .upstream/ParaTos
git -C .upstream/ParaTos fetch origin main
node scripts/validate-upstream.mjs .upstream/pTOS .upstream/pt-libc .upstream/ParaTos
node scripts/import-native-bindings.mjs .upstream/pTOS
node scripts/import-native-bindings.mjs .upstream/pTOS --check
```

The upstream validator uses a host C compiler (`cc`) to verify the documented wire record sizes and offsets against the pinned headers.

The native binding inventory reads dispatch tables, libaes exports and the
x32 VDI client at the pinned ptOS commit. To refresh the pin, review the
changes on `origin/master`, set `ptos.revision` to the reviewed commit, and
regenerate the inventory. Shared binding rules in
`src/data/historical-bindings.ts` supply the Availability summary and native
calling conventions. They account for shared opcodes, native argument
structures, and build or privilege restrictions. The summary adds ptOS
information alongside the historical Availability and omits a redundant summary
when the original says that all versions support the call and every ptOS
target implements it without qualification. Review these rules when repinning
the source. Assign extensions to the closest historical subsection using
`src/data/manual-structure.ts`.

Keep ABI layouts in structured data with explicit widths and byte offsets.
Use Chromium print view or capture the reference review images:

```sh
npm run build
MANUAL_SCREENSHOTS=review npm run test:browser -- tests/screenshots.spec.ts
```

## Publishing

The Reference manual workflow validates and uploads a static Pages artifact
for open pull requests. On pushes to `main` and manual runs from `main`,
it deploys through the existing `github-pages` environment and verifies
HTTPS deep links. The existing Pages source is GitHub Actions and the
custom domain is `docs.ptos.dev`.
