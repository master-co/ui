# Customizing

A change belongs on the lowest step that can express it. Each step up costs more to maintain and gives up more of what the library keeps current for the project.

| Step | Do this | For | Still follows upstream |
| --- | --- | --- | --- |
| 1. Utility | Add a utility to the element: `class="btn w-full"` | One instance | Everything |
| 2. Token | Override a theme token in `@theme`, or on an element for its subtree; add the `scope` class to that element when the token is one the theme's shadows are made of (a line, a shade, `--contour-width`) | Brand color, radius, density, focus, travel, a tone of a surface, the type sizes, the face of figures, the face of titles, the depth of a hued button | Everything |
| 3. Property | Set a public custom property of the component on the element that has the class: a class of the project's own beside it (`class="btn compact-control"`), or a scoped rule that sets only public properties, `.toolbar .btn { --btn-height: 2rem }` | One component's size or spacing, everywhere or in a scope | Everything |
| 4. Theme | Write a theme file: tokens, and a mixin where a recipe needs it | Another material: flat, bordered, tinted | Every component |
| 5. Own | `npx master-ui own <name>`: the stylesheet, the contract and the behavior are copied into `ui/` and the import points at the copy | Structure, parts, states, behavior | The other components; this one on request |

A property the contract gives a default is declared on the component's own class, so a value set on an ancestor does not reach it. Set it on the element itself, as in step 3.

## What a utility may change

A utility comes after every rule of the library, so it wins in every state of the component too. Use one for where the component stands and how much room it takes: width and its limits, margin, `self-end`, `grow(1)`, `grid-col-span(2)`, `hidden`. A color is safe on text or an icon that has no states (`heading`, `icon`, `table-cell`). What the component draws is worked out together, and a utility replaces one result of it:

| Instead of | Write | Because |
| --- | --- | --- |
| A color, a background, a border color or a shadow on a control: `btn bg-blue-60`, `btn btn-quiet fg-text-muted` | The modifier for its role, with its states (`btn-primary`, `btn-danger`), or a token on the element. `btn-quiet` is muted already | It also wins on hover, pressed, on and disabled, so that part stops changing |
| `r-lg` or `pill` on a component: `card r-lg`, `btn pill` | Its radius property, `(--card-radius:var(--radius-lg))`, or its modifier, `btn-pill` | Its parts and its holder measure their corners from the property |
| Padding where the contract has a property for it: `card p-lg` | `(--card-padding:1.5rem)` | Parts such as `card-media` are placed by the property |
| Padding on a `tray` that holds a `sheet` | Padding on the sheet, or on an element inside it | The tray's corner is the sheet's plus its 4px inset |
| `flex`, `grid` or `grid-cols(2)` on a popover, a dialog or a part its stylesheet hides at times | The utility on an element inside it, or with the state: `grid:popover-open`, `grid:open` | A display utility wins over what hides the element. It wins over the `hidden` attribute only before Master CSS 2.3.2; there, add `hidden[hidden]` beside it |

Padding on a component that only holds content does no harm (`list px-sm`). When no modifier, property or token says what is wanted, go up a step at the top of this page instead of adding a second utility to repair the first.

`npx master-ui check` warns of the clear cases: `lost-state`, `lost-corner` and `lost-inset`; `never-hidden` is an error. It does not judge other padding, so read the contract's properties before writing it.

## A project's own material

These are the needs a project with its own material (a paper, a brand's surfaces, its own type) meets most often, and the step for each. Read the installed contract for the exact properties: a version older than these hooks does not have them.

| The project needs | Do this |
| --- | --- |
| Its own type sizes, such as 13px for small CJK text | Set the size tokens in the theme: `--font-size-micro`, `-label`, `-caption`, `-meta`, `-secondary`, `-control`, `-body`, `-title`. Every component sets its text in one of these roles |
| Figures that line up in a font with no tabular figures (DM Sans) | Set `--font-family-figures` in the theme to a face that has them, such as an `@font-face` holding only the digits of another font. Every part that lines up figures takes it; the rest of the text keeps its font |
| Controls denser or roomier than 32 / 38 / 44px | Set `--height-control-sm`, `--height-control` and `--height-control-lg` (and `--height-control-xs`, the extra small button) in the theme, or on a region. Every button, field, select, segmented control and snippet follows at its size, and a field gives up padding before height; `--btn-height` and the other height properties still set one control. The 44px touch target stays |
| Buttons rounder or squarer than the fields beside them | Set `--radius-button`, `--radius-button-sm` and `--radius-button-lg` in the theme, or on a region. Unset, a button takes the control's corner; a button in a holder (an alert, a toast, an input group) keeps the concentric corner the holder gives it, so no rule has to leave those out |
| Titles in a face of their own, such as a serif over a sans body | Set `--font-family-title` in the theme, or on a region for its own titles. Every title that takes `--font-weight-title` (`heading`, `card-title`, `dialog-title`, `list-title`…) takes the face too; leads, labels and body text keep theirs |
| Its own lines or quiet inks (`--color-line-hair`, `-contour`, `-divider`, `-strong`, `-mark`, `--color-text-muted`, `--color-text-disabled`), and a reader who asks for more contrast | Set the token in `@theme`: the value holds in both modes. To give that reader a firmer value too, write the token as the theme does, `--color-line-contour: var(--color-line-contour-more-contrast, …ordinary…)`, and set only `--color-line-contour-more-contrast` in `@layer theme { @media (prefers-contrast: more) { :root, :host { … } } }`, after the library. Never set the token itself under the query: Master CSS writes the `@theme` tokens as a `:root` rule after the stylesheet's own rules, so it changes nothing there. A token that reads the property with no block of the project's gets the theme's firmer value |
| A larger lead, or one that follows the window | `--lead-size` on the lead itself: `lead-sm` and `lead-lg` declare their own, so a value set on an ancestor does not reach it |
| Larger titles in a list, such as a list of posts | `--list-title-size` on the list or a region: it is read, not declared, so it reaches every title in it |
| A larger result figure | `--stat-size` on the stat, or `--price-size`, `--countdown-size` |
| The current option of a segmented control in another face, such as ink | On the track, set the tokens the thumb is drawn from (`--color-surface-raised`, `--color-surface-raised-low`, `--shadow-raised`) and `--segmented-current-color` for its label; `--segmented-inset`, `--segmented-item-radius`, `--segmented-item-height` and `--segmented-font-size` set its geometry. The thumb keeps gliding |
| A dropzone that answers a file dragged over it | No attribute of the platform says so, so the project marks it (`data-over` from `dragenter` and `dragleave`) and a rule on that mark sets `--dropzone-contour` and `--dropzone-background` |
| A placeholder in the shape of what it stands for | `--skeleton-radius` on the skeleton; its color is the `--color-surface-chip` token, set on the element |
| The hover of `btn-brand` in an exact hue | A theme recipe: redefine `@mixin --control-tone-hover`, mixing from `--tone`, so a destructive confirmation (`btn-primary btn-danger`) follows too |
| Hued buttons with a depth of their own, such as a ruled edge and a shadow that does not fade, in one region or in every theme a stylesheet carries | Set `--shadow-tone` in the theme or on the region, and `--shadow-tone-hover` or `--shadow-tone-pressed` where those states differ; an unnamed state keeps the depth at rest. Write the values with tokens, never `--tone`: a value is resolved where it is set, before a button's hue is known. Unset, the theme's `--control-tone` recipe mixes the depth from the hue |
| A board, a stage or a result area inside a tray | The tray's 4px inset is the gap around the sheets it holds, and its corner is theirs plus that inset. Room for content that is not a sheet goes on a wrapper inside the tray, never on the tray's padding |
| A toggle that turns the brand color when it is on, or a button drawn as a line | Not in the library's language: a state is depth (an on toggle is `btn-quiet` with `aria-pressed="true"`, sunk), the brand is one moment per view, and an edge is soft. Use the pressed quiet button, or own the button if the material needs another |

## Where a project rule stands

Every rule of the library is in `components.ui`, a layer inside `components`. Write a project rule in `@layer components`: it stands outside that inner layer, so it wins over the component whatever the two selectors' specificity is and wherever a bundle puts the two stylesheets, and utilities still win over it. A rule outside any layer wins too, over utilities as well. Never double a class, lengthen a selector or add `!important` to win.

```css
@layer components {
  .compact-control { --btn-height: 2rem; --btn-padding-x: .75rem; }
}
```

What follows from the layer:

- A component's states lose to the project rule too. Specificity is compared only inside one layer, so a property the rule declares also beats what the component declares for it under `:hover`, `:focus-visible`, `:disabled` or an attribute such as `[aria-pressed="true"]`. Read the stylesheet for the states that set the same property, and restate the ones the project still wants. A project in an older version of the library, where a state used to win by specificity, must check this after upgrading.
- `!important` runs the other way: among important declarations the inner layer wins, so a project's `!important` does not beat one in `components.ui`. The library writes none; the project needs none.
- Components still order among themselves by the order of their stylesheets. The whole library fixes it; with module imports do not rely on it.
- A component the project owns keeps `@layer components.ui` in its copy, and so stands with the others. A component the project writes itself goes in `@layer components`.

Keep project class names outside the library's class families: `btn-compact` would be reported as an unknown component class. Upstream changes arrive when the installed package is upgraded; overrides keep replacing their chosen values.

## When to own a component

Own it when any one of these is true. Until then, stay on steps 1 to 4.

- The change needs a selector the stylesheet does not have: another part, another nesting, another element.
- The desired state treatment cannot be expressed by theme tokens or the component's public properties.
- The change is to behavior: keys, focus, what selecting means.
- The project needs to maintain this component's implementation independently. A copy still reads theme tokens, so owning the component alone does not freeze its appearance.

Own more source when maintaining a consistent implementation becomes easier than coordinating local copies with package styles, not when a fixed fraction of the library has been copied. The tokens, contracts, checker and this skill still apply.

## How to own one

```sh
npx master-ui init      # once: writes ui/index.css with one @import per stylesheet
npx master-ui own menu  # copies ui/menu.css, ui/menu.json and its behavior; repoints the import
```

- `ui/index.css` takes the place of `@import '@master/ui'` and is then the project's one source of the library: no other stylesheet imports one of its stylesheets, and no module does. Owning this way is for a project that loads the whole library; a project that imports per stylesheet from its modules points those module imports at its copy instead.
- Keep the contract true. If a class is added, renamed or removed, change `ui/<name>.json` too: the checker and every agent read it. Keeping the class names and state attributes means blocks, behaviors and the documentation still fit.
- The copy still reads the theme's tokens and applies its mixins, so it follows the theme.
- `npx master-ui status` says which owned components changed upstream since they were taken; `npx master-ui diff <name>` shows the change against the copy that was taken, kept in `ui/.base/`; after merging what is wanted, `npx master-ui accept <name>` records the new base.
- To give a component back, restore its package stylesheet and behavior imports and remove its entry from `owned` in `master-ui.json`. Delete only working and base files no other owned or added component uses; keep shared helpers and check framework imports before removing a local behavior. Build and exercise the returned component.

## What is not a customization

- A rule in the project's CSS that selects `.btn` (or any library class) and declares anything but its public custom properties: a face, an edge, a shadow, a padding. That is an untracked fork: use a token, a property, or own the component.
- Setting an undocumented component property. Use its contract's properties or separately documented public theme tokens; internal properties can change without notice.
- A new class that restyles a library component from outside (`.my-btn.btn { … }` with material declarations). A project modifier may set public properties and layout; a new material is a new component or an owned one.
- A box painted by hand with the theme's surface tokens and an edge or a corner of its own: a sheet, a tray or a well that has lost its contract. Use the component, or write one with a contract.

`npx master-ui check` reports the first three as `material-override`: a warning, and an error with `--strict`. It reports the last as `hand-made-material`, a warning. Three more warnings are about tokens set for a region: `unscoped-token`, when a rule sets a token the theme's shadows are made of (a line, a shade, `--contour-width`) on an element that is no `scope`; `half-pair`, when it sets the first tone of a face the theme draws from two, such as `--color-surface-raised` without `--color-surface-raised-low`; and `unread-contrast`, when it sets a token's value for more contrast (`--color-line-contour-more-contrast`) below the root and not the token, which reads it only where the theme declares it. In markup it warns about `busy-undrawn`, `aria-busy="true"` on a component that draws nothing for it and holds no skeleton, spinner or progress (add the `busy` class), and `bare-icon`, an `<svg>` without the `icon` class in a part that tunes its icon. A rule may still set a component's public properties, tokens and where it stands: margin, position, size, the grid or flex it sits in.
