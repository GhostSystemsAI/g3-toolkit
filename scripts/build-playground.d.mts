// Types for the playground build wrapper, consumed by the unit fence.
export interface DemoBuildOptions {
  base?: string;
  outDir?: string;
  emptyOutDir?: boolean;
}
export function parseDemoArgs(argv: string[]): DemoBuildOptions;
