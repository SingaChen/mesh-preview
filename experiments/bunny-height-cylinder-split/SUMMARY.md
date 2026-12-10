# Height-cylinder split experiment

Cut height = minimum height-field value among all interior extrema (turns: local max and min with prominence 0.02) on non-monotone strip isolines of the current piece. Not the isoline global minimum.

Stopped: all_pieces_monotone
Rounds: 4
Cut heights: [0.256165, 0.295924, 0.358598, 0.638963]

## Rounds
- round 0: cut h=0.256165 on root (markers before=23)
  - root_low0_h0.256165: isolines=109 markers=0 nonmono_lines=0 h=[0.0000,0.2562]
  - root_high0_h0.256165: isolines=90 markers=11 nonmono_lines=11 h=[0.2562,1.0000]
- round 1: cut h=0.295924 on root_high0_h0.256165 (markers before=11)
  - root_high0_h0.256165_low0_h0.295924: isolines=86 markers=0 nonmono_lines=0 h=[0.2562,0.2959]
  - root_high0_h0.256165_high0_h0.295924: isolines=86 markers=6 nonmono_lines=6 h=[0.2959,1.0000]
- round 2: cut h=0.358598 on root_high0_h0.256165_high0_h0.295924 (markers before=6)
  - root_high0_h0.256165_high0_h0.295924_low0_h0.358598: isolines=79 markers=0 nonmono_lines=0 h=[0.2959,0.3586]
  - root_high0_h0.256165_high0_h0.295924_high0_h0.358598: isolines=78 markers=1 nonmono_lines=1 h=[0.3586,1.0000]
- round 3: cut h=0.638963 on root_high0_h0.256165_high0_h0.295924_high0_h0.358598 (markers before=1)
  - root_high0_h0.256165_high0_h0.295924_high0_h0.358598_low0_h0.638963: isolines=77 markers=0 nonmono_lines=0 h=[0.3586,0.6390]
  - root_high0_h0.256165_high0_h0.295924_high0_h0.358598_high0_h0.638963: isolines=50 markers=0 nonmono_lines=0 h=[0.6390,1.0000]

## Final pieces
- root_low0_h0.256165: V=2826 F=5210 h=[0.0000,0.2562] isolines=109 markers=0
- root_high0_h0.256165_low0_h0.295924: V=800 F=1124 h=[0.2562,0.2959] isolines=86 markers=0
- root_high0_h0.256165_high0_h0.295924_low0_h0.358598: V=846 F=1244 h=[0.2959,0.3586] isolines=79 markers=0
- root_high0_h0.256165_high0_h0.295924_high0_h0.358598_low0_h0.638963: V=1430 F=2484 h=[0.3586,0.6390] isolines=77 markers=0
- root_high0_h0.256165_high0_h0.295924_high0_h0.358598_high0_h0.638963: V=944 F=1685 h=[0.6390,1.0000] isolines=50 markers=0
