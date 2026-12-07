# Generates src/snapshot/iconrefs.ts and ICON-NOTICES.md from the npm packs of @material-design-icons/svg,
# lucide-static and @tabler/icons (npm pack each; extract each into <base>/<name>-<version>/). Batch 5, G109.
# Usage: python3 scripts/iconrefs-gen.py <base>
import re, json, os, sys
base=sys.argv[1] if len(sys.argv)>1 else '/tmp/icons-dl'  # the three npm packs, each extracted
M={
 'menu':('menu','menu','menu-2'),
 'more':('more_vert','ellipsis-vertical','dots-vertical'),
 'close':('close','x','x'),
 'chevron':('expand_more','chevron-down','chevron-down'),
 'back':('arrow_back','arrow-left','arrow-left'),
 'add':('add','plus','plus'),
 'remove':('remove','minus','minus'),
 'edit':('edit','pencil','pencil'),
 'delete':('delete','trash-2','trash'),
 'search':('search','search','search'),
 'filter':('filter_list','funnel','filter'),
 'sort':('sort','arrow-up-down','arrows-sort'),
 'settings':('settings','settings','settings'),
 'refresh':('refresh','refresh-cw','refresh'),
 'download':('file_download','download','download'),
 'upload':('file_upload','upload','upload'),
 'share':('share','share-2','share'),
 'print':('print','printer','printer'),
 'copy':('content_copy','copy','copy'),
 'info':('info','info','info-circle'),
 'help':('help','circle-question-mark','help-circle'),
 'warning':('warning','triangle-alert','alert-triangle'),
 'error':('error','circle-alert','alert-circle'),
 'success':('check_circle','circle-check','circle-check'),
 'bell':('notifications','bell','bell'),
 'user':('account_circle','circle-user','user-circle'),
 'home':('home','house','home'),
 'calendar':('calendar_today','calendar','calendar'),
 'eye':('visibility','eye','eye'),
 'star':('star','star','star'),
 'heart':('favorite','heart','heart'),
 'drag':('drag_indicator','grip-vertical','grip-vertical'),
 'play':('play_arrow','play','player-play'),
 'pause':('pause','pause','player-pause'),
 'stop':('stop','square','player-stop'),
 'maximize':('fullscreen','maximize','maximize'),
 'minimize':('fullscreen_exit','minimize','minimize'),
}
def read(p):
  if not os.path.exists(p): return None
  return open(p).read()
def inner(svg):
  svg=re.sub(r'<!--.*?-->','',svg,flags=re.S)
  m=re.search(r'<svg([^>]*)>(.*)</svg>',svg,re.S)
  attrs,body=m.group(1),m.group(2)
  vb=re.search(r'viewBox="([^"]+)"',attrs).group(1)
  body=re.sub(r'\s+',' ',body).strip()
  body=re.sub(r'<path stroke="none" d="M0 0h24v24H0z" fill="none"\s*/>','',body).strip()
  return vb,body
out={}
miss=[]
for k,(mat,luc,tab) in M.items():
  refs=[]
  s=read(f'{base}/material-design-icons-svg-0.14.15/package/filled/{mat}.svg')
  if s:
    vb,b=inner(s); refs.append(['material',f'<svg viewBox="{vb}" fill="#000">{b}</svg>'])
  else: miss.append(('material',mat))
  s=read(f'{base}/lucide-static-1.88.0/package/icons/{luc}.svg')
  if s:
    vb,b=inner(s); refs.append(['lucide',f'<svg viewBox="{vb}" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{b}</svg>'])
  else: miss.append(('lucide',luc))
  s=read(f'{base}/tabler-icons-3.55.0/package/icons/outline/{tab}.svg')
  if s:
    vb,b=inner(s); refs.append(['tabler',f'<svg viewBox="{vb}" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{b}</svg>'])
  else: miss.append(('tabler',tab))
  out[k]=refs
print('missing',miss,file=sys.stderr)
lic={}
for name,p in [('Material Design Icons (Google), Apache-2.0','material-design-icons-svg-0.14.15/package/LICENSE'),('Lucide, ISC (Feather-derived icons MIT)','lucide-static-1.88.0/package/LICENSE'),('Tabler Icons, MIT','tabler-icons-3.55.0/package/LICENSE')]:
  lic[name]=open(f'{base}/{p}').read()
ts=['// Reference icon shapes for the picture match (batch 5, G109). Generated from the npm packages',
'// @material-design-icons/svg 0.14.15 (Google Material Icons, Apache-2.0), lucide-static 1.88.0 (ISC;',
'// icons derived from Feather are MIT) and @tabler/icons 3.55.0 (MIT): one glyph per library for each',
'// meaning in ICON_MEANINGS. Only permissive libraries ship pictures; the licence notices are kept in',
'// ICON_LICENSES below and in ICON-NOTICES.md beside this file. Regenerate with scripts/iconrefs-gen.py.',
'',
'/** Meaning -> [library, SVG markup] (viewBox kept; drawn at 24 by 24 for the match). */',
'export const ICON_REFS: Record<string, [string, string][]> = ' + json.dumps(out, indent=1, ensure_ascii=False) + ';',
'',
'/** The licence notices of the libraries the reference shapes come from. */',
'export const ICON_LICENSES: Record<string, string> = ' + json.dumps(lic, indent=1) + ';','']
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','snapshot','iconrefs.ts'),'w').write('\n'.join(ts))
notes=['# Icon notices','','The reference shapes in `iconrefs.ts` (batch 5, G109) come from these libraries, used under their licences.','']
for k,v in lic.items(): notes += ['## '+k,'','```',v.strip(),'```','']
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','snapshot','ICON-NOTICES.md'),'w').write('\n'.join(notes))
