import json,base64,pathlib,shutil
from pathlib import Path
s=Path('app.html').read_text()
s=s[:s.index('function load()')]+Path('sync.js').read_text()+s[s.index('const get=id'):]
s=s.replace('Цели хранятся в этом браузере. Для переноса сохрани копию.', 'Цели синхронизируются между устройствами. Для переноса из старой версии загрузи JSON-копию.').replace('Дата сохраняется в этом браузере.', 'Дата синхронизируется между устройствами.')
s=s[:s.index("birth=$('dialog input')")]+"""commit(db,$('dialog input').value)}
 dlg.showModal()
}
let birth=''
"""+s[s.index('function age()'):]
s=s.replace('\nrender()\n</script>',"""\nnotice('Загрузка…');refresh()\n</script>""")
s=s.replace('<title>', '''<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Small Hero"><meta name="theme-color" content="#080a10"><title>''').replace('</style>','body{padding-top:max(30px,env(safe-area-inset-top))}nav button{font-size:13px}.tabs button{font-size:clamp(12px,3.4vw,14px)}</style>')
s=s.replace("if(page!==3)previous=page","if(page!==3)previous=page").replace('if(!db.length||confirm(', 'if(!db.length||confirm(')
extra='const loginPage='+json.dumps(Path('login.html').read_text(),ensure_ascii=False)+';\nconst migrations='+json.dumps([s.strip() for s in Path('0001_accounts.sql').read_text().split(';') if s.strip()])+';\n'
Path('worker/index.js').write_text(extra+'const schema='+json.dumps(Path('0000_hero.sql').read_text())+';\nconst html='+json.dumps(s,ensure_ascii=False)+';\nconst icon="'+base64.b64encode(Path('icon.png').read_bytes()).decode()+'";\n'+Path('worker/service.js').read_text())
