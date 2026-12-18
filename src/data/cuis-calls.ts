type Parameter = [name: string, type: string, detail: string];

export interface CuisCall {
  name: `CUIS_${string}`;
  opcode: number;
  handler: string;
  title: string;
  parameters: Parameter[];
  result: string;
  detail?: string;
  modes?: [name: string, detail: string][];
  related?: CuisCall['name'][];
}

export interface CuisGroup {
  slug: string;
  title: string;
  description: string;
  calls: CuisCall[];
}

export const cuisPath = '/subsystems/cuis/';
export const cuisGroupPath = (slug: string) => `${cuisPath}${slug}/`;
export const cuisPollPath = `${cuisGroupPath('input')}pollable-endpoints/`;
export const retiredCuisSelectors = {
  CUIS_EVENT_WAIT: 20,
  CUIS_SESSION_DELAY: 24,
  CUIS_STREAM_WRITE: 30,
  CUIS_STREAM_READ: 31,
  CUIS_SESSION_WAIT: 32,
  CUIS_INPUT_RECT: 43,
  CUIS_INPUT_BUTTON: 44,
  CUIS_INPUT_RESULT: 45,
} as const;
export const cuisCallPath = (name: CuisCall['name']) => `/reference/${name.toLowerCase().replaceAll('_', '-')}/`;
export const cuisArguments = ['RDI', 'RSI', 'RDX', 'R10', 'R8', 'R9'];
export const cuisTransport = 'include/cuisbind.h';

export function cuisPrototype(call: CuisCall) {
  const parameters = call.parameters.map(([name, type]) => `${type}${type.endsWith('*') ? '' : ' '}${name}`);
  const args = parameters.length > 2 ? `\n    ${parameters.join(',\n    ')}\n` : parameters.join(', ') || 'void';
  return `LONG ${call.name.toLowerCase()}(${args});`;
}

export function cuisImplementation(call: CuisCall) {
  if (call.handler === 'keyboard_map_lookup' || call.handler === 'keyboard_repeat_config') return 'bios/ikbd.c';
  if (call.handler === 'cuis_child_receipt') return 'aes/cuis_process_receipt.c';
  return 'aes/cuis_session.c';
}

const session: Parameter = ['session', 'LONG', 'An endpoint handle owned by the calling process.'];
const defaultSession: Parameter = ['session', 'LONG', 'The calling process’s default endpoint handle.'];
const window: Parameter = ['window', 'LONG', 'An owned native window handle.'];
const peer: Parameter = ['peer', 'LONG', 'A live endpoint handle.'];
const x: Parameter = ['x', 'LONG', 'Horizontal screen coordinate, a sign-extended LONG.'];
const y: Parameter = ['y', 'LONG', 'Vertical screen coordinate, a sign-extended LONG.'];
const extent: Parameter[] = [['width', 'LONG', 'Positive width in pixels.'], ['height', 'LONG', 'Positive height in pixels.']];

const pointResult: Parameter[] = [
  ['x', 'LONG *', 'Output pointer to the horizontal coordinate.'],
  ['y', 'LONG *', 'Output pointer to the vertical coordinate.'],
];

export const cuisGroups: CuisGroup[] = [
  {
    slug: 'sessions', title: 'Sessions and discovery',
    description: 'Endpoint lifetime, client identity, labels and peer selection.',
    calls: [
      {
        name: 'CUIS_SESSION_START',
        opcode: 0,
        handler: 'cuis_endpoint_start',
        title: 'Open a CUIS endpoint',
        parameters: [
          ['flags', 'ULONG', '0 uses the default endpoint. CUIS_SESSION_NEW (1) creates an explicit endpoint. CUIS_SESSION_BE_WORDS (2) uses big-endian WORD messages. CUIS_SESSION_CONTEXT (4) claims the primary endpoint once, then creates distinct contexts. CUIS_SESSION_EXCHANGE (8) requires NEW and CONTEXT and creates a private reply endpoint.'],
          ['metadata', 'const CUIS_ENDPOINT_METADATA *', 'Optional initial record. Supply both CUIS_META_LABEL and CUIS_META_TAG or pass NULL.'],
        ],
        detail: 'Pass a 44-byte record with fields, tag, label_length and up to 32 label bytes. An exchange requires metadata with an empty label and zero tag. Its AES ID may be reused after retirement, so use the endpoint identity for a specific exchange.',
        result: 'A nonnegative endpoint handle, or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_SESSION_QUERY', opcode: 1, handler: 'cuis_service', title: 'Check an owned endpoint',
        parameters: [session],
        result: 'E_OK for a live endpoint owned by the caller, EACCDN if none matches, or EINVAL if the handle exceeds 0x7FFFFFFF.',
        related: ['CUIS_SESSION_START', 'CUIS_SESSION_END'],
      },
      {
        name: 'CUIS_SESSION_END', opcode: 2, handler: 'cuis_service', title: 'Retire an owned endpoint',
        parameters: [session],
        detail: 'Removes the endpoint and releases its GUI state. Other endpoints in the same process retain their own identities.',
        result: 'E_OK after retirement, EACCDN if the endpoint is absent or foreign, or EINVAL if the handle exceeds 0x7FFFFFFF.',
      },
      {
        name: 'CUIS_ENDPOINT_PUBLISH',
        opcode: 26,
        handler: 'cuis_endpoint_publish',
        title: 'Publish endpoint metadata',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['metadata', 'const CUIS_ENDPOINT_METADATA *', 'Four-byte-aligned 44-byte record. CUIS_META_LABEL (1) and CUIS_META_TAG (2) select fields.'],
        ],
        detail: 'A zero label length clears the label when that field is selected. The tag is opaque to the kernel.',
        result: 'E_OK or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_PEER_QUERY',
        opcode: 76,
        handler: 'cuis_peer_service',
        title: 'Read a peer metadata snapshot',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['query', 'UQUAD', 'Endpoint, client ID, label pointer or cursor as selected by key.'],
          ['key', 'ULONG', 'Select one lookup mode.'],
          ['output', 'CUIS_PEER_STATE *', 'Four-byte-aligned 60-byte snapshot.'],
          ['length', 'ULONG', 'Label bytes for BY_LABEL, otherwise zero.'],
        ],
        detail: 'The record has seven 32-bit fields: endpoint, client ID, low and high PROCESS number, tag, state and label length. The 32 label bytes start at offset 28. State bit CUIS_PEER_MESSAGE_SOCKET (8) indicates a registered AES mailbox.',
        modes: [
          ['BY_ENDPOINT (0)', 'Query an endpoint handle.'],
          ['BY_ID (1)', 'Query a GUI client ID from 1 to 32767.'],
          ['BACKGROUND (2)', 'Pass zero in query.'],
          ['ACTIVE (3)', 'Pass zero in query.'],
          ['BY_LABEL (4)', 'Supply the label pointer and byte length.'],
          ['AFTER (5)', 'Return the next live endpoint. Start with a sign-extended −1.'],
          ['LATEST (6)', 'Pass zero in query. Return the upper endpoint bound for enumeration.'],
        ],
        result: 'E_OK after copyout, EFILNF when the peer is absent, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_PEER_RAISE', opcode: 78, handler: 'cuis_peer_service', title: 'Bring a peer to the foreground',
        parameters: [session, peer],
        detail: 'Raises the peer’s windows together, preserving their internal order. A peer with no visible windows can receive windowless focus.',
        result: 'E_OK, EFILNF if the peer is absent, EAGAIN if a display owner or input capture blocks the transfer, or another negative GEMDOS error.',
      },
    ],
  },
  {
    slug: 'windows', title: 'Windows and stacking',
    description: 'Window lifetime, geometry, visibility, stacking and clipping.',
    calls: [
      {
        name: 'CUIS_WINDOW_CREATE',
        opcode: 3,
        handler: 'cuis_window_service',
        title: 'Allocate a hidden native window',
        parameters: [
          ['x', 'LONG', 'Signed x origin.'],
          ['y', 'LONG', 'Signed y origin.'],
          ['width', 'LONG', 'Positive width.'],
          ['height', 'LONG', 'Positive height.'],
          ['frame', 'CUIS_WINDOW_FRAME *', 'Optional four-byte-aligned frame record.'],
        ],
        detail: 'A 20-byte frame supplies two outsets, four content insets, two corner dimensions, flags and a zero identifier. All fields are WORDs. CUIS_WINDOW_ACTIVATE requests managed activation. CUIS_WINDOW_OVERLAY creates a temporary layer above normal windows and excludes it from focus and input routing. The kernel writes the public identifier at byte offset 18 before publishing the allocation.',
        result: 'A nonnegative window handle or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_CONFIGURE', opcode: 4, handler: 'cuis_window_service', title: 'Change window geometry',
        parameters: [window, x, y, ...extent],
        detail: 'The bounds including visual outsets must fit signed LONG coordinates. A change to a visible window updates damage and pointer routing.',
        result: 'E_OK on success or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_MOVE_PREVIEW', opcode: 100, handler: 'cuis_window_service',
        title: 'Preview an opaque window move',
        parameters: [window, x, y, ['state', 'ULONG', 'CUIS_MOVE_CANCEL (0), CUIS_MOVE_DRAG (1), or CUIS_MOVE_RELEASE (2).']],
        detail: 'Requires CONF_WITH_AES_OPAQUE_MOVES. Drag requires display ownership, pointer capture for the move gesture, and complete retained backing for the scene. The preview uses 70% opacity while dragging. Release holds the proposed position at full opacity until the application commits it, the next pointer press, or a one-second timeout. The call leaves logical window geometry to CUIS_WINDOW_CONFIGURE.',
        result: 'E_OK on success, EACCDN for missing ownership or unavailable backing, EAGAIN for a foreign display owner, EINVAL for invalid geometry or state, or EINVFN when disabled.',
        related: ['CUIS_WINDOW_CONFIGURE', 'CUIS_WINDOW_SURFACE'],
      },
      {
        name: 'CUIS_WINDOW_DESTROY', opcode: 5, handler: 'cuis_window_service', title: 'Release a native window',
        parameters: [window],
        detail: 'Removes the window from display and input routing, discards its clipping snapshots and releases the handle.',
        result: 'E_OK on success or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_SHOW', opcode: 6, handler: 'cuis_window_service', title: 'Show a window at the front of the stack',
        parameters: [window],
        detail: 'A newly shown window receives focus if its managed activation policy is enabled. An already visible window is left at its current position.',
        result: 'E_OK on success or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_HIDE', opcode: 7, handler: 'cuis_window_service', title: 'Remove a window from the visible stack',
        parameters: [window],
        detail: 'Keeps the window allocated for a subsequent show operation.',
        result: 'E_OK on success or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_RAISE', opcode: 8, handler: 'cuis_window_service', title: 'Move a visible window to the front',
        parameters: [window],
        detail: 'Clears a pending activation notice and updates focus for a managed window.',
        result: 'E_OK on success, EINVAL for a hidden window, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_LOWER', opcode: 9, handler: 'cuis_window_service', title: 'Move a visible window to the back',
        parameters: [window],
        detail: 'If the managed window held focus, the front window takes focus after the move.',
        result: 'E_OK on success, EINVAL for a hidden window, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_PRESENT', opcode: 102, handler: 'cuis_window_service',
        title: 'Stack a managed window with an explicit focus policy',
        parameters: [window, ['operation', 'ULONG', 'CUIS_WINDOW_SHOW (6), CUIS_WINDOW_RAISE (8) or CUIS_WINDOW_LOWER (9).'],
          ['policy', 'ULONG', 'CUIS_WINDOW_NO_ACTIVATE (1), or CUIS_WINDOW_ACTIVATE_IF_FOCUSED (2) for show and raise.']],
        detail: 'Pass zero in unused slots. A visible inactive window can still request activation on click. ACTIVATE_IF_FOCUSED may give focus to the window within the already active session.',
        result: 'E_OK on success or a negative GEMDOS error. EINVAL covers invalid policies and unmanaged windows.',
        related: ['CUIS_WINDOW_SHOW', 'CUIS_WINDOW_RAISE', 'CUIS_WINDOW_LOWER', 'CUIS_FOCUS_QUERY'],
      },
      {
        name: 'CUIS_FOCUS_QUERY', opcode: 15, handler: 'cuis_window_service', title: 'Check whether a window has focus',
        parameters: [window],
        result: '1 for the focused window, 0 for another owned window, or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_REGION_INFO',
        opcode: 36,
        handler: 'cuis_region_info',
        title: 'Read a clipped window or background rectangle',
        parameters: [
          ['window', 'ULONG', 'Owned window handle or CUIS_REGION_BACKGROUND (0x80000000).'],
          ['index', 'ULONG', 'Zero-based rectangle index.'],
          ['output', 'CUIS_RECT *', 'Output at four-byte alignment. Four signed LONGs: x, y, width, height.'],
        ],
        detail: 'Hold CUIS_DISPLAY_LOCK to stabilize enumeration.',
        result: '1 for a rectangle, 0 at the end, or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_INFO',
        opcode: 42,
        handler: 'cuis_window_info',
        title: 'Read global window metadata',
        parameters: [
          ['id', 'LONG', 'Public window ID.'],
          ['output', 'CUIS_WINDOW_STATE *', 'Four-byte-aligned output with four LONGs: owner, visible, above and below.'],
        ],
        detail: 'Stack neighbors are zero for hidden windows and at either end of the visible stack.',
        result: 'E_OK or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_AT', opcode: 59, handler: 'cuis_window_at', title: 'Find the visible window at a screen point',
        parameters: [x, y],
        detail: 'Uses the window bounds for hit testing. A registered caller can query windows owned by peers.',
        result: 'A window ID, 0 if no window contains the point, or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOWS_RESET', opcode: 63, handler: 'cuis_windows_reset', title: 'Reset the default endpoint’s window state',
        parameters: [defaultSession, ['head', 'UQUAD', 'Zero, or the exact shutdown-request serial at the head of the AES mailbox.']],
        detail: 'Destroys the caller’s windows and releases associated grabs and display coordination. The endpoint and peer windows stay available.',
        result: 'E_OK on success or a negative GEMDOS error.',
      },
    ],
  },
  {
    slug: 'input', title: 'Input and waits',
    description: 'Pollable endpoints, input routing, click intervals, and pointer or keyboard ownership.',
    calls: [
      {
        name: 'CUIS_KEY_REPEAT_CONFIG', opcode: 101, handler: 'keyboard_repeat_config',
        title: 'Read the keyboard repeat timing',
        parameters: [],
        detail: 'The result uses the Kbrate delay and repeat bytes in 50 Hz units. Use the focused keyboard stream for keys and apply repeat timing in userspace.',
        result: 'Zero if repeat is disabled, otherwise the zero-extended Kbrate word.',
        related: ['CUIS_KEYMAP_LOOKUP'],
      },
      {
        name: 'CUIS_ENDPOINT_FD', opcode: 97, handler: 'cuis_endpoint_fd', title: 'Manage the wait descriptor or AES mailbox',
        parameters: [session, ['action', 'ULONG', 'Select a wait descriptor or mailbox operation.'],
          ['binding', 'UQUAD *', 'Optional binding output for CUIS_FD_MESSAGE. Otherwise pass NULL.']],
        detail: 'Each endpoint has its own PROCESS-local descriptor. It cannot be duplicated or used as an Fforce source. Child snapshots omit it. Fclose, image replacement or PROCESS exit release it. If the endpoint retires while its descriptor remains open, the descriptor reports POLLHUP.',
        modes: [
          ['CUIS_FD_ACQUIRE (0)', 'Return the existing live descriptor or acquire a new one for this endpoint.'],
          ['CUIS_FD_RELEASE (1)', 'Close the exact wait descriptor binding. Return E_OK if this endpoint has no wait descriptor.'],
          ['CUIS_FD_MESSAGE (2)', 'Acquire the AES mailbox descriptor and optionally write its 64-bit binding.'],
          ['CUIS_FD_RECEIVER (3)', 'Claim mailbox read ownership for the calling thread and return the descriptor without consuming a record.'],
        ],
        result: 'A nonnegative descriptor on acquire, E_OK on release, or a negative GEMDOS error. EACCDN indicates an absent or foreign endpoint, EIHNDL a stale binding, and EINVAL an invalid handle or action.',
        related: ['CUIS_SESSION_START', 'CUIS_SESSION_END', 'CUIS_INPUT_STATE'],
      },
      {
        name: 'CUIS_INPUT_STATE', opcode: 33, handler: 'cuis_state_service', title: 'Sample the current pointer and modifier state',
        parameters: [defaultSession, ...pointResult, ['buttons', 'ULONG *', 'Output pointer to a 32-bit button mask.'],
          ['modifiers', 'ULONG *', 'Output pointer to a 32-bit modifier mask.']],
        detail: 'Reports a snapshot of the current state. It does not consume an input event.',
        result: 'E_OK after copyout or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_INPUT_INTERVAL', opcode: 46, handler: 'cuis_input_interval', title: 'Read or set the click interval',
        parameters: [defaultSession, ['milliseconds', 'ULONG', 'New interval from 1 to 5000 ms when setting.'],
          ['set', 'ULONG', '0 to query or 1 to set.'],
          ['reserved1', 'UQUAD', 'Pass zero.'], ['reserved2', 'UQUAD', 'Pass zero.'], ['reserved3', 'UQUAD', 'Pass zero.']],
        detail: 'The interval is global. libaes maps the public GEM double-click rate to an interval.',
        result: 'The resulting interval in milliseconds or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_MOUSE_LOCK', opcode: 47, handler: 'cuis_mouse_lock', title: 'Acquire or release a modal mouse grab',
        parameters: [defaultSession, ['acquire', 'ULONG', '0 releases, 1 acquires or nests, and CUIS_MOUSE_FRESH (2) starts an isolated grab.'],
          ['block', 'ULONG', '0 polls, 1 waits for availability. Use 0 for release.']],
        detail: 'A fresh grab is refused if the caller already holds the mouse. CUIS routes pointer input to the grab owner until its last release.',
        result: 'E_OK, EAGAIN if a nonblocking acquire would wait, EACCDN if the mouse owner must defer behind a foreign display owner, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_KEYBOARD_LOCK', opcode: 48, handler: 'cuis_keyboard_lock', title: 'Acquire or release a modal keyboard grab',
        parameters: [defaultSession, ['acquire', 'ULONG', '1 acquires or nests. 0 releases one level.']],
        detail: 'The caller must hold the display and mouse locks. The first acquisition starts a fresh keyboard queue.',
        result: 'E_OK on success, EACCDN if the required ownership is missing, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_CONTROL_READ', opcode: 56, handler: 'cuis_control_service', title: 'Read one queued window control event',
        parameters: [window, ...pointResult, ['buttons', 'ULONG *', 'Output pointer to the 32-bit button mask.'],
          ['changed', 'ULONG *', 'Output pointer to the 32-bit control state.']],
        detail: 'The window receives control input while visible, frontmost and focused. The call consumes an event only after successful copyout.',
        result: '1 for a copied event, 0 when no event can be read, ERANGE for a queued overflow report, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_POINTER_STYLE', opcode: 58, handler: 'cuis_pointer_style', title: 'Set an endpoint’s mouse pointer style',
        parameters: [defaultSession, ['form', 'const MFORM *', 'Pointer to a readable MFORM cursor descriptor.'],
          ['hide_depth', 'ULONG', 'Pointer hide depth from 0 to 32767. Zero requests visibility.']],
        detail: 'Copies the cursor form into kernel state. The display uses the style of the endpoint selected by current pointer routing.',
        result: 'E_OK on success or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_POINTER_UPDATE', opcode: 99, handler: 'cuis_pointer_update', title: 'Update the routed pointer form or visibility',
        parameters: [defaultSession, ['operation', 'ULONG', 'One of the four pointer operations.'],
          ['form', 'const MFORM *', 'Readable cursor descriptor for CUIS_POINTER_FORM. Pass NULL for all other operations.']],
        detail: 'The active pointer follows input routing. The hide count is per endpoint and can nest up to 32767.',
        modes: [
          ['CUIS_POINTER_FORM (0)', 'Copy the cursor form into the endpoint and preserve its hide depth.'],
          ['CUIS_POINTER_HIDE (1)', 'Increase the hide depth.'],
          ['CUIS_POINTER_SHOW (2)', 'Decrease a positive hide depth by one.'],
          ['CUIS_POINTER_SHOW_RESET (3)', 'Reset the hide depth to zero.'],
        ],
        result: 'E_OK, ERANGE for hide-depth overflow, or another negative GEMDOS error.',
        related: ['CUIS_POINTER_STYLE'],
      },
      {
        name: 'CUIS_KEYMAP_LOOKUP', opcode: 71, handler: 'keyboard_map_lookup', title: 'Read a byte from an active keyboard map',
        parameters: [['scancode', 'ULONG', 'Scan code from 0 to 127.'], ['table', 'ULONG', '0 for normal, 1 for shifted, 2 for caps lock.']],
        detail: 'Returns the lookup byte directly. This allows separate-address-space callers to look up a key without obtaining a kernel pointer.',
        result: 'The unsigned map byte, EINVAL for an invalid selector or scan code, or EINVFN if the map is unavailable.',
      },
    ],
  },
  {
    slug: 'display', title: 'Display and surfaces',
    description: 'Display updates, shared surfaces, the desktop background and screen metrics.',
    calls: [
      {
        name: 'CUIS_DISPLAY_LOCK', opcode: 35, handler: 'cuis_display_lock', title: 'Acquire or release display update ownership',
        parameters: [defaultSession, ['acquire', 'ULONG', '1 acquires or nests. 0 releases one level.'], ['block', 'ULONG', '0 polls, 1 waits, 2 (CUIS_DISPLAY_TRY_REDRAW) probes with lock-order conflict reporting. Use 0 for release.']],
        detail: 'The final release clears clipping snapshots and ends any staged surface paint for the owner. A mouse owner cannot block behind a foreign display owner.',
        result: 'E_OK, EAGAIN if a nonblocking acquire would wait, EACCDN if the mouse owner must defer behind a foreign display owner, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_DISPLAY_REDRAW', opcode: 49, handler: 'cuis_display_redraw', title: 'Mark a screen rectangle for redraw',
        parameters: [defaultSession, x, y, ['width', 'LONG', 'Width from 0 to 32767.'], ['height', 'LONG', 'Height from 0 to 32767.']],
        detail: 'The caller must own the display lock. CUIS marks intersecting visible windows and the background as dirty. An empty rectangle has no effect.',
        result: 'E_OK on success or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_SURFACE_STATUS',
        opcode: 51,
        handler: 'cuis_surface_service',
        title: 'Read or claim menu surface work',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['action', 'ULONG', 'CUIS_SURFACE_PEEK (0), CUIS_SURFACE_CLAIM (1) or CUIS_SURFACE_SETTLE (2).'],
          ['detail', 'UQUAD', 'Zero for peek and claim. Settle supplies 1 for success or 0 to restore the pending work.'],
        ],
        detail: 'The status bits represent the owned, dirty and pointer states. The painter claims pending work and settles it when done.',
        result: 'A status mask or E_OK on success, or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_SURFACE_BEGIN',
        opcode: 53,
        handler: 'cuis_surface_service',
        title: 'Stage a menu surface height',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['height', 'ULONG', 'Candidate height below the display height, or zero to remove it.'],
          ['reserved', 'ULONG', 'Pass zero.'],
        ],
        detail: 'The calling thread must own the display lock. The old height stays visible until commit.',
        result: 'A positive staging ticket or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_SURFACE_END',
        opcode: 54,
        handler: 'cuis_surface_service',
        title: 'Commit or cancel a menu surface change',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['ticket', 'ULONG', 'Ticket returned by CUIS_SURFACE_BEGIN.'],
          ['commit', 'ULONG', '1 commits, 0 cancels.'],
        ],
        detail: 'The display owner, submitting thread and ticket must match.',
        result: 'E_OK or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_BACKGROUND', opcode: 60, handler: 'cuis_background', title: 'Manage the desktop background surface',
        parameters: [defaultSession, ['action', 'ULONG', 'Select an operation below.']],
        modes: [
          ['0', 'Unregister this endpoint’s background.'],
          ['1', 'Register and select this endpoint’s background.'],
          ['2', 'Query status. Bit 0 means this endpoint is selected and bit 1 means its background is dirty.'],
          ['3', 'Clear the selected background’s dirty flag.'],
          ['4', 'Mark the selected background dirty.'],
        ],
        detail: 'Changes require display ownership. The query can run without the display lock.',
        result: 'The status mask for action 2, E_OK on a successful change, or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_DISPLAY_INFO',
        opcode: 62,
        handler: 'cuis_display_info',
        title: 'Read display and visible stack metadata',
        parameters: [
          ['output', 'CUIS_DISPLAY_STATE *', 'Four-byte-aligned 32-byte output. Width, height, menu height, background, first window, first owner, next window and last window.'],
        ],
        detail: 'Requires a registered caller and returns one coherent snapshot.',
        result: 'E_OK or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_WINDOW_SURFACE',
        opcode: 98,
        handler: 'cuis_window_service',
        title: 'Bind a CDIS surface to a window, background or menu bar',
        parameters: [
          ['window', 'ULONG', 'Owned native window handle, CUIS_REGION_BACKGROUND (0x80000000), or CUIS_REGION_MENU_BAR (0x80000001).'],
          ['fd', 'ULONG', 'CDIS surface fd. CUIS_SURFACE_DETACH (0xFFFFFFFF) detaches a window or background surface.'],
          ['x', 'ULONG', 'Horizontal backing offset within the window, in pixels.'],
          ['y', 'ULONG', 'Vertical backing offset within the window, in pixels.'],
          ['options', 'ULONG', '0 for an ordinary bind, CUIS_SURFACE_DRAWN (1) for complete backing, or CUIS_SURFACE_PARTIAL (2) for clipped or incomplete backing.'],
        ],
        detail: 'Requires CONF_WITH_CDIS_SURFACES. The offsets must be zero for overlay windows, the menu bar, the background and detach. Menu-bar binding requires an active menu paint transaction on the calling thread. Binding retains the file description, and replacement acquires the new surface before releasing the old one.',
        result: 'E_OK or a negative GEMDOS error.',
      },
    ],
  },
  {
    slug: 'messages', title: 'Messages and notifications',
    description: 'Window notices and child completion records delivered through the AES mailbox.',
    calls: [
      {
        name: 'CUIS_NOTICE_PEEK',
        opcode: 39,
        handler: 'cuis_notice_service',
        title: 'Inspect a pending window notice',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['output', 'CUIS_NOTICE_STATE *', '16-byte record: window handle, public identifier and 64-bit notice sequence.'],
        ],
        result: '1 for redraw, 2 for activation, 0 for no notice, or a negative GEMDOS error.',
      },
      {
        name: 'CUIS_NOTICE_PUBLISH',
        opcode: 40,
        handler: 'cuis_notice_service',
        title: 'Publish the message for an exact window notice',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['window', 'LONG', 'Owned window handle.'],
          ['kind', 'ULONG', 'Redraw (1) or activate (2).'],
          ['sequence', 'UQUAD', 'Sequence returned by CUIS_NOTICE_PEEK.'],
          ['message', 'const WORD *', 'Eight native-order GEM words.'],
          ['length', 'ULONG', 'Pass 16 bytes.'],
        ],
        detail: 'Publishes a canonical GEM message to the endpoint’s AES socket, then clears the specific notice. A retry preserves the notice until publication succeeds.',
        result: 'E_OK, E_CHNG if the sequence changed, EAGAIN for a full queue, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_CHILD_RECEIPT',
        opcode: 94,
        handler: 'cuis_child_receipt',
        title: 'Route native process completion to an endpoint',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['action', 'ULONG', 'Reservation, finish, snapshot or publication.'],
          ['a', 'UQUAD', 'Flags, process fd or record address.'],
          ['b', 'UQUAD', 'Record size or zero.'],
          ['reserved1', 'UQUAD', 'Pass zero.'],
          ['reserved2', 'UQUAD', 'Pass zero.'],
        ],
        detail: 'Libaes uses this protocol around typed GEMDOS launch. A CUIS_PROCESS_RECEIPT has 48 bytes and contains the generation and a 32-byte PROCESS_COMPLETION snapshot.',
        modes: [
          ['RESERVE_FD (5)', 'Use a for OBSERVE (1), CONSOLE (2) or both. Pass zero for b and both reserved arguments.'],
          ['FINISH_LAUNCH (6)', 'Use a for the reservation fd. Pass zero for b and both reserved arguments.'],
          ['NEXT_COMPLETION (7)', 'Use a and b for the output and size 48. Pass zero for both reserved arguments.'],
          ['FLUSH (9)', 'Pass zero in all four action arguments. The kernel publishes pending authenticated CH_EXIT records to the AES mailbox.'],
        ],
        result: 'A process descriptor for reservation, 1 or 0 for the next-completion query, E_OK for other successful operations, or a negative GEMDOS error.',
      },
    ],
  },
  {
    slug: 'state', title: 'Shared state and directory entries',
    description: 'Opaque endpoint-owned entries and exact owner snapshots.',
    calls: [
      {
        name: 'CUIS_ENTRY_PUBLISH',
        opcode: 72,
        handler: 'cuis_entry_service',
        title: 'Publish an endpoint-owned entry',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['limit', 'ULONG', 'Search slots 0 through limit−1, up to 64.'],
          ['reserved', 'ULONG', 'Pass zero.'],
          ['address', 'const void *', 'Opaque entry data.'],
          ['bytes', 'ULONG', '1 through 128.'],
        ],
        result: 'The first free slot, EAGAIN when the range is full, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_ENTRY_INFO',
        opcode: 74,
        handler: 'cuis_entry_service',
        title: 'Read an endpoint-owned entry with its owner',
        parameters: [
          ['session', 'LONG', 'An endpoint owned by the caller.'],
          ['slot', 'ULONG', 'Directory slot from 0 to 63.'],
          ['reserved', 'ULONG', 'Pass zero.'],
          ['output', 'CUIS_ENTRY_STATE *', 'Four-byte-aligned 136-byte record.'],
          ['reserved2', 'ULONG', 'Pass zero.'],
        ],
        detail: 'The output contains the owning endpoint and byte count as LONGs, followed by up to 128 opaque bytes.',
        result: 'E_OK, EFILNF for an empty slot, or another negative GEMDOS error.',
      },
    ],
  },
  {
    slug: 'coordination', title: 'Endpoint coordination',
    description: 'Endpoint barriers and coordinated shutdown records.',
    calls: [
      {
        name: 'CUIS_ENDPOINT_BARRIER', opcode: 95, handler: 'cuis_endpoint_barrier', title: 'Freeze or reopen endpoint registration',
        parameters: [session, ['action', 'ULONG', 'CUIS_BARRIER_ACQUIRE (0), CUIS_BARRIER_RELEASE (1), or CUIS_BARRIER_ACQUIRE_WORDS (2) for typed coordinator payloads.'],
          ['token', 'ULONG', 'Zero for acquire. Pass the generation returned by acquire when releasing.']],
        detail: 'Acquire fixes the set of existing peer endpoints for batch delivery. Release requires the exact owner and generation. Retirement of the owner releases the barrier.',
        result: 'A positive generation on acquire, E_OK on release, EAGAIN when a barrier or GUI operation blocks acquisition, or another negative GEMDOS error.',
      },
      {
        name: 'CUIS_SHUTDOWN_BATCH', opcode: 96, handler: 'cuis_shutdown_batch', title: 'Stage and deliver a coordinated shutdown batch',
        parameters: [session, ['command', 'UQUAD', '64-bit CUIS_BATCH_COMMAND value. Bits 63–32 select the operation. Bits 31–0 carry the barrier generation or zero for QUERY.'],
          ['a', 'UQUAD', 'First mode-specific argument.'], ['b', 'UQUAD', 'Second mode-specific argument.'],
          ['c', 'UQUAD', 'Third mode-specific argument.'], ['d', 'UQUAD', 'Fourth mode-specific argument.']],
        detail: 'Payloads carry up to 128 bytes. With CUIS_BARRIER_ACQUIRE_WORDS, staged requests and coordinator results contain native-order 16-bit words. The kernel publishes shutdown records to the AES mailbox, authenticates lifecycle records and tracks consumption. Participant refusals remain opaque. CUIS_READY_BATCH signals batch work.',
        modes: [
          ['CUIS_BATCH_STAGE (0)', '(peer, address, bytes, wait_for_retirement) stages a request for a peer captured by the barrier.'],
          ['CUIS_BATCH_SEAL (1)', '(result_bytes, reply_publish_bytes, 0, 0) validates staged requests and makes them available. A zero reply_publish_bytes uses the actual reply size.'],
          ['CUIS_BATCH_QUERY (2)', 'Use token zero and (address, 0, 0, 0). The 32-byte output contains the token, work, phase, request offset and length, and result token, offset and length.'],
          ['CUIS_BATCH_READ (3)', '(address, capacity, 0, 0) reads the staged request or opaque reply.'],
          ['CUIS_BATCH_PUBLISH (4)', 'A receiving endpoint passes four zeros to append its request. The owner passes (address, bytes, release_barrier, expected_work), with expected_work set to CUIS_BATCH_DRAINED or CUIS_BATCH_REPLY.'],
          ['CUIS_BATCH_SETTLE (5)', 'Four zeros acknowledge a consumed request that can be accepted without retirement. (address, bytes, consumed_bytes, 0) records an opaque reply.'],
        ],
        result: 'E_OK for QUERY, a byte count for READ, E_OK for state changes, or a negative GEMDOS error. EAGAIN signals pending work, changed state or insufficient mailbox space.',
      },
    ],
  },
];

export const relocatedCuisCalls = {
  'cuis-stream-write': '/subsystems/aes/native-messaging/',
  'cuis-stream-read': '/subsystems/aes/native-messaging/',
  'cuis-stream-receipt': '/reference/cuis-child-receipt/',
  'cuis-stream-batch': '/reference/cuis-shutdown-batch/',
  'cuis-session-label': '/reference/cuis-endpoint-publish/',
  'cuis-label-find': '/reference/cuis-peer-query/',
  'cuis-peer-next': '/reference/cuis-peer-query/',
  'cuis-session-tag': '/reference/cuis-endpoint-publish/',
  'cuis-window-identify': '/reference/cuis-window-create/',
  'cuis-window-outset': '/reference/cuis-window-create/',
  'cuis-window-policy': '/reference/cuis-window-create/',
  'cuis-window-content': '/reference/cuis-window-create/',
  'cuis-window-corner': '/reference/cuis-window-create/',
  'cuis-stack-query': '/reference/cuis-display-info/',
  'cuis-window-region': '/reference/cuis-region-info/',
  'cuis-background-region': '/reference/cuis-region-info/',
  'cuis-surface-register': '/reference/cuis-surface-begin/',
  'cuis-stream-peek': '/subsystems/cuis/input/pollable-endpoints/#stream',
  'cuis-stream-pending': '/subsystems/cuis/input/pollable-endpoints/#stream',
  'cuis-setting': '/subsystems/gemdos/directory-functions/volume-mounts-and-ramfs/#ramfs',
  'cuis-context': '/subsystems/gemdos/directory-functions/volume-mounts-and-ramfs/#ramfs',
  'cuis-entry-owner': '/reference/cuis-entry-info/',
  'cuis-entry-read': '/reference/cuis-entry-info/',
  'cuis-launch-attach': '/reference/pexecve/'
};
