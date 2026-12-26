import { useRef, type ComponentType } from 'react'
import { Avatar } from '../../../frameworks/react/avatar.tsx'
import { Barcode, type BarcodeProps } from '../../../frameworks/react/barcode.tsx'
import { Calendar } from '../../../frameworks/react/calendar.tsx'
import { Carousel, type CarouselProps } from '../../../frameworks/react/carousel.tsx'
import { Cascader } from '../../../frameworks/react/cascader.tsx'
import { Chart } from '../../../frameworks/react/chart.tsx'
import { ColorPicker, type ColorPickerProps } from '../../../frameworks/react/color-picker.tsx'
import { Combobox, type ComboboxProps } from '../../../frameworks/react/combobox.tsx'
import { Editable } from '../../../frameworks/react/editable.tsx'
import { Command } from '../../../frameworks/react/command.tsx'
import { Compare } from '../../../frameworks/react/compare.tsx'
import { Composer } from '../../../frameworks/react/composer.tsx'
import { Emoji } from '../../../frameworks/react/emoji.tsx'
import { Copy } from '../../../frameworks/react/copy.tsx'
import { Dial } from '../../../frameworks/react/dial.tsx'
import { Cropper, type CropperProps } from '../../../frameworks/react/cropper.tsx'
import { Dialog } from '../../../frameworks/react/dialog.tsx'
import { Field } from '../../../frameworks/react/field.tsx'
import { Gantt } from '../../../frameworks/react/gantt.tsx'
import { Hold, type HoldProps } from '../../../frameworks/react/hold.tsx'
import { Kanban, type KanbanProps } from '../../../frameworks/react/kanban.tsx'
import { Listbox, type ListboxProps } from '../../../frameworks/react/listbox.tsx'
import { Log, type LogProps } from '../../../frameworks/react/log.tsx'
import { Menu, type MenuProps } from '../../../frameworks/react/menu.tsx'
import { Gradient } from '../../../frameworks/react/gradient.tsx'
import { Otp } from '../../../frameworks/react/otp.tsx'
import { Schedule } from '../../../frameworks/react/schedule.tsx'
import { PanZoom, type PanZoomProps } from '../../../frameworks/react/pan-zoom.tsx'
import { Panel, type PanelProps } from '../../../frameworks/react/panel.tsx'
import { Password } from '../../../frameworks/react/password.tsx'
import { Player } from '../../../frameworks/react/player.tsx'
import { Qr, type QrProps } from '../../../frameworks/react/qr.tsx'
import { Popover, type PopoverProps } from '../../../frameworks/react/popover.tsx'
import { Signature } from '../../../frameworks/react/signature.tsx'
import { Sortable, type SortableProps } from '../../../frameworks/react/sortable.tsx'
import { Splitter, type SplitterProps } from '../../../frameworks/react/splitter.tsx'
import { Stepper } from '../../../frameworks/react/stepper.tsx'
import { Tabs } from '../../../frameworks/react/tabs.tsx'
import { Tags } from '../../../frameworks/react/tags.tsx'
import { toast, Toaster } from '../../../frameworks/react/toast.tsx'
import { Toolbar, type ToolbarProps } from '../../../frameworks/react/toolbar.tsx'
import { Tooltip } from '../../../frameworks/react/tooltip.tsx'
import { Tour, type TourProps } from '../../../frameworks/react/tour.tsx'
import { Transcript, type TranscriptProps } from '../../../frameworks/react/transcript.tsx'
import { Transfer } from '../../../frameworks/react/transfer.tsx'
import { Tree } from '../../../frameworks/react/tree.tsx'
import { Wheel } from '../../../frameworks/react/wheel.tsx'
import { type CompareProps } from '../../../frameworks/react/compare.tsx'
import { type DialogProps } from '../../../frameworks/react/dialog.tsx'
import { type FieldProps } from '../../../frameworks/react/field.tsx'

/**
 * How each component is used. A component that takes markup of the page's is shown with it: a trigger,
 * panes, pictures, a control. The scenarios mount these, so every example here is one that runs.
 */
const tasks = [
  { value: 'onboarding', label: 'Onboarding', due: 'Mon' },
  { value: 'billing', label: 'Billing', due: 'Tue' },
  { value: 'search', label: 'Search', due: 'Thu' },
]

function SortableExample(props: Omit<SortableProps<typeof tasks[number]>, 'items' | 'children'>) {
  return (
    <Sortable className="list" itemClassName="list-row" aria-label="Priorities" items={tasks} {...props}>
      {task => (
        <>
          <span className="list-body"><span className="list-title">{task.label}</span></span>
          <span className="list-end">{task.due}</span>
        </>
      )}
    </Sortable>
  )
}

const stages = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'review', label: 'In review' },
  { value: 'done', label: 'Done' },
]
const cards = [
  { value: 'brief', label: 'Brief', column: 'todo' },
  { value: 'copy', label: 'Copy', column: 'todo' },
  { value: 'site', label: 'Site', column: 'doing' },
  { value: 'name', label: 'Name', column: 'done' },
]

function KanbanExample(props: Omit<KanbanProps<typeof stages[number], typeof cards[number]>, 'columns' | 'items' | 'children'>) {
  return (
    <Kanban aria-label="Launch" columns={stages} items={cards} header={(_, held) => <span className="badge">{held.length}</span>} empty={() => 'Nothing here'} {...props}>
      {(card, { handle, move }) => (
        <div className="card">
          <div className="card-header">
            <p className="card-title">{card.label}</p>
            <span className="card-action kanban-controls">
              <button {...move}><svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.2559 2.3817A0.4996 0.4996 0 0 0 4.1667 2.6667L4.1673 13.3578A0.5 0.5 0 0 0 5.1613 13.4067L5.1667 13.3333L5.1653 2.6288A0.5007 0.5007 0 0 0 5.0775 2.3817A0.7044 0.7044 0 0 0 4.2559 2.3817Z" fill="currentColor" stroke="none" fillRule="evenodd" transform="rotate(90 8 8)" /><path d="M2.3333 5L4.5253 2.8081A0.2 0.2 0 0 1 4.8081 2.8081L7 5" transform="rotate(90 8 8)" /><path d="M11.8333 13.3333L11.8327 2.6422A0.5 0.5 0 0 0 10.8387 2.5933L10.8333 2.6667L10.8347 13.3712A0.5007 0.5007 0 0 0 10.9225 13.6183A0.7044 0.7044 0 0 0 11.7441 13.6183A0.4996 0.4996 0 0 0 11.8333 13.3333Z" fill="currentColor" stroke="none" fillRule="evenodd" transform="rotate(90 8 8)" /><path d="M9 11L11.1919 13.1919A0.2 0.2 0 0 0 11.4747 13.1919L13.6667 11" transform="rotate(90 8 8)" /></svg></button>
              <button {...handle}><svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="6" cy="4" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="4" r="1" fill="currentColor" stroke="none" /><circle cx="6" cy="8" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="8" r="1" fill="currentColor" stroke="none" /><circle cx="6" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="12" r="1" fill="currentColor" stroke="none" /></svg></button>
            </span>
          </div>
          <input className="input input-sm" aria-label={`Note on ${card.label}`} />
        </div>
      )}
    </Kanban>
  )
}

const projects = [
  { value: 'atlas', name: 'Atlas', line: 'A map of every deployment, live.', thumbnail: '/demo/scenes/interior-desk-window-3x2.webp', label: 'the map' },
  { value: 'borealis', name: 'Borealis', line: 'Edge functions close to the reader.', thumbnail: '/demo/scenes/interior-sunlit-wall-3x2.webp', label: 'the edge' },
  { value: 'cirrus', name: 'Cirrus', line: 'Storage that follows the project.', thumbnail: '/demo/scenes/still-ceramic-linen-3x2.webp', label: 'the storage' },
]

function CarouselExample(props: Omit<CarouselProps<typeof projects[number]>, 'items' | 'children' | 'label'>) {
  return (
    <Carousel label="Featured projects" slideClassName="card" items={projects} {...props}>
      {project => (
        <>
          <h3 className="card-title">{project.name}</h3>
          <p className="card-description">{project.line}</p>
        </>
      )}
    </Carousel>
  )
}

function ToolbarExample(props: Omit<ToolbarProps, 'label'>) {
  return (
    <Toolbar label="Formatting" {...props}>
      <button type="button" className="btn btn-quiet btn-sm" aria-pressed="false">Bold</button>
      <button type="button" className="btn btn-quiet btn-sm" aria-pressed="false">Italic</button>
      <span className="toolbar-separator" role="separator" aria-orientation="vertical" />
      <button type="button" className="btn btn-quiet btn-sm">Link</button>
    </Toolbar>
  )
}

function TourExample(props: Omit<TourProps, 'steps' | 'trigger'>) {
  const share = useRef<HTMLButtonElement>(null)
  return (
    <>
      <div className="toolbar" role="toolbar" aria-label="Deployments">
        <button type="button" className="btn btn-quiet btn-sm" id="tour-search">Search</button>
        <button type="button" className="btn btn-quiet btn-sm" id="tour-filter">Filter</button>
        <button type="button" className="btn btn-quiet btn-sm" ref={share}>Share</button>
      </div>
      <Tour
        trigger={attributes => <button type="button" className="btn" {...attributes}>Take the tour</button>}
        steps={[
          { target: '#tour-search', title: 'Search every deployment', text: 'Find one by its branch, its commit or the person who shipped it.' },
          { target: () => document.getElementById('tour-filter'), title: 'Filter the list', text: 'Keep only the deployments of one branch, one author or one status.' },
          { target: share, title: 'Share a deployment', text: 'Copy a link to it, open for anyone on the team.' },
        ]}
        {...props}
      />
    </>
  )
}

function SplitterExample(props: Omit<SplitterProps, 'start' | 'end'>) {
  return <Splitter start={<p>Files</p>} end={<p>Editor</p>} {...props} />
}

function CompareExample(props: CompareProps) {
  return (
    <Compare {...props}>
      <img className="compare-before" src="/demo/moonstone.svg" alt="The valley before grading" width="800" height="500" />
      <img className="compare-after" src="/demo/portrait-1.svg" alt="The valley after grading" />
    </Compare>
  )
}

function CropperExample(props: Omit<CropperProps, 'src' | 'alt' | 'width' | 'height'>) {
  return <Cropper src="/demo/harbor.svg" alt="The harbor at dusk" width={640} height={480} zoom={attributes => <input className="slider" aria-label="Zoom" {...attributes} />} {...props} />
}

function LogExample({ rows = [], ...props }: Omit<LogProps, 'children'> & { rows?: string[] }) {
  return (
    <Log {...props}>
      <ol>{rows.map(row => <li key={row}>{row}</li>)}</ol>
    </Log>
  )
}

function MenuExample(props: MenuProps) {
  return <Menu trigger={attributes => <button type="button" className="btn" {...attributes}>Project</button>} {...props} />
}

function ContextMenuExample(props: MenuProps) {
  const target = useRef<HTMLDivElement>(null)
  return (
    <>
      <div className="sheet" tabIndex={0} ref={target}>Right-click this sheet or <span className="badge">its badge</span></div>
      <Menu context={target} {...props} />
    </>
  )
}

/** A list with an action: when no region matches, the reader can ask for one. */
function ComboboxActionExample({ onAction, ...props }: ComboboxProps & { onAction?: () => void }) {
  return <Combobox {...props} action={attributes => <div {...attributes} onClick={onAction}>Request a region</div>} />
}

/** A list with an action: when no framework fits, the reader can suggest one. */
function ListboxActionExample({ onAction, ...props }: ListboxProps & { onAction?: () => void }) {
  return <Listbox {...props} action={attributes => <div {...attributes} onClick={onAction}>Suggest a framework</div>} />
}

function DialogExample(props: DialogProps) {
  return (
    <Dialog id="delete-project" aria-labelledby="delete-project-title" trigger={attributes => <button type="button" className="btn" {...attributes}>Delete project</button>} {...props}>
      <header className="dialog-header">
        <h2 className="dialog-title" id="delete-project-title">Delete this project?</h2>
        <p className="dialog-description">Atlas and its 14 deployments are removed.</p>
      </header>
      <footer className="dialog-footer">
        <button type="button" className="btn" {...{ commandfor: 'delete-project', command: 'close' }}>Cancel</button>
        <button type="button" className="btn btn-primary" {...{ commandfor: 'delete-project', command: 'close' }}>Delete project</button>
      </footer>
    </Dialog>
  )
}

function PanZoomExample(props: Omit<PanZoomProps, 'label'>) {
  return (
    <PanZoom label="The landscape" {...props}>
      <img src="/demo/moonstone.svg" alt="A grey landscape" width="1600" height="1000" />
    </PanZoom>
  )
}

function PanelExample(props: Omit<PanelProps, 'title' | 'handleLabel'>) {
  return (
    <Panel id="layers" title="Layers" handleLabel="Move the Layers panel with the arrow keys" trigger={attributes => <button type="button" className="btn" {...attributes}>Layers</button>} {...props}>
      <p>Header, Hero image, Pricing table</p>
    </Panel>
  )
}

/** A sheet the reader swipes: the track holds the panel, and the handle moves it between half and full height. */
function DialogSheetExample(props: DialogProps) {
  return (
    <Dialog id="comments" className="dialog-sheet dialog-swipe dialog-detents" aria-labelledby="comments-title" trigger={attributes => <button type="button" className="btn" {...attributes}>Comments</button>} {...props}>
      <div className="dialog-panel">
        <button type="button" className="dialog-handle" aria-label="Sheet height"></button>
        <header className="dialog-header">
          <h2 className="dialog-title" id="comments-title">Comments</h2>
          <p className="dialog-description">Three people reviewed this deployment.</p>
        </header>
        <div className="dialog-body">
          <p>Ada: the build on main is green again.</p>
        </div>
      </div>
    </Dialog>
  )
}

function HoldExample(props: Omit<HoldProps, 'children' | 'again'> & { again?: string }) {
  return <Hold again="Press again to delete" {...props}>Hold to delete</Hold>
}

function PopoverExample(props: PopoverProps) {
  return (
    <Popover trigger={attributes => <button type="button" className="btn" {...attributes}>Share</button>} {...props}>
      <p>Anyone with the link can view the latest deployment.</p>
    </Popover>
  )
}

function ColorPickerPopoverExample(props: ColorPickerProps) {
  return (
    <ColorPicker
      trigger={attributes => <button type="button" className="btn" {...attributes}><span className="swatch swatch-sm color-picker-swatch" />Accent</button>}
      {...props}
    />
  )
}

function TooltipExample() {
  return <Tooltip trigger={attributes => <button type="button" className="btn" {...attributes}>Deploy</button>}>Ships the main branch to production</Tooltip>
}

function FieldExample(props: Omit<FieldProps, 'children'>) {
  return <Field {...props}>{control => <input className="input" type="email" {...control} />}</Field>
}

/** A parcel's code, with its number in groups where the page writes it so. */
function BarcodeExample({ characters, ...props }: Omit<BarcodeProps, 'children'> & { characters?: string }) {
  return <Barcode {...props}>{characters}</Barcode>
}

/** A ticket's code: its mark in the middle, and the veil it wears once it has expired. */
function QrExample({ marked, expired, ...props }: Omit<QrProps, 'mark' | 'children'> & { marked?: boolean, expired?: boolean }) {
  return (
    <Qr mark={marked ? <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5H20Q21.5 5 21.5 6.5V9A3 3 0 0 0 21.5 15V17.5Q21.5 19 20 19H4Q2.5 19 2.5 17.5V15A3 3 0 0 0 2.5 9V6.5Q2.5 5 4 5Z" /><path d="M15 7.5L15 16.5" strokeLinecap="butt" strokeDasharray="1.5 2.25" /></svg> : undefined} {...props}>
      {expired ? (
        <div className="qr-veil">
          <span>This code expired</span>
          <button type="button" className="btn btn-sm">New code</button>
        </div>
      ) : null}
    </Qr>
  )
}

function TranscriptExample(props: Omit<TranscriptProps, 'media'>) {
  return (
    <>
      <Player id="talk" src="/demo/recording.m4a" label="A short recording" />
      <Transcript media="talk" aria-label="Transcript" {...props} />
    </>
  )
}

export const fixtures = {
  'avatar': Avatar,
  'barcode': BarcodeExample,
  'calendar': Calendar,
  'carousel': CarouselExample,
  'cascader': Cascader,
  'chart': Chart,
  'color-picker': ColorPicker,
  'color-picker-popover': ColorPickerPopoverExample,
  'combobox': Combobox,
  'combobox-action': ComboboxActionExample,
  'command': Command,
  'composer': Composer,
  'compare': CompareExample,
  'copy': Copy,
  'cropper': CropperExample,
  'context-menu': ContextMenuExample,
  'dial': Dial,
  'dialog': DialogExample,
  'editable': Editable,
  'emoji': Emoji,
  'dialog-sheet': DialogSheetExample,
  'field': FieldExample,
  'gantt': Gantt,
  'listbox': Listbox,
  'listbox-action': ListboxActionExample,
  'log': LogExample,
  'menu': MenuExample,
  'gradient': Gradient,
  'hold': HoldExample,
  'otp': Otp,
  'schedule': Schedule,
  'pan-zoom': PanZoomExample,
  'panel': PanelExample,
  'password': Password,
  'player': Player,
  'qr': QrExample,
  'popover': PopoverExample,
  'signature': Signature,
  'sortable': SortableExample,
  'kanban': KanbanExample,
  'splitter': SplitterExample,
  'stepper': Stepper,
  'tabs': Tabs,
  'tags': Tags,
  'toast': Toaster,
  'toolbar': ToolbarExample,
  'tooltip': TooltipExample,
  'tour': TourExample,
  'transcript': TranscriptExample,
  'transfer': Transfer,
  'tree': Tree,
  'wheel': Wheel,
} as unknown as Record<string, ComponentType<Record<string, unknown>>>

export { toast }
