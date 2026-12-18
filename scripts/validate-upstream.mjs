import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const json = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const abi = json('src/data/abi.json');
const { ptos, libcmini, paratos, ptLibcIntegration, paraTosIntegration } = json('src/data/sources.json');
const [kernel, sdk, guest, integratedSdk = sdk] = process.argv.slice(2);
if (!kernel || !sdk || !guest) throw new Error('Usage: node scripts/validate-upstream.mjs PTOS_CHECKOUT PT_LIBC_CHECKOUT PARATOS_CHECKOUT [INTEGRATED_PT_LIBC_CHECKOUT]');
const show = (repo, { revision }, path) => execFileSync('git', ['-C', repo, 'show', `${revision}:${path}`], { encoding: 'utf8' });
const fromKernel = path => show(kernel, ptos, path);
const fromSdk = path => show(sdk, libcmini, path);
const fromIntegratedSdk = path => show(integratedSdk, ptLibcIntegration, path);

const cuis = fromKernel('include/cuis.h');
const define = (header, name) => Number(new RegExp(`^#define\\s+${name}\\s+(0x[0-9a-fA-F]+|\\d+)`, 'm').exec(header)?.[1]);
assert.equal(define(cuis, 'CUIS_SERVICE_CLASS'), abi.cuis.class);
assert.equal(define(cuis, 'CUIS_SESSION_QUERY'), abi.cuis.sessionQuery);
const x32Trap = fromKernel('bios/arch/x86_64/trap.c');
assert.match(x32Trap, /trap_class\s*=\s*frame->rax\s*>>\s*32/);
assert.match(x32Trap, /ULONG fn = \(ULONG\)frame->rax/);
const x32Classes = fromKernel('bios/arch/x86_64/trap.h');
for (const [name, value] of Object.entries(abi.x32.classes)) {
  assert.equal(define(x32Classes, 'X86_64_TRAP_' + name), value);
}
assert.match(fromKernel('tests/cuis/program.c'), /raw\(CUIS_SESSION_QUERY, handle\) == E_OK/);
const cuisBinding = fromKernel('include/cuisbind.h');
assert.match(fromKernel('aes/Kconfig'), /depends on ARCH_X86_64 \|\| \(\(ARCH_ARM \|\| ARCH_M68K_CLASSIC\) && CONF_WITH_CDIS_SURFACES\)/);
assert.equal(define(cuis, 'CUIS_M68K_SELECTOR'), abi.cuis.m68kSelector);
assert.equal(define(cuis, 'CUIS_ARM_SVC'), abi.cuis.armSvc);
assert.equal(abi.cuis.argumentBytes, 8);
assert.equal(abi.cuis.argumentCount, 6);
assert.match(cuisBinding, /const UQUAD arguments\[6\] = \{a,b,c,d,e,f\}/);
assert.match(cuisBinding, /"d0"\) = CUIS_M68K_SELECTOR[\s\S]*?"d1"\) = function[\s\S]*?"d2"\) = arguments[\s\S]*?"trap #2"/);
assert.match(cuisBinding, /"r0"\) = function[\s\S]*?"r1"\) = arguments[\s\S]*?"svc %c2"[^\n]*CUIS_ARM_SVC/);
assert.match(fromKernel('bdos/arch/m68k/uspace.c'), /CUIS_M68K_SELECTOR[\s\S]*?cuis_user_service\(f->d\[1\], f->d\[2\]\)/);
assert.match(fromKernel('bios/arch/arm/vectorsasm.S'), /arm_cuis_svc\), C_SYM\(cuis_user_service\)/);
for (const machine of ['virt-arm', 'raspi']) {
  assert.match(fromKernel(`bios/machine/${machine}/startup.S`), /cmp ip, #CUIS_ARM_SVC[\s\S]*?arm_cuis_svc/);
}
assert.match(x32Trap, /cuis_dispatch\(fn,frame->rdi,frame->rsi,frame->rdx,frame->r10,frame->r8,frame->r9\)/);
assert.doesNotMatch(x32Trap, /VDI_SERVICE_CLASS/);

const dispatch = fromKernel('bdos/bdosmain.c');
assert.match(dispatch, /F\(xclose\).*W_N\(1,W\).*0x3E/);
assert.match(dispatch, /\{ NI,[^\n]+0x4B: historical Pexec/);
assert.match(dispatch, /if \(fn == GEMDOS_PEXECVE\)/);
const m68k = fromSdk('include/mint/osbind.h');
assert.match(m68k, /trap_1_wl\(GEMDOS_FCLOSE32,\(gemdos_fd_t\)\(handle\)\)/);
assert.match(m68k, /trap_1_ww\(\(short\)\(0x3E\),\(short\)\(handle\)\)/);
assert.match(m68k, /trap_1_wwlll\(\(short\)\(0x4B\),\(short\)\(mode\),\(long\)\(prog\),/);
assert.match(fromSdk('include/mint/mintbind.h'), /trap_1_wwll\(0x154, \(short\)\(mode\), \(long\)\(arg1\), \(long\)\(arg2\)\)/);
const consoleHeader = fromKernel('bdos/ssystem.h');
assert.match(consoleHeader, /#define S_CONSOLE_DIM\s+\(\(WORD\)0xfffe\)/);
const struct = /struct console_dim \{([^}]+)\};/.exec(consoleHeader)?.[1];
assert.ok(struct);
const words = [...struct.matchAll(/\bUWORD\s+(\w+);/g)].map(match => match[1]);
assert.deepEqual(words, abi.console.fields.map(field => field.name));
assert.match(fromKernel('include/portab.h'), /typedef\s+(?:unsigned short|uint16_t)\s+UWORD;/);

const startup = fromKernel('lib/ldso/startup.c');
assert.match(startup, /aux\[auxwords\+\+\] = 0; aux\[auxwords\+\+\] = 0/);
assert.match(startup, /\(s.base \+ s.back - s.front\) & ~15U/);
const startupHeader = fromKernel('lib/ldso/startup.h');
const entryRole = fromKernel('lib/entry_role.h');
const elfCrt = fromSdk('sources/elfcrt.c');
assert.equal(define(startupHeader, 'DL_AT_PTOS_ENTRY_TYPE'), 0x5006);
assert.equal(define(elfCrt, 'AT_PTOS_ENTRY_TYPE'), 0x5006);
assert.equal(define(entryRole, 'PTOS_ENTRY_PROGRAM'), 0);
assert.equal(define(entryRole, 'PTOS_ENTRY_ACCESSORY'), 1);
assert.match(startupHeader, /DL_SHARED_STACK_SIZE\s+\(256UL \* 1024\)/);
assert.match(startup, /if \(vectors->entry_type != PTOS_ENTRY_PROGRAM\) \{\s+aux\[auxwords\+\+\] = DL_AT_PTOS_ENTRY_TYPE; aux\[auxwords\+\+\] = vectors->entry_type;/);
assert.match(elfCrt, /_app = entry_type != PTOS_ENTRY_ACCESSORY;/);
assert.match(fromSdk('sources/arch/elf-entry-note.h'), /\.balign 4\s+\.long 5, 4, 0x50544f53\s+\.asciz "pTOS"\s+\.balign 4\s+\.long 1/);
const probe = fromKernel('tests/interp_probe/check.c');
assert.match(probe, /v \+= argc \+ 1/);
assert.match(probe, /v \+= 3/);
assert.match(probe, /v \+= 2/);
console.log('Verified CUIS constants and configuration, GEMDOS dispatch and SDK slots, console_dim fields, and ELF32 stack and entry roles');

const { nativeCalls } = await import('../src/data/native-calls.ts');
const get = name => nativeCalls.find(call => call.name === name);
const kernelHeaders = {
  'include/pexecve.h': 'Pexecve',
  'include/fpoll_abi.h': 'Fpoll_time64',
  'include/pclone.h': 'Pclone',
  'include/threadcalls.h': ['Pthjoin', 'Ptermgrp'],
  'bdos/mintproc.h': ['Pfork', 'Pvfork', 'Pwait', 'Pwait3', 'Pwaitpid', 'Syield'],
  'include/mman.h': ['Mmap', 'Mprot', 'Munmap', 'Mbindalloc'],
  'include/psetunimpl.h': 'Psetunimpl',
};
for (const [path, names] of Object.entries(kernelHeaders)) {
  const header = fromKernel(path);
  for (const name of [names].flat()) assert.equal(define(header, 'GEMDOS_' + name.toUpperCase()), get(name).opcode);
}
const pollHeader = fromKernel('include/fpoll_abi.h');
const sdkPollHeader = fromSdk('include/mint/poll.h');
const pollCall = get('Fpoll_time64');
assert.ok(sdkPollHeader.includes(pollCall.prototype));
assert.equal(define(pollHeader, 'PTOS_POLL_MAX'), 1024);
assert.equal(define(pollHeader, 'GEMDOS_FPOLL'), 0x15a);
assert.equal(define(pollHeader, 'GEMDOS_FSELECT'), 0x11d);
assert.match(pollHeader, /LONG fd;\s+UWORD events;\s+UWORD revents;\s*\} PTOS_POLLFD;/);
assert.match(pollHeader, /sizeof\(PTOS_POLLFD\) == 8/);
assert.match(sdkPollHeader, /int32_t fd;\s+uint16_t events;\s+uint16_t revents;/);
assert.deepEqual(pollCall.layout.fields.map(({ name, offset, bytes }) => [name, offset, bytes]), [
  ['fd', 0, 4], ['events', 4, 2], ['revents', 6, 2],
]);
for (const [name, value] of pollCall.eventFlags) {
  assert.equal(define(pollHeader, `PTOS_${name}`), value, name);
  assert.equal(define(sdkPollHeader, name), value, name);
}
assert.match(dispatch, /if \(fn == GEMDOS_FPOLL_TIME64\)[\s\S]*?POLL_ARG\(3\) << 32\) \| \(ULONG\)POLL_ARG\(4\)/);
assert.match(dispatch, /if \(fn == GEMDOS_FPOLL\)\s+return xfpoll_legacy/);
assert.match(dispatch, /if \(fn == GEMDOS_FSELECT\)/);
const sdkPoll = fromSdk('sources/cmpt_poll.c');
assert.match(sdkPoll, /Fpoll_time64\(fds, nfds, timeout_ms < 0 \? -1 : timeout_ms\)/);
assert.match(sdkPoll, /timeout \? \(int64_t\)timeout : -1/);
assert.match(sdkPoll, /masks\[i\] \|= masks\[j\];\s+output\[j\] = NULL;/);
assert.equal(define(fromKernel('bdos/fs.h'), 'GEMDOS_FCNTL'), 0x104);
assert.equal(define(fromKernel('bdos/fs.h'), 'GEMDOS_F_GETFL'), 3);
assert.match(dispatch, /if \(fn == GEMDOS_FCNTL\) \{\s+if \(native_fd\)/);
const fileClose = fromKernel('bdos/fsclose.c');
assert.match(fileClose, /if \(command == GEMDOS_F_GETFL\) \{[\s\S]*?return xfs_handle_status_flags\(&handle\);[\s\S]*?return file_open_mode\(&handle\);/);
assert.match(fileClose, /if \(!handle.bios && handle.slot->f_xfs\)\s+return DISK_CALL\(xfs_handle_user_ioctl\(&handle, command, arg\)\);/);
assert.match(fromKernel('bios/Kconfig'), /config CONF_WITH_VIRTIO_9P\s+bool [^\n]+\s+depends on CONF_WITH_VIRTIO/);
assert.match(fromKernel('bios/Kconfig'), /config CONF_VIRTIO_9P_DRIVE[\s\S]*?default 16\s+range 0 25/);
assert.equal(define(fromKernel('fs/xfs.h'), 'PTOS_XFS_EXT_VERSION'), 1);
assert.equal(define(fromKernel('bdos/mem.h'), 'OSM_PAYLOAD_BYTES'), 128);
const xfs = fromKernel('fs/xfs.c');
assert.match(xfs, /if \(ext && ext->ready\)[\s\S]*?file->dev->read[\s\S]*?file->dev->write[\s\S]*?return events & ready;/);
assert.match(xfs, /ext->ioctl\(&description->fp, command, buffer, size\)\)[\s\S]*?description->fp.pos = pos;/);
assert.match(fromKernel('fs/virtio_9p_xfs.c'), /v9p_xfs_ready\([^)]*\)\s*\{[^}]*return EINVFN;[^}]*\}/);
const xfsNamespace = fromKernel('fs/xfs_namespace.c');
assert.match(xfsNamespace, /xfs_ioctl_spec\(file, command, &spec\)[\s\S]*?kproc_user_copy_begin\(&output, scalar, spec.size, TRUE\)[\s\S]*?result >= 0 && output.active && !kproc_user_copy_write\(&output, buffer\)/);
const vfsPath = fromKernel('include/vfs_path.h');
assert.equal(define(vfsPath, 'VFS_PATH_MAX'), 1024);
assert.match(vfsPath, /^#define VFS_NAME_MAX \(255 \* 3 \+ 1\)/m);
assert.equal(define(fromKernel('include/directory.h'), 'GEMDOS_DGETPATH_CAPACITY'), 128);
assert.equal(define(xfsNamespace, 'XFS_LINK_LIMIT'), 16);
assert.match(fromKernel('include/gemerror.h'), /^#define ELOOP\s+-80L/m);
assert.match(xfsNamespace, /LONG xfs_do_chdir\(const char \*path\)\s*\{\s*return xfs_chdir_at\(run, path, FALSE\);/);
assert.match(xfsNamespace, /if \(dot \|\| \(parent && !depth\)\)\s+continue;/);
assert.match(xfsNamespace, /if \(!vfs_separator\(\*path\) \|\| \(link_drive != result->drive &&\s*\(!result->volume.id \|\| link_drive != result->volume.id - 1\)\)\) return ENSAME;/);
assert.match(xfs, /from->mount != to->mount \|\| old_dir->dev != new_dir->dev\)\s+return ENSAME/);
assert.match(fromKernel('fs/xfs.h'), /\(\*reserved_open_cookie\)[^\n]+[\s\S]*?\(\*read_at\)\(const FILEPTR \*, ULONG offset, void \*, LONG length\);/);
assert.match(fromKernel('fs/virtio_9p_xfs.c'), /\.readlink = v9p_xfs_readlink/);
assert.match(fromKernel('bdos/mintproc.c'), /bytes = strlen\(buf\) \+ 1;\s+if \(bytes > \(UWORD\)size\)\s+rc = ERANGE;/);
const getcwd = fromSdk('sources/getcwd.c');
assert.equal(define(getcwd, 'LEGACY_PATH_SIZE'), 128);
assert.match(getcwd, /drive = Dgetdrv\(\);[\s\S]*?Dgetcwd\(buffer \+ 2, drive \+ 1, size\);\s+if \(result == -ENOSYS\)\s+\{\s+result = legacy_getcwd\(buffer \+ 2, path_size, drive \+ 1\);/);
assert.match(fromKernel('bios/machine/pc-x86_64/startup.c'), /image_size = loaded_image->ImageSize;[\s\S]*?x86_64_build_page_tables\(image_base, image_size, &mapped_base\)/);
console.log('Verified GEMDOS path limits, drive aliases, link traversal, ptLibc getcwd and UEFI image bounds');
console.log('Verified Fpoll_time64 layout and event masks, polling adapters, XFS configuration, Fcntl and readiness');
assert.ok(m68k.includes(get('Pexecve').prototype.replace(/\s+/g, ' ')));
assert.deepEqual(get('Pexecve').args.map(([, bytes]) => bytes), [2, 4, 4, 4]);
assert.match(fromSdk('sources/pexecve.c'), /trap_1_wwlll\(PEXECVE_NATIVE, mode, \(long\)path, \(long\)argv, \(long\)envp\)/);
assert.match(fromSdk('sources/pexec_compat.c'), /return Pexecve\(mode, prog, classic, environ \? environ : empty_env\)/);
assert.match(fromKernel('include/pexecve.h'), /PEXECVE_PATH_MAX\s+1024UL[\s\S]*PEXECVE_ARG_MAX\s+65536UL[\s\S]*PEXECVE_MAX_ENTRIES\s+1024UL/);
const launchHeader = fromKernel('include/pexecve.h');
for (const [mode, selector] of [['START_ATTRS', 101], ['DEFER_ATTRS', 300], ['CANCEL_DEFERRED', 301]]) {
  assert.equal(define(launchHeader, 'PEXECVE_' + mode), selector);
}
assert.equal(define(fromKernel('include/process_fd_abi.h'), 'GEMDOS_PFDOPEN'), get('Pfdopen').opcode);
assert.equal(define(fromSdk('include/mint/dreadents.h'), 'GEMDOS_DREADENTS'), get('Dreadents').opcode);
assert.match(fromSdk('include/mint/mintbind.h'), /trap_1_wllll\(GEMDOS_DREADENTS,\(gemdos_fd_t\)\(fd\)/);
assert.equal(get('Dreadents').args[0][1], 4);
assert.match(dispatch, /if \(fn == GEMDOS_DREADENTS\)/);
assert.match(dispatch, /if \(fn == GEMDOS_PFDOPEN\)/);
assert.equal(define(fromKernel('include/gem_shelw.h'), 'SWM_LAUNCHACC'), 3);
assert.match(fromKernel('lib/aes/shell.c'), /mode == SWM_LAUNCHACC \? SHELL_ACCESSORY/);
const aesApplication = fromKernel('lib/aes/application.c');
assert.match(aesApplication, /\*accessory = __ptos_entry_type\(\) == PTOS_ENTRY_ACCESSORY;/);
assert.match(aesApplication, /\*accessory = prg->accessory != 0;/);
assert.match(aesApplication, /metadata.tag = \*accessory \? APP_ACCESSORY : APP_APPLICATION/);
assert.match(fromKernel('lib/aes/resources.c'), /extended \? fix_extended_resource\(/);
const launchRecords = fromKernel('lib/ldso/launch.h');
assert.equal(define(launchRecords, 'DL_AT_PTOS_LAUNCH_VECTORS'), 0x5004);
const { aesVectorCalls } = await import('../src/data/aes-vector-calls.ts');
const libaesHeader = fromKernel('include/libaes.h').replace(/\s+/g, ' ');
const libaesExports = fromKernel('lib/aes/exports.map');
for (const { name, prototype } of aesVectorCalls) {
  const declaration = prototype.replace(/\s+/g, ' ').replace(` ${name}(`, ` mt_${name}(`)
    .replace(');', ', AESGLOBAL *global);');
  assert.ok(libaesHeader.includes(declaration), declaration);
  assert.match(libaesExports, new RegExp(`\\bmt_${name};`));
}
const { ssystemModeGroups } = await import('../src/data/ssystem-modes.ts');
const documentedModes = ssystemModeGroups.flatMap(group => group.modes);
const ssystem = fromKernel('bdos/ssystem.c');
assert.match(ssystem, /wval_table\[\] = \{[^}]*SVAR_ENTRY\(0x446, bootdev\)/);
assert.match(ssystem, /bval_table\[\] = \{[^}]*SVAR_ENTRY\(SSYSTEM_CONTERM_ADDR, conterm\)/);
assert.equal(define(consoleHeader, 'SSYSTEM_CONTERM_ADDR'), 0x484);
assert.match(fromKernel('bdos/uaccess.c'), /mode == S_SETBVAL && arg1 == SSYSTEM_CONTERM_ADDR \? E_OK : EACCDN/);
assert.match(ssystem, /lval_table\[\] = \{[^}]*SVAR_ENTRY\(0x4ba, hz_200\)/);
assert.match(ssystem, /if \(p == &hz_200\)\s+return hz_200;/);
const ssystemDispatch = ssystem.split('\nLONG xssystem(')[1];
assert.ok(ssystemDispatch);
const dispatchModes = [...ssystemDispatch.matchAll(/^\s*case ([A-Z][A-Z0-9_]*):/gm)].map(match => match[1]);
assert.deepEqual(documentedModes.map(mode => mode.name).sort(), dispatchModes.sort());
for (const { name, number } of documentedModes) {
  const selector = new RegExp(`^#define ${name}\\s+(?:\\(\\(WORD\\))?(0x[0-9a-f]+|\\d+)\\b`, 'm')
    .exec(consoleHeader)?.[1];
  assert.equal(Number(selector), number & 0xffff, name);
}
console.log(`Verified all ${documentedModes.length} documented Ssystem selectors against the dispatcher and header`);
const { cuisGroups, cuisImplementation, retiredCuisSelectors } = await import('../src/data/cuis-calls.ts');
const cuisCalls = cuisGroups.flatMap(group => group.calls);
const sharedCuis = fromKernel('aes/cuis_dispatch.c');
assert.match(sharedCuis, /UQUAD arguments\[6\];\s+if \(!kproc_copy_from_user\(arguments,address,sizeof\(arguments\)\)\) return EIMBA/);
assert.match(sharedCuis, /cuis_dispatch\(function,arguments\[0\],arguments\[1\],arguments\[2\],\s+arguments\[3\],arguments\[4\],arguments\[5\]\)/);
const cuisDispatchBody = sharedCuis.split('LONG cuis_dispatch(')[1].split('fpoll_notify();')[0];
const dispatchedCuisCalls = new Set([...cuisDispatchBody.matchAll(/fn == (CUIS_\w+)/g)].map(match => match[1]));
const cuisSession = fromKernel('aes/cuis_session.c');
for (const handler of ['cuis_service', 'cuis_window_service', 'cuis_peer_service', 'cuis_entry_service']) {
  const body = new RegExp(`^LONG ${handler}\\([\\s\\S]*?^\\}`, 'm').exec(cuisSession)?.[0];
  assert.ok(body, handler);
  const production = body.replace(/#ifdef CUIS_HOST_FIXTURE[\s\S]*?#endif/g, '');
  for (const [, name] of production.matchAll(/(?:case |function\s*(?:==|!=)\s*)(CUIS_\w+)/g)) dispatchedCuisCalls.add(name);
}
assert.deepEqual(cuisCalls.map(call => call.name).sort(), [...dispatchedCuisCalls].sort());
assert.equal(new Set(cuisCalls.map(call => call.opcode)).size, cuisCalls.length);
const cuisDispatch = new Map(Array.from(cuisDispatchBody.matchAll(/(\w+)\((fn,\s*)?([a-f](?:,\s*[a-f])*)?\)/g),
  ([, handler, shared, args]) => [handler, { shared, slots: args ? args.split(/,\s*/) : [] }]));
const implementationSources = new Map([...new Set(cuisCalls.map(cuisImplementation))].map(path => [path, fromKernel(path)]));
for (const call of cuisCalls) {
  assert.equal(define(cuis, call.name), call.opcode, call.name);
  const dispatch = cuisDispatch.get(call.handler);
  assert.ok(dispatch, call.handler);
  assert.deepEqual(dispatch.slots, 'abcdef'.slice(0, dispatch.slots.length).split(''), call.name);
  if (dispatch.shared) assert.ok(call.parameters.length <= dispatch.slots.length, call.name);
  else assert.equal(call.parameters.length, dispatch.slots.length, call.name);
  assert.match(implementationSources.get(cuisImplementation(call)), new RegExp(`^LONG ${call.handler}\\(`, 'm'));
}
console.log(`Verified all ${cuisCalls.length} documented CUIS selectors and argument slots against the shared dispatcher`);
const { cuisPollCommands, cuisPollLayouts, cuisReadyEvents } = await import('../src/data/cuis-poll.ts');
const cuisPollHeader = fromKernel('include/cuis_poll.h');
const signalHeader = fromKernel('include/mintsignal.h');
const jobHeader = fromKernel('include/job_control.h');
assert.equal(define(jobHeader, 'GEMDOS_PJOBCONTROL'), get('Pjobcontrol').opcode);
assert.deepEqual(get('Pjobcontrol').args.map(([, bytes]) => bytes), [2, 2, 2]);
for (const [operation, selector] of Object.entries({ GETSID: 0, SETSID: 1, GETPGID: 2, SETPGID: 3 })) {
  assert.equal(define(jobHeader, 'PTOS_JOB_' + operation), selector);
}
const keyboardHeader = fromKernel('include/kbd.h');
const aesKeyHeader = fromKernel('include/aes_key_event.h').replace('#include "kbd.h"', '');
assert.equal(define(fromKernel('include/libaes.h'), 'MU_KEYBD_EXT'), 0x20000);
assert.equal(define(cuis, 'CUIS_WINDOW_NO_ACTIVATE'), 1);
assert.equal(define(cuis, 'CUIS_WINDOW_ACTIVATE_IF_FOCUSED'), 2);
for (const { name, value } of cuisPollCommands) assert.equal(define(cuisPollHeader, name), value, name);
for (const [name, value] of cuisReadyEvents) assert.equal(define(cuis, name), value, name);
for (const [name, selector] of Object.entries(retiredCuisSelectors)) {
  assert.ok(!dispatchedCuisCalls.has(name) && cuisCalls.every(call => call.opcode !== selector), name);
}
const structCheck = (type, bytes, alignment, fields) => [
  `_Static_assert(sizeof(${type}) == ${bytes}, "${type} size");`,
  `_Static_assert(_Alignof(${type}) == ${alignment}, "${type} alignment");`,
  ...fields.flatMap(({ name, offset, bytes }) => {
    const member = name.split('[')[0];
    return [
      `_Static_assert(offsetof(${type}, ${member}) == ${offset}, "${type}.${member} offset");`,
      `_Static_assert(sizeof(((${type} *)0)->${member}) == ${bytes}, "${type}.${member} size");`,
    ];
  }),
].join('\n');
const layoutChecks = cuisPollLayouts.map(({ caption, bytes, alignment, fields }) => structCheck(caption, bytes, alignment, fields));
layoutChecks.push(structCheck('PTOS_BOUND_POLLFD', 16, 8, [
  { name: 'pollfd', offset: 0, bytes: 8 }, { name: 'binding', offset: 8, bytes: 8 },
]));
layoutChecks.push(structCheck('MINT_SIGACTION', 10, 1, [
  { name: 'handler', offset: 0, bytes: 4 }, { name: 'mask', offset: 4, bytes: 4 }, { name: 'flags', offset: 8, bytes: 2 },
]));
layoutChecks.push(structCheck('KBD_STATE', 32, 1, [{ name: 'bytes', offset: 0, bytes: 32 }]));
layoutChecks.push(structCheck('AES_KEY_EVENT', 40, 2, [{ name: 'chord', offset: 8, bytes: 32 }]));
const headers = [fromKernel('include/portab.h'), cuis, cuisPollHeader, pollHeader, signalHeader, keyboardHeader, aesKeyHeader]
  .map(header => header.replace(/^#include "(?:cuis|portab)\.h"\n/gm, ''));
execFileSync('cc', ['-std=c11', '-x', 'c', '-fsyntax-only', '-'], { input: [...headers, ...layoutChecks].join('\n') });
assert.equal(define(pollHeader, 'PTOS_POLL_BINDINGS'), 0x80000000);
assert.match(fromKernel('include/cuis_wait.h'), /PTOS_POLL_BINDINGS \| count[\s\S]*?CUIS_FD_COMMIT/);
assert.match(fromKernel('fs/pipe_xfs.c'), /#define PIPE_CAPACITY 4096U\s+#define PIPE_ATOMIC\s+1024U/);
const errors = fromKernel('include/gemerror.h');
assert.match(errors, /^#define EINTR\s+-128L/m);
assert.match(errors, /^#define EPIPE\s+-81L/m);
assert.match(fromKernel('bdos/arch/m68k/uspace.c'), /BOOL ksignal_backend_ready\(void\)\s*\{[^}]*return mcpu == 40;/);
console.log('Verified CUIS polling, bound descriptor and signal layouts against the pinned C headers');
assert.equal(define(cuis, 'CUIS_WINDOW_MOVE_PREVIEW'), 100);
assert.equal(define(cuis, 'CUIS_SURFACE_DRAWN'), 1);
assert.equal(define(cuis, 'CUIS_SURFACE_PARTIAL'), 2);
assert.equal(define(cuis, 'CUIS_DISPLAY_TRY_REDRAW'), 2);
assert.equal(define(cuisPollHeader, 'CUIS_POLL_REDRAW_DISPLAY'), 2);
assert.equal(define(cuis, 'CUIS_SESSION_BE_WORDS'), 2);
assert.equal(define(cuis, 'CUIS_BARRIER_ACQUIRE_WORDS'), 2);
assert.equal(define(cuis, 'CUIS_SESSION_CONTEXT'), 4);
assert.equal(define(cuis, 'CUIS_PEER_LATEST'), 6);
assert.equal(define(cuisPollHeader, 'CUIS_FD_MESSAGE'), 2);
assert.equal(define(cuisPollHeader, 'CUIS_FD_RECEIVER'), 3);
const aesMessageAbi = fromKernel('include/aes_message_abi.h');
assert.equal(define(aesMessageAbi, 'PTOS_AES_HEADER_SIZE'), 8);
assert.equal(define(aesMessageAbi, 'PTOS_AES_PACKET_MAX'), 32776);
assert.match(fromKernel('include/libaes.h'), /int32_t mt_appl_write\(int16_t id, uint32_t name, const uint8_t \*data, size_t size, AESGLOBAL \*global\)/);
assert.equal(define(fromKernel('include/psetunimpl.h'), 'PTOS_TRAP_VIRTUAL_SUPER'), 0x100);

assert.match(fromKernel('include/bdosdefs.h'), /PE_EXEC_REPLACE\s+200/);
const bdosConfig = fromKernel('bdos/Kconfig');
function configBody(name) {
  const definition = bdosConfig.split(`\nconfig ${name}\n`)[1];
  assert.ok(definition, name);
  return definition.split('\nconfig ')[0].split('\n    help')[0];
}
assert.match(configBody('CONF_WITH_PEXECVE'), /def_bool y/);
assert.match(configBody('CONF_WITH_PREEMPTION'), /depends on ARCH_X86_64 \|\| \(ARCH_ARM && CPU_ARMV7\)[\s\S]+default y/);
assert.match(configBody('CONF_WITH_EXEC_REPLACE'), /def_bool y/);
const fork = configBody('CONF_WITH_FORK');
assert.match(fork, /depends on CONF_WITH_EXEC_REPLACE[\s\S]+!CONF_M68K_ROM_WINDOW && !CONF_WITH_MFASTCALL[\s\S]+default y/);
assert.doesNotMatch(fork, /CONF_WITH_DEMAND_PAGING/);
assert.match(configBody('CONF_WITH_MMAP'), /depends on CONF_WITH_DEMAND_PAGING/);
assert.match(fromKernel('bdos/proc.c'), /if \(flag == PE_EXEC_REPLACE\) return proc_exec_replace/);
assert.match(fromKernel('lib/aes/application.c'), /global->ap_id = \(short\)identity.client_id/);
assert.match(fromSdk('include/mint/mintbind.h'), /#define Ptermgrp\(status\).*0x192/);
assert.match(show(guest, paratos, 'host/posix/README.md'), /The first staged launch copies the accessible RAM/);
assert.match(show(guest, paratos, 'host/ptos/runtime.c'), /ptos_call\(GEMDOS_OP_PCLONE,/);
assert.match(show(guest, paratos, 'host/ptos/runtime.c'), /ptos_call\(GEMDOS_OP_PEXECVE, mode, \(intptr_t\)path,\s*\(intptr_t\)argv, \(intptr_t\)envp\)/);
assert.match(show(guest, paratos, 'host/ptos/process.c'), /guest_exec_path\(mode, ptos_executable, filename, command, environment, env_size,\s*env != 0, ptos_is_prg, ptos_task_exec\)/);
assert.match(show(guest, paratos, 'host/ptos/main.c'), /AT_PTOS_LAUNCH_VECTORS = 0x5004/);
assert.match(show(guest, paratos, 'host/ptos/dispatch.c'), /case GEMDOS_OP_PEXEC: \{/);
assert.match(show(guest, paratos, 'host/posix/proc.c'), /NOT_IMPLEMENTED\(GEMDOS, Ptermres, 49\)/);
assert.match(show(guest, paratos, 'host/posix/proc.c'), /int16_t Pvfork \( void \).*?return Pfork\(\);/s);
assert.match(show(guest, paratos, 'host/ptos/dispatch.c'), /case GEMDOS_OP_SYIELD: ptos_task_yield/);
assert.doesNotMatch(show(guest, paratos, 'host/ptos/dispatch.c'), /case GEMDOS_OP_P(?:CLONE|THJOIN|TERMGRP):/);
console.log('Verified ptOS master native opcodes, discovery, ELF launch and ParaTOS main guest paths');

const bootConfig = fromKernel('bdos/binfmt.c');
assert.ok(bootConfig.includes(String.raw`"A:\\PTOS.INI"`));
assert.match(bootConfig, /total > 65536UL/);
assert.match(fromKernel('bdos/binfmt.h'), /^#define BINFMT_RULES\s+8\b/m);
assert.match(fromKernel('bios/bios.c'), /init_default_environment\(\);[\s\S]*binfmt_boot_init\(\);[\s\S]*autoexec\(\);/);
const shells = fromKernel('util/shells.c');
assert.match(shells, /shell_names_desk\[\]\s*=\s*\{\s*"EMUDESK.PRG", "DESKTOP.PRG", NULL/);
assert.match(shells, /shell_names_cli\[\]\s*=\s*\{\s*"EMUCON.TOS", "EMUCON2.TOS", "COMMAND.TOS", "SHELL.TOS", NULL/);
assert.match(fromKernel('lib/ldso/build.mk'), /^LDSO_RUNTIME_FILES = .*\/X32\/LD.SO$/m);
const aesBuild = fromKernel('lib/aes/build.mk');
assert.match(aesBuild, /\$\(PTLIBC_GUEST_DIR\)\/LIBAES.SO:/);
assert.match(aesBuild, /\$\(PTLIBC_GUEST_DIR\)\/LIBAESF.SO:/);
for (const target of ['virt-arm', 'virt-m68k']) {
  const desktop = fromKernel(`configs/${target}-desktop_defconfig`);
  assert.match(desktop, /^CONF_WITH_LIBAES=y$/m);
  assert.match(desktop, /^CONF_EXTERNAL_DESK=y$/m);
}
assert.ok(fromKernel('lib/vdi/gdos.c').includes(String.raw`"\\GEMSYS\\FONTS"`));
assert.ok(fromKernel('lib/vdi/gdos.c').includes(String.raw`"\\GEMSYS\\PTOS.INF"`));
assert.match(fromKernel('lib/vdi/gdos.c'), /^#define SYSTEM_FONT_KEY\s+"SYSTEMFONT"/m);
console.log('Verified ptOS boot configuration, external shell names, runtime files and font paths');

const pinfo = fromIntegratedSdk('include/mint/pinfo.h');
assert.equal(define(pinfo, 'GEMDOS_PINFO'), get('Pinfo').opcode);
assert.equal(define(pinfo, 'PINFO_RUNTIME_BYTES'), 512);
assert.match(pinfo, /uint32_t image_base;[^\n]*\n\s+uint32_t inherit_bytes;[^\n]*\n\s+uint32_t override_address;/);
assert.match(pinfo, /sizeof\(struct pinfo_runtime\) == 12/);
const runtimeLayout = get('Pinfo').layout;
execFileSync('cc', ['-std=c11', '-x', 'c', '-fsyntax-only', '-'], {
  input: ['#include <stddef.h>', pinfo, structCheck('struct pinfo_runtime', runtimeLayout.bytes, runtimeLayout.alignment, runtimeLayout.fields)].join('\n'),
});
assert.match(fromIntegratedSdk('include/mint/mintbind.h'), /trap_1_wwll\(GEMDOS_PINFO,\(short\)\(op\),\(long\)\(buf\),\(long\)\(size\)\)/);
const integration = execFileSync('git', ['-C', kernel, 'ls-tree', ptos.revision, 'lib/pt-libc'], { encoding: 'utf8' });
assert.ok(integration.includes(ptLibcIntegration.revision));
assert.match(dispatch, /if \(fn == GEMDOS_PINFO\)[\s\S]*?kproc_pinfo\(/);
assert.match(fromKernel('bdos/arch/m68k/uspace.c'), /pw\[0\] == GEMDOS_PSETUNIMPL/);
assert.match(dispatch, /#if ARCH_M68K\s+case GEMDOS_MBINDALLOC:/);
assert.equal(define(fromKernel('include/mman.h'), 'PROT_M68K_TEXTDATA'), 0x100);
assert.match(dispatch, /if \(fn == GEMDOS_SYNC \|\| fn == GEMDOS_FSYNC\)\s+return fs_sync\(\)/);
assert.match(fromKernel('bdos/binfmt.c'), /BINFMT/);
assert.match(fromKernel('configs/m68k/PTOS.INI'), /interpreter\s*=\s*\/BIN\/para.tos/i);
assert.match(show(guest, paratos, 'host/ptos/native_search.c'), /cmpt_fsfirst_private/);
assert.match(show(guest, paratos, 'host/orthotos/pexec.c'), /Psetunimpl\(/);
assert.match(show(guest, paratos, 'host/orthotos/graphics.c'), /case 200:\s+return ortho_aes_dispatch\(/);
const guestIntegration = execFileSync('git', ['-C', kernel, 'ls-tree', ptos.revision, 'external/paratos'], { encoding: 'utf8' });
assert.ok(guestIntegration.includes(paraTosIntegration.revision));
const guestBuild = show(guest, paratos, 'host/ptos/CMakeLists.txt');
assert.match(guestBuild, /set\(PTOS_AES_LIBRARY "" CACHE FILEPATH/);
assert.match(guestBuild, /target_link_libraries\(paratos PRIVATE "\$\{PTOS_AES_LIBRARY\}"\)/);
const guestAes = show(guest, paratos, 'host/aes_classic.c');
assert.match(guestAes, /AES\(mt_appl_init_68k\)\(&client->global, launch\)/);
assert.match(guestAes, /AES\(mt_userdef_68k\)\(run_userdef, client, &client->global\)/);
assert.match(guestAes, /opcode == RSRC_GADDR && !declared_results/);
assert.match(guestAes, /AES\(mt_fslx_enable_68k\)\(&client->global\)/);
assert.match(guestAes, /AES\(mt_fnts_enable_68k\)\(&client->global\)/);
assert.match(guestAes, /length = extended;/);
assert.match(guestAes, /legacy_length = length <= UINT16_MAX \? length : ordinary/);
assert.match(show(guest, paratos, 'host/ptos/dispatch.c'), /ptos_aes_classic_dispatch\(m68k_get_reg\(NULL, M68K_REG_D1\)/);
assert.match(show(guest, paratos, 'tests/ptos/kernel.cmake'), /ptos_kernel_aes_classic/);
const guestMem = show(guest, paratos, 'host/ptos/host.h');
assert.equal(define(guestMem, 'PTOS_RAM_START'), 0x10000);
assert.equal(define(guestMem, 'PTOS_RAM_END'), 0x1000000);
const arenaStart = define(guestMem, 'PTOS_RAM_START') + define(guestMem, 'PTOS_SUPER_STACK_BYTES');
const callbackDepth = define(guestMem, 'PTOS_AES_CALLBACK_NESTING');
const callbackStack = define(guestMem, 'PTOS_AES_CALLBACK_STACK_BYTES');
const callbackGuard = define(guestMem, 'PTOS_PAGE_BYTES');
assert.deepEqual([arenaStart, callbackDepth, callbackStack, callbackGuard], [0x20000, 4, 8192, 4096]);
assert.match(guestMem, /PTOS_AES_CALLBACK_ARENA_BYTES \(16u \* PTOS_AES_CALLBACK_NESTING \* PTOS_AES_CALLBACK_SLOT_BYTES\)/);
assert.equal(arenaStart + 16 * callbackDepth * (callbackStack + callbackGuard), 0x000e0000);
const paratosBuild = show(guest, paratos, 'CMakeLists.txt');
assert.match(paratosBuild, /^option\(M68K_EMULATE_TIMING [^\n]+ OFF\)/m);
assert.match(paratosBuild, /^option\(M68K_THREADED_DISPATCH [^\n]+ OFF\)/m);
assert.match(paratosBuild, /option\(CMAKE_INTERPROCEDURAL_OPTIMIZATION [^\n]+ ON\)/);
assert.match(show(guest, paratos, 'gemdos/gemdos_dispatch.c'), /PosixSignalDeliverAfterPause\(pause_mask\)/);
console.log('Verified integrated ptLibc runtime binding, native m68k compatibility calls, writeback and ParaTOS guest dispatch');

const cdis = fromKernel('include/cdis.h');
assert.equal(define(cdis, 'CDIS_M68K_SELECTOR'), 0x43444953);
assert.equal(define(cdis, 'CDIS_ARM_SVC'), 22);
assert.equal(define(cdis, 'CDIS_X32_CLASS'), 0x104);
assert.equal(define(cdis, 'CDIS_XRGB8888_LE'), 1);
assert.equal(define(cdis, 'CDIS_MASKED_RGB8888_LE'), 2);
assert.equal(define(cdis, 'CDIS_INVERT_MASK_LE'), 3);
assert.equal(define(cuis, 'CUIS_REGION_MENU_BAR'), 0x80000001);
assert.equal(define(cuis, 'CUIS_WINDOW_OVERLAY'), 2);
for (const [operation, selector] of Object.entries({ FORM: 0, HIDE: 1, SHOW: 2, SHOW_RESET: 3 })) {
  assert.equal(define(cuis, 'CUIS_POINTER_' + operation), selector);
}
const callbackHeader = fromKernel('include/user_callback.h');
assert.equal(define(callbackHeader, 'USER_CALLBACK_CLASS'), 0x102);
assert.equal(define(callbackHeader, 'USER_CALLBACK_ARM_SVC'), 24);
assert.equal(define(callbackHeader, 'USER_CALLBACK_M68K_SELECTOR'), 0x5543414c);
assert.equal(define(callbackHeader, 'USER_CALLBACK_TIMER_EXCHANGE'), 3);
assert.equal(define(callbackHeader, 'USER_CALLBACK_POINTER_EXCHANGE'), 4);
assert.match(show(guest, paratos, 'host/ptos/vdi_native.c'), /"PTOS_VDI_SURFACE"/);
assert.match(show(guest, paratos, 'vdi/README.md'), /LIBVDI.SO and LIBFT2.SO/);
assert.match(fromKernel('include/cdisbind.h'), /trap #2[\s\S]*?svc %c4[\s\S]*?syscall/);
assert.match(fromKernel('doc/volumefs.txt'), /CONF_WITH_VOLUMEFS/);
assert.equal(define(fromKernel('include/ram_xfs.h'), 'GEMDOS_FRAMFS_GETCACHE'), 0x46a0);
assert.equal(define(fromKernel('include/ram_xfs.h'), 'GEMDOS_FRAMFS_SETCACHE'), 0x46a1);
const recordChecks = [get('Dreadents'), get('Pfdopen'), get('Pexecve')];
const names = ['struct ptos_dirent', 'PROCESS_COMPLETION', 'PEXECVE_LAUNCH'];
const recordHeaders = [
  fromKernel('include/portab.h'),
  fromKernel('include/process_completion.h').replace(/^#include "portab.h"$/m, ''),
  fromSdk('include/mint/dreadents.h').replace(/^#include "fopen.h"$/m, ''),
  launchHeader,
];
const recordLayouts = recordChecks.map(({ layout }, index) =>
  structCheck(names[index], layout.bytes, layout.alignment, layout.fields));
execFileSync('cc', ['-std=c11', '-x', 'c', '-fsyntax-only', '-'], {
  input: [...recordHeaders, ...recordLayouts].join('\n'),
});
console.log('Verified native directory, process descriptor, typed launch and display ABIs');

const { nativeFdCalls, nativeFdBinding } = await import('../src/data/native-descriptors.ts');
const nativeDescriptors = fromKernel('include/native_fd_abi.h');
const sdkDescriptors = fromSdk('include/mint/native_fd.h');
const socketAbi = fromKernel('include/unix_socket_abi.h');
const sdkSocket = fromSdk('include/mint/socket.h');
const socketArities = new Map([...socketAbi.matchAll(/((?:case GEMDOS_\w+:\s*)+)return (\d+);/g)]
  .flatMap(([, cases, count]) => [...cases.matchAll(/case (GEMDOS_\w+):/g)].map(([, name]) => [name, Number(count)])));
assert.match(socketAbi, /default: return 3;/);
const m68kBindings = [m68k, fromSdk('include/mint/mintbind.h')].join('\n').replace(/\\\n/g, ' ').split('\n');
function legacyBindingWidths(call) {
  const declaration = new RegExp(`^#define\\s+${call.name}\\(`);
  for (const line of m68kBindings.filter(line => declaration.test(line))) {
    const match = /trap_1_w([lw]+)\(\s*(?:\(short\)\()?\s*(0x[0-9a-f]+)/i.exec(line);
    if (match && Number(match[2]) === call.legacy) return [...match[1]].map(width => width === 'w' ? 2 : 4);
  }
  assert.fail(`Missing m68k classic SDK binding for ${call.name}`);
}
for (const call of nativeFdCalls) {
  const selector = 'GEMDOS_' + call.name.toUpperCase();
  if (call.name === 'Ffstat64') {
    const hosted = fromKernel('include/hosted_runtime.h');
    const sdkHosted = fromSdk('include/mint/hosted_runtime.h');
    assert.equal(define(hosted, selector), call.legacy);
    assert.equal(define(nativeDescriptors, selector + '_32'), call.native);
    assert.equal(define(sdkHosted, selector + '_32'), call.native);
    assert.deepEqual(nativeFdBinding(call, '68k').stack.fields.slice(1).map(field => field.bytes), [4, 4]);
    assert.deepEqual(nativeFdBinding(call, '68k', 'classic').stack.fields.slice(1).map(field => field.bytes), legacyBindingWidths(call));
    continue;
  }
  assert.equal(define(nativeDescriptors, selector + '32'), call.native, call.name);
  assert.equal(define(sdkDescriptors, selector + '32'), call.native, call.name);
  const stack = nativeFdBinding(call, '68k').stack;
  const widths = stack.fields.slice(1).map(field => field.bytes);
  const classic = nativeFdBinding(call, '68k', 'classic').stack;
  assert.deepEqual(classic.fields.slice(1).map(field => field.bytes), legacyBindingWidths(call), call.name);
  if (call.section === 'network') {
    assert.equal(define(socketAbi, selector), call.legacy, call.name);
    assert.deepEqual(widths, Array(socketArities.get(selector) ?? 3).fill(4), call.name);
  } else if (call.name === 'Fpipe') {
    assert.equal(define(fromKernel('include/fpipe.h'), selector), call.legacy);
    assert.deepEqual(widths, [4]);
  } else {
    const [, opcode, shape, words] = new RegExp(
      `X\\(${selector}32,\\s+(0x[0-9a-f]+),\\s+"([lw]+)",\\s+(\\d+)\\)`,
    ).exec(nativeDescriptors);
    assert.equal(Number(opcode), call.legacy, call.name);
    assert.deepEqual(widths, [...shape].map(width => width === 'w' ? 2 : 4), call.name);
    assert.equal(stack.bytes, 2 * Number(words), call.name);
  }
}
assert.match(sdkDescriptors, /typedef int32_t gemdos_fd_t;/);
assert.match(dispatch, /unix_socket_call\(fn, args, wide \? INT32_MAX : INT16_MAX\)/);
for (const [name, value] of Object.entries({ MSG_RIGHTS: 0x10000000, MSG_RESULT: 0x20000000, MSG_CMSG_CLOEXEC: 0x40000000 })) {
  assert.equal(define(socketAbi, 'PTOS_' + name), value, name);
  assert.equal(define(sdkSocket, 'MINT_' + name), value, name);
}
const socketLayouts = [
  structCheck('PTOS_SOCKET_MSG', 24, 4,
    ['name', 'namelen', 'iov', 'iovlen', 'rights', 'rightslen'].map((name, slot) => ({ name, offset: slot * 4, bytes: 4 }))),
  structCheck('PTOS_SOCKET_IOV', 8, 4, [
    { name: 'base', offset: 0, bytes: 4 }, { name: 'len', offset: 4, bytes: 4 },
  ]),
];
execFileSync('cc', ['-std=c11', '-x', 'c', '-fsyntax-only', '-'], {
  input: ['#include <stddef.h>', fromKernel('include/portab.h'), socketAbi, ...socketLayouts].join('\n'),
});
assert.match(fromKernel('include/ptos_xfs.h'), /int32_t links;/);
assert.match(fromKernel('bdos/build.mk'), /^obj-y \+= elfld\.o$/m);
assert.match(fromKernel('bdos/build.mk'), /^obj-y \+= fpoll\.o wait_word\.o process_fd\.o$/m);
assert.match(fromKernel('fs/build.mk'), /^obj-y \+= pipe_xfs\.o unix_socket\.o$/m);
const interp = fromKernel('bdos/elfinterp.c');
assert.match(interp, /kproc_set_interpreter\(pd, &main_plan, main_source.backing,\s+&interp_plan, interp_source.backing/);
console.log(`Verified ${nativeFdCalls.length} native and classic file and socket selector pairs, 68k argument layouts, raw socket records and file-backed ELF load sources`);

const hostInterface = fromKernel('include/libaes_classic.h');
const aesFundamentals = readFileSync(new URL('content/manual/subsystems/aes/aes-fundamentals.html', root), 'utf8');
const hostHelpers = [...hostInterface.matchAll(/\b(mt_\w+)\(/g)].map(([, symbol]) => symbol).sort();
assert.deepEqual([...aesFundamentals.matchAll(/<code>(mt_\w+)<\/code>/g)].map(([, symbol]) => symbol).sort(), hostHelpers);
assert.match(hostInterface, /uint32_t start, end;/);
assert.match(hostInterface, /libaes_classic_span ram\[2\];\s+libaes_classic_span transient\[4\];/);
for (const [arch, symbol, number] of [
  ['m68k', 'R_68K_COPY', 19], ['arm', 'R_ARM_COPY', 20], ['x32', 'R_COPY', 5],
]) {
  const reloc = fromKernel(`lib/ldso/arch/${arch}/reloc.c`);
  assert.equal(define(reloc, symbol), number);
  assert.match(reloc, new RegExp(`case ${symbol}: k.width = 0; k.flags = DL_RELOC_COPY`));
}
const relocator = fromKernel('lib/ldso/relocate.c');
assert.match(relocator, /definition.size != target.size/);
assert.match(relocator, /dl_image_range\(images\[i\], definition.value, definition.size, DL_PF_R\)/);
assert.match(fromKernel('lib/ldso/runtime.c'), /dl_bind_file\(&o->file, graph.scope, graph.count\)[\s\S]*?bind_file\(&objects\[0\].file, graph.scope, graph.count, copy_images\)/);
console.log(`Verified ${hostHelpers.length} classic AES host helpers, ParaTOS callback layout and build options, and ELF COPY relocation encodings`);

const hostedHeader = fromKernel('include/hosted_runtime.h');
assert.match(hostedHeader, /sizeof\(GEMDOS_STAT64\) == 128/);
assert.match(hostedHeader, /sizeof\(GEMDOS_TIMESPEC64\) == 16/);
const ptyHeader = fromKernel('include/pty_abi.h');
assert.equal(define(ptyHeader, 'PTOS_TIOCGPTN'), 0x5430);
assert.equal(define(ptyHeader, 'PTOS_TIOCSPTLCK'), 0x5431);
assert.match(fromKernel('fs/unix_socket.c'), /credentials.uid = credentials.user.effective;\s*socket->credentials.gid = credentials.group.effective;/);
assert.match(fromKernel('bdos/kproc.c'), /static void save_effective_ids[\s\S]*?credentials.user.saved = process->credentials.user.effective/);
assert.match(fromSdk('sources/pty.c'), /\bposix_openpt\(/);
console.log('Verified hosted-runtime record sizes, Unix98 PTY controls and effective peer credentials');
