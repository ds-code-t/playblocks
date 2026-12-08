# Generates src/snapshot/iconrefs.ts and ICON-NOTICES.md from the npm packs of @material-design-icons/svg,
# lucide-static and @tabler/icons (batch 5, G109), and @fluentui/svg-icons, @carbon/icons,
# bootstrap-icons, heroicons and @phosphor-icons/core (batch 10, G132): all eight permissive libraries
# (npm pack each; extract each into <base>/<name>-<version>/).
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
# Batch 10, G132: meaning -> (Fluent 24 regular, Carbon 32, Bootstrap Icons, Heroicons 24 outline, Phosphor regular).
X={
 'menu':('navigation','menu','list','bars-3','list'),
 'more':('more_vertical','overflow-menu--vertical','three-dots-vertical','ellipsis-vertical','dots-three-vertical'),
 'close':('dismiss','close','x-lg','x-mark','x'),
 'chevron':('chevron_down','chevron--down','chevron-down','chevron-down','caret-down'),
 'back':('arrow_left','arrow--left','arrow-left','arrow-left','arrow-left'),
 'add':('add','add','plus-lg','plus','plus'),
 'remove':('subtract','subtract','dash-lg','minus','minus'),
 'edit':('edit','edit','pencil','pencil','pencil-simple'),
 'delete':('delete','trash-can','trash','trash','trash'),
 'search':('search','search','search','magnifying-glass','magnifying-glass'),
 'filter':('filter','filter','funnel','funnel','funnel'),
 'sort':('arrow_sort','arrows--vertical','arrow-down-up','arrows-up-down','arrows-down-up'),
 'settings':('settings','settings','gear','cog-6-tooth','gear'),
 'refresh':('arrow_clockwise','renew','arrow-clockwise','arrow-path','arrow-clockwise'),
 'download':('arrow_download','download','download','arrow-down-tray','download-simple'),
 'upload':('arrow_upload','upload','upload','arrow-up-tray','upload-simple'),
 'share':('share','share','share','share','share-network'),
 'print':('print','printer','printer','printer','printer'),
 'copy':('copy','copy','copy','document-duplicate','copy'),
 'info':('info','information','info-circle','information-circle','info'),
 'help':('question_circle','help','question-circle','question-mark-circle','question'),
 'warning':('warning','warning--alt','exclamation-triangle','exclamation-triangle','warning'),
 'error':('error_circle','warning','exclamation-circle','exclamation-circle','warning-circle'),
 'success':('checkmark_circle','checkmark--outline','check-circle','check-circle','check-circle'),
 'bell':('alert','notification','bell','bell','bell'),
 'user':('person_circle','user--avatar','person-circle','user-circle','user-circle'),
 'home':('home','home','house','home','house'),
 'calendar':('calendar_ltr','calendar','calendar','calendar','calendar-blank'),
 'eye':('eye','view','eye','eye','eye'),
 'star':('star','star','star','star','star'),
 'heart':('heart','favorite','heart','heart','heart'),
 'drag':('re_order_dots_vertical','draggable','grip-vertical','bars-2','dots-six-vertical'),
 'play':('play','play','play-fill','play','play'),
 'pause':('pause','pause','pause-fill','pause','pause'),
 'stop':('stop','stop','stop-fill','stop','stop'),
 'maximize':('full_screen_maximize','maximize','fullscreen','arrows-pointing-out','arrows-out'),
 'minimize':('full_screen_minimize','minimize','fullscreen-exit','arrows-pointing-in','arrows-in'),
}
XLIB=[
 ('fluent', lambda n: f'{base}/fluentui-svg-icons-1.1.347/package/icons/{n}_24_regular.svg', 'fill'),
 ('carbon', lambda n: f'{base}/carbon-icons-11.93.0/package/svg/32/{n}.svg', 'fill'),
 ('bootstrap', lambda n: f'{base}/bootstrap-icons-1.13.2/package/icons/{n}.svg', 'fill'),
 ('heroicons', lambda n: f'{base}/heroicons-2.2.0/package/24/outline/{n}.svg', 'stroke1.5'),
 ('phosphor', lambda n: f'{base}/phosphor-icons-core-2.1.1/package/assets/regular/{n}.svg', 'fill'),
]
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
  body=re.sub(r'<title>.*?</title>','',body,flags=re.S).strip()
  body=body.replace('currentColor','#000')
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
  for i,(lib,path,how) in enumerate(XLIB):
    n=X[k][i]
    t=read(path(n))
    if not t: miss.append((lib,n)); continue
    vb,b=inner(t)
    if how=='fill': refs.append([lib,f'<svg viewBox="{vb}" fill="#000">{b}</svg>'])
    else: refs.append([lib,f'<svg viewBox="{vb}" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">{b}</svg>'])
  out[k]=refs
print('missing',miss,file=sys.stderr)
MIT_FLUENT='''MIT License

Copyright (c) 2020 Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
'''
lic={}
for name,p in [('Material Design Icons (Google), Apache-2.0','material-design-icons-svg-0.14.15/package/LICENSE'),('Lucide, ISC (Feather-derived icons MIT)','lucide-static-1.88.0/package/LICENSE'),('Tabler Icons, MIT','tabler-icons-3.55.0/package/LICENSE')]:
  lic[name]=open(f'{base}/{p}').read()
for name,p in [('Carbon Icons (IBM), Apache-2.0','carbon-icons-11.93.0/package/LICENSE'),('Bootstrap Icons, MIT','bootstrap-icons-1.13.2/package/LICENSE'),('Heroicons (Tailwind Labs), MIT','heroicons-2.2.0/package/LICENSE'),('Phosphor Icons, MIT','phosphor-icons-core-2.1.1/package/LICENSE')]:
  lic[name]=open(f'{base}/{p}').read()
# @fluentui/svg-icons ships no LICENSE file; its package.json says MIT (Microsoft's Fluent UI System Icons).
lic['Fluent UI System Icons (Microsoft), MIT']=MIT_FLUENT
ts=['// Reference icon shapes for the picture match (batch 5, G109; batch 10, G132). Generated from the npm',
'// packages @material-design-icons/svg 0.14.15 (Google Material Icons, Apache-2.0), lucide-static 1.88.0',
'// (ISC; icons derived from Feather are MIT), @tabler/icons 3.55.0 (MIT), @fluentui/svg-icons 1.1.347',
'// (MIT), @carbon/icons 11.93.0 (Apache-2.0), bootstrap-icons 1.13.2 (MIT), heroicons 2.2.0 (MIT) and',
'// @phosphor-icons/core 2.1.1 (MIT): one glyph per library for each meaning in ICON_MEANINGS. Only',
'// permissive libraries ship pictures; the licence notices are kept in ICON_LICENSES below and in',
'// ICON-NOTICES.md beside this file. Regenerate with scripts/iconrefs-gen.py.',
'',
'/** Meaning -> [library, SVG markup] (viewBox kept; drawn at 24 by 24 for the match). */',
'export const ICON_REFS: Record<string, [string, string][]> = ' + json.dumps(out, indent=1, ensure_ascii=False) + ';',
'',
'/** The licence notices of the libraries the reference shapes come from. */',
'export const ICON_LICENSES: Record<string, string> = ' + json.dumps(lic, indent=1) + ';','']
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','snapshot','iconrefs.ts'),'w').write('\n'.join(ts))
notes=['# Icon notices','','The reference shapes in `iconrefs.ts` (batch 5, G109; batch 10, G132) come from these eight libraries, used under their licences.','']
for k,v in lic.items(): notes += ['## '+k,'','```',v.strip(),'```','']
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','snapshot','ICON-NOTICES.md'),'w').write('\n'.join(notes))
