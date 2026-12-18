import inventory from './native-inventory.json';
import abi from './abi.json';
import type { ManualPage } from './manual-articles';
import type { Binding, Register } from './reference-content';
import type { CPU } from './targets';
import { nativeFdBinding, nativeFdCall } from './native-descriptors';

type Result = Binding & { source: string; extraSource?: string; sdkSource?: string; limitation?: string };
type Gemdos = { args: string; config?: string; source?: string };
const gemdos: Record<number, Gemdos> = inventory.gemdos;
const bios: Record<number, string> = inventory.bios;
const xbios: Record<number, string> = inventory.xbios;
const xbiosConfig: Partial<Record<number, string>> = inventory.xbiosConfig;
const xhdi: Record<number, string> = inventory.xhdi;
const aesLibrary: Record<string, string> = inventory.aesLibrary;
const nativeVdi = new Set(inventory.nativeVdi);
const hex = (number: number) => `0x${number.toString(16).toUpperCase()}`;

const argumentRegisters = {
  arm: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'],
  x32: ['RDI', 'RSI', 'RDX', 'R10', 'R8', 'R9'],
};
const argumentStructs: Record<string, string> = {
  'BIOS:4': 'bios_lrwabs_args',
  'XBIOS:8': 'xbios_flop_io_args', 'XBIOS:9': 'xbios_flop_io_args', 'XBIOS:19': 'xbios_flop_io_args',
  'XBIOS:10': 'xbios_flopfmt_args', 'XBIOS:15': 'xbios_rsconf_args',
};
const biosAliases: Record<string, string> = {
  rwabs: 'lrwabs', initmouse: 'initmous', mon_type: 'vmontype', validmode: 'vfixmode',
  vsetscreen: 'setscreen', setmode: 'setsndmode',
  bconstat: 'bios_1', bconin: 'bios_2', bconout: 'bios_3', bcostat: 'bios_8', ikbdws: 'ikbdws_user',
};
const aesAliases: Record<string, string> = {
  'graf_mbox/graf_movebox': 'graf_mbox',
  'graf_rubberbox/graf_rubbox': 'graf_rubbox',
};
const vdiSubcodes: Partial<Record<number, readonly number[]>> = {
  100: [0, 1], 101: [0, 1], 130: [0, 1], 230: [0, 100], 240: [0, 4200], 243: [0, 1],
};
// These historical interfaces reuse a selector with a different parameter block.
const otherVdiInterfaces = new Set(['v_opnprn', 'vsf_xperimeter', 'vst_ex_load_fonts', 'v_pat_rotate']);

function vdiOperation(name: string, opcode: number, subcode: number) {
  if (!nativeVdi.has(opcode) || otherVdiInterfaces.has(name)) return false;
  if (opcode === 5) return subcode >= 1 && subcode <= 19;
  if (opcode === 11) return subcode >= 1 && subcode <= 10;
  return (vdiSubcodes[opcode] ?? [0]).includes(subcode);
}

export function historicalBinding(page: ManualPage, cpu: CPU): Result {
  const t = (english: string, german: string) => page.language === 'en' ? english : german;
  const cpuName = cpu === 'arm' ? 'ARM' : cpu;
  const scope = `pt/OS · ${cpuName}`;
  const unavailable = (source: string, why?: string): Result => ({
    status: 'unsupported', scope, source, limitation: why,
    detail: why ?? t(`This call is not implemented for native ${cpuName} programs in pt/OS.`,
      `Dieser Aufruf ist für native ${cpuName}-Programme in pt/OS nicht implementiert.`),
  });
  const requires = (flag: string) => t(`Requires ${flag}.`, `Erfordert ${flag}.`);
  const singleSpace = t('Requires a single address space.', 'Nur ohne getrennte Adressräume verfügbar.');
  const name = page.title.toLowerCase();
  const fact = page.facts.find(({ label }) => /opcode|nummer|number/i.test(label));
  const text = fact?.value.replace(/<[^>]*>/g, '') ?? '';
  const leadingNumber = /^\s*(-?\d+)/.exec(text);
  const vt52 = page.path === 'bios/vt52.u' && /\b(Cconout|Cconws|Cursconf)\s*\(/.exec(page.prototype)?.[1];
  const opcode = vt52 ? { Cconout: 2, Cconws: 9, Cursconf: 21 }[vt52]!
    : leadingNumber ? Number(leadingNumber[1]) : NaN;
  const subcode = Number(/(?:sub[- ]?opcode|gdp|escape|unterfunktion|unter-opcode)\s*[:=]?\s*(\d+)/i.exec(text)?.[1] ?? 0);
  const classes: Partial<Record<string, number>> = abi.x32.classes;
  const classNumber = classes[vt52 ? vt52 === 'Cursconf' ? 'XBIOS' : 'GEMDOS' : page.subsystem];
  const trapSource = cpu === 'arm'
    ? classNumber === 1 ? 'bdos/arch/arm/uspace.c' : 'bios/arch/arm/vectorsasm.S'
    : 'bios/arch/x86_64/trap.c';

  function trap(source: string, registerArgs: Register[], limitation?: string, note?: string): Result {
    if (cpu === '68k') return {
      status: 'implemented', scope, source, limitation,
      detail: [`TRAP #${classNumber}.`, limitation, note].filter(Boolean).join(' '),
    };
    const fn = Number.isFinite(opcode) ? hex(opcode) : t('function number', 'Funktionsnummer');
    const detail = cpu === 'arm'
      ? t(`Enter with SVC #${classNumber}. Native arguments occupy 32-bit slots.`,
        `Aufruf mit SVC #${classNumber}. Native Argumente belegen 32-Bit-Register.`)
      : t('Enter with SYSCALL from ring 3. RCX and R11 are clobbered. User pointers are 32 bits.',
        'Aufruf mit SYSCALL aus Ring 3. RCX und R11 werden überschrieben. Benutzerzeiger sind 32 Bit breit.');
    return {
      status: 'implemented', scope, source, extraSource: trapSource, limitation,
      detail: [detail, limitation, note].filter(Boolean).join(' '),
      x32Selector: cpu === 'x32' && classNumber !== undefined
        ? { trapClass: classNumber, functionNumber: Number.isFinite(opcode) ? opcode : undefined } : undefined,
      registers: [
        cpu === 'arm'
          ? ['R0', `${fn} · ${t('function on entry, result on return', 'Funktionsnummer beim Aufruf, Ergebnis bei Rückkehr')}`]
          : ['RAX', t('64-bit selector on entry, result on return', '64-Bit-Selektor beim Aufruf, Ergebnis bei Rückkehr')],
        ...registerArgs,
      ],
    };
  }

  if (vt52) {
    const args: Register[] = cpu === '68k' ? [] : [[argumentRegisters[cpu][0],
      vt52 === 'Cconws' ? 'String pointer' : vt52 === 'Cconout' ? 'Character' : 'Mode']];
    if (cpu !== '68k' && vt52 === 'Cursconf') args.push([argumentRegisters[cpu][1], 'Rate']);
    return trap('bios/vt52.c', args,
      t('Requires a compatible console.', 'Erfordert eine kompatible Konsole.'),
      t(`Use the C macro shown above with the ${vt52} binding.`, `Das C-Makro oben verwendet die ${vt52}-Bindung.`));
  }

  if (page.subsystem === 'GEMDOS') {
    const wideDescriptor = nativeFdCall(page.title);
    if (wideDescriptor) return {
      ...nativeFdBinding(wideDescriptor, cpu),
      source: 'include/native_fd_abi.h',
      extraSource: wideDescriptor.section === 'network' ? 'fs/unix_socket.c' : 'bdos/bdosmain.c',
      sdkSource: wideDescriptor.section === 'network' ? 'include/mint/socket.h' : 'include/mint/native_fd.h',
      limitation: wideDescriptor.section === 'network' ? 'Local AF_UNIX stream and sequenced-packet sockets.' : undefined,
    };
    const entry = gemdos[opcode];
    const directory = ['dopendir', 'dreaddir', 'dxreaddir', 'drewinddir', 'dclosedir'].includes(name);
    if (directory || ['fpoll', 'fselect', 'fgetdta', 'fsetdta', 'fsfirst', 'fsnext'].includes(name)) {
      const poll = ['fpoll', 'fselect'].includes(name);
      const adapter = poll ? 'ptLibc implements this call over Fpoll_time64.'
        : directory ? 'ptLibc implements the MiNT interface over Dreadents and directory descriptors.'
        : 'ptLibc keeps the DTA and search state in userspace and uses Dreadents for enumeration.';
      const sdkSources: Record<string, string> = {
        fpoll: 'sources/cmpt_poll.c', fselect: 'sources/cmpt_poll.c',
        fgetdta: 'sources/cmpt_dta.c', fsetdta: 'sources/cmpt_dta.c',
        fsfirst: 'sources/cmpt_search.c', fsnext: 'sources/cmpt_search.c',
      };
      return {
        status: 'implemented', scope: `${scope} · pt/libc userspace binding`,
        source: 'bdos/bdosmain.c', sdkSource: directory ? 'sources/cmpt_directory.c' : sdkSources[name],
        limitation: poll ? 'Requires a managed caller.' : 'Userspace binding. The native kernel does not dispatch the historical opcode.',
        detail: adapter + (poll ? ' The kernel also dispatches the classic opcode with its legacy descriptor limits.'
          : cpu === '68k' ? ' Installed ParaTOS also handles the classic PRG trap.'
          : ' The native kernel does not dispatch the historical opcode.'),
      };
    }
    if (opcode === 0x4b) return unavailable('bdos/bdosmain.c',
      'Use Pexecve for native launch. On m68k, ParaTOS handles the historical trap for classic PRGs.');
    if (!entry || name === 'srealloc' && cpu !== '68k') return unavailable('bdos/bdosmain.c');
    if (name === 'maddalt' && cpu === 'x32') return unavailable('bdos/uaccess.c', t(
      'The kernel can add alternate RAM, but the ring-3 call returns EACCDN.',
      'Der Kernel kann Alternate RAM hinzufügen, aber der Aufruf aus Ring 3 liefert EACCDN.'));
    if (name === 'super' && cpu === 'x32') return unavailable('bdos/bdosmain.c', t(
      'Compatibility stub. Returns zero and leaves the caller in user mode.',
      'Kompatibilitätsstub. Liefert null und lässt den Aufrufer im Benutzermodus.'));
    const config = entry.config && requires(entry.config);
    const signalBackend = entry.config === 'CONF_WITH_SIGNALS'
      ? { '68k': 'Requires an admitted 68040 MMU trap frame and the supported FPU backend.',
          arm: 'Requires ARMv7 in A32 state.', x32: 'Requires a managed x32 user thread.' }[cpu]
      : undefined;
    const notes: Record<string, string> = {
      dgetcwd: t('The size includes the terminating NUL. Returns ERANGE if the current directory path does not fit in the buffer.',
        'Liefert ERANGE, wenn der Pfad des aktuellen Verzeichnisses nicht in den Puffer passt.'),
      mvalidate: t('Checks the current address space only. If the flags pointer is non-null, writes a 32-bit zero to it.',
        'Prüft nur den aktuellen Adressraum. Ist der Flags-Zeiger nicht null, wird dort ein 32-Bit-Nullwert abgelegt.'),
      tsetitimer: 'ptOS supports ITIMER_REAL. The four optional pointers address signed 32-bit millisecond values.',
    };
    const limitations: Record<string, string> = {
      dcntl: 'Native ptOS implements FS_INFO (0xF100) for providers that supply identification.',
      super: t('Switching to supervisor mode requires a single address space. Otherwise Super(1) reports user mode and attempts to switch return EACCDN.',
        'Der Wechsel in den Supervisormodus ist nur ohne getrennte Adressräume verfügbar. Andernfalls meldet Super(1) den Benutzermodus und ein Wechsel liefert EACCDN.'),
      maddalt: singleSpace,
      srealloc: t('Requires Falcon VIDEL hardware. Refused for Atari higher-half user programs.',
        'Erfordert Falcon-VIDEL-Hardware. Für Atari-Programme im höheren Adressraum gesperrt.'),
      psetlimit: t('Requires a process with a private heap.', 'Erfordert einen Prozess mit eigenem Heap.'),
      mvalidate: t('Requires a private heap and checks the caller’s address space.', 'Erfordert einen eigenen Heap und prüft den Adressraum des Aufrufers.'),
      maccess: t('Requires a process with a private heap.', 'Erfordert einen Prozess mit eigenem Heap.'),
    };
    const types: Record<string, string> = {
      W: t('16-bit word', '16-Bit-Wort'), L: t('32-bit long', '32-Bit-Langwort'),
      P: t('32-bit pointer', '32-Bit-Zeiger'),
    };
    const args = cpu === '68k' ? [] : [...entry.args].map((type, index): Register =>
      [argumentRegisters[cpu][index], `${t('Argument', 'Argument')} ${index + 1} · ${types[type]}`]);
    return trap(entry.source ?? 'bdos/bdosmain.c', args, [config, signalBackend, limitations[name]].filter(Boolean).join(' '), notes[name]);
  }

  if (page.subsystem === 'BIOS' || page.subsystem === 'XBIOS') {
    const isBios = page.subsystem === 'BIOS';
    const source = isBios ? 'bios/bios.c' : 'bios/xbios.c';
    const slotName = (isBios ? bios : xbios)[opcode];
    const gate = name === 'vsetscreen' ? 'CONF_WITH_VIDEL' : xbiosConfig[opcode];
    const generic = name === 'bios-trap' || name === 'xbios-trap';
    if (!generic && (slotName !== (biosAliases[name] ?? name) || !isBios &&
      (cpu === 'x32' ? !inventory.x32Xbios.includes(opcode) || name === 'vsetscreen'
        : cpu === 'arm' && (gate || opcode === 0x26)))) {
      return unavailable(source);
    }
    const refused = isBios ? [0, 7].includes(opcode) : [0x0e, 0x22].includes(opcode);
    if (cpu === 'x32' && refused) return unavailable('bios/biosaccess.c', t(
      'The kernel handler exists, but this call is not exposed to native x32 programs. The ring-3 call returns EACCDN.',
      'Der Kernel-Handler ist vorhanden, der Aufruf ist für native x32-Programme gesperrt. Der Ring-3-Aufruf liefert EACCDN.'));
    const privileged = isBios ? (opcode === 5
      ? t('With separate address spaces, programs can query vectors but cannot install them.',
        'Mit getrennten Adressräumen dürfen Programme Vektoren abfragen, aber keine installieren.')
      : '') : ({
        0x00: t('With separate address spaces, the callback pointer must be null.', 'Mit getrennten Adressräumen muss der Callback-Zeiger null sein.'),
        0x02: t('With separate address spaces, returns zero.', 'Mit getrennten Adressräumen liefert der Aufruf null.'),
        0x03: t('With separate address spaces, returns zero.', 'Mit getrennten Adressräumen liefert der Aufruf null.'),
        0x05: t('With separate address spaces, screen addresses cannot be set.', 'Mit getrennten Adressräumen können Bildschirmadressen nicht gesetzt werden.'),
        0x20: t('With separate address spaces, a sound table cannot be installed.', 'Mit getrennten Adressräumen kann keine Sound-Tabelle installiert werden.'),
        0x2c: t('Requires CONF_WITH_SCC or CONF_WITH_TT_MFP. With separate address spaces, selector −2 is refused.',
          'Erfordert CONF_WITH_SCC oder CONF_WITH_TT_MFP. Mit getrennten Adressräumen wird Selektor −2 abgewiesen.'),
      } as Partial<Record<number, string>>)[opcode];
    const atariRestriction = !isBios && cpu === '68k' && (
      opcode === 5 || opcode === 0x58
        ? t('Atari higher-half user programs can only query the screen mode.', 'Atari-Programme im höheren Adressraum können den Bildschirmmodus nur abfragen.')
        : !generic && !inventory.higherHalfXbios.includes(opcode) && !refused && opcode !== 0x10 && opcode !== 0x26
          ? t('Refused for Atari higher-half user programs.', 'Für Atari-Programme im höheren Adressraum gesperrt.')
          : ''
    );
    const floppy = !isBios && [8, 9, 10, 19, 41].includes(opcode) &&
      t('Requires a supported floppy device.', 'Erfordert ein unterstütztes Diskettenlaufwerk.');
    const restriction = [!isBios && gate && requires(gate),
      refused || !isBios && [0x10, 0x26].includes(opcode) ? singleSpace : privileged, atariRestriction, floppy].filter(Boolean).join(' ');
    if (cpu === '68k') return trap(refused || privileged ? 'bios/biosaccess.c'
      : atariRestriction ? 'bios/arch/m68k/m68kusertrap.c' : source, [], restriction);
    const argStruct = argumentStructs[`${page.subsystem}:${opcode}`];
    const count = generic ? 4 : (/^\s*[^()]+\(([^()]*)\)/.exec(page.prototype)?.[1]?.split(',')
      .filter(arg => !/^\s*(?:void)?\s*$/i.test(arg)).length ?? 4);
    const args: Register[] = argStruct
      ? [[argumentRegisters[cpu][0], `${t('Pointer to', 'Zeiger auf')} struct ${cpu === 'x32' ? 'x32_' : ''}${argStruct}`]]
      : Array.from({ length: Math.min(count, 4) }, (_, index): Register => [argumentRegisters[cpu][index], `Argument ${index + 1}`]);
    const binding = trap(source, args, restriction, t('Hardware-dependent operations require a matching device.',
      'Hardwareabhängige Operationen erfordern ein passendes Gerät.'));
    if (argStruct) {
      binding.source = trapSource;
      binding.extraSource = `include/arch/${cpu === 'arm' ? 'arm' : 'x86_64'}/biosargs.h`;
    } else {
      binding.extraSource = 'bios/biosaccess.c';
    }
    return binding;
  }

  if (page.subsystem === 'AES') {
    const symbol = name === '_appl_yield' ? 'appl_yield' : aesAliases[name] ?? name;
    const classicMessage = ['appl_read', 'appl_write', 'evnt_mesag', 'evnt_multi'].includes(symbol);
    const publicSymbol = symbol === 'graf_rubbox' ? 'graf_rubberbox' : classicMessage ? symbol + '_16' : symbol;
    const entry = aesLibrary[publicSymbol];
    const source = 'doc/libaes-compatibility.md';
    if (!entry) return unavailable(source, t(
      'This function has no native libaes export.',
      'Diese Funktion wird von libaes nicht exportiert.'));
    return {
      status: 'experimental', scope: scope + ' · CONF_WITH_LIBAES', source,
      extraSource: 'include/libaes.h',
      limitation: [requires('CONF_WITH_LIBAES'), entry === 'partial' && t('Only some historical modes are implemented.',
        'Nur ein Teil der historischen Modi ist implementiert.')].filter(Boolean).join(' '),
      detail: t(`Use GEMlib ${publicSymbol}() or call libaes mt_${publicSymbol}() with caller-owned AESGLOBAL. Link GEMlib before libaes.`,
        `GEMlib ${publicSymbol}() oder libaes mt_${publicSymbol}() mit eigenem AESGLOBAL aufrufen. GEMlib vor libaes linken.`)
        + (classicMessage ? ' The unsuffixed native signature uses structured records.' : '')
        + (entry === 'partial' ? ' ' + t('Only a subset of the historical modes is implemented. See the compatibility matrix.',
          'Nur ein Teil der historischen Modi ist implementiert. Siehe Kompatibilitätsmatrix.') : ''),
    };
  }

  if (page.subsystem === 'VDI') {
    const source = 'doc/vdi-cutover.md';
    if (!vdiOperation(name, opcode, subcode)) return unavailable(source,
      'The built-in native libvdi driver does not implement this operation. An external workstation driver can supply its own operations.');
    const constraints = [
      [118, 125, 126, 127, 134].includes(opcode) && 'Vector exchange requires CONF_WITH_USER_CALLBACKS. Wheel delivery also requires a wheel event producer.',
      ([28, 111, 122, 123, 124].includes(opcode) || (opcode === 5 && subcode >= 18)) && 'Pointer operations require CONF_WITH_CUIS.',
      opcode === 5 && subcode === 17 && 'Printing requires XBIOS screen-dump support.',
      opcode === 239 && 'Reports advance only. No glyph bitmap pointer is returned.',
      opcode === 243 && 'Reports zero outline points.',
      [249, 250].includes(opcode) && 'Always reports failure. The font cache is memory-only.',
    ].filter(Boolean);
    return {
      status: 'implemented', scope: scope + ' · native libvdi', source, extraSource: 'include/libvdi_driver.h',
      limitation: ['Requires the matching shared library and a supported workstation.', ...constraints].join(' '),
      detail: [
        'Use GEMlib with the native libvdi.so entry. Fastcall m68k uses libvdif.so. Pass the GEM parameter block to vdi(), or use vdi_call() for a GEMDOS status.',
        ...constraints,
      ].join(' '),
      registers: [['control[0]', String(opcode)], ['control[5]', String(subcode)]],
    };
  }

  if (page.path.startsWith('linea/')) {
    const source = 'doc/cdis.txt';
    const selector = /\$A00([\dA-F])\b/i.exec(text);
    if (cpu !== '68k' || !selector || ![0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 14, 15].includes(parseInt(selector[1], 16))) return unavailable(source);
    return {
      status: 'experimental', scope: 'm68k · ParaTOS', source,
      detail: 'ParaTOS registers a userspace handler for this instruction when the matching libvdi is installed.',
      limitation: [9, 10, 11].includes(parseInt(selector[1], 16))
        ? 'Cursor control requires CUIS.'
        : 'Drawing requires a delegated CDIS surface.',
    };
  }
  if (page.path.includes('/xhdi/')) {
    const source = 'bios/xhdi.c';
    if (cpu !== '68k' || xhdi[opcode] !== name) return unavailable('bios/arch/m68k/natfeat.S');
    if (inventory.xhdiDriverOnly.includes(opcode)) return unavailable(source, t(
      'The built-in handler does not implement this operation. A chained XHDI driver can supply it where applicable.',
      'Der integrierte Handler implementiert diese Funktion nicht. Ein eingebundener XHDI-Treiber kann sie gegebenenfalls bereitstellen.'));
    return {
      status: 'implemented', scope, source,
      detail: t('Use the XHDI cookie entry.', 'Den XHDI-Cookie-Einsprung verwenden.'),
      limitation: [requires('CONF_WITH_XHDI'), t(
        'With separate address spaces, the cookie entry is available only in supervisor mode.',
        'Mit getrennten Adressräumen ist der Cookie-Einsprung nur im Supervisormodus verfügbar.'),
        opcode === 17 && t('The built-in handler only reads limits.', 'Der integrierte Handler liest die Grenzwerte nur.')].filter(Boolean).join(' '),
    };
  }
  if (page.path.startsWith('protokol/')) return unavailable('doc/libaes-compatibility.md', t(
    'This entry describes an application message. It has no system-call binding of its own.',
    'Dieser Eintrag beschreibt eine Anwendungsnachricht. Sie hat keine eigene Systemaufrufbindung.'));
  if (page.path === 'gem/cpxdoku.u') return unavailable('doc/libaes-compatibility.md', t(
    'A CPX host supplies this interface. It is outside the ptOS system-call ABI.',
    'Ein CPX-Host stellt diese Schnittstelle bereit. Sie gehört nicht zur ptOS-Systemaufruf-ABI.'));
  if (cpu === '68k' && page.path === 'anhang/anhang/pmmu.u') return {
    status: 'unverified', scope, source: 'doc/mmu-address-space.txt',
    limitation: t('Requires the external PMMU functions-handler.', 'Erfordert den externen PMMU-Funktionshandler.'),
    detail: t('Requires the external PMMU functions-handler. Compatibility with ptOS is unverified.',
      'Erfordert den externen PMMU-Funktionshandler. Die Kompatibilität mit ptOS wurde nicht geprüft.'),
  };
  if (page.path.startsWith('xaaes/')) return unavailable('aes/gemsuper.c', t(
    'Legacy XaAES interface. The ptOS kernel and libaes do not supply it.',
    'Historische XaAES-Schnittstelle. Der ptOS-Kernel und libaes stellen sie nicht bereit.'));
  return unavailable('bios/arch/x86_64/trap.c', t(
    'This historical interface has no native ptOS system-call binding.',
    'Diese historische Schnittstelle hat keine native ptOS-Systemaufrufbindung.'));
}
