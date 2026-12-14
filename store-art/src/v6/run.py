import sys, json, base64, os
from playwright.sync_api import sync_playwright
cfg = json.load(open(sys.argv[1]))
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
lib = open('/tmp/trail/shot.js').read()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for shot in cfg['shots']:
        pg = b.new_page(viewport={'width':1100,'height':600}); pg.set_default_timeout(1200000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        def save(name, url):
            open(os.path.join(out, name), 'wb').write(base64.b64decode(url.split(',', 1)[1]))
        pg.expose_function('saveFrame', save)
        pg.add_init_script(path='/home/claude/breachline/test/xrmock.js')
        pg.goto('http://localhost:8765/play.html?x=1&classic=1'); pg.wait_for_timeout(1500)
        pg.evaluate("document.getElementById('solo').checked = true"); pg.click('#vr'); pg.wait_for_timeout(1500)
        r = pg.evaluate('window.SHOT = ' + json.dumps(dict(shot, map=cfg['map'], tod=cfg['tod'])) + ';' + lib)
        print(shot['n'], r, errs[:3], flush=True)
        pg.close()
    b.close()
