import type { Binding, Register } from './reference-content';
import type { CPU } from './targets';

type Arg = [name: string, type: string];
export type NativeFdCall = {
  name: string;
  legacy: number;
  native: number;
  section: 'file-functions' | 'network';
  args: Arg[];
  detail?: string;
  classicDetail?: string;
};

const fd: Arg = ['fd', 'gemdos_fd_t'];
const pair: Arg = ['pair', 'gemdos_fd_t *'];
const mode: Arg = ['mode', 'int16_t'];
const count: Arg = ['count', 'int32_t'];
const flags: Arg = ['flags', 'int32_t'];
const length: Arg = ['length', 'int32_t'];
const lengthOut: Arg = ['length', 'int32_t *'];
const addr: Arg = ['address', 'struct sockaddr *'];
const constAddr: Arg = ['address', 'const struct sockaddr *'];
const buffer: Arg = ['buffer', 'void *'];
const data: Arg = ['buffer', 'const void *'];
const option: Arg[] = [['level', 'int32_t'], ['option', 'int32_t']];

const nativeOpenResult = 'Success returns a nonnegative 32-bit PROCESS descriptor, including for CON:, AUX: and PRN:. Errors are negative.';
const classicDevices = 'Opening CON:, AUX: or PRN: returns the classic BIOS device encoding.';

function file(name: string, legacy: number, native: number, args: Arg[], detail?: string, classicDetail?: string): NativeFdCall {
  return { name, legacy, native, section: 'file-functions', args, detail, classicDetail };
}
function socket(name: string, legacy: number, args: Arg[], detail: string, classicDetail?: string): NativeFdCall {
  return { name, legacy, native: legacy + 0x50, section: 'network', args, detail, classicDetail };
}

export const nativeFdCalls = [
  file('Fopen', 0x3d, 0x1a0, [['path', 'const char *'], mode], nativeOpenResult, classicDevices),
  file('Fclose', 0x3e, 0x1a1, [fd], 'BIOS pseudo-handles −1 through −3 are accepted.'),
  file('Fread', 0x3f, 0x1a2, [fd, count, buffer], 'BIOS pseudo-handles −1 through −3 are accepted.'),
  file('Fpipe', 0x100, 0x1a3, [pair], 'Native output contains two signed 32-bit descriptors, read end first.', 'The output contains two signed 16-bit handles, read end first.'),
  file('Fcreate', 0x3c, 0x1a4, [['path', 'const char *'], ['attributes', 'int16_t']], nativeOpenResult, classicDevices),
  file('Fwrite', 0x40, 0x1a5, [fd, count, data]),
  file('Fseek', 0x42, 0x1a6, [['offset', 'int32_t'], fd, mode]),
  file('Fdup', 0x45, 0x1a7, [fd], 'The new descriptor shares the same open-file description and offset.'),
  file('Fforce', 0x46, 0x1a8, [['destination', 'gemdos_fd_t'], ['source', 'gemdos_fd_t']], 'The native call also accepts an explicit numbered destination outside the standard streams.', 'The destination must be a standard stream.'),
  file('Fcntl', 0x104, 0x1a9, [fd, ['arg', 'int32_t'], ['command', 'int16_t']]),
  file('Fdatime', 0x57, 0x1aa, [['timestamp', 'uint16_t *'], fd, ['set', 'int16_t']]),
  file('Fsync', 0x103, 0x1ab, [fd], 'Synchronizes participating filesystems. The descriptor argument is ignored.'),
  file('Ffstat64', 0x15d, 0x1ac, [fd, ['out', 'STAT *']], 'Reads 64-bit status for the open description and leaves its file position unchanged.'),
  socket('Fsocket', 0x160, [['domain', 'int32_t'], ['type', 'int32_t'], ['protocol', 'int32_t']],
    'Open AF_UNIX with SOCK_STREAM or SOCK_SEQPACKET and protocol zero. Returns a close-on-exec descriptor or a negative GEMDOS error.'),
  socket('Fsocketpair', 0x161, [['domain', 'int32_t'], ['type', 'int32_t'], ['protocol', 'int32_t'], pair],
    'Create connected local endpoints with protocol zero. Returns zero and writes two close-on-exec descriptors to the supplied array.',
    'The output contains two signed 16-bit handles.'),
  socket('Faccept', 0x162, [fd, addr, lengthOut], 'Accept a pending connection. Returns a close-on-exec descriptor. Pass null for both address outputs to omit the peer address.'),
  socket('Fconnect', 0x163, [fd, constAddr, length], 'Connect to a local pathname. Blocking connect waits for accept. A queued nonblocking connection returns EINPROGRESS.'),
  socket('Fbind', 0x164, [fd, constAddr, length], 'Bind an AF_UNIX pathname on a filesystem that supports socket identity, currently RAMFS or FAT.'),
  socket('Flisten', 0x165, [fd, ['backlog', 'int32_t']], 'Start accepting connections on a bound endpoint. The queue holds at most 16 pending connections.'),
  socket('Frecvmsg', 0x166, [fd, ['message', 'struct mint_msghdr *'], flags], 'Receive into iovecs. Optional pt/OS flags enable descriptor receipt and receive status.', 'The optional rights array contains signed 16-bit handles.'),
  socket('Fsendmsg', 0x167, [fd, ['message', 'const struct mint_msghdr *'], flags], 'Send from iovecs. MINT_MSG_RIGHTS enables the raw descriptor array.', 'The optional rights array contains signed 16-bit handles.'),
  socket('Frecvfrom', 0x168, [fd, buffer, length, flags, addr, ['address_length', 'int32_t *']], 'Receive data and optionally return the peer address. Returns the byte count or a negative GEMDOS error.'),
  socket('Fsendto', 0x169, [fd, data, length, flags, constAddr, ['address_length', 'int32_t']], 'Send on a connected local endpoint. Pass a null address and zero address length.'),
  socket('Fsetsockopt', 0x16a, [fd, ...option, ['value', 'const void *'], length], 'Set SOL_SOCKET buffer sizes using a LONG value.'),
  socket('Fgetsockopt', 0x16b, [fd, ...option, buffer, lengthOut], 'Read SOL_SOCKET options, such as SO_ERROR for nonblocking connect or SO_PEERCRED for peer identity.'),
  socket('Fgetpeername', 0x16c, [fd, addr, lengthOut], 'Copy the connected peer’s AF_UNIX address into caller storage.'),
  socket('Fgetsockname', 0x16d, [fd, addr, lengthOut], 'Copy the endpoint’s AF_UNIX address into caller storage.'),
  socket('Fshutdown', 0x16e, [fd, ['how', 'int32_t']], 'Shut down reads (0), writes (1) or both (2). Write shutdown preserves bytes already queued for the peer.'),
];

export const nativeDescriptorPath = '/subsystems/gemdos/file-functions/native-descriptors/';
export const localSocketsPath = '/subsystems/gemdos/network/';
export const nativeFdCall = (name: string) => nativeFdCalls.find(call => call.name.toLowerCase() === name.toLowerCase());
export const fdHex = (value: number) => `0x${value.toString(16).toUpperCase().padStart(3, '0')}`;

export const classicFdName = (call: NativeFdCall) => `${call.name}16`;

type DescriptorVariant = 'native' | 'classic';

function descriptorArgs(call: NativeFdCall, variant: DescriptorVariant): Arg[] {
  return variant === 'native' ? call.args
    : call.args.map(([name, type]) => [name, type.replace('gemdos_fd_t', 'int16_t')]);
}

export function descriptorPrototype(call: NativeFdCall, variant: DescriptorVariant) {
  const name = variant === 'native' ? call.name : classicFdName(call);
  const args = descriptorArgs(call, variant).map(([name, type]) => type.endsWith('*') ? type + name : type + ' ' + name);
  return `long ${name}(${args.join(', ')});`;
}

export function nativeFdBinding(call: NativeFdCall, cpu: CPU, variant: DescriptorVariant = 'native'): Binding {
  const native = variant === 'native';
  const opcode = native ? call.native : call.legacy;
  const name = native ? call.name : classicFdName(call);
  const selector = fdHex(opcode);
  const scope = `pt/OS · ${cpu === 'arm' ? 'ARM' : cpu} · signed ${native ? 32 : 16}-bit descriptors`;
  const detail = `${name} uses opcode ${selector}.`;
  const parameters = descriptorArgs(call, variant);
  if (cpu === '68k') {
    let offset = 2;
    const args = parameters.map(([name, type]) => {
      const bytes = type === 'int16_t' ? 2 : 4;
      const field = { name, offset, bytes, detail: type };
      offset += bytes;
      return field;
    });
    return { status: 'implemented', scope, detail: `TRAP #1 returns a signed LONG in D0. ${detail}`,
      stack: { caption: `${native ? 'Native' : 'Classic'} caller stack at TRAP #1`, byteOrder: 'Big endian', alignment: 2, bytes: offset,
        fields: [{ name: 'Opcode', offset: 0, bytes: 2, detail: selector }, ...args] } };
  }
  const registers = cpu === 'arm' ? ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'] : ['RDI', 'RSI', 'RDX', 'R10', 'R8', 'R9'];
  return {
    status: 'implemented', scope,
    detail: `${cpu === 'arm' ? 'Enter with SVC #1.' : 'Enter with SYSCALL. RCX and R11 are clobbered.'} ${detail}`,
    x32Selector: cpu === 'x32' ? { trapClass: 1, functionNumber: opcode } : undefined,
    registers: [
      cpu === 'arm' ? ['R0', `${selector} on entry, signed LONG result on return`]
        : ['RAX', '64-bit selector on entry, sign-extended LONG result on return'],
      ...parameters.map(([name, type], index): Register => [registers[index], `${name} · ${type}`]),
    ],
  };
}
