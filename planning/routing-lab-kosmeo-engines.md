# Routing Lab: kosmeo placement engines, measured route quality (A26)

Date: 2026-12-19. Plan: routing-lab-kosmeo-engine-a26 section 1
(docs/plans/routing-lab-kosmeo-engine-a26.md).

## What was measured

Every Routing Lab scenario at size M, placed by the g3t layered engine
and by each kosmeo 2D preset (kosmeo 0.4.0, seed 7, the Lab's default
seed), then routed by g3's `routeStructuralEdges` and graded by the
Lab's own `gradeRoutes` (src/demo/routing/quality.ts). Knobs as the
Lab opens: scenario default flow, layer gap 80 (also the kosmeo
clearance), nudge on, smart attach on, perimeter 12, anchor source,
anchor pitch off, default separation and straightness. The kosmeo
rows use the layered geometry of the same run as the template (box
sizes, compartments, ports) and kosmeo-placement.ts to turn kosmeo's
points into boxes.

Columns: crossings, bends, box violations (a route through a box it
neither starts nor ends at), unrouted edges, total route length in px.
"worse" marks a preset with MORE crossings or MORE violations than g3t
layered on that scenario. Every preset stays selectable; the label is
the record, not a filter. Numbers are as measured by a one-off harness
over the shipped module (the unit tests pin only the invariants:
determinism, no overlaps, all edges routed, zero violations on Span
Gauntlet M).

## Presets offered and left out

All twelve kosmeo 2D presets are offered (`classic`, `multilevel`,
`kosmeo` labelled "kosmeo: energy", `stress`, `springs`, `focus`,
`grouped`, `layered`, `tree`, `radial`, `balloon`, `circle`). None was
left out: each produced a placement with every edge routed on every
scenario at M. Two presets have a flow axis, `layered` and `tree`, and
are turned to the Flow control; the others ignore Flow.

## Results at size M


### span-gauntlet

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 1 | 34 | 0 | 0 | 9426 |  |
| kosmeo: classic | 1 | 49 | 0 | 0 | 4559 |  |
| kosmeo: multilevel | 1 | 50 | 0 | 0 | 4213 |  |
| kosmeo: energy | 9 | 68 | 0 | 0 | 8782 | worse |
| kosmeo: stress | 1 | 48 | 0 | 0 | 3968 |  |
| kosmeo: springs | 0 | 56 | 0 | 0 | 4305 |  |
| kosmeo: focus | 0 | 43 | 0 | 0 | 4003 |  |
| kosmeo: grouped | 3 | 47 | 0 | 0 | 9253 | worse |
| kosmeo: layered | 0 | 25 | 0 | 0 | 9884 |  |
| kosmeo: tree | 4 | 33 | 0 | 0 | 4358 | worse |
| kosmeo: radial | 5 | 74 | 0 | 0 | 9725 | worse |
| kosmeo: balloon | 5 | 63 | 0 | 0 | 9085 | worse |
| kosmeo: circle | 2 | 41 | 0 | 0 | 8628 | worse |

### fan-bus

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 18 | 72 | 0 | 0 | 12055 |  |
| kosmeo: classic | 35 | 93 | 0 | 0 | 8883 | worse |
| kosmeo: multilevel | 40 | 73 | 0 | 0 | 8046 | worse |
| kosmeo: energy | 41 | 94 | 0 | 0 | 11313 | worse |
| kosmeo: stress | 41 | 73 | 0 | 0 | 6553 | worse |
| kosmeo: springs | 35 | 86 | 0 | 0 | 7881 | worse |
| kosmeo: focus | 36 | 91 | 0 | 0 | 11254 | worse |
| kosmeo: grouped | 33 | 83 | 0 | 0 | 11926 | worse |
| kosmeo: layered | 15 | 69 | 0 | 0 | 11588 |  |
| kosmeo: tree | 29 | 87 | 0 | 0 | 12688 | worse |
| kosmeo: radial | 39 | 89 | 0 | 0 | 10137 | worse |
| kosmeo: balloon | 36 | 76 | 0 | 0 | 9704 | worse |
| kosmeo: circle | 36 | 111 | 0 | 0 | 10752 | worse |

### crossing-storm

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 170 | 134 | 0 | 0 | 17491 |  |
| kosmeo: classic | 87 | 94 | 0 | 0 | 11994 |  |
| kosmeo: multilevel | 72 | 101 | 0 | 0 | 11532 |  |
| kosmeo: energy | 76 | 79 | 0 | 0 | 12412 |  |
| kosmeo: stress | 83 | 87 | 0 | 0 | 12810 |  |
| kosmeo: springs | 75 | 94 | 0 | 0 | 14001 |  |
| kosmeo: focus | 81 | 93 | 0 | 0 | 14583 |  |
| kosmeo: grouped | 98 | 93 | 0 | 0 | 13844 |  |
| kosmeo: layered | 209 | 134 | 0 | 0 | 17990 | worse |
| kosmeo: tree | 106 | 113 | 0 | 0 | 15591 |  |
| kosmeo: radial | 114 | 102 | 0 | 0 | 13814 |  |
| kosmeo: balloon | 95 | 101 | 0 | 0 | 13009 |  |
| kosmeo: circle | 101 | 104 | 0 | 0 | 13624 |  |

### obstacle-maze

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 6 | 21 | 0 | 0 | 7048 |  |
| kosmeo: classic | 1 | 53 | 0 | 0 | 4735 |  |
| kosmeo: multilevel | 2 | 71 | 0 | 0 | 4812 |  |
| kosmeo: energy | 0 | 46 | 0 | 0 | 4400 |  |
| kosmeo: stress | 1 | 52 | 0 | 0 | 4356 |  |
| kosmeo: springs | 1 | 48 | 0 | 0 | 4658 |  |
| kosmeo: focus | 0 | 50 | 0 | 0 | 5164 |  |
| kosmeo: grouped | 3 | 52 | 0 | 0 | 13291 |  |
| kosmeo: layered | 2 | 44 | 0 | 0 | 7227 |  |
| kosmeo: tree | 4 | 53 | 0 | 0 | 4930 |  |
| kosmeo: radial | 2 | 57 | 0 | 0 | 10148 |  |
| kosmeo: balloon | 2 | 58 | 0 | 0 | 12378 |  |
| kosmeo: circle | 3 | 59 | 0 | 0 | 10369 |  |

### port-storm

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 0 | 9 | 0 | 0 | 2694 |  |
| kosmeo: classic | 2 | 32 | 0 | 0 | 4588 | worse |
| kosmeo: multilevel | 9 | 37 | 0 | 0 | 5727 | worse |
| kosmeo: energy | 10 | 35 | 0 | 0 | 4632 | worse |
| kosmeo: stress | 7 | 37 | 0 | 0 | 5676 | worse |
| kosmeo: springs | 5 | 23 | 0 | 0 | 4928 | worse |
| kosmeo: focus | 2 | 32 | 0 | 0 | 4584 | worse |
| kosmeo: grouped | 7 | 44 | 0 | 0 | 5376 | worse |
| kosmeo: layered | 1 | 17 | 0 | 0 | 3663 | worse |
| kosmeo: tree | 1 | 17 | 0 | 0 | 3663 | worse |
| kosmeo: radial | 5 | 43 | 0 | 0 | 6350 | worse |
| kosmeo: balloon | 3 | 34 | 0 | 0 | 5533 | worse |
| kosmeo: circle | 3 | 41 | 0 | 0 | 5913 | worse |

### cycle-tangle

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 1 | 38 | 0 | 0 | 5286 |  |
| kosmeo: classic | 0 | 58 | 0 | 0 | 2974 |  |
| kosmeo: multilevel | 0 | 60 | 0 | 0 | 2748 |  |
| kosmeo: energy | 0 | 37 | 0 | 0 | 4338 |  |
| kosmeo: stress | 0 | 38 | 0 | 0 | 2705 |  |
| kosmeo: springs | 0 | 28 | 0 | 0 | 2457 |  |
| kosmeo: focus | 0 | 37 | 0 | 0 | 4645 |  |
| kosmeo: grouped | 0 | 30 | 0 | 0 | 7399 |  |
| kosmeo: layered | 0 | 51 | 0 | 0 | 2836 |  |
| kosmeo: tree | 0 | 34 | 0 | 0 | 2779 |  |
| kosmeo: radial | 2 | 43 | 0 | 0 | 4833 | worse |
| kosmeo: balloon | 0 | 49 | 0 | 0 | 6617 |  |
| kosmeo: circle | 1 | 55 | 0 | 0 | 4620 |  |

### prune-wall

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 3 | 46 | 1 | 0 | 19721 |  |
| kosmeo: classic | 0 | 184 | 0 | 0 | 14922 |  |
| kosmeo: multilevel | 0 | 188 | 0 | 0 | 14883 |  |
| kosmeo: energy | 0 | 205 | 1 | 0 | 15304 |  |
| kosmeo: stress | 0 | 178 | 2 | 0 | 15005 | worse |
| kosmeo: springs | 0 | 152 | 0 | 0 | 13326 |  |
| kosmeo: focus | 3 | 202 | 2 | 0 | 22452 | worse |
| kosmeo: grouped | 3 | 183 | 1 | 0 | 44172 |  |
| kosmeo: layered | 1 | 48 | 0 | 0 | 19791 |  |
| kosmeo: tree | 0 | 33 | 1 | 0 | 9903 |  |
| kosmeo: radial | 1 | 148 | 0 | 0 | 27859 |  |
| kosmeo: balloon | 1 | 205 | 0 | 0 | 39100 |  |
| kosmeo: circle | 13 | 184 | 0 | 0 | 54910 | worse |

### counterflow-ladder

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 57 | 109 | 0 | 0 | 67219 |  |
| kosmeo: classic | 15 | 109 | 0 | 0 | 8286 |  |
| kosmeo: multilevel | 13 | 119 | 0 | 0 | 8855 |  |
| kosmeo: energy | 60 | 127 | 0 | 0 | 20075 | worse |
| kosmeo: stress | 18 | 108 | 0 | 0 | 9347 |  |
| kosmeo: springs | 10 | 108 | 0 | 0 | 9517 |  |
| kosmeo: focus | 12 | 103 | 0 | 0 | 10321 |  |
| kosmeo: grouped | 24 | 124 | 0 | 0 | 15041 |  |
| kosmeo: layered | 27 | 115 | 0 | 0 | 10987 |  |
| kosmeo: tree | 30 | 131 | 0 | 0 | 11449 |  |
| kosmeo: radial | 74 | 141 | 0 | 0 | 21257 | worse |
| kosmeo: balloon | 55 | 120 | 0 | 0 | 26310 |  |
| kosmeo: circle | 31 | 116 | 0 | 0 | 24162 |  |

### storm-sandwich

| engine | crossings | bends | violations | unrouted | length px | note |
|---|---|---|---|---|---|---|
| g3t-layered | 302 | 212 | 0 | 0 | 30246 |  |
| kosmeo: classic | 211 | 169 | 0 | 0 | 19792 |  |
| kosmeo: multilevel | 224 | 168 | 0 | 0 | 20564 |  |
| kosmeo: energy | 203 | 147 | 0 | 0 | 21545 |  |
| kosmeo: stress | 170 | 184 | 0 | 0 | 22343 |  |
| kosmeo: springs | 266 | 141 | 0 | 0 | 27070 |  |
| kosmeo: focus | 216 | 167 | 0 | 0 | 23512 |  |
| kosmeo: grouped | 263 | 171 | 0 | 0 | 23981 |  |
| kosmeo: layered | 240 | 198 | 0 | 0 | 21837 |  |
| kosmeo: tree | 255 | 150 | 0 | 0 | 23418 |  |
| kosmeo: radial | 341 | 205 | 0 | 0 | 25742 | worse |
| kosmeo: balloon | 267 | 167 | 0 | 0 | 26488 |  |
| kosmeo: circle | 196 | 171 | 0 | 0 | 21282 |  |

## Reading

- kosmeo: classic: fewer crossings (no more violations) than g3t layered on 6 of 9 scenarios, worse on 2.
- kosmeo: multilevel: fewer crossings (no more violations) than g3t layered on 6 of 9 scenarios, worse on 2.
- kosmeo: energy: fewer crossings (no more violations) than g3t layered on 5 of 9 scenarios, worse on 4.
- kosmeo: stress: fewer crossings (no more violations) than g3t layered on 5 of 9 scenarios, worse on 3.
- kosmeo: springs: fewer crossings (no more violations) than g3t layered on 7 of 9 scenarios, worse on 2.
- kosmeo: focus: fewer crossings (no more violations) than g3t layered on 6 of 9 scenarios, worse on 3.
- kosmeo: grouped: fewer crossings (no more violations) than g3t layered on 5 of 9 scenarios, worse on 3.
- kosmeo: layered: fewer crossings (no more violations) than g3t layered on 7 of 9 scenarios, worse on 2.
- kosmeo: tree: fewer crossings (no more violations) than g3t layered on 6 of 9 scenarios, worse on 3.
- kosmeo: radial: fewer crossings (no more violations) than g3t layered on 3 of 9 scenarios, worse on 6.
- kosmeo: balloon: fewer crossings (no more violations) than g3t layered on 6 of 9 scenarios, worse on 3.
- kosmeo: circle: fewer crossings (no more violations) than g3t layered on 4 of 9 scenarios, worse on 4.

Every engine routes every edge (unrouted is 0 throughout). On Prune
Wall g3t layered has 1 box violation; kosmeo stress and focus have 2
(worse), kosmeo energy, grouped and tree have 1, the rest 0. Every
other scenario has 0 violations under every engine.

g3t layered is best on Port Storm (0 crossings, 9 bends; every kosmeo
preset adds crossings and roughly doubles the bends there, because the
declared ports face the flow axis and a non-layered placement makes
the router wrap around boxes to reach them). On the dense scenarios
(Crossing Storm, Counterflow Ladder, Storm Sandwich) the force and
energy presets (classic, multilevel, springs, stress) cut crossings
by roughly a third to three quarters and shorten total route length.
Their bend counts are mixed: lower than g3t on Crossing Storm and Storm
Sandwich, far higher on Prune Wall (150 to 190 against 46), where a
non-layered placement of a wide wall forces many corners. kosmeo
layered sits closest to g3t layered, as expected, and is slightly
better on Span Gauntlet and Fan-In Bus but worse on Crossing Storm
(209 against 170). Radial and circle are the weakest overall.

These are seed-7 numbers; Re-layout under kosmeo advances the seed and
the numbers move with it.
