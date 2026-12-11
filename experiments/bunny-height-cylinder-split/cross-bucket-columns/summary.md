# Cross-bucket column connections

Stripe phase of a tip is its arc length on the cut, measured from the left-seam end. After pairing, each connected pair with phases sA and sB meets at s* = (sA + sB) / 2, the point p* at that arc length. The tip moves to p*. A sample at distance t from the tip is shifted by w(t) * (p* - tip) with w(t) = 1 - u^2 (3 - 2u), u = clamp(t / L, 0, 1), and L = min(blend length 4.0, half the column). The other end uses the same rule and does not overlap this tail. Unpaired tips stay put. Shifted samples snap to the bucket mesh when the closest face is within 1.0; the paired tip is forced back to p*. The height file is the uncut field at those points. This pass does not change the pairs.

## Run

- Entry: `python3 scripts/connect-cross-bucket-columns.py`
- Threshold: 1.0 = 0.5 * unitW (unitW = 2.0). Along-cut arc length; a mutual pair whose distance is greater than this is discarded. The limit is half a stripe spacing, independent of any one model.
- On-cut distance: 0.01
- Height tolerance: 0.001 (uncut height versus the cut value)
- Blend length: 4.0
- Column source: isolines for every bucket (no per-bucket column file was present)

## Per cut

| cut | buckets | candidates | connected | discarded by threshold | removed for crossing | unpaired | one-to-one | crossing-free |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | C0–C1 | 88 / 84 | 82 | 0 | 0 | 6 / 2 | yes | yes |
| 1 | C1–C2 | 84 / 79 | 77 | 0 | 0 | 7 / 2 | yes | yes |
| 2 | C2–C3 | 76 / 72 | 70 | 0 | 0 | 6 / 2 | yes | yes |
| 3 | C3–C4 | 51 / 49 | 47 | 0 | 0 | 4 / 2 | yes | yes |

## Notes

Unpaired counts are candidate tips that stayed unconnected. A tip whose nearest opposite tip does not point back is not a pair. The threshold then drops mutual pairs whose along-cut distance is greater than the threshold, and the crossing pass drops pairs whose order disagrees across the cut.

- Cut 0: connected arc distance 0.0060 to 0.9114; columns with no tip on this cut 21 / 2; one-sided claims refused 6 / 2.
- Cut 1: connected arc distance 0.0052 to 0.9071; columns with no tip on this cut 2 / 0; one-sided claims refused 7 / 2.
- Cut 2: connected arc distance 0.0091 to 0.9055; columns with no tip on this cut 3 / 5; one-sided claims refused 6 / 2.
- Cut 3: connected arc distance 0.0218 to 0.9287; columns with no tip on this cut 26 / 1; one-sided claims refused 4 / 2.

## Chains

- Chains: 125
- Single-bucket: 31
- Crossing at least one cut: 94
- Spanning every bucket: 36

## Checks

- Final pairing is one-to-one: True
- Final pairing is crossing-free: True
- Smoothed joint gap: 0.0
- Smoothed phase gap: 0.0
- Paired-tip height error against the cut: 5.301334130569657e-07
- Inputs rewritten: False

