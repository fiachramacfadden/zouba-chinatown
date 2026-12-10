"""Line-up spec for the people shots (the pp/shoot.py --lineup format): python3 lineup.py out.json 'scan:<name>:<m|f>,rbx:<name>,...' label
Same positions, headings, clip and times as pp/lineup.py, so rows are comparable; scans get the crowd's male or
female walk (debugSpawn female flag), as Rocketbox bodies do."""
import json, math, sys
cam = {"x": 56.8, "z": 290.0, "yaw": 115}
D = [3.2, 6.0, 10.0, 15.0]
LAT = [0.55, -0.9, 0.8, -0.6]
people = sys.argv[2].split(',')
label = sys.argv[3]
y = math.radians(cam['yaw'])
fwd = (-math.sin(y), math.cos(y))
right = (-fwd[1], fwd[0])
pts = []
js = ["(async()=>{const z=window.__zb;z.debugClearSpawned();",
      "if(!window.__hideCrowd){window.__hideCrowd=1;const f=()=>{const c=z.camera.position;for(const a of (window.__crowd?window.__crowd.director.agents:[])){if(a.body&&Math.hypot(a.x-c.x,a.z-c.z)<40)a.body.root.scale.setScalar(1e-4);}requestAnimationFrame(f)};f();}",
      "const out=[];"]
for i, p in enumerate(people):
    bits = p.split(':')
    kind, name = bits[0], bits[1]
    d = D[i % 4]
    x = cam['x'] + fwd[0] * d + right[0] * LAT[i % 4]
    zz = cam['z'] + fwd[1] * d + right[1] * LAT[i % 4]
    hd = math.atan2(-fwd[0], -fwd[1]) + (0.35 if i % 2 else -0.35)
    t = 0.2 + 0.27 * i
    pts.append([round(x, 2), round(zz, 2), d])
    if kind == 'scan':
        fem = 'true' if bits[2] == 'f' else 'false'
        js.append(f"try{{out.push(!!(await z.debugSpawn('/models/_scans/{name}.glb',{x:.2f},{zz:.2f},{hd:.3f},{{clip:'walk',t:{t},female:{fem}}})));}}catch(e){{out.push('{name}: '+String(e).slice(0,200))}}")
    else:
        js.append(f"try{{out.push(!!(await z.debugSpawn('rbx:{name}@{i+3}',{x:.2f},{zz:.2f},{hd:.3f},{{clip:'walk',t:{t}}})));}}catch(e){{out.push('{name}: '+String(e).slice(0,200))}}")
js.append("return out;})()")
json.dump([{"name": label, "js": "".join(js), "frames": 16, "people": pts}], open(sys.argv[1], 'w'))
