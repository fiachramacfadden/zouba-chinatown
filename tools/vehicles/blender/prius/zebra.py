"""Surface check: the body in a world of horizontal light rings, mirror-like paint, from four angles.
   python zebra.py -- <dir with cage.json, chart.bin> <out.png>   (env EXTRA, BEND, LEVEL)"""
import sys, os, math, json
sys.path[:0] = [os.path.join(os.path.dirname(__file__), '..', 'lib'), os.path.dirname(__file__)]
import bpy
from blx import reset, look_camera
from fit import Chart, make_cage, fit_cage
from look import principled, cycles
a = sys.argv[sys.argv.index('--') + 1:]
s = reset()
C = json.load(open(os.path.join(a[0], 'cage.json')))
chart = Chart(os.path.join(a[0], 'chart.bin'))
ob, X, maps = make_cage(chart, C, extra=int(os.environ.get('EXTRA', '1')))
fit_cage(ob, chart, maps, bend=float(os.environ.get('BEND', '2e-3')))
ob.modifiers['subd'].levels = 4
ob.data.materials.append(principled('mirror', (0.02, 0.02, 0.025), rough=0.02, metal=1.0))
w = bpy.data.worlds.new('z'); s.world = w; w.use_nodes = True; nt = w.node_tree
tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Generated'], sep.inputs[0])
m = nt.nodes.new('ShaderNodeMath'); m.operation = 'MULTIPLY'; m.inputs[1].default_value = 110.0; nt.links.new(sep.outputs['Z'], m.inputs[0])
sn = nt.nodes.new('ShaderNodeMath'); sn.operation = 'SINE'; nt.links.new(m.outputs[0], sn.inputs[0])
st = nt.nodes.new('ShaderNodeMath'); st.operation = 'GREATER_THAN'; st.inputs[1].default_value = 0.3; nt.links.new(sn.outputs[0], st.inputs[0])
bg = nt.nodes['Background']; nt.links.new(st.outputs[0], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0
cams = [((5.5, 1.4, 7.8), 28), ((-6, 1.6, -7), 30), ((0.2, 1.2, 9.5), 30), ((-8.5, 1.0, 0.3), 26)]
cycles(s, 800, 500, samples=12, denoise=False)
s.view_settings.view_transform = 'Standard'
from PIL import Image
tiles = []
for k, (eye, fov) in enumerate(cams):
    c = look_camera('c%d' % k, eye, (0, 0.65, 0), lens=36 / (2 * math.tan(math.radians(fov) / 2)))
    s.camera = c
    s.render.filepath = a[1] + '_%d.png' % k
    bpy.ops.render.render(write_still=True)
    tiles.append(Image.open(s.render.filepath).convert('RGB'))
out = Image.new('RGB', (1600, 1000))
for k, t in enumerate(tiles):
    out.paste(t, ((k % 2) * 800, (k // 2) * 500))
out.save(a[1])
