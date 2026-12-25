export * from './search';

import { PrimalSearch } from './search';

/** Cells: whole jobs, end to end, feedback included. imports: [PRIMAL_CELLS]. */
export const PRIMAL_CELLS = [PrimalSearch] as const;
