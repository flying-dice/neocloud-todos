import 'uikit-lit/styles/fleet-base';
import 'uikit-lit/styles/fleet-list';
import 'uikit-lit/styles/fleet-toolbar';
import 'uikit-lit/styles/fleet-workspace';
import 'uikit-lit/styles/fleet-dialog';
import '../node_modules/uikit-lit/dist/foundation/system-fonts.js';
import '../node_modules/uikit-lit/dist/components/templates/window.js';
import '../node_modules/uikit-lit/dist/components/atoms/button.js';
import '../node_modules/uikit-lit/dist/components/atoms/image-view.js';
import '../node_modules/uikit-lit/dist/components/atoms/label.js';
import '../node_modules/uikit-lit/dist/components/atoms/switch.js';
import '../node_modules/uikit-lit/dist/components/atoms/text-field.js';
import '../node_modules/uikit-lit/dist/components/atoms/text-view.js';
import '../node_modules/uikit-lit/dist/components/atoms/date-picker.js';
import '../node_modules/uikit-lit/dist/components/atoms/activity-indicator-view.js';
import '../node_modules/uikit-lit/dist/components/molecules/content-unavailable-view.js';
import '../node_modules/uikit-lit/dist/components/organisms/menu.js';
import { UIImage } from '../node_modules/uikit-lit/dist/foundation/image.js';
import { hasSFSymbol } from '../node_modules/uikit-lit/dist/foundation/sf-symbols.js';

// SF Symbols the prototype and card use that the kit's open set does not bundle.
const files = import.meta.glob('../node_modules/@phosphor-icons/core/assets/{regular/{calendar-dots,clock-countdown,flag,list-checks},fill/{flag-fill,arrow-circle-up-fill}}.svg', {
  eager: true, query: '?raw', import: 'default',
});
const icons = {
  'calendar.badge.clock': 'regular/calendar-dots',
  'clock.badge.exclamationmark': 'regular/clock-countdown',
  'flag': 'regular/flag',
  'flag.fill': 'fill/flag-fill',
  'checklist': 'regular/list-checks',
  'arrow.up.circle.fill': 'fill/arrow-circle-up-fill',
};
UIImage.registerBundledSvgSymbols(Object.fromEntries(Object.entries(icons)
  .filter(([name]) => !hasSFSymbol(name))
  .map(([name, file]) => [name, files['../node_modules/@phosphor-icons/core/assets/' + file + '.svg']])));
