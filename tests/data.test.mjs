import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pages } from '../src/data/historical.ts';
import { referencePages } from '../src/data/reference-content.ts';
import { localResult, translationFindings } from '../scripts/translation.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url));
const json = path => JSON.parse(read(path));
const samples = Object.fromEntries(referencePages.map(page => [page.name, page.parts]));
const abi = json('src/data/abi.json');
const report = json('public/source/import-report.json');

test('local historical pages have valid navigation and paired provenance comments', () => {
  const { tos } = json('src/data/sources.json');
  assert.match(tos.revision, /^[a-f0-9]{40}$/);
  for (const language of ['en', 'de']) {
    const entries = pages(language);
    const bySlug = new Map(entries.map(page => [page.slug, page]));
    assert.ok(bySlug.has('contents'));
    assert.equal(bySlug.size, entries.length);
    assert.equal(new Set(entries.map(entry => entry.order)).size, entries.length);
    for (const page of entries) {
      assert.equal(page.href, `/historical/${language}/${page.slug}/`);
      const trail = new Set([page.slug]);
      for (let parent = page.parent; parent; parent = bySlug.get(parent).parent) {
        assert.ok(bySlug.has(parent) && !trail.has(parent), page.href);
        trail.add(parent);
      }
      const source = read(`content/${language}/${page.slug}.html`).toString();
      const tags = [...source.matchAll(/^<!-- (BEGIN|END)_TOS\.HYP(.*?) -->$/gm)];
      for (let i = 0; i < tags.length; i += 2) {
        assert.equal(tags[i][1], 'BEGIN', page.href);
        assert.equal(tags[i][2], ` ${tos.revision} ${page.path}`, page.href);
        assert.equal(tags[i + 1]?.[1], 'END', page.href);
      }
    }
  }
});

test('historical availability and mode restrictions survive in the local references', () => {
  assert.match(samples.Fclose.availability, /All GEMDOS versions/);
  assert.match(samples.Pexec.availability, /All GEMDOS versions/);
  assert.match(samples.appl_init.availability, /All AES versions/);
  assert.match(samples.Pexec.description, /GEMDOS Version 0\.15/);
  assert.match(samples.Pexec.description, /Version 0\.19/);
  assert.match(samples.Pexec.description, /300, 301, 401<\/dt><dd><p>Is used internally by MagiC/);
  assert.match(samples.Pexec.description, /no longer supported from MagiC 2\.0/);
  assert.match(samples.Fclose.returns, /EBADF/);
});

test('GFA editorial changes preserve the exact call and arguments', () => {
  for (const [name, { example }] of Object.entries(report.translation)) {
    if (example) assert.equal(localResult(example), samples[name].gfa);
  }
  assert.equal(samples.Fclose.gfa, 'ErrCode%=Gemdos(&H3E,W:handle%)');
  assert.equal(samples.appl_init.gfa, undefined);
  assert.throws(() => localResult({ original: 'Fehler%=Gemdos(62)', english: 'ErrCode%=Gemdos(63)' }));
});

test('translation checks flag prose, example locals, comments and broken encodings', () => {
  assert.deepEqual(translationFindings('Fehler%=Gemdos(62)\nmove.w d0,d1 ; Hinweis\nDatei öffnen\nÃ¶').map(finding => finding.term),
    ['Fehler', 'Hinweis', 'Datei', 'Ã¶']);
  assert.deepEqual(translationFindings('ErrCode%=Gemdos(&H3E,W:handle%)\nEIHNDL\nph_prgflags'), []);
  assert.equal(report.translation.Pexec.status, 'needs-review');
});

function validateBitFields(diagram) {
  assert.ok([8, 16, 32, 64].includes(diagram.bits));
  let nextBit = diagram.bits - 1;
  for (const { hi, lo, width } of diagram.fields) {
    assert.equal(hi, nextBit);
    assert.ok(Number.isInteger(width) && width > 0 && lo >= 0);
    assert.equal(width, hi - lo + 1);
    nextBit = lo - 1;
  }
  assert.equal(nextBit, -1);
}

test('bit diagrams have contiguous bit ranges with no overlapping fields', () => {
  validateBitFields(abi.x32.selector);
  assert.deepEqual(abi.x32.selector.fields, [{ hi: 63, lo: 32, width: 32 }, { hi: 31, lo: 0, width: 32 }]);
  for (const bits of [8, 16, 32, 64]) {
    validateBitFields({ bits, fields: [{ hi: bits - 1, lo: 1, width: bits - 1 }, { hi: 0, lo: 0, width: 1 }] });
  }
  assert.throws(() => validateBitFields({ bits: 8, fields: [{ hi: 7, lo: 0, width: 7 }] }));
});

test('stack and structure slots match word and pointer sizes', () => {
  for (const layout of [abi.fclose, abi.pexec, abi.console]) {
    let next = 0;
    for (const field of layout.fields) {
      assert.equal(field.offset, next);
      assert.equal(field.offset % layout.alignment, 0);
      next += field.bytes;
    }
    assert.equal(next, layout.bytes);
  }
  assert.deepEqual(abi.fclose.fields.map(field => field.bytes), [2, 2]);
  assert.deepEqual(abi.pexec.fields.map(field => field.bytes), [2, 2, 4, 4, 4]);
  assert.deepEqual(abi.console.fields.map(field => field.bytes), [2, 2, 2, 2]);
  assert.equal(abi.elf.wordBytes * abi.elf.auxWords, 8);
  assert.equal(abi.elf.alignment, 16);
});

test('the local editions preserve the TPA transcriptions and review provenance', () => {
  const coverage = json('public/source/historical-report.json');
  const { tos } = json('src/data/sources.json');
  assert.equal(coverage.revision, tos.revision);
  for (const language of ['en', 'de']) {
    const [tpaFigure] = coverage.languages[language].transcribedFigures;
    assert.equal(createHash('sha256').update(read('public/source/tos.hyp/' + tpaFigure.path)).digest('hex'), tpaFigure.sha256);
    const slug = language === 'en' ? 'program-launch-and-tpa' : 'programmstart-und-tpa';
    const tpa = pages(language).find(page => page.slug === slug);
    assert.doesNotMatch(tpa.body, /<img\b/);
    assert.match(tpa.body, /<caption>.*Mshrink<\/caption>/);
    assert.match(tpa.body, /p_bbase.*p_dbase.*p_tbase.*p_lowtpa/s);
  }
  assert.ok(coverage.languages.en.findings.length > 0);
  assert.ok(coverage.languages.de.declarationsWithoutExactEnglishMatch.length > 0);
});

test('local legacy pages retain declarations and bindings alongside native notes', () => {
  const records = pages('en');
  const fclose = records.find(page => page.slug === 'fclose');
  assert.match(fclose.prototype, /int16_t Fclose/);
  assert.match(fclose.facts.find(row => row.label === 'Availability:').value, /All GEMDOS versions/);
  assert.match(fclose.bindings.assembly, /trap\s+#1/);
  assert.equal(fclose.bindings.gfa, 'ErrCode%=Gemdos(&H3E,W:handle%)');
  assert.match(records.find(page => page.slug === 'bindings-for-fclose').body, /ErrCode%=Gemdos/);
  assert.equal(fclose.native, '/reference/fclose/');
  const fcntl = records.find(page => page.slug === 'fcntl');
  assert.match(fcntl.facts.find(fact => fact.label === 'Description:').value, /id="F_GETFL"[\s\S]+pTOS return values and XFS commands/);
  assert.match(fcntl.noteBody, /XFS_IOCTL_INOUT/);
  const names = new Set(records.map(page => page.title));
  for (const name of ['Fopen', 'Pwaitpid', 'Bconin', 'v_opnvwk', 'appl_find', 'ARGV procedure']) assert.ok(names.has(name));
});

test('native callable layouts are contiguous and separate ABI widths from names', async () => {
  const { nativeCalls, nativePath } = await import('../src/data/native-calls.ts');
  assert.equal(new Set(nativeCalls.map(call => nativePath(call.name))).size, nativeCalls.length);
  for (const call of nativeCalls) {
    assert.ok(call.args.length <= 6);
    assert.ok(call.sources.length > 0);
    if (!call.layout) continue;
    let offset = 0;
    for (const field of call.layout.fields) {
      assert.equal(field.offset, offset, call.name);
      offset += field.bytes;
    }
    assert.equal(offset, call.layout.bytes, call.name);
  }
});

test('local GFA trap bindings retain their 68k stack argument order', () => {
  const pexec = referencePages.find(page => page.name === 'Pexec');
  assert.deepEqual(pexec.gfaTrap, {
    routine: 'GEMDOS', opcode: 75,
    args: [{ width: 'W', operand: 'mode' }, { width: 'L', operand: 'prog' },
      { width: 'L', operand: 'tail' }, { width: 'L', operand: 'env' }],
  });
  const fopen = pages('en').find(page => page.slug === 'fopen');
  assert.equal(fopen.bindings.raw.opcode, 0x3d);
  assert.deepEqual(fopen.bindings.raw.args.map(({ width }) => width), ['L', 'W']);
});

test('the compendium bindings have page citations and preserve GFA argument order', () => {
  const bindings = json('src/data/gfa-builtins.json');
  assert.ok(Object.keys(bindings).length > 70);
  for (const [symbol, binding] of Object.entries(bindings)) {
    assert.ok(binding.signature.startsWith(symbol + '('));
    assert.ok(Number.isInteger(binding.page) && binding.page >= 29 && binding.page <= 35);
  }
  assert.equal(bindings.APPL_INIT.signature, 'APPL_INIT()');
  assert.equal(bindings.SHEL_WRITE.signature, 'SHEL_WRITE(mode,gr,cr,tail$,cmd$)');
});
