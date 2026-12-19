/**
 * Layout engine abstraction (M2.E1.T1).
 *
 * Defines a common interface for all layout algorithms. Each engine
 * takes a UGM and produces a position map. Pinned nodes are passed
 * as constraints; the engine must honor them.
 *
 * Framework-agnostic (D6).
 *
 * @see specs/02-functional-interaction.md R2.9
 */

import type { UGM } from "../ugm";

/** 2D position for a node. */
export interface Position {
  x: number;
  y: number;
}

/** Options common to all layout engines. */
export interface LayoutOptions {
  /** Nodes whose positions are fixed. The engine must not move them. */
  pinned?: Map<string, Position>;
  /** Whether to animate the transition (engines may ignore if unsupported). */
  animate?: boolean;
}

/** Result of a layout computation. */
export type LayoutResult = Map<string, Position>;

/**
 * Interface that all layout engines implement.
 * Engines are stateless; each call to compute() is independent.
 */
export interface LayoutEngine {
  /** Human-readable name for the UI (e.g., "Force-Directed"). */
  readonly name: string;
  /** Short identifier (e.g., "force", "hierarchical", "dagre"). */
  readonly id: string;
  /**
   * Compute positions for all nodes in the UGM.
   * Pinned nodes must appear in the result at their pinned positions.
   */
  compute(ugm: UGM, options?: LayoutOptions): Promise<LayoutResult>;
}

/** 3D position for a node (the 3D layout contract, beside the frozen 2D one). */
export interface Position3D {
  x: number;
  y: number;
  z: number;
}

/** Options common to 3D layout engines. */
export interface LayoutOptions3D {
  /** Nodes whose positions are fixed. The engine must not move them. */
  pinned?: Map<string, Position3D>;
}

/** Result of a 3D layout computation. */
export type LayoutResult3D = Map<string, Position3D>;

/**
 * Interface that 3D layout engines implement. Same contract as
 * LayoutEngine, one dimension up: stateless, and pinned nodes appear in
 * the result at their pinned positions.
 */
export interface LayoutEngine3D {
  /** Human-readable name for the UI. */
  readonly name: string;
  /** Short identifier (e.g., "kosmeo-3d"). */
  readonly id: string;
  /** Compute 3D positions for all nodes in the UGM. */
  compute(ugm: UGM, options?: LayoutOptions3D): Promise<LayoutResult3D>;
}
