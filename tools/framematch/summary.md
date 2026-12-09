## What the scoreboard says (2026-12-09, branch am-framematch on am-realism)

No viewpoint passes a casual glance. Ranked by how many frames each failure ruins:

1. **people**: the streets are empty at hours when every photo is crowded. Nothing else in the frame can
   read as real while the street is deserted.
2. **clutter**: shopfront zones are one white rack and one glass kiosk repeated in a perfect line; real
   fronts spill goods, stools, standees, umbrellas and lanterns. Seasonal lantern strings on the side
   streets (Mid-Autumn 2014, CNY 2016) are missing.
3. **buildings**: facades are clean copies of one module in pastel paint, with no weathering, services or
   relief; prominent corners have the wrong building (Smith St / South Bridge Rd); a tree stands in the
   Smith St food street; glass towers and car parks appear where photos show shophouses.
4. **lighting**: the sky is always the blue partly-cloudy HDRI (overcast, rain and late-afternoon light are
   not drawn); the frame has a quarter less contrast range than a phone photo (sky and sunlit plaster never
   reach white at a matched exposure); night lacks the sodium-amber street light and lit signage.
5. **camera**: five of twelve cameras are hand-placed, and the render-refined ones reach a sky overlap
   of only 0.36 to 0.52: partly the solve, partly real geometry differences (street width, roof heights).

The photo camera stage (docs/framematch/CAMERA.md) closes the camera-look measures it can (exposure, white
balance, highlight colour, aberration, night brightness) but changes no score: the gaps above come first.
