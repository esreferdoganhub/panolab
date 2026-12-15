#!/usr/bin/env python3
"""PanoLab'ı tek HTML dosyasına derler.
dist/panolab.html          -> her yerde açılır / barındırılır (tam belge)
dist/panolab-artifact.html -> Claude Artifact olarak yayınlanan sürüm (iskelet sunucu tarafından eklenir)
"""
import base64
import json
import pathlib
import xml.etree.ElementTree as ET
root = pathlib.Path(__file__).parent
src = root / 'src'
order = ['ui.js', 'sound.js', 'engine.js', 'presets.js', 'norm.js', 'board.js', 'power.js', 'deviceart.js', 'panel.js','panelinfo.js', 'scene.js', 'components.js', 'lab.js', 'home.js', 'views.js', 'plcview.js', 'plcpano.js', 'plc-projects.js', 'plc.js', 'vfd.js', 'ges.js', 'learn.js', 'app.js']
js = '\n'.join((src / f).read_text(encoding='utf-8') for f in order)
for name, (w, h) in {'breaker': (944, 1342), 'contactor': (832, 1576), 'panel': (994, 530), 'timer': (168, 372), 'plc': (2906, 1474)}.items():
    data = base64.b64encode((src / 'assets' / f'{name}-reference.png').read_bytes()).decode('ascii')
    js = js.replace(f'<!--ref-{name}-->', f'<image id="ref-{name}" width="{w}" height="{h}" href="data:image/png;base64,{data}"/>')
svg_namespace = 'http://www.w3.org/2000/svg'
ET.register_namespace('', svg_namespace)
device_symbols = {}
device_art_dir = src / 'assets' / 'device-art'
indicators = {
    'role': (76, 79), 'selenoid-valf': (69, 45), 'kapasitif-sensor': (20, 48)
}
for name in indicators:
    path = device_art_dir / f'{name}.svg'
    svg = ET.parse(path).getroot()
    if svg.get('viewBox') != '0 0 96 96' or svg.find(f"{{{svg_namespace}}}g[@id='pl-device-{name}']") is None:
        raise ValueError(f'Invalid device artwork: {path.name}')
    if not path.with_suffix('.webp').is_file():
        raise FileNotFoundError(path.with_suffix('.webp'))
for path in sorted(device_art_dir.glob('*.webp')):
    name = path.stem
    webp = base64.b64encode(path.read_bytes()).decode('ascii')
    # Render the surface in the SVG coordinate system with a separate live indicator.
    drawing = ET.Element(f'{{{svg_namespace}}}g', {'id': f'pl-device-{name}'})
    ET.SubElement(drawing, f'{{{svg_namespace}}}image', {
        'x': '4', 'y': '4', 'width': '88', 'height': '88',
        'href': f'data:image/webp;base64,{webp}',
        'style': 'clip-path:var(--equipment-image-clip,none)',
    })
    if name in indicators:
        led_x, led_y = indicators[name]
        ET.SubElement(drawing, f'{{{svg_namespace}}}circle', {
            'cx': str(led_x), 'cy': str(led_y), 'r': '3.25',
            'fill': '#7debb5', 'stroke': '#315943', 'stroke-width': '.75',
            'style': 'opacity:var(--equipment-image-state,0)',
        })
    device_symbols[name] = ET.tostring(drawing, encoding='unicode')
js = js.replace('/*detailed-equipment*/ null', json.dumps(device_symbols, ensure_ascii=False))
css = '\n'.join((src / f).read_text(encoding='utf-8') for f in ['style.css', 'plcx.css', 'vfd.css', 'ges.css', 'learn.css'])
shell = (src / 'shell.html').read_text(encoding='utf-8')
body = shell.replace('/*CSS*/', css).replace('/*JS*/', js.replace('</script', '<\\/script'))
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist' / 'panolab-artifact.html').write_text(body, encoding='utf-8')
full = ('<!doctype html>\n<html lang="tr">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n')
head_end = body.index('<header')
full += body[:head_end] + '</head>\n<body>\n' + body[head_end:] + '\n</body>\n</html>\n'
(root / 'dist' / 'panolab.html').write_text(full, encoding='utf-8')
print('ok', len(full) // 1024, 'KB')
