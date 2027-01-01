/**
 * RDF Graph model and ProjectionPipeline (M4.E1.T1).
 *
 * The pipeline transforms raw RDF triples into the UGM through an
 * ordered sequence of collapse steps. Each step removes a class of
 * RDF-specific patterns (rdf:type, literals, blank nodes, lists,
 * reification) and folds the information into node/edge properties.
 *
 * Framework-agnostic (D6).
 *
 * @see specs/04-technical-projection.md R4.1
 * @see specs/g3t/spec.md#decisions D2
 */

// @see specs/04-technical-projection.md R4.4: Holonic
// ProjectionPipeline instances are accepted as drop-in replacements
// (compatibility verified in projection.test.ts, M4.E3.T2).
import { UGM } from "../ugm";
import { tripleEdgeKey } from "./triple-edge-key";

// ── RDF Graph Model ─────────────────────────────────────────────────

export type RDFObjectType = "uri" | "literal" | "bnode";

export interface RDFTriple {
  subject: string;
  predicate: string;
  object: string;
  objectType: RDFObjectType;
  datatype?: string;
  language?: string;
}

export interface RDFGraph {
  triples: RDFTriple[];
}

// ── Well-known IRIs ─────────────────────────────────────────────────

export const RDF = {
  type: "http://www.w3.org/1999/02/22-rdf-syntax-ns#type",
  first: "http://www.w3.org/1999/02/22-rdf-syntax-ns#first",
  rest: "http://www.w3.org/1999/02/22-rdf-syntax-ns#rest",
  nil: "http://www.w3.org/1999/02/22-rdf-syntax-ns#nil",
  subject: "http://www.w3.org/1999/02/22-rdf-syntax-ns#subject",
  predicate: "http://www.w3.org/1999/02/22-rdf-syntax-ns#predicate",
  object: "http://www.w3.org/1999/02/22-rdf-syntax-ns#object",
  Statement: "http://www.w3.org/1999/02/22-rdf-syntax-ns#Statement",
} as const;

// ── Pipeline ────────────────────────────────────────────────────────

/**
 * A transform step in the projection pipeline.
 * Takes an RDFGraph and returns a modified RDFGraph.
 */
export interface ProjectionStep {
  (graph: RDFGraph): RDFGraph;
  /**
   * The structural nodes (list cells, reified statements) this step
   * folds into other nodes. The pipeline keeps their triples away from
   * earlier steps that would delete them, and does not draw them as
   * nodes once this step has run.
   */
  folds?: (graph: RDFGraph) => ReadonlySet<string>;
}

export interface ProjectionStepConfig {
  /** Human-readable name for the step. */
  name: string;
  /** The transform function. */
  transform: ProjectionStep;
  /** Whether this step is currently enabled. */
  enabled: boolean;
}

/**
 * ProjectionPipeline: ordered sequence of collapse transforms.
 *
 * Usage:
 *   const pipeline = new ProjectionPipeline();
 *   pipeline.addStep({ name: "Type Collapse", transform: typeCollapse, enabled: true });
 *   const ugm = pipeline.project(rdfGraph);
 */
export class ProjectionPipeline {
  private readonly steps: ProjectionStepConfig[] = [];

  /** Add a step to the end of the pipeline. */
  addStep(step: ProjectionStepConfig): void {
    this.steps.push(step);
  }

  /** Get all steps (for UI display / toggling). */
  getSteps(): ReadonlyArray<ProjectionStepConfig> {
    return this.steps;
  }

  /** Enable or disable a step by name. */
  setStepEnabled(name: string, enabled: boolean): void {
    const step = this.steps.find((s) => s.name === name);
    if (step) step.enabled = enabled;
  }

  /**
   * Run all enabled steps in order, then convert the result to UGM.
   * Types and literal properties come from the INPUT graph, so they
   * are preserved regardless of which collapses are enabled. Nodes a
   * step folded away (see `ProjectionStep.folds`) are left out.
   */
  project(input: RDFGraph): UGM {
    const { graph, folded } = this.runSteps(input);

    // Collect types and properties from the full input graph
    const preTypes = new Map<string, string[]>();
    const preProps = new Map<string, Record<string, unknown>>();

    for (const t of input.triples) {
      if (folded.has(t.subject)) {
        // A reified statement's subject receives its metadata, so it
        // needs a node even when the statement itself is not asserted.
        if (
          t.predicate === RDF.subject &&
          t.objectType === "uri" &&
          !t.object.startsWith("_:") &&
          !folded.has(t.object)
        ) {
          if (!preTypes.has(t.object)) preTypes.set(t.object, []);
          if (!preProps.has(t.object)) preProps.set(t.object, {});
        }
        continue;
      }
      if (t.subject.startsWith("_:")) continue;
      if (!preTypes.has(t.subject)) preTypes.set(t.subject, []);
      if (!preProps.has(t.subject)) preProps.set(t.subject, {});

      if (t.predicate === RDF.type && t.objectType === "uri") {
        preTypes.get(t.subject)?.push(localPart(t.object));
      }
      if (t.objectType === "literal") {
        const props = preProps.get(t.subject);
        if (props)
          props[localPart(t.predicate)] = castLiteral(t.object, t.datatype);
      }
      if (
        t.objectType === "uri" &&
        !t.object.startsWith("_:") &&
        !folded.has(t.object) &&
        t.predicate !== RDF.type
      ) {
        if (!preTypes.has(t.object)) preTypes.set(t.object, []);
        if (!preProps.has(t.object)) preProps.set(t.object, {});
      }
    }

    // Build UGM from the collected data + remaining triples
    const ugm = new UGM();

    for (const [id, types] of preTypes) {
      const props = preProps.get(id) ?? {};
      ugm.addNode(id, {
        types: types.length > 0 ? types : ["Resource"],
        properties: { ...props },
      });
    }

    // Add edges from remaining URI-to-URI triples. The edge id is the
    // triple's `tripleEdgeKey` (issue #48): the same input yields the
    // same ids on every projection, and the key is shared with the
    // SPARQL adapter so a triple has one id whichever path it came
    // through. A triple listed twice in the input (the usual source
    // is a SELECT that binds it in two rows) used to become two
    // parallel edges; first occurrence wins and the later one is
    // skipped. No collapse step produces a resource-object triple
    // (they filter triples or emit literal ones), so this is the one
    // place the pipeline makes edges.
    for (const t of graph.triples) {
      if (t.subject.startsWith("_:") || t.object.startsWith("_:")) continue;
      if (t.objectType !== "uri") continue;
      const key = tripleEdgeKey(t.subject, t.predicate, t.object);
      if (ugm.hasEdge(key)) continue;
      // Auto-create nodes for URI objects not yet in UGM
      // (handles type class nodes when typeCollapse is off)
      if (!ugm.hasNode(t.subject)) {
        ugm.addNode(t.subject, { types: ["Resource"], properties: {} });
      }
      if (!ugm.hasNode(t.object)) {
        ugm.addNode(t.object, { types: ["Resource"], properties: {} });
      }
      ugm.addEdge(t.subject, t.object, { key, type: localPart(t.predicate) });
    }

    // Process synthetic literals from collapse steps (e.g. blank-node inlining)
    for (const t of graph.triples) {
      if (t.subject.startsWith("_:")) continue;
      if (t.objectType !== "literal") continue;
      if (ugm.hasNode(t.subject)) {
        const key = localPart(t.predicate);
        const existing = ugm.getNode(t.subject)?.properties;
        if (existing && !(key in existing)) {
          ugm.updateNodeProperties(t.subject, {
            [key]: castLiteral(t.object, t.datatype),
          });
        }
      }
    }

    return ugm;
  }

  /**
   * Run the enabled steps in order. A step without `folds` only sees
   * the triples no later enabled step folds: Type, Literal and
   * Blank-Node collapse would otherwise delete the rdf:Statement types
   * and list cells that Reification and List collapse match on.
   */
  private runSteps(input: RDFGraph): { graph: RDFGraph; folded: Set<string> } {
    const enabled = this.steps.filter((s) => s.enabled);
    const folded = new Set<string>();
    let graph: RDFGraph = { triples: [...input.triples] };

    enabled.forEach(({ transform }, i) => {
      if (transform.folds) {
        for (const id of transform.folds(graph)) folded.add(id);
        graph = transform(graph);
        return;
      }
      const reserved = new Set<string>();
      for (const later of enabled.slice(i + 1)) {
        for (const id of later.transform.folds?.(graph) ?? []) reserved.add(id);
      }
      if (reserved.size === 0) {
        graph = transform(graph);
        return;
      }
      const visible: RDFTriple[] = [];
      const withheld: RDFTriple[] = [];
      for (const t of graph.triples) {
        (isReserved(t, reserved) ? withheld : visible).push(t);
      }
      graph = {
        triples: [...transform({ triples: visible }).triples, ...withheld],
      };
    });

    return { graph, folded };
  }
}

/** Does this triple belong to a structure a later step folds? */
function isReserved(t: RDFTriple, reserved: ReadonlySet<string>): boolean {
  const toReserved = t.objectType !== "literal" && reserved.has(t.object);
  if (!reserved.has(t.subject)) return toReserved;
  // An ordinary blank node under a NAMED structural node stays visible,
  // so blank-node resolution can still inline it there.
  return (
    toReserved ||
    t.subject.startsWith("_:") ||
    t.objectType === "literal" ||
    !t.object.startsWith("_:")
  );
}

// ── Utilities ───────────────────────────────────────────────────────

/** Extract the local name from an IRI or CURIE (after last #, /, or :). */
export function localPart(iri: string): string {
  const hashIdx = iri.lastIndexOf("#");
  if (hashIdx >= 0) return iri.slice(hashIdx + 1);
  const slashIdx = iri.lastIndexOf("/");
  if (slashIdx >= 0) return iri.slice(slashIdx + 1);
  const colonIdx = iri.lastIndexOf(":");
  if (colonIdx >= 0) return iri.slice(colonIdx + 1);
  return iri;
}

/** Cast an RDF literal string to a JS value based on datatype. */
export function castLiteral(value: string, datatype?: string): unknown {
  if (!datatype) return value;
  if (
    datatype.endsWith("#integer") ||
    datatype.endsWith("#int") ||
    datatype.endsWith("#long")
  ) {
    return parseInt(value, 10);
  }
  if (
    datatype.endsWith("#float") ||
    datatype.endsWith("#double") ||
    datatype.endsWith("#decimal")
  ) {
    return parseFloat(value);
  }
  if (datatype.endsWith("#boolean")) {
    return value === "true";
  }
  return value;
}
