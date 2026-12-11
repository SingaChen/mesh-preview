# Column finish

Input geometry is the smoothed cross-bucket chains (smoothed/C*.obj and the sibling height files, assembled in chains.json order, low uncut height to high). The uncut height field is height_field_uncut.txt on root_mesh.obj, the same vertex order as the open-boundary mesh. Finishing connection measures surface distance, the geodesic on that mesh, between one column's high end and another column's low start. Mutual nearest is only among those endpoints. The surface distance has to be strictly under 1.5*unitH. unitH is 2, so the limit is 3. A start that already lies on the bottom rim, and an end that already lies on the top rim, are not candidates: those tips terminate on the model boundary, and the retreat step also leaves them in place. Column samples are located by walking from an interior sample. A tip on the side seam stays on the face reached from that walk, even when the other copy of the seam is a few 1e-7 closer. Side-seam endpoints stay candidates. The gap is bridged by the geodesic. Edge crossings are inserted so the polyline stays on the mesh. A pair is refused, and reported, when the joined uncut heights would not stay monotone at prominence 0.02. Clearance of a point is the geodesic from that point to the nearest point of any other column, not the straight chord. The chord is only a lower bound: when it is already at least 0.5*unitW, the surface distance is too and the geodesic is not computed. unitW is a length on the surface, and the same mesh distance is used for the join, so a fold or the open side seam cannot make two columns look crowded when the walk between them is long. Retreat is planned against the joined columns before any endpoint moves. An endpoint on the top or bottom rim does not move. Any other endpoint closer than 0.5*unitW walks back along its own column to the first place its surface clearance reaches 0.5*unitW. If the walk reaches the far end and is still too close, or the two walks consume the column, the column is deleted. The closeness check then runs on the columns that remain. A column is deleted when the portion of its own arc length that stays closer than 0.5*unitW to some other remaining column is more than one fifth. A single touching point has no length.

## Run

- Entry: `python3 scripts/finish-connected-columns.py`
- Input: `experiments/bunny-height-cylinder-split/cross-bucket-columns`
- Join threshold: 3.0 = 1.5 * unitH, unitH = 2.0, strict surface distance
- Clearance: 1.0 = 0.5 * unitW, unitW = 2.0
- Close fraction: more than 0.2 of the column's own arc length

## Counts

- Chains before: 125
- Finishing joins: 4
- Joins refused: 0
- Chains after joins: 121
- Endpoints retreated: 15
- Columns deleted because retreat could not reach 0.5*unitW: 0
- Columns deleted by the 1/5 closeness check: 0
- Chains after: 121

## Refused joins

None.

## Accepted joins

- [53] -> [100]: surface distance 1.9273 (new at 1.5*unitH)
- [102] -> [103]: surface distance 0.1887 (already connected at 0.5*unitH)
- [105] -> [64]: surface distance 1.5496 (new at 1.5*unitH)
- [111] -> [112]: surface distance 1.2272 (new at 1.5*unitH)

## Joins new at 1.5*unitH

- [53] -> [100]: surface distance 1.9273
- [105] -> [64]: surface distance 1.5496
- [111] -> [112]: surface distance 1.2272

## Retreat

- sources [14] high: arc 0.9674, clearance 0.1539 -> 1.0000
- sources [15] low: arc 0.4171, clearance 0.6446 -> 1.0000
- sources [30] high: arc 0.8082, clearance 0.2359 -> 1.0000
- sources [56] high: arc 0.3361, clearance 0.7294 -> 1.0000
- sources [65] high: arc 0.2509, clearance 0.7838 -> 1.0000
- sources [67] high: arc 0.4475, clearance 0.5835 -> 1.0000
- sources [84] high: arc 0.6782, clearance 0.4413 -> 1.0000
- sources [85] high: arc 0.1730, clearance 0.9157 -> 1.0000
- sources [86] low: arc 1.1869, clearance 0.7707 -> 1.0000
- sources [89] high: arc 0.1244, clearance 0.9144 -> 1.0000
- sources [97] high: arc 0.0203, clearance 0.9815 -> 1.0000
- sources [99] high: arc 0.0591, clearance 0.9582 -> 1.0000
- sources [111, 112] low: arc 0.5759, clearance 0.6758 -> 1.0000
- sources [113] high: arc 0.1945, clearance 0.8818 -> 1.0000
- sources [119] low: arc 0.1951, clearance 0.8178 -> 1.0000

