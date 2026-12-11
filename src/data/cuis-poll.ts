type Field = [name: string, offset: number, bytes: number, detail: string];

function layout(caption: string, bytes: number, alignment: number, fields: Field[]) {
  return {
    caption, bytes, alignment,
    fields: fields.map(([name, offset, bytes, detail]) => ({ name, offset, bytes, detail })),
  };
}

export const cuisPollLayouts = [
  layout('CUIS_POLL_REQUEST', 184, 8, [
    ['generation', 0, 8, 'Zero on input. The output identifies the new registration.'],
    ['size', 8, 4, 'Set to 184.'],
    ['events', 12, 4, 'Nonzero CUIS_READY_* interest mask.'],
    ['milliseconds', 16, 4, 'Unsigned AES timer interval in milliseconds.'],
    ['minimum', 20, 4, 'Stream threshold from 1 to 32767 bytes for CUIS_READY_STREAM.'],
    ['window', 24, 4, 'Exact owned visible window handle when window_events is nonzero. Otherwise zero.'],
    ['window_events', 28, 4, 'Optional CUIS_EVENT_* window mask. Use CUIS_READY_CONTROL with an optional timer in events.'],
    ['button_mask', 32, 4, 'Unsigned 16-bit mask of buttons to examine.'],
    ['button_state', 36, 4, 'Unsigned 16-bit state to compare.'],
    ['clicks', 40, 4, 'Click threshold from 0 to 255.'],
    ['invert', 44, 4, 'Zero for equality, one for inequality.'],
    ['rect[2]', 48, 40, 'Two CUIS_POLL_RECT records, selected by CUIS_READY_RECT1 and CUIS_READY_RECT2.'],
    ['observer_count', 88, 4, 'Reserved. Set zero for endpoint process receipts.'],
    ['observers[16]', 92, 64, 'Reserved entries. Set zero.'],
    ['flags', 156, 4, 'CUIS_POLL_ABSOLUTE_TIMER (1) requires CUIS_READY_TIMER. CUIS_POLL_REDRAW_DISPLAY (2) requires CUIS_READY_DISPLAY and also wakes when mouse ownership would make waiting unsafe.'],
    ['timer_start', 160, 4, 'Low 31 bits of the original 200 Hz tick for an absolute timer. Otherwise zero.'],
    ['initial_events', 164, 4, 'Zero on input. Returns the current level without consuming input.'],
    ['binding', 168, 8, 'Returns the exact GEMDOS descriptor binding token.'],
    ['session', 176, 4, 'Expected endpoint handle plus one, or zero to omit the check.'],
    ['reserved', 180, 4, 'Pass zero.'],
  ]),
  layout('CUIS_POLL_RECT', 20, 4, [
    ['x', 0, 4, 'Signed left coordinate in pixels.'],
    ['y', 4, 4, 'Signed top coordinate in pixels.'],
    ['width', 8, 4, 'Signed width in pixels.'],
    ['height', 12, 4, 'Signed height in pixels.'],
    ['leave', 16, 4, 'Zero selects inside the rectangle, one selects outside.'],
  ]),
  layout('CUIS_POLL_RESULT', 40, 8, [
    ['generation', 0, 8, 'Registration whose result was committed.'],
    ['events', 8, 4, 'Mask of ready CUIS sources returned together.'],
    ['key', 12, 4, 'Native BIOS key value for CUIS_READY_KEY. Otherwise zero.'],
    ['x', 16, 4, 'Signed pointer x coordinate.'],
    ['y', 20, 4, 'Signed pointer y coordinate.'],
    ['buttons', 24, 4, 'Pointer button mask.'],
    ['modifiers', 28, 4, 'Keyboard modifier mask.'],
    ['clicks', 32, 4, 'Satisfied click count for CUIS_READY_BUTTON. Otherwise zero.'],
    ['reserved', 36, 4, 'Zero.'],
  ]),
  layout('CUIS_POLL_COMMIT', 16, 8, [
    ['generation', 0, 8, 'Exact nonzero registration token returned by CUIS_FD_ARM.'],
    ['output', 8, 8, 'Zero-extended 32-bit user pointer to a writable CUIS_POLL_RESULT.'],
  ]),
  layout('CUIS_STREAM_REQUEST', 40, 8, [
    ['expected_head', 0, 8, 'Zero, or the exact head returned by a snapshot.'],
    ['buffer', 8, 8, 'User address of the byte buffer.'],
    ['output', 16, 8, 'User address of a CUIS_STREAM_STATE.'],
    ['length', 24, 4, 'Exact byte count. Zero requests queue state only.'],
    ['session', 28, 4, 'Expected endpoint handle plus one.'],
    ['flags', 32, 4, 'CUIS_STREAM_SNAPSHOT (1) leaves bytes queued.'],
    ['reserved', 36, 4, 'Set zero.'],
  ]),
  layout('CUIS_STREAM_STATE', 32, 8, [
    ['head', 0, 8, 'Exact queue head for a later consume.'],
    ['queued', 8, 4, 'Queue size before the operation.'],
    ['sender', 12, 4, 'Authenticated sender when available.'],
    ['batch', 16, 4, 'Batch provenance.'],
    ['batch_offset', 20, 4, 'Offset within the batch.'],
    ['flags', 24, 4, 'Own receipt, batch result and complete result flags.'],
    ['reserved', 28, 4, 'Reserved.'],
  ]),
];

export const cuisPollCommands = [
  { name: 'CUIS_FD_ARM', value: 0x4350, detail: 'Read and write a CUIS_POLL_REQUEST. Returns E_OK with generation, binding and initial_events filled in.' },
  { name: 'CUIS_FD_DISARM', value: 0x4351, detail: 'Pass a pointer to the 64-bit generation. Removes a matching registration owned by this THREAD. An absent generation is a no-op.' },
  { name: 'CUIS_FD_CLOCK', value: 0x4352, detail: 'Write the low 31 bits of the current 200 Hz tick to a 32-bit output.' },
  { name: 'CUIS_FD_STREAM', value: 0x4354, detail: 'Read an exact stream range or snapshot state. Pass CUIS_STREAM_REQUEST.' },
  { name: 'CUIS_FD_COMMIT', value: 0x4353, detail: 'Read a CUIS_POLL_COMMIT. Copy and consume the exact registration’s result. Returns 40 bytes on success.' },
];

export const cuisReadyEvents = [
  ['CUIS_READY_STREAM', 1, 'Stream byte threshold.'],
  ['CUIS_READY_TIMER', 2, 'Timer deadline.'],
  ['CUIS_READY_NOTICE', 4, 'Endpoint notice.'],
  ['CUIS_READY_KEY', 8, 'Keyboard input.'],
  ['CUIS_READY_BUTTON', 16, 'Button or click predicate.'],
  ['CUIS_READY_RECT1', 32, 'First pointer rectangle predicate.'],
  ['CUIS_READY_RECT2', 64, 'Second pointer rectangle predicate.'],
  ['CUIS_READY_SURFACE', 128, 'Surface work.'],
  ['CUIS_READY_DISPLAY', 256, 'Display availability.'],
  ['CUIS_READY_CONTROL', 512, 'Control or selected window event.'],
  ['CUIS_READY_SERVICE', 1024, 'Internal service deadline.'],
  ['CUIS_READY_CHILD', 2048, 'Terminal or abandoned PROCESS observation.'],
  ['CUIS_READY_BATCH', 4096, 'Batch readiness.'],
] as const;
