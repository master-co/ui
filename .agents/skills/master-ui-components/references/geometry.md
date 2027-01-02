# Sizes and geometry

## Control scale

| Size | Height | Inline padding | Label | Icon | Radius |
| --- | --- | --- | --- | --- | --- |
| `btn-2xs` | 24px (`--height-control-2xs`) | 8px | 12px | 12px | 6px (`--radius-control-sm` − 2) |
| `btn-xs` | 28px (`--height-control-xs`) | 10px | 12px | 14px | 7px (`--radius-control-sm` − 1) |
| `-sm` | 32px (`--height-control-sm`) | 12px | 12.5px | 14px | 8px (`--radius-control-sm`) |
| default | 38px (`--height-control`) | 16px | 13.5px | 16px | 10px (`--radius-control`) |
| `-lg` | 44px (`--height-control-lg`) | 20px | 15px | 18px | 12px (`--radius-control-lg`) |

The heights are theme tokens, as the radii are. A control's own height property (`--btn-height`, `--input-height`, `--select-height`, `--snippet-height`) reads the token of its size, and a part sized from a control reads it too (a segmented option, a compact file, a poll's answer, a scale's cell, the skip link, a panel's bar, a table's column of actions, the room an alert or a toast keeps for its extra small button), so a theme that retunes the four retunes the library. Never write one of these heights as a length in a component: read the token, or derive from the control's own property, as a button in an input group does. A bar sized by its own scale (a code panel's header, a toolbar) keeps its length, and so does the button it holds. The touch target is not a height: it is 44px whatever the tokens are.

`btn-2xs` is a button only, for an action on a thing that is small itself, such as the cross that takes a file away: 24px is the least a pointer is owed, and a 12px glyph takes `--icon-stroke: 1.25`. A part that is smaller still draws its own and gives its target 24px: `chip-remove`, `tabs-close` and the cross of a `file-tile`.

`btn-xs` is a button only, for an action inside a compact holder (a toast, an alert, a row of a table or a list). Such a holder has 12px of padding around a 20px first line, so a 28px face centered on that line stands 8px from the top, and the holder pulls it to 8px from its end with the corner the holder's less 8px: one even inset, concentric. A 32px face there stood 6px from the top and 14px from the end. No field is 28px, so an extra small button never stands in a row of controls. Everything that can stand beside a button is on this scale: a text field, an input group and what is built on one (a stepper, a combobox, a date field), a select in either material, and a segmented control's track. They are equal by their own height, not by flex stretch, so a row with `align-items: center` is level too. A 14px field line is 20.3px, so its block padding is 8px: 9px would carry the field to 38.3px. A theme whose field is shorter than its line and that padding gets less padding, never a taller field.

A segmented control's track is exactly a button's height: item height plus twice the inset (26 + 2×3, 30 + 2×4, 36 + 2×4). What stands inside a well follows the same sum: a button in an input group is the well minus 8px (24 / 30 / 36), a chip in a wrapping field the well minus 12px.

## Three scales

Height is decided by what a component is, and only the first kind has to match its neighbors:

| Kind | Heights | What it is |
| --- | --- | --- |
| Control | 32 / 38 / 44px | Stands in a row beside a button: button, field, input group, select, segmented track, stepper, combobox, compact file (32), a poll's answer and a scale's cell (38) |
| Row | 28 / 32 / 36 / 44px | One of a list, or a row of navigation on its own line: tree 28, menu item, option, nav item and a trace's step 32, wheel row and small tab 36, tab 44 |
| Bar | 40 / 48 / 56px | A band across its container: toolbar, banner, code panel header and window bar 40 (a 32px control plus 4px over and under), accordion row 48, navbar 56 / 48, tab bar 56 |

A component outside these keeps a scale of its own and says so in its header: a chip is 28px, a badge and a keycap 22px, a switch 22px, a checkbox 18px, an OTP cell 40 × 44px, a command palette's search row 52px. A drawing is sized by one property and derives the rest from it: a gauge is 120px across (88 / 160) with a stroke of a fifteenth, a device is 280px wide with a corner of 14% and a bezel of 3%. A keypad's key is 52px, a thumb's target; a hotspot's pin is a 24px disc in a 44px target on touch; a gantt's bar is 28px and an uptime's row 32px (16 small). Before giving a new component a height, name its kind; a new control that does not read `--height-control-sm`, `--height-control` or `--height-control-lg` is a mistake (the extra small button, an action in a compact holder, is the one control on `--height-control-xs`).

### Touch

A pointer changes where a finger may land, never the drawing. On a touch screen (`pointer: coarse`) a control keeps its height, its radius, its padding and its proportions: a 32px segmented track is 32px on a phone, and a row of controls stays level because nothing in it grew. The target grows instead, through `@apply --touch-target` on a pseudo-element the control does not draw with: an empty box 44px across around a positioned control, or as large as the control on an axis where it is already 44px.

- Parts packed edge to edge (segments, scale cells, pages, joined buttons, navbar links, player controls) use `--touch-target-block`, which grows above and below only: a target that reached sideways would take a tap meant for the neighbor. A target reaches sideways only where the gap is at least as wide as the reach.
- A target cannot reach out of a scroller or a clipped box (`overflow` other than `visible`), and an `<input>`, a `<select>` or a pseudo-element such as `::scroll-button()` cannot carry one. There the control is its own target at its drawn size; at 24px or more that meets WCAG 2.2 AA, which is the floor.
- A native range input reaches 44px across its track through padding with a matching negative margin (`slider`), so its footprint is unchanged.
- Full-width rows of a list (menu item, option, list row, nav item, checklist and trace rows) grow to 44px, since rows have no shape to keep and stand too close for a target to reach past them. Rows that draw a structure (a tree, a calendar's days, a wheel, a gantt's bars) keep theirs.
- Two exceptions grow on purpose and say so in their stylesheet: a range's thumbs (24px), each its own only target, and a rating's choosable stars, which part to 44px instead of reaching over one another; the star keeps its size.
- Fields keep their height and their type at every pointer, 14px for most. Never raise a field's text to 16px on a coarse pointer to stop iOS zooming onto it on focus: that is the page's viewport (`/guide/installation#set-the-viewport`), capped on iOS alone, where a reader can still pinch to zoom. `tests/master.test.ts` fails a stylesheet that changes the type under `(pointer: coarse)`.

Check it by measurement, not by eye: in a coarse-pointer context the control's box is the size it has with a mouse, and `document.elementFromPoint` a few pixels past its edge returns the control.

## Radii

Radii are role tokens, stated as circular values:

| Token | Value | Used by |
| --- | --- | --- |
| `--radius-chip` | 6px | Badges, keycaps, checkboxes (chip − 1), skeletons, tooltips (chip + 1) |
| `--radius-control-sm` | 8px | Small buttons and fields, menu rows, options, nav rows, segmented thumbs |
| `--radius-control` | 10px | Buttons, fields, wells, code blocks |
| `--radius-control-lg` | 12px | Large buttons and fields, alerts, choices, toasts, dropzones |
| `--radius-surface` | 16px | Sheets, cards |

A holder derives its corner: inner radius plus the inset between them. Tray = surface + 4 (20); card media = card − 4 (12); menu, popover, select list and toolbar = small control + 4 (12); segmented track = thumb + inset (9 / 12 / 14 for sm / md / lg); a button inside a field = field − 4 (6); a chip inside a wrapping field = field − 6 (4); a button inside a composer = sheet − 8 (8); a framed figure = media + 4 (20); a stepper's buttons and a code panel's control = well − 4 (6); a wheel's mark = well − 4 (8); the control and the picture in a compact file = sheet − 4 (4, from the small control's 8); a window's address = frame − 4 (8); a device's screen = body − bezel. A ticket's two faces keep the surface corner and meet in 8px scooped notches; a lightbox's picture and its caption take the large control's 12. A pile's two sheets take the top surface's corner, each 8px in and 6px lower than the one above. A pager's link and a keypad's key take the large control's 12; a scale's cell the small control's 8. A dialog is 20. A file's page is 3 with a 9px folded corner. A message bubble is 18 with a 6px corner toward its author. Only pills, dots, avatars and thumbs are rounder, and they are true circles.

## Continuous corners

Where `corner-shape` is supported the theme sets `--corner-shape: squircle` and `--corner-scale: 1.6`; elsewhere `round` and `1`. Components write `border-radius: calc(<circular radius> * var(--corner-scale))` with `corner-shape: var(--corner-shape)`.

- A squircle of radius r curves inside an r × r box but hugs the corner more closely than a circle: at 45° it stands .16r from the corner against a circle's .29r. Multiplying by 1.6 keeps the apparent roundness and lets the curve begin earlier.
- Nesting still adds: the box in which an offset curve turns grows by the offset. So the inset is added after the scale, never multiplied by it. When a child multiplies its own radius, pass it a pre-divided inset: `--btn-radius: calc(var(--input-radius) - 4px / var(--corner-scale))`.
- A scaled radius above half the height makes the short side one continuous curve. That is intended for a checkbox (an app-icon shape) and acceptable for chips of 18 to 26px; check it by eye for anything new.
- `corner-shape` is not inherited. Box-shadow, outline, overflow clipping and dashed borders all follow it.

## Painted edges

Contours are half-pixel zero-blur shadows, outside a raised face and inset in a well, so they do not consume padding. A half pixel is one device pixel at 2x; at 1x the browser antialiases it into a fainter 1px line, which is the intended weight. When measuring a visible gap, subtract the painted rings on both sides: a 4px inset between a well's inner contour and a raised item's outer ring shows about 3px.

Joined controls overlap their rings instead of doubling them: buttons in a `btn-group` sit .5px apart, so the two contours share one seam.

## Icons

Icons are Master Icons, drawn on a 16, 20 or 24px grid at a sixteenth of it (1, 1.25 and 1.5: 1px at 16px), and picked by the size the component sets: 16 up to 17px, 20 for 18 to 22px, 24 above. `icon` leaves the drawing its stroke; a glyph a stylesheet draws as a mask comes from the same set. They carry roughly 3px of internal air, so controls pull them 1–2px toward the edge with `--icon-offset`. Center a square icon button by geometry, not by nudging the icon.

## Type

Control labels use `--font-weight-control` (460) on a single 1.2 line; measured cap height is centered within 0.3px at every size with Geist. Counts use tabular figures. Never change weight for the current or selected state; change ink and depth instead, so widths stay stable.
