#!/usr/bin/env python3
# Renders the gear pictures (tools/kitshots/snap.js) from a local server on :8765 serving public/, saves public/img/kit/<name>.png.
import base64, json, sys, os
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.normpath(os.path.join(here, '..', '..'))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(); pg.add_init_script(path=os.path.join(root, 'test', 'xrmock.js'))
    pg.goto('http://localhost:8765/play.html?classic=1'); pg.wait_for_timeout(1500); pg.evaluate("document.getElementById('solo').checked = true"); pg.click('#vr'); pg.set_default_timeout(300000)
    r = pg.evaluate(open(os.path.join(here, 'snap.js')).read())
    for k, v in r['out'].items(): open(os.path.join(root, 'public', 'img', 'kit', k + '.png'), 'wb').write(base64.b64decode(v.split(',')[1])); print(k)
    b.close()
