# Choosing a component

Read the row that matches the job, then the contract of the component it names (`npx master-ui read <name>`). `npx master-ui find <the job>` searches the same ground, and the blocks and pages with it.

## Something appears over the page

| The job | Component |
| --- | --- |
| A task that must be finished or dismissed before going on: confirm, edit, sign in | `dialog` |
| A panel from an edge with a list, filters or details beside the page | `dialog` with `dialog-drawer` |
| A panel from the bottom on a phone | `dialog` with `dialog-sheet` |
| A small surface with fields or details, opened by a button, that light-dismisses | `popover` |
| A list of actions opened by a button, or at the pointer | `menu` |
| A short label for a control, on hover and focus | `tooltip` |
| Search across every command and page, opened by a shortcut | `command` |
| A picture opened large over the page | `lightbox` |
| Tools or properties that stay open over the work and can be moved | `panel` |
| One step of a tour, pointing at the control it explains | `coachmark` |

## A message

| The job | Component |
| --- | --- |
| The result of what the reader just did, which can leave by itself | `toast` |
| Something about this part of the page, which stays in the flow | `alert` |
| One line everyone on the page should see, across the top | `banner` |
| A view has nothing to show yet | `empty` |
| Where a link has landed, shown for a moment | `flash` |
| A field is wrong | `field-error` in `field`, with `aria-invalid` or `:user-invalid` on the control |

## Work is under way

| The job | Component |
| --- | --- |
| Unknown duration, small, beside a label | `spinner` |
| Content is on its way and its shape is known | `skeleton` |
| Words that say work is under way: thinking, generating | `shimmer` |
| Text that is still being written, with more coming | `caret` |
| A known share of the work is done | `progress` |
| A reading within a range, not a task: disk used, a score | `meter` |
| One reading on a dial, where the figure is the point | `gauge` |
| A region that already shows content and is fetching it again | `busy` on the region, with `aria-busy` |
| The steps an agent or a job is taking, each of which may open | `trace` |

## One or several of a set

| The job | Component |
| --- | --- |
| One of two to five options that stay visible, switching a view | `segmented` |
| One of several, each a word or two | `radio` in `check` |
| One of several, each needing a sentence | `choice` |
| One from a list of up to a screen | `select` |
| One from a long list, found by typing | `combobox` |
| One found through levels: a region, then a city | `cascader` |
| Many from a list, with what is chosen kept in view beside it | `transfer` |
| Values typed by the reader, each kept as a chip: recipients, labels | `tags` |
| An emoji | `emoji` in a `popover` |
| Several independent yes or no | `checkbox` in `check` |
| A setting that applies at once | `switch` |
| Filters that toggle, or values that can be removed | `chip` |
| A color | `swatch` |
| Any color, not one of a few | `color-picker`; `gradient` for one with stops |
| A vote up or down on a post | `vote` |
| Things to do, counted as they are done | `checklist` |
| A score out of a few | `rating` |
| A quick vote that shows how everyone answered | `poll` |
| A degree on a row of numbers with named ends: how likely, how satisfied | `scale` |
| A date or a range of dates | `calendar`, in a `popover` for a picker |
| Events in time: a day, a week, a month, an agenda | `schedule`, and a `schedule-view` with the `schedule` behavior for one the reader moves through |

## A number or a text

| The job | Component |
| --- | --- |
| An approximate value on a scale | `slider` |
| Two ends of a range | `range` |
| A small exact count, stepped by one | `stepper` |
| Any other number, a text, a file | `input` |
| A value picked by turning, on touch: a time, a unit | `wheel` |
| A short code sent to the reader | `otp` |
| A code or an amount entered with keys drawn on the page, on touch | `keypad` |
| A message or a prompt with tools under it | `composer`; what it answers, what it edits or how many are left is a `composer-notice` over the field |
| Files, dropped or chosen | `dropzone` |
| A value read as text until it is pressed: a title, a name in a row | `editable` |
| Text with formatting | `editor` |
| An angle or a level turned around a circle | `dial` |
| A signature | `signature` |

## Getting around

| The job | Component |
| --- | --- |
| The bar at the top of a site or an app | `navbar` |
| The main destinations of a small-screen app, at the bottom | `tabbar` |
| Destinations down the side | `nav` |
| Things that contain things: files, a document outline | `tree` |
| Views of one subject, one at a time | `tabs` |
| Where this page is in the site | `breadcrumb` |
| The pages of a long list | `pagination` |
| The page before and the page after, at the foot of an article | `pager` |
| A short sequence and where the reader is in it | `steps` |
| The headings of this page | `toc` |
| A way past the navigation for a reader who uses the keyboard | `skip` |

## Records and figures

| The job | Component |
| --- | --- |
| Many records with the same columns, compared down a column | `table` |
| The same records where the columns are tracks the layout names, a cell runs across tracks, or the rows restack into labelled lines in a narrow column (a list of records in a split pane, the lines of a quote with fields) | `table-grid` with `--table-columns`, `table-group`, `table-grid-row` and `table-grid-cell`; `table-stack` and a `table-label` in each cell to restack. Never `table`, `table-row` or `table-cell` on its parts: they are also display utilities |
| A wide table whose name column or actions must stay in view | `table-pinned` / `table-pinned-end` on that column's heading and cells, in a `scroll-area-inline` |
| Records as rows with media, words and an action | `list` |
| The facts about one thing | `data-list` |
| The lines a total is made of: subtotal, discount, tax, total | `data-list-amounts` with a `data-list-total` |
| A value the reader carries elsewhere: an id, a key, a command | `copy` on a button that names the value's element, or holds the value itself |
| A value handed to a phone: a setup key for an authenticator app, a sign-in link, a ticket | `qr` with the value in `data-value="…"`, written by the `qr` behavior, by `qrLayout()` on a server or by the framework component; always with the same destination as text beside it, a `link` or a value with `copy` |
| One figure and how it moved | `stat` |
| A trend beside a figure or in a row | `sparkline` |
| The time left until something | `countdown` |
| What something costs, with its currency and its period | `price` |
| Values compared, followed over time or read as parts of a whole: lines, areas, bars, a pie, a donut, rings, a radar, a scatter | `chart`, written from series by the `chart` behavior, by `chartMarkup()` on a server or by the framework component; `select: true` when a point opens what it stands for |
| What a total is made of, as parts of one bar | `breakdown`; `breakdown-ascending` for parts in an order that grows worse (ages, severities), and each `breakdown-label` a `<button aria-pressed>` when a part filters what is under it |
| Many small numbers over time or a grid | `heatmap` |
| A service's days, each up, degraded or down | `uptime` |
| Events in order | `timeline` |
| Things that last, placed on a scale of time | `gantt` |
| One file | `file` |
| A turn of a conversation | `message` |
| An answer from an assistant, with headings, lists, code and sources | `message-plain` on the `message`, with a `message-body` that holds the `trace`, the words and the sources, and `message-actions` under it. Words a model streams as Markdown are a `prose`. Take it from `example ai-chat` |
| The message a reply answers, over the reply | `quote-sm` in the `message-bubble` |
| A sentence of the answer points at its source | `citation`, or `citation-named` where no numbered list of sources stands under it |
| A turn only the team sees in a conversation with someone outside it, or a line between two turns that says what happened (assigned, solved) | `message-note` on the `message`, and `message-event` between two |
| Comments and the replies to them | `thread` |
| Words added and words struck in a sentence | `ins` and `del` |
| A list of sentences with markers hung beside them: points, what a plan includes | `bullets` |
| Points on a picture, explained one by one | `hotspot` |
| A row with one or two actions behind it, on touch | `swipe` |
| One list the reader puts in order | `sortable` |
| Rows of a table the reader puts in order: the lines of a quote, a ranking | `sortable` on the `<tbody>`, `sortable-item` on each `table-row`, the handle in a cell of its own |
| Items that move between named columns as well as within one: stages of work, a pipeline | `kanban` (a column a reader folds away takes a `kanban-toggle` in its header); the whole screen around it is `example page/board` |
| A block that arrives as it scrolls into view | `reveal` |

## Words and pictures

| The job | Component |
| --- | --- |
| A title, with the line over it and the lead under it | `heading` |
| A status, a count or a type beside a name | `badge` |
| A person or a team | `avatar`; `mention` inside a sentence |
| Sections that open one under another: questions, advanced settings | `accordion` |
| A long text that shows its first lines | `expand` |
| Code or a literal value; a command to copy | `code`; `snippet` |
| A key or a shortcut | `kbd` |
| Someone else's words, set apart | `quote` |
| Markup that arrives without classes: Markdown from a model, HTML from a content system | `prose` on the element around it. A page you write gives each element its own class instead |
| An image or a video in the flow, with its caption | `figure` |
| Slides the reader moves through | `carousel` |
| Two versions of one picture | `compare` |
| A picture to crop | `cropper` |
| A recording to play, and its words | `player`, `waveform` and `transcript` |

## A cross, or the dots of a menu

What takes away or manages is quieter than what the reader came for: `btn btn-quiet btn-square`, in the size of what it acts on.

| The job | Class |
| --- | --- |
| Close a surface: a dialog, a panel, a card, a banner | `btn-sm` |
| Close a message, act in a row of a `table`, or stand on the picture of a `card` | `btn-xs`; over a picture, with `card-overlay` |
| Take away one small thing: a file, an attachment | `btn-2xs`. A `file-tile` draws it smaller still, and shows it when the pointer or the focus comes |
| Take away a chip, close a tab | `chip-remove`, `tabs-close` |
| Select or manage one card of many | `card-overlay-quiet` on its `card-select` and on its menu's button: they wait for the pointer or the focus |
| Something the reader wants: save, play, download | A raised `btn`, always seen |

Only what covers a picture or repeats in a grid waits for the pointer; a cross that hides nothing is always seen.

## Surfaces

| The job | Component |
| --- | --- |
| A raised face for content | `sheet`, or `card` when it has a header, media and a footer |
| A row of tools or of actions on what is selected | `toolbar` |
| Two panes the reader resizes | `splitter` |
| A region that scrolls inside the page | `scroll-area` |
| Something larger than its room, moved about in and seen from nearer or further away: a diagram, a plan, a detailed photograph | `pan-zoom` |
| A region with another theme: an inverse band, a brand section | `scope` |
| A recess that holds sheets | `tray` |
| A recess inside a sheet: a code sample, a read-only value | `well` |
| The one ink surface of a page, for the moment that asks for something | `sheet-inverse` |
| A screenshot or a demo in the frame of an application | `window` |
| A screenshot or a demo in the body of a phone | `device` |
| Something issued and handed over: a pass, a voucher, a receipt | `ticket` |
| Several things of one kind shown as one | `pile` around the top surface |

## It is not a component

Where regions go and what scrolls is a layout: the frames `page` and `shell`, and `auto-grid`, `bento`, `masonry`, `breakout`, `sticky-stack`, `sticky-foot` and `form`, are the only layout classes, and everything else is utilities. A stretch of a page with a purpose (a hero, a pricing table, a sign-in card) is a block: print its markup with `npx master-ui example <name>` and edit that. Do not invent a class for either.
