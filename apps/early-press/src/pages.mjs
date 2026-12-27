/** The kinds of block, 'page' for none. */
export const BLOCKS = ['page', 'interaction', 'hover', 'viewport', 'idle', 'immediate', 'timer', 'when'];
/** Whether the reason stays, goes away or comes when the browser takes the page over. */
export const REASONS = ['stays', 'goes', 'comes'];
/** Every page there is: `interaction/stays`. */
export const PAGES = BLOCKS.flatMap((block) => REASONS.map((reason) => `${block}/${reason}`));
