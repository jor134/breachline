import json, subprocess, os, sys
sys.path.insert(0, '/home/claude/breachline')
maps = json.load(open('/tmp/shots/plan.json'))
tmpl = open('/tmp/shots/cap.tmpl.js').read()
for m in maps:
    if len(sys.argv) > 1 and m['id'] not in sys.argv[1:]: continue
    js = tmpl.replace('__MAP__', m['id']).replace('__TOD__', m.get('tod', '')).replace('__ROOMS__', json.dumps(m['rooms'])).replace('__EXT__', json.dumps(m.get('ext', [])))
    open('/tmp/shots/cap_%s.js' % m['id'], 'w').write(js)
    env = dict(os.environ, BL_Q0='full=1&', BL_QS='&chars=1')
    r = subprocess.run(['timeout', '400', 'python3', 'test/vr.py', '/tmp/shots/cap_%s.js' % m['id'], '/tmp/shots/x.png'], cwd='/home/claude/breachline', env=env, capture_output=True, text=True)
    print(m['id'], 'done', r.stdout.count('RESULT'), (r.stdout + r.stderr)[-300:] if 'RESULT' not in r.stdout else '')
