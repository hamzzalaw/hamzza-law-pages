// Side-effect entry for the slot seam. Importing this module registers every panel that
// exists in components/slots/panels/ at the moment the site was built.

import './generated';

export { Slot, registerPanel, panelsFor } from './registry';
export type { SlotProps } from './registry';
