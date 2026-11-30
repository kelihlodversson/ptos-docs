import { parseFragment } from 'parse5';
import { manualPages } from '../src/data/manual-articles.ts';
import { nativeCalls, nativePath } from '../src/data/native-calls.ts';
import { referencePages } from '../src/data/reference-content.ts';
import { translationFindings } from './translation.mjs';

const requested = new Set(process.argv.slice(2));
const entries = [
  ...manualPages.map(page => ({
    slug: page.href.split('/').at(-2),
    file: page.file,
    markup: [page.introduction, ...page.facts.map(({ label, value }) => `${label}\n${value}`),
      page.noteBody, page.section, page.body, page.bindings?.assembly],
    text: [page.title, page.operation, page.prototype, page.bindings?.gfa],
  })),
  ...nativeCalls.map(call => ({
    slug: nativePath(call.name).split('/').at(-2),
    file: `content/native/${nativePath(call.name).split('/').at(-2)}.html`,
    markup: Object.entries(call.parts).filter(([name]) => name !== 'gfa').map(([, value]) => value),
    text: [call.title, call.prototype, call.parts.gfa],
  })),
  ...referencePages.map(page => ({
    slug: page.name.toLowerCase(),
    file: `content/reference/${page.name.toLowerCase()}.html`,
    markup: Object.entries(page.parts).filter(([name]) => name !== 'gfa').map(([, value]) => value),
    text: [page.title, page.operation, page.syntax, page.parts.gfa],
  })),
];

function* textNodes(node) {
  if (node.nodeName === '#text') yield node.value;
  for (const child of node.childNodes ?? []) yield* textNodes(child);
}

const selected = requested.size ? entries.filter(entry => requested.has(entry.slug) || requested.has(entry.file)) : entries;
for (const key of requested) {
  if (!selected.some(entry => entry.slug === key || entry.file === key)) throw new Error(`Unknown English article: ${key}`);
}

const findings = selected.flatMap(({ file, markup, text }) => {
  const content = [...text, ...markup.filter(Boolean).map(value => [...textNodes(parseFragment(value))].join('\n'))];
  const matches = translationFindings(content.filter(Boolean).join('\n')).map(({ term, context }) => ({ term, context }));
  return matches.length ? [{ file, matches }] : [];
});
console.log(JSON.stringify({ reviewed: selected.length, findings }, null, 2));
