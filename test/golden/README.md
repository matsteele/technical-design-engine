# Golden drawings

Made by the Python drawing code this package ports, with Python 3.12.7.
Twelve files: two scenes (`scene-small.json`, `scene-large.json`), tilted and flat, at each `--step`.
The port must write the same bytes. Do not regenerate them from the port, except where a change to the
pictures is meant and listed in the CHANGELOG: 0.3.0 remade the four tilted `layers` and `processes`
drawings (the floor) and the two flat `processes` drawings (one group for each line, same elements). 0.4.0 remade
the tilted `layers` and `processes` drawings (people on the floor, the process over the row) and the flat
`processes` drawings (the drop to where a result lands).

`sheet-*.txt` is what the Python `sheet.py` printed for `sheet-*.json` over a tilted drawing.
`sheet-starter.json` is its sample; `sheet-mixed.json` raises each of the four warnings. Both are read over
`sheet-drawing.svg`, the 0.2.1 tilted drawing, kept so that the printed text does not move when a drawing does.
