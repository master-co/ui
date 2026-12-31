/**
 * Everything the audit finds and does not fail on, by what it is found on. A gap is a shortcoming of the library that
 * the accessibility report (/guide/accessibility) names under its criterion: closing one means taking it out of here
 * and out of the report. The rest is what a script cannot judge, each with the reason a person did.
 */
export interface Known { gap?: true, why: string }

const over = 'an image lies over the initials once it has loaded'

export const rules: Record<string, Known> = {
  'target-size .rating-input': { gap: true, why: 'stars stand 20px apart, 16px at the small size and 10px in halves' },
  'target-size .carousel-dot': { gap: true, why: 'dots stand 12px apart' },
  'target-size .coachmark-beacon': { why: 'the rule measures the 10px dot; its target is 24px, drawn by a pseudo-element' },
  'target-size .list-row': { why: 'the pinned row of the leaderboard covers a row that scrolls out from under it' },
  'aria-required-children .schedule-week': { why: 'each cell owns its events with aria-owns, which the rule does not follow; the accessibility tree holds them in their cells' },
  'aria-required-children .listbox': { why: 'a listbox with nothing to offer holds the line that says so' },
  'label-content-name-mismatch .btn': { why: 'the initials of an avatar, hidden from the name, stand for a picture and are not a label' },
  'label-content-name-mismatch .schedule-event': { why: 'a piece of an event that passes midnight writes its own hours, and its name begins with the title and says the whole event\'s' },
  'color-contrast .font-regular': { why: 'the value of a disabled slider' },
  'color-contrast .slider-mark': { why: 'the scale of a disabled slider' },
}

/** What only shows once something is open. */
export const opened: Record<string, Known> = {
  ...rules,
  'target-size .sortable-handle': { why: 'the rule measures the 16px grip; its target is 24px and more, drawn by a pseudo-element' },
}

export const text: Record<string, Known> = {
  '.wheel-option': { gap: true, why: 'a wheel fades the values away from its mark' },
  '.chart-value': { gap: true, why: 'the figure in a heatmap cell of a middle tone, where neither ink reads 4.5:1 (a figure wider than its bar is clipped away, and read here all the same)' },
  '.avatar-fallback': { why: over },
  '.list-end': { why: 'a row that scrolls under a pinned one' },
  '.sr-only@container(--2xl)': { why: 'words only heard at this width' },
  '.chart-tick': { why: 'a line of the grid passes behind the figure; the ground between is read at 5:1 and more' },
  '.font-regular': { why: 'the value of a disabled slider' },
  '.slider-mark': { why: 'the scale of a disabled slider' },
  '.input-group-field': { why: 'a formatted stepper draws its value over a field whose own words are clear' },
  '.schedule-time': { why: 'the hour of an event 15 minutes tall, cut by its edge; the event\'s name says it' },
  '.schedule-time time': { why: 'the hour of an event 15 minutes tall, cut by its edge; the event\'s name says it' },
  '.badge': { why: 'under the backdrop of an open dialog' },
}

export const targets: Record<string, Known> = {
  '.rating-input': rules['target-size .rating-input']!,
  '.carousel-dot': rules['target-size .carousel-dot']!,
  '.chart-point': { why: 'the arcs of a sunburst are as wide as their values: their size is what they say' },
  '.coachmark-beacon': { why: 'a 24px target that stands on the corner of the control it explains' },
}

const contour = 'a focused field darkens its contour to about 2:1 against its rest, with a halo and the caret'

export const focus: Record<string, Known> = {
  '.input': { gap: true, why: contour },
  '.input-group-field': { gap: true, why: contour },
  '.select': { gap: true, why: contour },
  '.otp-slot': { gap: true, why: contour },
  '.composer-field': { gap: true, why: contour },
  '.editor-document': { gap: true, why: contour },
  '.tiptap': { gap: true, why: contour },
  '.btn': { gap: true, why: 'a button the page lays over a dark picture has a ring of ink' },
  '.carousel': { why: 'the focus is on a marker the browser draws under the region, and its ring there' },
}
