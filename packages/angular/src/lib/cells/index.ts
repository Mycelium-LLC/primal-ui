export * from './approval';
export * from './search';

import { PrimalApproval } from './approval';
import { PrimalSearch } from './search';

/** Cells: whole jobs, end to end, feedback included. imports: [PRIMAL_CELLS]. */
export const PRIMAL_CELLS = [PrimalApproval, PrimalSearch] as const;
