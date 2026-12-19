/**
 * The three.js side of Graph3DView: the only module in the toolkit that
 * imports `three` (an OPTIONAL peer; reachable only from the
 * `@g3-toolkit/react/scene3d` entry, enforced by
 * scripts/check-optional-peers.mjs).
 *
 * Draws for scale: every node is one instance of ONE InstancedMesh
 * (a low-poly sphere), every edge one pair in ONE LineSegments
 * geometry, so a 20k-node scene is two draw calls. It renders on
 * demand (the view calls render() when something changed), never in
 * a free-running loop. All the decisions (matrices, colours, the
 * camera) come from scene3d-model.ts; this file only moves typed
 * arrays into GPU buffers.
 */
import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Position3D } from "@g3-toolkit/core";

/** What Graph3DView needs from a renderer. A stub of this is how the
 *  view mounts in jsdom, which has no WebGL. */
export interface Scene3DRenderer {
  setSize(width: number, height: number, pixelRatio: number): void;
  setBackground(css: string): void;
  /** Replace the node and edge buffers (a different graph or new positions). */
  setGraph(
    matrices: Float32Array,
    colors: Float32Array,
    segments: Float32Array,
  ): void;
  /** Restyle in place: per-instance colours only. */
  setColors(colors: Float32Array): void;
  setEdgeColor(css: string): void;
  setCamera(eye: Position3D, target: Position3D): void;
  /** Instance index under a point in normalized device coords, or null. */
  pick(ndcX: number, ndcY: number): number | null;
  /** World point to CSS pixels; `visible` false when behind the camera. */
  project(
    p: Position3D,
    width: number,
    height: number,
  ): { x: number; y: number; visible: boolean };
  render(): void;
  dispose(): void;
}

export const FOV_DEG = 50;
/** Node count from which spheres drop to the coarse mesh. */
export const LARGE_SCENE = 4000;

export function createThreeRenderer(
  canvas: HTMLCanvasElement,
): Scene3DRenderer {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV_DEG, 1, 0.1, 1e7);
  // Two levels of detail: 80 triangles per node for small scenes,
  // 20 (a plain icosahedron) at LARGE_SCENE nodes and up, where the
  // triangle count, not the draw-call count, bounds the frame.
  const sphereFine = new IcosahedronGeometry(1, 1);
  const sphereCoarse = new IcosahedronGeometry(1, 0);
  const nodeMaterial = new MeshBasicMaterial({ color: 0xffffff });
  const edgeMaterial = new LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.5,
  });
  const raycaster = new Raycaster();
  const v = new Vector3();
  let nodes: InstancedMesh | null = null;
  let edges: LineSegments | null = null;

  function disposeGraph(): void {
    if (nodes) {
      scene.remove(nodes);
      nodes.dispose();
      nodes = null;
    }
    if (edges) {
      scene.remove(edges);
      edges.geometry.dispose();
      edges = null;
    }
  }

  return {
    setSize(width, height, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
    setBackground(css) {
      scene.background = new Color(css);
    },
    setGraph(matrices, colors, segments) {
      disposeGraph();
      const count = matrices.length / 16;
      const sphere = count >= LARGE_SCENE ? sphereCoarse : sphereFine;
      nodes = new InstancedMesh(sphere, nodeMaterial, count);
      nodes.instanceMatrix.array.set(matrices);
      nodes.instanceMatrix.needsUpdate = true;
      nodes.instanceColor = new InstancedBufferAttribute(
        Float32Array.from(colors),
        3,
      );
      nodes.instanceColor.setUsage(DynamicDrawUsage);
      nodes.computeBoundingSphere();
      scene.add(nodes);
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(segments, 3));
      edges = new LineSegments(g, edgeMaterial);
      scene.add(edges);
    },
    setColors(colors) {
      if (!nodes?.instanceColor) return;
      (nodes.instanceColor.array as Float32Array).set(colors);
      nodes.instanceColor.needsUpdate = true;
    },
    setEdgeColor(css) {
      edgeMaterial.color.set(css);
    },
    setCamera(eye, target) {
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(target.x, target.y, target.z);
      camera.updateMatrixWorld();
    },
    pick(ndcX, ndcY) {
      if (!nodes) return null;
      raycaster.setFromCamera(new Vector2(ndcX, ndcY), camera);
      const hit = raycaster.intersectObject(nodes, false)[0];
      return hit?.instanceId ?? null;
    },
    project(p, width, height) {
      v.set(p.x, p.y, p.z).project(camera);
      return {
        x: ((v.x + 1) / 2) * width,
        y: ((1 - v.y) / 2) * height,
        visible: v.z > -1 && v.z < 1,
      };
    },
    render() {
      renderer.render(scene, camera);
    },
    dispose() {
      disposeGraph();
      sphereFine.dispose();
      sphereCoarse.dispose();
      nodeMaterial.dispose();
      edgeMaterial.dispose();
      renderer.dispose();
    },
  };
}
