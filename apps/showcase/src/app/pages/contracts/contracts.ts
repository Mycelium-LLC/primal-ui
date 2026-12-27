import data from '../../../../../../packages/contracts/contracts.json';

/** A component's contract, as packages/contracts/schema.json describes it. */
export interface Contract {
  id: string;
  name: string;
  layer: 'primitive' | 'cell' | 'surface';
  layerWhy: string;
  promise: string;
  expectation: string;
  evidence: string;
  behaviour: string[];
  context: string;
  relationships: string[];
  states: string[];
  accessibility: string[];
  failures: string[];
  do: string[];
  dont: string[];
  /** The rules a build can test with primal-ux-check. */
  checks?: { id: string; says: string; fix: string }[];
  api: {
    css: string[];
    angular?: string[];
    /** The attributes you set, with the exact value to write. */
    attributes?: { name: string; on: string; value?: string; means: string; default?: true }[];
    notes?: string[];
    services?: { call: string; options: string[] }[];
    /** Every input, output and option, read from the adapter's source. */
    reference?: { of: string; members: { name: string; kind: 'input' | 'model' | 'output' | 'option'; type: string; required?: true; default?: string; about?: string }[] }[];
  };
  usage: { import?: string; markup: string; component?: string };
  example: string;
}

/** Every contract, generated from packages/contracts/src: the pages below are built from these, nothing by hand. */
export const CONTRACTS = data.contracts as Contract[];

/** How a template writes it: [label], [(open)], (dismissed); an option is a plain field. */
export const written = (m: { name: string; kind: string }) => ({ input: `[${m.name}]`, model: `[(${m.name})]`, output: `(${m.name})` })[m.kind] ?? m.name;

export const LAYERS = [
  { layer: 'primitive', title: 'Primitives', means: 'Parts of a promise that are not yet a whole job.' },
  { layer: 'cell', title: 'Cells', means: 'One complete, predictable job each, built from primitives.' },
  { layer: 'surface', title: 'Surfaces', means: 'Places where cells serve a journey.' },
] as const;
