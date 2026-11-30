import type { CPU, Source } from './catalog';
import { pollConfig, pollFlags } from './polling.ts';

type Argument = [name: string, bytes: 2 | 4, meaning: string];
export interface NativeCall {
  name: string;
  title: string;
  opcode: number;
  prototype: string;
  args: Argument[];
  params?: [name: string, detail: string][];
  description: string[];
  result: string;
  config: string;
  paraTos: string;
  sources: Source[];
  related: string[];
  modes?: [mode: string, description: string][];
  eventFlags?: [name: string, value: number, detail: string][];
  historical?: string;
  mode?: number;
  embeddedInSsystem?: true;
  targets?: Partial<Record<CPU, string>>;
  status?: 'experimental';
  layout?: {
    caption: string;
    bytes: number;
    alignment: number;
    align68k?: number;
    fields: { name: string; offset: number; bytes: number; detail: string }[];
  };
}

const processConfig = 'Requires a managed user process with CONF_WITH_MULTITHREADING. This option defaults on for eligible x32, ARMv7 and 68k builds with user address spaces.';
const paraPosix: Source = ['paratos', 'host/posix/README.md', 'ParaTOS POSIX backend contract'];
const paraTests: Source = ['paratos', 'tests/posix/pexec.py', 'ParaTOS POSIX execution and fork tests'];
const paraDispatch: Source = ['paratos', 'host/ptos/dispatch.c', 'pTOS-hosted guest GEMDOS dispatcher'];
const paraPosixDispatch: Source = ['paratos', 'gemdos/gemdos_dispatch.c', 'POSIX guest GEMDOS dispatcher'];
const paraPosixProcess: Source = ['paratos', 'host/posix/proc.c', 'POSIX guest fork, exit and residency'];
const paraSsystem: Source = ['paratos', 'host/posix/sys.c', 'POSIX guest Ssystem mode dispatch'];
const noGuestOpcode = 'Neither the POSIX nor the pTOS-hosted 68k guest dispatcher exposes this opcode.';
const noGuestMode = 'This native Ssystem mode is unsupported in the POSIX and pTOS-hosted 68k guest dispatchers.';
const sdk: Source = ['libcmini', 'include/mint/mintbind.h', 'SDK GEMDOS bindings'];
const mintDispatcher: Source = ['ptos', 'bdos/mintproc.c', 'GEMDOS process dispatcher'];
const procConfig: Source = ['ptos', 'bdos/Kconfig', 'Configuration gates'];
const processTests: Source = ['ptos', 'tests/pclone/process_wait.h', 'Native wait regression'];
const historical = (name: string) => `/historical/en/${name.toLowerCase()}/`;
const forkConfig = 'CONF_WITH_FORK defaults on for eligible MMU builds with eager allocation or demand paging and requires CONF_WITH_EXEC_REPLACE. The saved-return path admits x32 with default segments and no FS/GS bases, ARMv7 A32 with idle VFP, or a 68040 format-0 trap frame with idle FPU on a stack-ABI build. Classic 68k ROM-window builds, fastcall builds and unsupported CPU return contexts return EINVFN.';
const forkCommon = [
  'Creates a distinct PROCESS and PID with a private copy-on-write address space and user stack. It inherits open file bindings with shared file positions, current directories, DTA and search state, environment and limits.',
  'A shared-root or multithreaded caller receives EACCDN. The native caller needs a managed scheduler anchor and an admitted user-return context.',
];
const forkSources: Source[] = [
  ['ptos', 'bdos/mintproc.h', 'MiNT opcode constants'],
  ['ptos', 'doc/freemint-compatibility.txt', 'Native fork compatibility and admitted CPU state'],
  ['ptos', 'tools/test-native-process-config.py', 'Eager MMU, loader and ROM-window configuration tests'],
  ['ptos', 'tests/pclone/fork_parent_native.c', 'Native fork and exact-child synchronization tests'],
  procConfig, sdk, paraPosix, paraTests, paraPosixProcess, paraDispatch,
];
const paraFork = 'On the POSIX backend, private guest RAM uses host copy-on-write. After staged Pexec enables shared guest RAM, an ordinary fork creates a private snapshot before the parent returns. The pTOS-hosted 68k guest dispatcher does not expose this call.';
const waitArgs: Argument[] = [
  ['flags', 2, 'Bit 0 is WNOHANG. Bit 1 is accepted for compatibility with stopped-child reporting. Other bits return EINVAL.'],
  ['usage', 4, 'Null, or a writable array of two 32-bit words for approximate user time in milliseconds and zero system time.'],
];
const waitResult = 'A successful reap consumes one completion. Bits 31–16 are PID, bits 15–8 are the fault signal, and bits 7–0 are the normal exit code. Failed usage copyout leaves the completion available. No matching unreaped child returns EFILNF.';
const waitDescription = 'The caller can reap direct children once. A public wait cannot consume the child claimed by synchronous managed Pexecve(0) or native 68k Pexec(0). An optional CUIS notification keeps its independent completion.';
const waitSources: Source[] = [mintDispatcher, ['ptos', 'doc/mint-calls.txt', 'Native PROCESS wait ABI'], processTests, sdk,
  paraPosix, paraDispatch, ['paratos', 'test_programs/syscalls/pfork_waitpid.c', 'ParaTOS guest fork and wait test']];
const paraWait = 'The POSIX backend collects eligible staged and native children. Synchronous Pexec reserves its own child. Staged waits report zero resource usage. The pTOS-hosted guest dispatcher handles this call through its guest task wait path.';
const ssystemSource: Source = ['ptos', 'bdos/ssystem.c', 'Ssystem dispatch and discovery'];
const ssystemHeader: Source = ['ptos', 'bdos/ssystem.h', 'Mode constants and structure declarations'];

export const nativeCalls: NativeCall[] = [
  {
    name: 'Fpoll_time64', title: 'Wait for file descriptor readiness with a 64-bit timeout', opcode: 0x194,
    prototype: 'long Fpoll_time64(POLLFD *fds, uint32_t nfds, int64_t timeout_ms);',
    params: [
      ['fds', 'Pointer to a readable and writable array of native POLLFD records. The kernel ignores the pointer when nfds is zero.'],
      ['nfds', 'Number of array entries, from 0 to 1024. Each entry has its own result, including repeated descriptors.'],
      ['timeout_ms', 'Signed milliseconds. Zero takes a readiness snapshot, −1 waits indefinitely, and positive values up to INT64_MAX wait for readiness or the deadline.'],
    ],
    args: [
      ['fds', 4, '32-bit user address of the POLLFD array. Zero-extend on x32.'],
      ['nfds', 4, 'Unsigned count. Zero-extend on x32.'],
      ['timeout_hi', 4, 'Bits 63–32 of the signed timeout. Pass this half first on every target.'],
      ['timeout_lo', 4, 'Bits 31–0 of the signed timeout.'],
    ],
    description: [
      'Include <mint/poll.h> for the C declaration, POLLFD and the event constants. The raw trap passes the timeout as two 32-bit halves, high half first. For an indefinite wait both halves are 0xFFFFFFFF.',
      'Initialize fd and events. The kernel copies the input once, ignores the initial revents and writes the resulting records on success. Keep the array contents stable for the duration of the call. Negative descriptors are ignored and receive revents = 0. Missing or invalidated nonnegative descriptors receive POLLNVAL even when events is zero.',
      'Readiness follows the original descriptor binding. Closing, rebinding or revoking it invalidates the entry. The wait does not follow a reused numeric descriptor. Regular FAT files report read and write readiness according to their open access mode. BIOS character devices use their status vectors. XFS drivers can supply a readiness callback. Without one, supported read and write operations report synchronous readiness. Virtio-9p declines polling and reports POLLERR. Current pTOS has no pipe or socket readiness providers.',
      'Positive timeouts use one monotonic deadline on the kernel’s 200 Hz clock, with rounding that avoids an early timeout. A request with zero descriptors can wait for the deadline without reading or writing an array.',
    ],
    eventFlags: pollFlags,
    result: 'Returns the number of entries whose revents is nonzero, zero if none are ready or the wait expires, or a negative GEMDOS error. EINVAL covers counts above 1024 and timeouts below −1. An invalid buffer can return EIMBA. Unavailable builds and unsupported caller contexts return EINVFN. Errors before copyout leave the array untouched.',
    config: `Requires ${pollConfig}, derived from native PROCESS file tables and checked user copy. The caller must be a managed THREAD outside user callback continuations. Available on eligible x32, ARMv7 and 68k builds. The 256 KiB Amiga ROM returns EINVFN. Eligible 512 KiB Amiga ROM builds support polling with scheduling on 68030, 68040 and 68060.`,
    paraTos: noGuestOpcode,
    sources: [
      ['libcmini', 'include/mint/poll.h', 'Public declaration and event constants'],
      ['libcmini', 'sources/fpoll_time64.c', 'SDK trap binding and legacy adapters'],
      ['ptos', 'include/fpoll_abi.h', 'GEMDOS opcode, event values and record size'],
      ['ptos', 'bdos/bdosmain.c', 'Raw dispatch and timeout word order'],
      ['ptos', 'bdos/fpoll.c', 'Descriptor readiness, deadline and result handling'],
      ['ptos', 'doc/fpoll-time64.txt', 'Polling contract and build availability'],
      ['ptos', 'tests/pclone/fpoll_time64.h', 'Native polling regression'], procConfig, paraDispatch, paraPosixDispatch,
    ],
    related: ['Fpoll', 'Fselect', 'Fcntl', 'Fclose'],
    layout: { caption: 'POLLFD record', bytes: 8, alignment: 4, align68k: 2, fields: [
      { name: 'fd', offset: 0, bytes: 4, detail: 'Signed 32-bit file descriptor.' },
      { name: 'events', offset: 4, bytes: 2, detail: 'Unsigned 16-bit input event mask.' },
      { name: 'revents', offset: 6, bytes: 2, detail: 'Unsigned 16-bit output event mask.' },
    ] },
  },
  {
    name: 'Pexecve', title: 'Launch or replace an executable with explicit argument and environment vectors', opcode: 0x193,
    prototype: 'long Pexecve(short mode,\n    const char *path,\n    char *const argv[],\n    char *const envp[]);',
    args: [
      ['mode', 2, 'Signed mode word. Pass 0, 100 or 200.'],
      ['path', 4, 'Readable NUL-terminated executable pathname. The path controls loading independently of argv[0].'],
      ['argv', 4, 'Readable NULL-terminated array of argument string pointers. A first NULL slot means an empty vector. Empty strings are valid entries.'],
      ['envp', 4, 'Readable NULL-terminated array of environment string pointers. To inherit the environment, pass the inherited vector explicitly. A vector of just NULL selects an empty environment.'],
    ],
    description: [
      'Both vectors contain native-endian 32-bit user pointers, including on x32. The kernel copies the path, vectors and strings before publishing a launch. The path is limited to 1,024 bytes including NUL. The combined vector limit is 1,024 non-NULL entries and 65,536 bytes, counting four bytes per slot, both NULL slots and all string terminators. Loader and stack limits also apply.',
      'Native ELF programs receive argc, argv, envp and auxv on the initial stack. A binfmt redirect prepends the interpreter name, its options and the program path to the original operands after argv[0]. The requested path remains the executable identity.',
      'Pexecve selects ordinary program startup. To request the accessory role from GEM on x32, use shel_write or shel_writeve with SWM_LAUNCHACC.',
      'A 68k PRG receives a basepage. An empty argv[0] and operands without spaces, quote characters or empty strings can use a classic counted tail of at most 126 bytes. Other representable vectors use tail marker 127 and an extended ARGV block. An empty argv vector, an empty envp entry, a variable starting with ARGV= or a compatibility block exceeding 32,766 bytes returns ERANGE for PRG startup. A zero-entry environment vector is valid.',
      'The libcmini Pexecve wrapper on m68k falls back to the same Pexec mode using extended ARGV when the trap returns EINVFN. libcmini also exposes POSIX execve(), which uses mode 200 and returns −1 with errno on failure.',
    ],
    modes: [
      ['0', 'Load and run synchronously. Where the scheduler admits a managed child, wait for that exact child. ARM and x32 also have a synchronous path without scheduling. Classic 68k with a shared address space enters synchronously using its enabled ELF or PRG loader. On 68k with private address spaces, mode 0 requires managed child admission.'],
      ['100', 'Load and start asynchronously. Requires CONF_WITH_MULTITHREADING and an admitted caller. Returns the child PID.'],
      ['200', 'Replace the caller’s program image with CONF_WITH_EXEC_REPLACE. Success keeps the PROCESS, PID, THREAD, open files, current directories, parent and children. The new program enters through its own startup ABI.'],
    ],
    result: 'Mode 0 returns the child’s termination status on success. Mode 100 returns a positive PID. Mode 200 transfers control to the new image on success and returns an error to the original image on failure. EINVFN means an unsupported mode or build, EACCDN means admission was refused, EIMBA covers null or unreadable user pointers, EFILNF covers an empty path, ERANGE covers limits, and ENSMEM covers allocation failure. Loader and copy errors can also propagate.',
    config: 'ARM and x32 provide the native entry with user address spaces. With a shared address space, ARM enables mode 0 through CONF_WITH_ARM_SHARED_EXEC, which requires the ELF loader. On classic 68k, CONF_WITH_M68K_SHARED_EXEC defaults on when either the PRG or ELF loader is enabled, including PRG-only Atari and Amiga ROMs. Custom ROMs can disable it. Both shared-address-space paths return EINVFN for modes 100 and 200. The private-address-space 68k path requires multithreading and the target format loader.',
    paraTos: 'Guest programs use classic Pexec. On a pTOS host, ParaTOS translates guest modes 0, 100 and 200 to native Pexecve. For a 68k PRG, ParaTOS launches a fresh copy of its native executable. Its command-line options carry the guest path, all 128 bytes of the original command tail and any explicit guest environment, followed by -- and the guest arguments. The new emulator restores the guest basepage from these inputs. Native executables and scripts use the normal kernel loader with the decoded vectors.',
    sources: [
      ['libcmini', 'include/mint/osbind.h', 'Public C declaration'], ['libcmini', 'sources/pexecve.c', 'SDK trap and m68k fallback'],
      ['ptos', 'include/pexecve.h', 'Opcode and vector limits'], ['ptos', 'bdos/bdosmain.c', 'Native dispatch and mode word'],
      ['ptos', 'bdos/proc.c', 'Mode dispatch and child admission'], ['ptos', 'bdos/launch_args.c', 'User vector validation and copy'],
      ['ptos', 'doc/pexecve-migration.txt', 'Launch and backward compatibility contract'],
      ['ptos', 'tests/pexecve_args.c', 'Argument capture regressions'], ['ptos', 'tests/ldso_runtime/pexecve_prg.c', 'Vector-to-PRG fixture'],
      ['ptos', 'tests/binfmt/fixtures/driver.c', 'Shared 68k trap and PRG regression'],
      ['paratos', 'host/ptos/process.c', 'Guest pathname dispatch and PRG relaunch'],
      ['paratos', 'host/ptos/runtime.c', 'Guest-to-native Pexecve call'],
      ['paratos', 'host/ptos/README.txt', 'PRG options and vector limits'], procConfig,
    ],
    related: ['Pexec', 'Pwaitpid', 'shel_writeve', 'ELF32 process entry'],
  },
  {
    name: 'Pclone', title: 'Create a managed process or thread sharing an address space', opcode: 0x190,
    prototype: 'long Pclone(const struct ptos_clone_args *args, unsigned long size);',
    args: [['args', 4, 'Pointer to the native 32-bit argument record.'], ['size', 4, 'Byte size. The original prefix is 28 bytes. The optional PID output starts at size 32.']],
    description: [
      'CLONE_VM (bit 0) starts a distinct PROCESS in the same ASPACE. CLONE_VM | CLONE_SAME_PROCESS (bit 1) adds a THREAD to the same PROCESS. Private-VM function-entry startup returns EINVFN.',
      'In a new PROCESS, CLONE_COPY_STANDARD_HANDLES (bit 2) copies standard bindings, CLONE_COPY_CWD (bit 3) copies current directories and CLONE_COPY_ALL_HANDLES (bit 4) copies every descriptor binding when CONF_WITH_PROCESS_FILES is enabled. The latter includes standard handles. Independent descriptor tables share underlying open files and file positions. Resource-copy flags are invalid with CLONE_SAME_PROCESS. A new shared-VM process starts with no selected DTA or search state.',
      'The entry function takes the opaque argument. A normal return terminates its THREAD with status zero. Set tls to null. Output words must be writable, native-aligned and disjoint from one another and from the entry, return-bridge and startup-stack areas.',
      'Each field occupies four bytes, including pointer values on x32. Structure alignment is two on 68k and four on ARM/x32. Entry address and startup stack have additional architecture constraints. The configured stack alignment/minimum is 2/16 bytes on 68k, 8/16 on ARM and 16/256 on x32. Entry address alignment is 2, 4 and 1 bytes respectively.',
    ],
    result: 'Returns a positive TID. Optional child_tid and child_pid stores publish initial identities only. Invalid flags, size, alignment or TLS return EINVAL. Bad ranges return EIMBA. Allocation and backing failures can return ENSMEM or EREADF. An exhausted identity or task limit can return EAGAIN. Unsupported policies return EINVFN without publication.',
    config: processConfig + ' The caller also needs usable architecture startup. The function signature describes the GEMDOS wrapper ABI.',
    paraTos: 'The pTOS-hosted ParaTOS backend uses this native call internally to run a staged 68k guest in a distinct PROCESS sharing guest mappings. The guest GEMDOS dispatchers do not expose the opcode.',
    sources: [['ptos', 'include/pclone.h', 'Structure, flags and opcode'],
      ['ptos', 'doc/clone-public-integration.txt', 'Publication and public startup contract'],
      ['ptos', 'tests/clone/abi_layout.c', 'Cross-ABI structure checks'], mintDispatcher, procConfig,
      ['ptos', 'tests/pclone/public_contract.h', 'Native runtime contract fixture'],
      ['paratos', 'host/ptos/runtime.c', 'ParaTOS native host clone consumer'],
      ['paratos', 'tests/ptos/pclone_guest.c', 'ParaTOS guest clone fixture'], paraDispatch, paraPosixDispatch],
    related: ['Pthjoin', 'Ptermgrp', 'Pexec', 'Pfork'],
    layout: { caption: 'ptos_clone_args with optional child_pid', bytes: 32, alignment: 4, align68k: 2, fields: [
      { name: 'flags', offset: 0, bytes: 4, detail: 'Unsigned CLONE_* mask.' },
      { name: 'entry', offset: 4, bytes: 4, detail: 'Pointer to void entry(void *).' },
      { name: 'argument', offset: 8, bytes: 4, detail: 'Opaque argument value.' },
      { name: 'stack_base', offset: 12, bytes: 4, detail: 'Start of user-provided stack.' },
      { name: 'stack_size', offset: 16, bytes: 4, detail: 'Stack capacity in bytes.' },
      { name: 'tls', offset: 20, bytes: 4, detail: 'Reserved. Must be zero.' },
      { name: 'child_tid', offset: 24, bytes: 4, detail: 'Optional int32_t output pointer.' },
      { name: 'child_pid', offset: 28, bytes: 4, detail: 'Optional int32_t output pointer, present at size 32 or larger.' },
    ] },
  },
  {
    name: 'Pthjoin', title: 'Join a managed thread in the calling process', opcode: 0x191,
    prototype: 'long Pthjoin(long tid, int32_t *status);',
    args: [['tid', 4, 'Published TID belonging to the current PROCESS.'], ['status', 4, 'Optional writable native-aligned word. Null discards status.']],
    description: [
      'Waits until the THREAD has stopped and its execution resources have been reclaimed. A successful caller can then reuse the user-supplied stack. Only one waiter consumes the completion.',
      'A failed output copy leaves the completion available to a subsequent join. Joining a THREAD leaves PROCESS child status and GUI notifications independent.',
    ],
    result: 'Zero on success. The optional output zero-extends the raw 16-bit THREAD status, including 0xFFFF for a fault. ESRCH covers unknown or foreign TIDs, EDEADLK covers self or cyclic joins, EACCDN covers a competing claim, and EIMBA covers invalid output.',
    config: processConfig + ' Unmanaged or disabled calls return EINVFN.',
    paraTos: noGuestOpcode,
    sources: [['ptos', 'include/threadcalls.h', 'Join opcode and result ABI'],
      ['ptos', 'doc/thread-joining.txt', 'Join behavior and error contract'],
      ['ptos', 'tests/kthread_join.c', 'Join completion and consumption regression'], mintDispatcher, procConfig, paraDispatch, paraPosixDispatch],
    related: ['Pclone', 'Ptermgrp', 'Pwaitpid'],
  },
  {
    name: 'Ptermgrp', title: 'Terminate all managed threads of the calling process', opcode: 0x192,
    prototype: 'long Ptermgrp(short status);',
    args: [['status', 2, 'Raw 16-bit PROCESS termination status.']],
    description: [
      'The first accepted request latches the status. Siblings terminate at safe kernel boundaries. Syield, Pthjoin and PROCESS waits can reach cancellation checkpoints. Nested synchronous children and separate PROCESSes sharing the ASPACE retain their own lifetimes.',
      'Final completion waits for every sibling to reach a cancellation checkpoint. PROCESS resources and public wait status settle after the last THREAD retires.',
    ],
    result: 'Success does not return. Disabled or unmanaged requests return EINVFN. A reentrant termination-hook request can return EACCDN.',
    config: processConfig,
    paraTos: noGuestOpcode,
    sources: [['ptos', 'include/threadcalls.h', 'Public opcode'], ['ptos', 'doc/group-exit.txt', 'Cancellation and PROCESS completion'],
      ['ptos', 'tests/pclone/group_child.c', 'Nested child cancellation fixture'], mintDispatcher, procConfig, sdk, paraDispatch, paraPosixDispatch],
    related: ['Pclone', 'Pthjoin', 'Pterm', 'Pwaitpid'],
  },
  ...([['Pfork', 0x11b, 'Fork a private copy-on-write process', false],
    ['Pvfork', 0x113, 'Fork and suspend the calling parent thread', true]] as const).map(([name, opcode, title, suspended]): NativeCall => ({
    name, title, opcode, prototype: `long ${name}(void);`, args: [], historical: historical(name),
    description: [...forkCommon, suspended
      ? 'The calling parent THREAD resumes only after the exact child completes or commits Pexec(200) in the same PROCESS. Failed replacement or another child’s exit leaves it suspended. Ordinary private child writes are isolated from the parent.'
      : 'The parent can run immediately after successful publication. Both continuations resume after the original trap.'],
    result: 'Parent receives the child PID, child receives zero, and failure returns a negative GEMDOS error.',
    config: forkConfig,
    paraTos: suspended ? 'POSIX Pvfork calls Pfork, so the parent does not wait for exact-child exit or committed replacement. With shared guest RAM, it still waits for the child to acknowledge its private snapshot. The pTOS-hosted guest dispatcher does not expose Pvfork.' : paraFork,
    sources: forkSources,
    related: [suspended ? 'Pfork' : 'Pvfork', 'Pexec', 'Pwaitpid'],
  })),
  ...([
    ['Pwait', 0x109, 'long Pwait(void);', [], 'Equivalent to Pwaitpid(-1, 2, NULL).'],
    ['Pwait3', 0x11c, 'long Pwait3(short flags, long *usage);', waitArgs, 'Equivalent to Pwaitpid(-1, flags, usage).'],
    ['Pwaitpid', 0x13a, 'long Pwaitpid(short pid, short flags, long *usage);',
      [['pid', 2, 'Positive direct-child PID or −1 for any direct child. Group selectors return EINVFN.'], ...waitArgs],
      'WNOHANG returns zero for an eligible child that is still running. An exact wait claimed by another THREAD returns EACCDN. pTOS has no stopped-child states.'],
  ] satisfies [string, number, string, Argument[], string][]).map(([name, opcode, prototype, args, detail]): NativeCall => ({
    name, title: 'Wait for and reap a child process', opcode, prototype, args, historical: historical(name),
    description: [detail, waitDescription], result: waitResult, config: processConfig, paraTos: paraWait,
    sources: waitSources, related: ['Pexec', 'Pfork', 'Pvfork'].concat(name === 'Pwaitpid' ? [] : ['Pwaitpid']),
  })),
  ...([
    ['Pterm', 0x4c, 'void Pterm(short status);', [['status', 2, 'Raw 16-bit exit status.']]],
    ['Pterm0', 0x00, 'void Pterm0(void);', []],
    ['Ptermres', 0x31, 'void Ptermres(long keep, short status);', [['keep', 4, 'Byte count to keep resident.'], ['status', 2, 'Raw 16-bit exit status.']]],
  ] satisfies [string, number, string, Argument[]][]).map(([name, opcode, prototype, args]): NativeCall => ({
    name, title: name === 'Ptermres' ? 'Terminate and retain resident memory' : 'Terminate the calling thread',
    opcode, prototype, args, historical: historical(name),
    description: name === 'Ptermres'
      ? ['A managed process with live sibling THREADs is refused before residency changes. A sole THREAD can use the existing residency path.']
      : [`${name === 'Pterm0' ? 'Uses status zero. ' : ''}Managed termination stops the calling THREAD, including when the caller was the initial THREAD. The final THREAD owns PROCESS completion and resource cleanup.`],
    result: name === 'Ptermres' ? 'Success does not return. The native dispatcher can return EACCDN when live sibling THREADs prevent residency.'
      : 'Does not return. A join can observe THREAD status, and the PROCESS wait becomes eligible after the final THREAD exits.',
    config: 'The ordinary GEMDOS calls are available on the legacy ABI. The THREAD distinctions apply in managed native builds.',
    paraTos: name === 'Ptermres' ? 'Ptermres is unimplemented in the POSIX backend and unavailable in the pTOS-hosted guest dispatcher.'
      : 'ParaTOS POSIX Pterm ends the calling guest and closes its descriptors. The initial guest waits for staged descendants before returning its status.',
    sources: [['ptos', 'bdos/proc.c', 'GEMDOS termination handlers'], ['ptos', 'doc/thread-group-execution.txt', 'THREAD and PROCESS lifetime'],
      ['ptos', 'tests/pclone/public_contract.h', 'Native lifecycle fixture'], paraPosix,
      paraPosixProcess, paraDispatch],
    related: ['Ptermgrp', 'Pthjoin', 'Pwaitpid'],
  })),
  {
    name: 'Syield', title: 'Yield the managed execution slot', opcode: 0xff, prototype: 'int Syield(void);', args: [], historical: historical('Syield'),
    description: ['Gives runnable managed peers an opportunity to run and checks pending group cancellation at a safe boundary. CONF_WITH_PREEMPTION defaults on for eligible x32, ARMv7 and 68040 stack-ABI configurations. Cooperative scheduling is available with preemption disabled.'],
    result: 'Returns the scheduler result as an int in the SDK. A THREAD cancelled at the boundary does not resume.',
    config: processConfig, paraTos: 'The pTOS-hosted guest dispatcher yields its guest task. The POSIX backend leaves Syield unimplemented.',
    sources: [mintDispatcher, ['ptos', 'bdos/native_sched.c', 'Native yield implementation'], procConfig, sdk, paraDispatch, paraSsystem],
    related: ['Ptermgrp', 'Pthjoin', 'Pause', 'Fselect'],
  },
  {
    name: 'S_PROCNAME', title: 'Read the current native process image name', opcode: 0x154, mode: -7,
    prototype: 'long Ssystem(short mode, long buffer, long capacity);',
    args: [['mode', 2, 'S_PROCNAME (−7).'], ['buffer', 4, 'Address of a writable character buffer.'], ['capacity', 4, 'Capacity including the terminating NUL.']],
    description: ['Copies the current PROCESS loaded-image basename as a NUL-terminated string. The result is taken from the PROCESS identity independently of GEM client registration or naming.'],
    result: 'Returns the name length excluding NUL, at most 32 bytes. Insufficient capacity returns ERANGE without copying. An invalid destination returns EIMBA. No current identity returns EFILNF.',
    config: 'Requires CONF_WITH_SSYSTEM and CONF_WITH_KPROC. S_INQUIRE discovers the mode.',
    paraTos: noGuestMode,
    sources: [ssystemSource, ssystemHeader, ['ptos', 'doc/mint-calls.txt', 'Native identity information contract'],
      ['ptos', 'tests/pclone/process_search.h', 'Native identity and name probes'], sdk, paraDispatch, paraSsystem],
    related: ['Ssystem', 'S_PROCIDENT', 'appl_init'],
  },
  {
    name: 'S_PROCIDENT', title: 'Read a process identity snapshot', opcode: 0x154, mode: -8,
    prototype: 'long Ssystem(short mode, long identity, long size);',
    args: [['mode', 2, 'S_PROCIDENT (−8).'], ['identity', 4, 'Address of a writable PROCESS_IDENTITY.'], ['size', 4, 'Exactly 16 bytes.']],
    description: [
      'Select current PROCESS (selector 0, number and PID zero), a nonzero PROCESS number (selector 1, PID zero), or a PID 1–32767 (selector 2, number zero). The copyout contains the number, PID and zero selector.',
      'The PROCESS number is non-recycled. Its two 32-bit words are low then high in both byte orders. The snapshot grants no ownership or wait rights and can describe a retained, retired identity.',
    ],
    result: 'Zero on success. ESRCH indicates an unknown identity, EINVAL a malformed key or wrong size, and EIMBA a copy fault.',
    config: 'Requires CONF_WITH_SSYSTEM and CONF_WITH_KPROC. S_INQUIRE discovers the mode.',
    paraTos: noGuestMode,
    sources: [ssystemSource, ssystemHeader, ['ptos', 'include/process_identity.h', 'Fixed layout and query selectors'],
      ['ptos', 'tests/process_identity_layout.c', 'ABI layout checks'], ['ptos', 'tests/pclone/process_search.h', 'Native identity probes'], sdk, paraDispatch, paraSsystem],
    related: ['Ssystem', 'S_PROCNAME', 'S_PROCEXEC', 'appl_init'],
    layout: { caption: 'PROCESS_IDENTITY', bytes: 16, alignment: 4, fields: [
      { name: 'number_low', offset: 0, bytes: 4, detail: 'Low 32 bits of the PROCESS number.' },
      { name: 'number_high', offset: 4, bytes: 4, detail: 'High 32 bits of the PROCESS number.' },
      { name: 'pid', offset: 8, bytes: 4, detail: 'Recyclable signed MiNT PID.' },
      { name: 'selector', offset: 12, bytes: 4, detail: 'Selects input key. The returned selector is zero.' },
    ] },
  },
  {
    name: 'S_PROCEXEC', title: 'Native process launch and observation transport', opcode: 0x154, mode: -9,
    prototype: 'long Ssystem(short mode, long request, long size);',
    args: [['mode', 2, 'S_PROCEXEC (−9).'], ['request', 4, 'Address of a 4-aligned PROCESS_EXEC_REQUEST.'], ['size', 4, 'Exactly 72 bytes.']],
    description: [
      'This private PROCESS transport is used by native libaes and headless consumers. PREPARE (0) stores a private launch and returns a positive owned handle. COMMIT (1) publishes the child, returns its PID and retains the handle for observation. A failed replacement preserves an earlier deferred successor.',
      'SNAPSHOT (2) copies non-consuming completion state. CLOSE (3) consumes the handle, including after a cleanup error, and leaves a committed child running. CANCEL_DEFERRED (4) cancels only the caller’s unpublished successor. DEFER (5) commits a deferred successor and closes the temporary right. START (6) launches an unobserved asynchronous child and returns its PID.',
      'PREPARE accepts policy 0 for asynchronous launch or 1 for deferred replacement. DEFER and START use zero policy and handle. PREPARE, DEFER and START accept PROCESS_EXEC_VECTOR_ARGS (1) in flags, making tail and environment point to argv and envp. An optional classic_tail points to a 128-byte short tail for legacy shel_read. Zero flags select the classic GEMDOS tail and flat environment. Other unused fields must be zero. SNAPSHOT is the only operation that copies out and remains retryable after a fault.',
      'For an independent ELF accessory, combine PROCESS_EXEC_ACCESSORY (2) with PROCESS_EXEC_VECTOR_ARGS (1). Use PREPARE or START with policy 0. Other operations, deferred replacement and classic arguments reject the accessory flag with EINVAL. The loader sets AT_PTOS_ENTRY_TYPE to 1 for the accessory.',
    ],
    result: 'A scalar status, handle or PID according to operation. Unsupported builds return EINVFN. Invalid requests or unreadable input return a negative GEMDOS error. A SNAPSHOT copy fault can modify part of the output without consuming it.',
    config: 'CONF_WITH_PROCESS_EXEC requires CONF_WITH_USER_ASPACE, CONF_WITH_SSYSTEM and CONF_WITH_MULTITHREADING. S_INQUIRE reports availability. The separate CONF_WITH_PROCESS_EXEC_TEST profile keeps dispatch enabled while suppressing discovery.',
    status: 'experimental', paraTos: noGuestMode,
    sources: [ssystemSource, procConfig, ['ptos', 'include/process_exec.h', 'Transport operations and fixed-size argument'],
      ['ptos', 'include/process_completion.h', 'Completion fields'], ['ptos', 'doc/process-exec.txt', 'Source-level transport contract'],
      ['ptos', 'tests/process_exec_dispatch.c', 'Dispatch and validation tests'], sdk, paraDispatch, paraSsystem],
    related: ['Ssystem', 'S_PROCIDENT', 'Pexecve', 'Pwaitpid', 'ELF32 process entry'],
    layout: { caption: 'PROCESS_EXEC_REQUEST', bytes: 72, alignment: 4, fields: [
      { name: 'operation', offset: 0, bytes: 4, detail: 'Operation number 0 through 6.' },
      { name: 'handle', offset: 4, bytes: 4, detail: 'Owned observation or admission handle.' },
      { name: 'policy', offset: 8, bytes: 4, detail: 'Asynchronous or deferred replacement.' },
      { name: 'flags', offset: 12, bytes: 4, detail: 'Zero for classic arguments. Bit 0 selects vectors. Bit 1 requests ELF accessory startup with vectors, policy 0 and PREPARE or START.' },
      { name: 'path', offset: 16, bytes: 4, detail: 'Executable pathname address.' },
      { name: 'tail', offset: 20, bytes: 4, detail: 'Command-tail address, or argv address in vector mode.' },
      { name: 'environment', offset: 24, bytes: 4, detail: 'Classic environment address or zero to inherit, or explicit envp address in vector mode.' },
      { name: 'directory', offset: 28, bytes: 4, detail: 'Working-directory address or zero to inherit.' },
      { name: 'completion', offset: 32, bytes: 32, detail: 'PROCESS_COMPLETION, filled by SNAPSHOT.' },
      { name: 'classic_tail', offset: 64, bytes: 4, detail: 'Optional short-tail address in vector mode. Zero in other modes.' },
      { name: 'reserved', offset: 68, bytes: 4, detail: 'Zero.' },
    ] },
  },
];

const memoryConfig = 'Requires CONF_WITH_MMAP and isolated, demand-paged user address spaces. Verified configurations include x32, ARM MMU and 68040 MMU. Flat-address-space builds return EINVFN.';
const memorySources: Source[] = [
  ['ptos', 'include/mman.h', 'Mapping opcodes and flags'],
  ['ptos', 'doc/mmap.txt', 'Private mapping, byte widths and error rules'],
  ['ptos', 'bdos/bdosmain.c', 'GEMDOS mapping dispatch'],
  ['ptos', 'tests/mmap/mmap.c', 'Native mapping and protection regression'], paraDispatch, paraPosixDispatch,
];
const regionArgs: Argument[] = [
  ['address', 4, 'User virtual address. Exact ranges for Mprot and Munmap are page-aligned.'],
  ['length', 4, 'Nonzero byte count, rounded up to the page size.'],
];
const protArg: Argument = ['protection', 4, 'PROT_NONE (0), PROT_READ (1), PROT_WRITE (2) and PROT_EXEC (4). WRITE | EXEC is rejected.'];
const paraMemory = noGuestOpcode + ' The pTOS-hosted emulator uses native mappings internally.';
nativeCalls.push(
  {
    name: 'Mmap', title: 'Reserve a private mapping', opcode: 0x17e,
    prototype: 'long Mmap(uint32_t address, uint32_t length, uint32_t protection,\n          uint32_t flags, uint32_t fd, uint32_t offset);',
    args: [
      ['address', 4, 'Advisory address hint or exact page-aligned address with MAP_FIXED_NOREPLACE.'],
      regionArgs[1], protArg,
      ['flags', 4, 'MAP_PRIVATE (0x02) is required. Add MAP_ANONYMOUS (0x20) for zero fill or MAP_FIXED_NOREPLACE (0x100000) for exact placement.'],
      ['fd', 4, 'Readable native FAT file descriptor. Ignored for anonymous mappings.'],
      ['offset', 4, 'Page-aligned file offset, or zero for anonymous mappings.'],
    ],
    description: [
      'The reservation counts against native process data and total-memory limits immediately. Physical backing is allocated on demand.',
      'Native FAT-backed read mappings can share clean pages. Writes to a permitted private mapping copy pages and leave the file unchanged. Closing the original file handle leaves the retained mapping usable.',
      'Use MAP_FIXED_NOREPLACE for exact placement with collision detection. MAP_SHARED and replacing MAP_FIXED are unsupported. Full-width trap arguments are checked before narrowing.',
    ],
    result: 'Returns a positive base address. Invalid flags return EOPNOTSUPP. An exact-placement collision returns EACCDN. Invalid lengths or alignment can return EINVAL, and unavailable memory or metadata can return ENSMEM.',
    config: memoryConfig, paraTos: paraMemory, sources: memorySources, related: ['Munmap', 'Mprot'],
  },
  {
    name: 'Munmap', title: 'Remove private mappings within a range', opcode: 0x17f,
    prototype: 'long Munmap(uint32_t address, uint32_t length);', args: regionArgs,
    description: ['Removes owned mapping reservations and releases backing references over the specified page-aligned range. Holes are allowed. Kernel-loaded image pages, ordinary allocation and stack reservations are excluded.'],
    result: 'Zero on success. Invalid alignment or length returns EINVAL. Out-of-range or reserved non-mapping memory can return EIMBA.',
    config: memoryConfig, paraTos: paraMemory, sources: memorySources, related: ['Mmap', 'Mprot'],
  },
  {
    name: 'Mprot', title: 'Change permissions on a mapped range', opcode: 0x17c,
    prototype: 'long Mprot(uint32_t address, uint32_t length, uint32_t protection);',
    args: [...regionArgs, protArg],
    description: [
      'Changes the permissions of an entire validated range of caller-owned mappings. Eligible PT_INTERP ELF image segment pages can also be protected in shared-ELF builds.',
      'An unbacked reservation stays unbacked. Hardware execute-disable is absent on 68040, so readable or writable pages there can still be executable.',
    ],
    result: 'Zero on success. Unknown protection bits return EINVAL, WRITE | EXEC returns EACCDN, and holes or ranges outside the caller’s mappings return EIMBA.',
    config: memoryConfig, paraTos: paraMemory, sources: memorySources, related: ['Mmap', 'Munmap'],
  },
);

const standardSizeResult = 'Returns the copied byte count. Pass size −1 to query the kernel structure size without writing. The caller should check the returned count before reading a field.';
const modeSources: Source[] = [ssystemSource, ssystemHeader, sdk, paraDispatch, paraSsystem];
const ssystemModes = [
  {
    name: 'S_MEMINFO', mode: -3, title: 'Read kernel memory counters',
    description: 'Returns seven consecutive unsigned 32-bit words for page size in bytes, total pages, free pages, process records, shared clean pages, shared mappings and cumulative cross-process sharing. A counter unavailable in the running configuration is 0xFFFFFFFF.',
    result: standardSizeResult, config: 'Requires CONF_WITH_SSYSTEM.',
  },
  {
    name: 'S_DESKINFO', mode: -4, title: 'Read native desktop capabilities', embeddedInSsystem: true as const,
    description: 'The 16-byte struct desk_info contains a 32-bit bootflags word followed by six 16-bit fields for resolution change, alternative RAM, cache control, shutdown, VIDEL and TT shifter availability. The fields describe the active kernel and machine.',
    result: standardSizeResult, config: 'Requires CONF_WITH_SSYSTEM. Intended for the external desktop.',
  },
  {
    name: 'S_DESKSET', mode: -5, title: 'Set a legacy desktop option', embeddedInSsystem: true as const,
    description: 'Item 1 sets the critical error alert, item 2 sets the AES background, and item 3 changes CPU cache settings where available. These options operate through the kernel AES path.',
    result: 'Zero for a supported item. An unknown or unavailable setting returns EINVFN. User processes on address-space builds receive EACCDN.',
    config: 'Requires CONF_WITH_SSYSTEM and kernel AES. Background or cache options also require their corresponding build features.',
  },
  {
    name: 'S_MMUPROBE', mode: -6, title: 'Inspect a 68k MMU translation in regression builds',
    description: 'Takes a struct mmu_probe with the virtual address and access flags, then reports translation and MMU state. The layout is defined in include/mmuprobe.h.',
    result: standardSizeResult, config: 'Test-only ABI for 68k builds with CONF_WITH_MMU_PROBE. Other targets return EINVFN.',
  },
];
for (const entry of ssystemModes) {
  const setting = entry.name === 'S_DESKSET';
  const probe = entry.name === 'S_MMUPROBE';
  nativeCalls.push({
    ...entry,
    opcode: 0x154,
    prototype: setting ? 'long Ssystem(short mode, long item, long value);'
      : 'long Ssystem(short mode, long buffer, long size);',
    args: [
      ['mode', 2, `${entry.name} (${entry.mode}).`],
      setting ? ['item', 4, 'Desktop setting number.'] : ['buffer', 4, 'Address of the native result structure.'],
      setting ? ['value', 4, 'New setting value.'] : ['size', 4, 'Buffer size in bytes or −1 for a size query.'],
    ],
    description: [entry.description],
    paraTos: noGuestMode,
    sources: probe ? [...modeSources, ['ptos', 'include/mmuprobe.h', 'MMU probe fields'], ['ptos', 'tests/mmu_state/mmu_state.c', 'MMU state regression']]
      : modeSources,
    related: ['Ssystem', 'S_PROCIDENT'],
    status: probe ? 'experimental' : undefined,
    targets: probe ? { arm: entry.config, x32: entry.config } : undefined,
  });
}

export const nativePath = (name: string) => `/reference/${name.toLowerCase().replaceAll('_', '-')}/`;
