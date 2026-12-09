"""Debug view: every panel region in its own flat colour, from the front three-quarter and the rear three-quarter.
   python regions_view.py -- <blend> <out.png>"""
import sys, os, math, colorsys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'lib'), HERE]
import bpy, numpy as np
from blx import look_camera
from look import cycles
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=a[0])
s = bpy.context.scene
for o in list(s.objects):
    if o.name != 'body':
        o.hide_render = True
b = bpy.data.objects['body']; me = b.data
reg = np.zeros(len(me.polygons), int); me.attributes['region'].data.foreach_get('value', reg)
me.materials.clear()
for k in range(40):
    m = bpy.data.materials.new('r%d' % k); m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*colorsys.hsv_to_rgb((k * 0.618) % 1, 0.7, 0.9), 1)
    me.materials.append(m)
me.polygons.foreach_set('material_index', reg); me.update()
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
cycles(s, 1000, 700, samples=8, denoise=False)
from PIL import Image
tiles = []
for k, (e, t, l) in enumerate((((3.2, 1.3, 4.6), (0.3, 0.55, 1.6), 35), ((-3.0, 1.5, -4.4), (-0.2, 0.7, -1.6), 35))):
    s.camera = look_camera('c%d' % k, e, t, l)
    s.render.filepath = a[1] + '_%d.png' % k; bpy.ops.render.render(write_still=True)
    tiles.append(Image.open(s.render.filepath).convert('RGB'))
o = Image.new('RGB', (2000, 700)); o.paste(tiles[0], (0, 0)); o.paste(tiles[1], (1000, 0)); o.save(a[1])
