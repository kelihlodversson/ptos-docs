# pTOS Programmer’s Reference Manual

Static Astro and TypeScript source for [docs.ptos.dev](https://docs.ptos.dev/).
The manual includes the complete English and German tos.hyp corpus, searchable
function and section indexes, and pTOS and ParaTOS implementation notes.
Article sources live in `content/` and the site builds directly from those files.
Native references cite pinned revisions from pTOS `master` and ParaTOS `main`. The GFA BASIC guide cites the Compendium from [BAFO](http://bafo.free.fr/).

## Development

Use the Node version in `.nvmrc`. Install and run the manual locally:

```sh
npm ci
npm run dev
```

Install the Chromium browser used by the tests, then validate the manual:

```sh
npx playwright install chromium
npm test
npm run preview
```

On Linux CI, the browser install also uses `--with-deps`. Set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an existing system Chromium.
See [CONTRIBUTING.md](CONTRIBUTING.md) for editing, ABI and publishing details.
