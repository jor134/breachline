import json, subprocess, os, sys
V = json.load(open(os.environ.get('VIEWS','/tmp/shots/views.json'))); tmpl = open('/tmp/shots/custom.tmpl.js').read()
for mid, cfg in V.items():
    if len(sys.argv) > 1 and mid not in sys.argv[1:]: continue
    js = tmpl.replace('__MAP__', mid).replace('__TOD__', cfg.get('tod', '')).replace('__VIEWS__', json.dumps(cfg['views'])).replace('__WAIT__', str(cfg.get('wait', 6000)))
    open('/tmp/shots/c_%s.js' % mid, 'w').write(js)
    r = subprocess.run(['timeout', '400', 'python3', 'test/vr.py', '/tmp/shots/c_%s.js' % mid, '/tmp/shots/x.png'], cwd='/home/claude/breachline', env=dict(os.environ, BL_Q0='full=1&', BL_QS='&chars=1'), capture_output=True, text=True)
    print(mid, 'RESULT' in r.stdout, '' if 'RESULT' in r.stdout else (r.stdout + r.stderr)[-400:])
