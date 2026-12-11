import 'uikit-lit/styles/fleet-toolbar';
import 'uikit-lit/styles/fleet-workspace';
import 'uikit-lit/styles/fleet-list';
import 'uikit-lit/styles/fleet-dialog';
// These upstream modules register their custom elements when evaluated.
import '../node_modules/uikit-lit/dist/foundation/system-fonts.js';
import '../node_modules/uikit-lit/dist/components/templates/window.js';
import '../node_modules/uikit-lit/dist/components/atoms/button.js';
import '../node_modules/uikit-lit/dist/components/atoms/image-view.js';
import '../node_modules/uikit-lit/dist/components/atoms/switch.js';
import '../node_modules/uikit-lit/dist/components/atoms/activity-indicator-view.js';
import '../node_modules/uikit-lit/dist/components/atoms/date-picker.js';
import { UIImage } from '../node_modules/uikit-lit/dist/foundation/image.js';
import flagSource from '@phosphor-icons/core/assets/fill/flag-fill.svg?raw';

const flag = new DOMParser().parseFromString(flagSource, 'image/svg+xml').documentElement;
UIImage.registerSymbols({
  'flag.fill': {
    viewBox: flag.getAttribute('viewBox'),
    svg: `<g fill="currentColor">${flag.innerHTML}</g>`,
  },
});
