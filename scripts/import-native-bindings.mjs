import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const [checkout, ...options] = process.argv.slice(2);
if (!checkout) throw new Error('Usage: node scripts/import-native-bindings.mjs PTOS_CHECKOUT [--check]');
const { ptos } = JSON.parse(readFileSync(new URL('../src/data/sources.json', import.meta.url)));
const source = path => execFileSync('git', ['-C', checkout, 'show', `${ptos.revision}:${path}`], { encoding: 'utf8' });
const defineNumbers = code => Object.fromEntries([...code.matchAll(/^#define\s+(\w+)\s+(0x[\da-f]+|\d+)\b/gim)]
  .map(([, symbol, number]) => [symbol, Number(number)]));

// Native dispatch uses one slot per argument. Keep the table's arity
// and cross-check it against the same entry's 68k word/long signature.
const dispatch = source('bdos/bdosmain.c');
const gemdos = {};
for (const [, , count, shape, opcode] of dispatch.matchAll(/F\((\w+)\)[^\n]*W_N\((\d+),(\w+)\)[^\n]*\/\* (0x[\da-f]+)/gi)) {
  const args = shape.replace(/^[R]?(?=.)/, '').replace(/^V$/, '');
  assert.equal(Number(count), args.length, opcode);
  gemdos[Number(opcode)] = { args, config: { '0x14': 'CONF_WITH_ALT_RAM', '0x15': 'CONF_WITH_VIDEL' }[opcode] };
}
assert.deepEqual(gemdos[0x3d], { args: 'PW', config: undefined });
assert.match(dispatch, /\{ NI,[^\n]+0x4B: historical Pexec/);
const { GEMDOS_PEXECVE } = defineNumbers(source('include/pexecve.h'));
assert.match(dispatch, /if \(fn == GEMDOS_PEXECVE\)/);
gemdos[GEMDOS_PEXECVE] = { args: 'WPPP', source: 'bdos/bdosmain.c' };
const { GEMDOS_FPOLL_TIME64 } = defineNumbers(source('include/fpoll_abi.h'));
assert.match(dispatch, /if \(fn == GEMDOS_FPOLL_TIME64\)/);
assert.match(dispatch, /if \(fn == GEMDOS_FPOLL\)\s+return xfpoll_legacy/);
assert.match(dispatch, /if \(fn == GEMDOS_FSELECT\)/);
gemdos[GEMDOS_FPOLL_TIME64] = { args: 'PLLL', source: 'bdos/bdosmain.c' };
for (const [symbol, args] of Object.entries({
  DPATHCONF: 'PW', DCNTL: 'WPL', DREADLABEL: 'PPW', DWRITELABEL: 'PP', FCHOWN: 'PWW', FCHMOD: 'PW',
})) {
  const selector = 'GEMDOS_' + symbol;
  const opcode = defineNumbers(source('include/directory.h'))[selector];
  assert.ok(opcode && source('bdos/directory.c').includes('case ' + selector + ':'), selector);
  gemdos[opcode] = { args, source: 'bdos/directory.c' };
}
for (const [symbol, args] of [['GEMDOS_SYNC', ''], ['GEMDOS_FSYNC', 'W']]) {
  const opcode = defineNumbers(source('include/shutdown.h'))[symbol];
  assert.ok(opcode && dispatch.includes('fn == ' + symbol), symbol);
  gemdos[opcode] = { args };
}

const { GEMDOS_FPIPE } = defineNumbers(source('include/fpipe.h'));
assert.match(dispatch, /if \(fn == GEMDOS_FPIPE \|\| fn == GEMDOS_FPIPE32\)\s+return xfpipe/);
gemdos[GEMDOS_FPIPE] = { args: 'P', source: 'bdos/bdosmain.c' };

const hosted = defineNumbers(source('include/hosted_runtime.h') + '\n' + source('include/native_fd_abi.h'));
for (const [name, args] of Object.entries({
  FSTAT64: 'WPP', FFSTAT64: 'WP', FFSTAT64_32: 'LP', FSYMLINK: 'PP', FREADLINK: 'WPP',
  TGETTIMEOFDAY: 'PP', TSETTIMEOFDAY: 'PP', TCLOCK_GETTIME64: 'WP',
  PWAITWORD: 'PLPW', PWAKEWORD: 'PL', PSETTHREADPTR: 'P', PGETTHREADPTR: 'P',
})) {
  const selector = 'GEMDOS_' + name;
  assert.ok(hosted[selector] && new RegExp(`fn == ${selector}\\b`).test(dispatch), selector);
  gemdos[hosted[selector]] = { args, source: 'bdos/bdosmain.c' };
}

const mint = source('bdos/mintproc.c');
const mintNumbers = defineNumbers(source('bdos/mintproc.h'));
const mintArgs = {
  PGETPID: '', PGETPPID: '', PGETUID: '', PGETEUID: '', PGETGID: '', PGETEGID: '',
  PSETUID: 'W', PSETGID: 'W', PSETEUID: 'W', PSETEGID: 'W', PSETREUID: 'WW', PSETREGID: 'WW',
  PGETGROUPS: 'WP', PSETGROUPS: 'WP', PUMASK: 'W',
  PGETAUID: '', PSETAUID: 'W', PGETPRIORITY: 'WW', PSETPRIORITY: 'WWW', PRUSAGE: 'P', DGETCWD: 'PWW',
};
for (const [name, args] of Object.entries(mintArgs)) {
  const symbol = 'GEMDOS_' + name;
  assert.ok(symbol in mintNumbers && mint.includes('case ' + symbol + ':'), symbol);
  gemdos[mintNumbers[symbol]] = { args, source: 'bdos/mintproc.c' };
}
const signalNumbers = defineNumbers([source('include/mintsignal.h'), source('include/job_control.h')].join('\n'));
for (const [name, args] of Object.entries({
  PKILL: 'WW', PSIGNAL: 'WP', PSIGACTION: 'WPP', PSIGBLOCK: 'L', PSIGSETMASK: 'L',
  PSIGPAUSE: 'L', PSIGRETURN: '', PSIGPENDING: '', PAUSE: '',
  TALARM: 'L', TMALARM: 'L', TSETITIMER: 'WPPPP', PGETPGRP: '', PSETPGRP: 'WW', PJOBCONTROL: 'WWW',
})) {
  const symbol = 'GEMDOS_' + name;
  assert.ok(symbol in signalNumbers && mint.includes('case ' + symbol + ':'), symbol);
  gemdos[signalNumbers[symbol]] = { args, config: 'CONF_WITH_SIGNALS', source: 'bdos/mintproc.c' };
}

const extendedNumbers = defineNumbers([dispatch, source('bdos/fs.h'), source('bdos/ssystem.h'), source('include/shutdown.h')].join('\n'));
for (const [name, args, config] of [
  ['SUPER', 'L', undefined], ['PSETLIMIT', 'WL'],
  ['FCNTL', 'WLW'],
  ['MVALIDATE', 'WPLP'], ['MACCESS', 'PLW'],
  ['SYSCONF', 'W', 'CONF_WITH_SSYSTEM'], ['SHUTDOWN', 'L', 'CONF_WITH_GEMDOS_SHUTDOWN'],
]) {
  const symbol = 'GEMDOS_' + name;
  assert.ok(symbol in extendedNumbers && new RegExp(`(?:case |fn == )${symbol}\\b`).test(dispatch), symbol);
  gemdos[extendedNumbers[symbol]] = { args, config };
}

const vectorTable = prefix => source(`bios/${prefix}.c`).split(`const PFLONG ${prefix}_vecs[] = {`)[1].split('};')[0];
const bios = {}, xbios = {}, xbiosConfig = {};
for (const [prefix, vectors] of [['bios', bios], ['xbios', xbios]]) {
  const vector = new RegExp(`VEC\\(${prefix}_([\\da-f]+), (\\w+)\\)`);
  let gate;
  for (const line of vectorTable(prefix).split('\n')) {
    if (/^#(?:if|else|elif|endif)\b/.test(line)) {
      gate = /^#if (CONF_\w+)\s*$/.exec(line)?.[1];
    }
    const match = vector.exec(line);
    if (!match) continue;
    const opcode = parseInt(match[1], 16);
    vectors[opcode] = match[2].toLowerCase();
    if (prefix === 'xbios' && gate) xbiosConfig[opcode] = gate;
  }
}
assert.equal(xbiosConfig[0x0d], 'CONF_WITH_MFP');
assert.equal(xbiosConfig[0x58], 'CONF_WITH_VIDEL');
const atariXbios = source('bios/arch/m68k/m68kusertrap.c');
const allowList = atariXbios.split('static BOOL atari_xbios_allowed(WORD fn)')[1].split('return TRUE;')[0];
const higherHalfXbios = [...allowList.matchAll(/case (0x[\da-f]+):/gi)].map(([, number]) => Number(number));
assert.ok(higherHalfXbios.includes(0x05) && !higherHalfXbios.includes(0x26));

assert.match(source('include/psetunimpl.h'), /PTOS_LINE_A_FIRST\s+0xa0/);

const xhdiDispatch = source('bios/xhdi.c');
const xhdiCases = xhdiDispatch.split('switch (opcode)')[1];
const xhdi = Object.fromEntries(Object.entries(defineNumbers(source('bios/xhdi.h')))
  .filter(([name]) => xhdiCases.includes(`case ${name}:`))
  .map(([name, number]) => [number, name.toLowerCase()]));
const xhdiDriverOnly = [...xhdiDispatch.matchAll(/^static long (XH\w+)\([^)]*\)\n\{\n([\s\S]*?)^\}/gm)]
  .filter(([, , body]) => /return next_handler\(/.test(body) && /^    return (?:ERR|EINVFN);[^\n]*\n$/m.test(body))
  .map(([, name]) => Number(Object.keys(xhdi).find(number => xhdi[number] === name.toLowerCase())));
assert.equal(Object.keys(xhdi).length, 20);
assert.deepEqual(xhdiDriverOnly, [2, 3, 4, 5, 13, 15, 16, 18, 19]);
const xbiosDoc = source('doc/x86_64-syscall.txt').split('XBIOS (the calls this configuration has)')[1].split('Not implemented here')[0];
const x32Xbios = [...xbiosDoc.matchAll(/^\s+(\d+(?:, \d+)*)\s+\w+\(/gm)]
  .flatMap(([, opcodes]) => opcodes.split(', ').map(Number)).sort((a, b) => a - b);
assert.match(source('bios/arch/x86_64/trap.c'), /fn >= xbios_ent \|\| xbios_vecs\[fn\] == xbios_unimpl_addr/);
assert.match(source('bios/arch/arm/vectorsasm.S'), /C_SYM\(biostrap\):[\s\S]*C_SYM\(bios_vecs\)/);
assert.match(source('bdos/arch/arm/uspace.c'), /pw\[i\] = \(long\)f->r\[i\]/);
assert.ok(x32Xbios.includes(0x08) && x32Xbios.includes(0x25) && !x32Xbios.includes(0x26));
// Flopfmt, which is described on a line of its own after the floppy I/O group.
assert.ok(x32Xbios.includes(0x0a) && x32Xbios.every(opcode => Boolean(xbios[opcode])));

assert.doesNotMatch(source('aes/Kconfig'), /^config CONF_WITH_AES$/m);

const aesLibrary = {};
const exports = new Set([...source('lib/aes/exports.map').matchAll(/\bmt_(\w+);/g)].map(match => match[1]));
// The emulator integration header has its own exports outside GEMlib.
const classicHeader = source('include/libaes_classic.h');
const classicExports = new Set([...classicHeader.matchAll(/\bmt_(\w+)\s*\(/g)].map(match => match[1]));
assert.ok(classicExports.size > 0);
for (const symbol of classicExports) assert.ok(exports.has(symbol), symbol);
for (const line of source('doc/libaes-compatibility.md').split('\n')) {
  const [names, status] = line.split(' | ');
  if (!['available', 'partial'].includes(status)) continue;
  for (const [, name] of names.matchAll(/`(\w+)`/g)) {
    const symbol = name.replace(/^mt_/, '');
    assert.ok(exports.has(symbol), name);
    if (!classicExports.has(symbol)) aesLibrary[symbol] = status;
  }
}
assert.deepEqual(Object.keys(aesLibrary).sort(), [...exports].filter(symbol => !classicExports.has(symbol)).sort());

const screen = source('lib/vdi/screen.c');
const input = source('lib/vdi/input.c');
const vdiDispatch = source('lib/vdi/dispatch.c');
const cases = text => [...text.matchAll(/\bcase (\d+):/g)].map(([, opcode]) => Number(opcode));
assert.match(vdiDispatch, /control\[0\] == 1 \|\| control\[0\] == 100/);
assert.match(vdiDispatch, /control\[0\] == 2 \|\| control\[0\] == 101/);
assert.match(screen, /c\[5\] >= 2 && c\[5\] <= 7/);
assert.match(screen, /p && pb->control\[5\] == 1/);
assert.match(input, /operation >= 4 && operation <= 10/);
const screenDispatch = screen.split('int vdi_screen_call(void *state, VDIPB *pb)')[1];
assert.ok(screenDispatch);
const callbacks = /pb->control\[0\] >= (125) && pb->control\[0\] <= (127)/.exec(screenDispatch);
assert.ok(callbacks);
const screenOpcodes = [...screenDispatch.matchAll(/pb->control\[0\] == (\d+)/g)].map(([, opcode]) => Number(opcode));
const fontDispatch = source('lib/vdi/font.c').split('static int font_attributes(')[1];
assert.ok(fontDispatch);
const nativeVdi = [...new Set([
  1, 2, 100, 101, ...cases(screen.split('static int draw(')[1].split('static int query_pointer(')[0]),
  ...screenOpcodes, 125, 126, 127,
  ...cases(fontDispatch), ...cases(source('lib/vdi/font_info.c')),
])].sort((a, b) => a - b);
assert.ok(nativeVdi.includes(119) && nativeVdi.includes(134) && nativeVdi.includes(255));
assert.match(source('lib/vdi/exports.map'), /vdi; vdi_dispatch; vdi_call;/);
assert.doesNotMatch(source('bios/arch/x86_64/trap.c'), /VDI_SERVICE_CLASS/);

const inventory = {
  revision: ptos.revision, gemdos, bios, xbios, xbiosConfig, higherHalfXbios, x32Xbios,
  xhdi, xhdiDriverOnly, aesLibrary, nativeVdi,
};
const output = JSON.stringify(inventory, null, 2) + '\n';
const path = new URL('../src/data/native-inventory.json', import.meta.url);
if (options.includes('--check')) assert.equal(readFileSync(path, 'utf8'), output, 'Regenerate the native inventory');
else writeFileSync(path, output);
console.log(`Verified native dispatch for ${Object.keys(gemdos).length} GEMDOS selectors, ${Object.keys(bios).length} BIOS vectors, ${Object.keys(xbios).length} XBIOS vectors, ${Object.keys(aesLibrary).length} GEM AES and ${classicExports.size} classic host exports and ${nativeVdi.length} native libvdi opcodes`);
