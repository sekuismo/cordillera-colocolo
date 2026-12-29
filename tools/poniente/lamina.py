import sys, pathlib
from PIL import Image, ImageDraw
d = pathlib.Path(sys.argv[1]); ids = sys.argv[3:]
L = Image.new('RGB', (1200, 400 * ((len(ids) + 1) // 2)))
for n, i in enumerate(ids):
    im = Image.open(d / f'{i}_v.png').convert('RGB').resize((600, 400)); ImageDraw.Draw(im).text((8, 8), i, fill=(255, 255, 0))
    L.paste(im, ((n % 2) * 600, (n // 2) * 400))
L.save(sys.argv[2], quality=85)
