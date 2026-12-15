#!/usr/bin/env python3
"""PanoLab'ı tek HTML dosyasına derler.
dist/panolab.html          -> her yerde açılır / barındırılır (tam belge)
dist/panolab-artifact.html -> Claude Artifact olarak yayınlanan sürüm (iskelet sunucu tarafından eklenir)
"""
import base64
import json
import pathlib
root = pathlib.Path(__file__).parent
src = root / 'src'
order = ['ui.js', 'sound.js', 'engine.js', 'presets.js', 'norm.js', 'board.js', 'power.js', 'panel.js','panelinfo.js', 'scene.js', 'components.js', 'lab.js', 'home.js', 'views.js', 'plcview.js', 'plcpano.js', 'plc-projects.js', 'plc.js', 'vfd.js', 'ges.js', 'learn.js', 'app.js']
js = '\n'.join((src / f).read_text(encoding='utf-8') for f in order)
for name, (w, h) in {'breaker': (944, 1342), 'contactor': (832, 1576), 'panel': (994, 530), 'timer': (168, 372), 'plc': (2906, 1474)}.items():
    data = base64.b64encode((src / 'assets' / f'{name}-reference.png').read_bytes()).decode('ascii')
    js = js.replace(f'<!--ref-{name}-->', f'<image id="ref-{name}" width="{w}" height="{h}" href="data:image/png;base64,{data}"/>')
photo_dir = src / 'assets' / 'components'
photos = json.loads((photo_dir / 'credits.json').read_text(encoding='utf-8'))
for credit in photos.values():
    filename = credit.pop('file', None)
    if not filename:
        continue
    data = base64.b64encode((photo_dir / filename).read_bytes()).decode('ascii')
    credit['data'] = f'data:image/jpeg;base64,{data}'
js = js.replace('/*component-photos*/ {}', json.dumps(photos, ensure_ascii=False))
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
