import type { Component } from 'vue'
import Avatar from '../../../frameworks/vue/Avatar.vue'
import BarcodeExample from './BarcodeExample.vue'
import Calendar from '../../../frameworks/vue/Calendar.vue'
import Cascader from '../../../frameworks/vue/Cascader.vue'
import Chart from '../../../frameworks/vue/Chart.vue'
import ColorPicker from '../../../frameworks/vue/ColorPicker.vue'
import Combobox from '../../../frameworks/vue/Combobox.vue'
import Command from '../../../frameworks/vue/Command.vue'
import Composer from '../../../frameworks/vue/Composer.vue'
import Emoji from '../../../frameworks/vue/Emoji.vue'
import Editable from '../../../frameworks/vue/Editable.vue'
import Dial from '../../../frameworks/vue/Dial.vue'
import Gantt from '../../../frameworks/vue/Gantt.vue'
import Listbox from '../../../frameworks/vue/Listbox.vue'
import Gradient from '../../../frameworks/vue/Gradient.vue'
import Otp from '../../../frameworks/vue/Otp.vue'
import Schedule from '../../../frameworks/vue/Schedule.vue'
import Signature from '../../../frameworks/vue/Signature.vue'
import Password from '../../../frameworks/vue/Password.vue'
import Player from '../../../frameworks/vue/Player.vue'
import Stepper from '../../../frameworks/vue/Stepper.vue'
import Tabs from '../../../frameworks/vue/Tabs.vue'
import Tags from '../../../frameworks/vue/Tags.vue'
import Transfer from '../../../frameworks/vue/Transfer.vue'
import Toaster, { toast } from '../../../frameworks/vue/Toaster.vue'
import Tree from '../../../frameworks/vue/Tree.vue'
import Wheel from '../../../frameworks/vue/Wheel.vue'
import CarouselExample from './CarouselExample.vue'
import ColorPickerPopoverExample from './ColorPickerPopoverExample.vue'
import CompareExample from './CompareExample.vue'
import Copy from '../../../frameworks/vue/Copy.vue'
import CropperExample from './CropperExample.vue'
import ContextMenuExample from './ContextMenuExample.vue'
import DialogExample from './DialogExample.vue'
import ComboboxActionExample from './ComboboxActionExample.vue'
import ListboxActionExample from './ListboxActionExample.vue'
import DialogSheetExample from './DialogSheetExample.vue'
import FieldExample from './FieldExample.vue'
import KanbanExample from './KanbanExample.vue'
import LogExample from './LogExample.vue'
import MenuExample from './MenuExample.vue'
import PanZoomExample from './PanZoomExample.vue'
import PanelExample from './PanelExample.vue'
import HoldExample from './HoldExample.vue'
import PopoverExample from './PopoverExample.vue'
import SortableExample from './SortableExample.vue'
import SplitterExample from './SplitterExample.vue'
import ToolbarExample from './ToolbarExample.vue'
import QrExample from './QrExample.vue'
import TooltipExample from './TooltipExample.vue'
import TourExample from './TourExample.vue'
import TranscriptExample from './TranscriptExample.vue'

/**
 * How each component is used. A component that takes markup of the page's is shown with it: a trigger,
 * panes, pictures, a control. The scenarios mount these, so every example here is one that runs.
 */
export const fixtures: Record<string, Component> = {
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
}

export { toast }
