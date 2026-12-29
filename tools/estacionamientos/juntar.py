# Junta cada par antes/después en una sola lámina liviana. Desde la raíz:
#   python3 -I tools/estacionamientos/juntar.py <carpeta de capturas> tools/estacionamientos/laminas
import sys, pathlib
from PIL import Image, ImageDraw, ImageFont
de, a = map(pathlib.Path, sys.argv[1:3]); a.mkdir(parents=True, exist_ok=True)
for f in sorted(de.glob('*_despues.jpg')):
    n = f.name[:-len('_despues.jpg')]
    L = Image.new('RGB', (1124, 316), 'white')
    for i, c in enumerate(('antes', 'despues')):
        im = Image.open(de / f'{n}_{c}.jpg').resize((560, 315), Image.LANCZOS)
        d = ImageDraw.Draw(im); d.rectangle([0, 0, 58, 15], fill='black'); d.text((4, 2), 'antes' if i == 0 else 'después', fill='white', font=ImageFont.load_default(12))
        L.paste(im, (i * 564, 0))
    L.save(a / f'{n}.jpg', quality=62, optimize=True, progressive=True)
