import type { Component } from 'svelte'
import Avatar from '../../../frameworks/svelte/Avatar.svelte'
import BarcodeExample from './BarcodeExample.svelte'
import Calendar from '../../../frameworks/svelte/Calendar.svelte'
import Cascader from '../../../frameworks/svelte/Cascader.svelte'
import Chart from '../../../frameworks/svelte/Chart.svelte'
import ColorPicker from '../../../frameworks/svelte/ColorPicker.svelte'
import Combobox from '../../../frameworks/svelte/Combobox.svelte'
import Command from '../../../frameworks/svelte/Command.svelte'
import Composer from '../../../frameworks/svelte/Composer.svelte'
import Emoji from '../../../frameworks/svelte/Emoji.svelte'
import Editable from '../../../frameworks/svelte/Editable.svelte'
import Dial from '../../../frameworks/svelte/Dial.svelte'
import Gantt from '../../../frameworks/svelte/Gantt.svelte'
import Listbox from '../../../frameworks/svelte/Listbox.svelte'
import Gradient from '../../../frameworks/svelte/Gradient.svelte'
import Otp from '../../../frameworks/svelte/Otp.svelte'
import Schedule from '../../../frameworks/svelte/Schedule.svelte'
import Signature from '../../../frameworks/svelte/Signature.svelte'
import Password from '../../../frameworks/svelte/Password.svelte'
import Player from '../../../frameworks/svelte/Player.svelte'
import Stepper from '../../../frameworks/svelte/Stepper.svelte'
import Tabs from '../../../frameworks/svelte/Tabs.svelte'
import Tags from '../../../frameworks/svelte/Tags.svelte'
import Transfer from '../../../frameworks/svelte/Transfer.svelte'
import Toaster, { toast } from '../../../frameworks/svelte/Toaster.svelte'
import Tree from '../../../frameworks/svelte/Tree.svelte'
import Wheel from '../../../frameworks/svelte/Wheel.svelte'
import CarouselExample from './CarouselExample.svelte'
import ColorPickerPopoverExample from './ColorPickerPopoverExample.svelte'
import CompareExample from './CompareExample.svelte'
import Copy from '../../../frameworks/svelte/Copy.svelte'
import CropperExample from './CropperExample.svelte'
import ContextMenuExample from './ContextMenuExample.svelte'
import DialogExample from './DialogExample.svelte'
import ComboboxActionExample from './ComboboxActionExample.svelte'
import ListboxActionExample from './ListboxActionExample.svelte'
import DialogSheetExample from './DialogSheetExample.svelte'
import FieldExample from './FieldExample.svelte'
import KanbanExample from './KanbanExample.svelte'
import LogExample from './LogExample.svelte'
import MenuExample from './MenuExample.svelte'
import PanZoomExample from './PanZoomExample.svelte'
import PanelExample from './PanelExample.svelte'
import HoldExample from './HoldExample.svelte'
import PopoverExample from './PopoverExample.svelte'
import SortableExample from './SortableExample.svelte'
import SplitterExample from './SplitterExample.svelte'
import ToolbarExample from './ToolbarExample.svelte'
import QrExample from './QrExample.svelte'
import TooltipExample from './TooltipExample.svelte'
import TourExample from './TourExample.svelte'
import TranscriptExample from './TranscriptExample.svelte'

/**
 * How each component is used. A component that takes markup of the page's is shown with it: a trigger,
 * panes, pictures, a control. The scenarios mount these, so every example here is one that runs.
 */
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
} as unknown as Record<string, Component<Record<string, unknown>>>

export { toast }
