"""out/hero/layout_*.raw (from dump_layout.ts) -> one PNG per channel, flipped so +c is up."""
import glob, numpy as np
from PIL import Image
for f in glob.glob('out/hero/layout_*.raw'):
    b = open(f, 'rb').read()
    i = b.index(b'\n')
    W, H = map(int, b[:i].split())
    a = np.frombuffer(b[i + 1:], np.uint8).reshape(H, W, 4)[::-1]
    for k, ch in enumerate('rgba'):
        Image.fromarray(a[..., k]).save(f[:-4] + '_' + ch + '.png')
    print(f, W, H, [int(a[..., k].mean()) for k in range(4)])
