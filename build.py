"""Assemble the Worker without external build dependencies."""
import base64
import json
from pathlib import Path

def read(path):
    return Path(path).read_text(encoding='utf-8')

def statements(path):
    return [q.strip() for q in read(path).split(';') if q.strip()]

app = read('app.html')
for name in ['sync', 'progress', 'recurrence', 'schedule', 'goals', 'dashboard', 'games']:
    tag = '/* include ' + name + ' */'
    assert app.count(tag) == 1
    app = app.replace(tag, read('sync.js' if name == 'sync' else f'client/{name}.js'))

assets = dict(
    html=app, loginPage=read('login.html'), ownerPage=read("owner.html"), adminPage=read('admin.html'),
    icon=base64.b64encode(Path('icon.png').read_bytes()).decode(),
    schema=read('0000_hero.sql'), migrations=statements('0001_accounts.sql'),
    adminSchema=statements('0002_admin.sql')
)
bundle = ''.join(f'const {k}={json.dumps(v,ensure_ascii=False)};\n' for k,v in assets.items())
Path('worker/index.js').write_text(bundle+read('client/recurrence.js')+read('worker/admin.js')+'\n'+read('worker/service.js'),encoding='utf-8')
