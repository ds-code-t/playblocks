# PlayBlocks' Linux desktop helper (Phase 64): AT-SPI for the tree, real input through the X server
# (AT-SPI's own event synthesis, which uses XTest; xdotool for key chords when it is there).
# One JSON request per line on stdin, one JSON answer per line on stdout. Same commands as the
# Windows helper; element ids are paths of child indexes from the attached window ("0.3.1").
import base64, json, os, shutil, signal, subprocess, sys, time

import gi
gi.require_version('Atspi', '2.0')
from gi.repository import Atspi

Atspi.init()
ROOT = None        # the attached window
PID = 0
PROC = None        # the process we launched, if any
MAX_NODES = 4000

def out(o):
    sys.stdout.write(json.dumps(o) + '\n')
    sys.stdout.flush()

def apps():
    d = Atspi.get_desktop(0)
    for i in range(d.get_child_count()):
        a = d.get_child_at_index(i)
        if a is not None:
            yield a

def windows(app):
    for j in range(app.get_child_count()):
        w = app.get_child_at_index(j)
        if w is not None:
            yield w

def states(acc):
    try:
        ss = acc.get_state_set()
        return [Atspi.StateType(s).value_nick.replace('-', ' ').replace(' ', '-') for s in ss.get_states()]
    except Exception:
        return []

def rect(acc):
    try:
        if acc.get_component_iface() is None:
            return None
        e = Atspi.Component.get_extents(acc, Atspi.CoordType.SCREEN)
        return [e.x, e.y, e.width, e.height]
    except Exception:
        return None

def value_of(acc):
    # The interfaces' functions take the element itself (Atspi.Text.get_text(acc, ...)).
    try:
        if acc.get_text_iface() is not None:
            return Atspi.Text.get_text(acc, 0, -1)
    except Exception:
        pass
    try:
        if acc.get_value_iface() is not None:
            v = Atspi.Value.get_current_value(acc)
            return str(int(v)) if float(v).is_integer() else str(v)
    except Exception:
        pass
    return None

def node(acc, id, budget):
    budget[0] -= 1
    n = {'id': id, 'role': acc.get_role_name() or 'unknown'}
    try:
        name = acc.get_name()
        if name:
            n['name'] = name
        desc = acc.get_description()
        if desc:
            n['description'] = desc
    except Exception:
        pass
    r = rect(acc)
    if r:
        n['rect'] = r
    n['states'] = states(acc)
    if n['role'] in ('entry', 'text', 'password text', 'spin button', 'slider', 'progress bar', 'document text', 'label', 'combo box'):
        v = value_of(acc)
        if v is not None:
            n['value'] = v[:2000]
            if len(v) > 2000:
                n['cut'] = 'value'
    kids = []
    try:
        count = acc.get_child_count()
    except Exception:
        count = 0
    # Over a budget, say so on the node instead of stopping silently (composite rebuild C3).
    if count > 500:
        n['cut'] = 'children'
    for i in range(min(count, 500)):
        if budget[0] <= 0:
            n['cut'] = 'children'
            break
        try:
            c = acc.get_child_at_index(i)
        except Exception:
            c = None
        if c is not None:
            kids.append(node(c, id + '.' + str(i), budget))
    if kids:
        n['children'] = kids
    return n

def find(id):
    if ROOT is None:
        raise Exception('no window is attached')
    acc = ROOT
    for part in id.split('.')[1:]:
        acc = acc.get_child_at_index(int(part))
        if acc is None:
            raise Exception('the element is gone (take a new snapshot)')
    return acc

def attach(a):
    global ROOT, PID, PROC
    before = set()
    for app in apps():
        for w in windows(app):
            before.add((app.get_process_id(), w.get_name()))
    if a.get('app'):
        # The embedded web graft (C11): the app's own arguments and environment (a DevTools port).
        env = dict(os.environ, **(a.get('env') or {}))
        PROC = subprocess.Popen([a['app']] + list(a.get('args') or []), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True, env=env)
        base = os.path.basename(a['app'])
        for _ in range(150):
            for app in apps():
                mine = app.get_process_id() == PROC.pid or (app.get_name() or '').lower() == base.lower()
                if not mine:
                    continue
                for w in windows(app):
                    if a.get('window') and not (w.get_name() or '').startswith(a['window']):
                        continue
                    ROOT, PID = w, app.get_process_id()
                    return {'pid': PID, 'root': '0'}
            time.sleep(0.1)
        raise Exception('the app started but no window of it appeared')
    if a.get('desktop'):
        # The desktop shell's own panels (GNOME Shell, a panel app) when one is running.
        for app in apps():
            if (app.get_name() or '').lower() in ('gnome-shell', 'xfce4-panel', 'plasmashell', 'mate-panel', 'lxpanel'):
                for w in windows(app):
                    ROOT, PID = w, app.get_process_id()
                    return {'pid': PID, 'root': '0'}
        raise Exception('no desktop shell is running (no panel or taskbar to act on)')
    for app in apps():
        for w in windows(app):
            if (a.get('window') and (w.get_name() or '').startswith(a['window'])) or (a.get('pid') and app.get_process_id() == a['pid']):
                ROOT, PID = w, app.get_process_id()
                return {'pid': PID, 'root': '0'}
    raise Exception('window not found')

def mouse(x, y, kind):
    Atspi.generate_mouse_event(int(x), int(y), kind)

KEYSYMS = {
    'enter': 'Return', 'return': 'Return', 'tab': 'Tab', 'escape': 'Escape', 'backspace': 'BackSpace',
    'delete': 'Delete', 'home': 'Home', 'end': 'End', 'pageup': 'Prior', 'pagedown': 'Next',
    'arrowleft': 'Left', 'arrowright': 'Right', 'arrowup': 'Up', 'arrowdown': 'Down', 'space': 'space',
    'control': 'ctrl', 'shift': 'shift', 'alt': 'alt', 'meta': 'super', 'insert': 'Insert',
}
X_KEYSYM = {
    'Return': 0xff0d, 'Tab': 0xff09, 'Escape': 0xff1b, 'BackSpace': 0xff08, 'Delete': 0xffff, 'Home': 0xff50,
    'End': 0xff57, 'Prior': 0xff55, 'Next': 0xff56, 'Left': 0xff51, 'Up': 0xff52, 'Right': 0xff53, 'Down': 0xff54,
    'space': 0x20, 'Insert': 0xff63,
}

def key_names(chord):
    parts = []
    for p in chord.split('+'):
        k = p.strip()
        low = k.lower()
        if low in KEYSYMS:
            parts.append(KEYSYMS[low])
        elif len(k) > 1 and low[0] == 'f' and low[1:].isdigit():
            parts.append('F' + low[1:])
        else:
            parts.append(low if len(k) == 1 else k)
    return parts

def keys(chord):
    parts = key_names(chord)
    if shutil.which('xdotool'):
        subprocess.run(['xdotool', 'key', '--clearmodifiers', '+'.join(parts)], check=True)
        return
    if len(parts) == 1:
        k = parts[0]
        sym = X_KEYSYM.get(k) or (0xffbe + int(k[1:]) - 1 if k.startswith('F') and k[1:].isdigit() else ord(k))
        Atspi.generate_keyboard_event(sym, None, Atspi.KeySynthType.SYM)
        return
    raise Exception('key chords need xdotool (sudo apt install xdotool)')

def type_text(text):
    # Characters on the keyboard map (plain ASCII) go in runs. Every other character makes AT-SPI
    # remap one spare keycode, and a later remap overwrites it before the app has read the earlier
    # press (round 8, R8-1: "Grüße" came out "Gréée"). So those go one at a time, with a pause for
    # the X round trip between them.
    run = ''
    for ch in text:
        if 32 <= ord(ch) < 127 or ch in '\n\t':
            run += ch
            continue
        if run:
            Atspi.generate_keyboard_event(0, run, Atspi.KeySynthType.STRING)
            run = ''
        time.sleep(0.03)
        Atspi.generate_keyboard_event(0, ch, Atspi.KeySynthType.STRING)
        time.sleep(0.06)
    if run:
        Atspi.generate_keyboard_event(0, run, Atspi.KeySynthType.STRING)

def screenshot(a):
    if shutil.which('import'):
        geo = '%dx%d+%d+%d' % (a['w'], a['h'], a['x'], a['y'])
        png = subprocess.run(['import', '-window', 'root', '-crop', geo, 'png:-'], capture_output=True, check=True).stdout
        return base64.b64encode(png).decode('ascii')
    raise Exception('screenshots need ImageMagick (sudo apt install imagemagick)')

def front():
    if PID and shutil.which('xdotool'):
        subprocess.run(['xdotool', 'search', '--pid', str(PID), 'windowactivate', '--sync'], capture_output=True, timeout=5)

for line in sys.stdin:
    if not line.strip():
        continue
    q = json.loads(line)
    res = {'id': q['id'], 'ok': True}
    a = q.get('args') or {}
    try:
        cmd = q['cmd']
        if cmd == 'attach':
            res['result'] = attach(a)
        elif cmd == 'tree':
            res['result'] = node(find('0'), '0', [MAX_NODES])
        elif cmd == 'click':
            front()
            b = '3' if a.get('button') == 'right' else '1'
            mouse(a['x'], a['y'], 'abs')
            if int(a.get('count') or 1) == 2:
                mouse(a['x'], a['y'], 'b%sd' % b)
            else:
                mouse(a['x'], a['y'], 'b%sc' % b)
        elif cmd == 'move':
            mouse(a['x'], a['y'], 'abs')
        elif cmd == 'drag':
            front()
            mouse(a['x1'], a['y1'], 'abs')
            mouse(a['x1'], a['y1'], 'b1p')
            for i in range(1, 13):
                mouse(a['x1'] + (a['x2'] - a['x1']) * i / 12, a['y1'] + (a['y2'] - a['y1']) * i / 12, 'abs')
                time.sleep(0.02)
            mouse(a['x2'], a['y2'], 'b1r')
        elif cmd == 'wheel':
            mouse(a['x'], a['y'], 'abs')
            dy = int(a.get('dy') or 0)
            for _ in range(max(1, abs(dy) // 100) if dy else 0):
                mouse(a['x'], a['y'], 'b5c' if dy > 0 else 'b4c')
        elif cmd == 'text':
            front()
            type_text(a['text'])
        elif cmd == 'keys':
            front()
            keys(a['keys'])
        elif cmd == 'value':
            res['result'] = value_of(find(a['id']))
        elif cmd == 'hasFocus':
            res['result'] = 'focused' in states(find(a['id']))
        elif cmd == 'setValue':
            el = find(a['id'])
            if el.get_editable_text_iface() is None:
                raise Exception('the element does not take text')
            Atspi.EditableText.set_text_contents(el, a['value'])
        elif cmd == 'focus':
            Atspi.Component.grab_focus(find(a['id']))
        elif cmd == 'front':
            front()
        elif cmd == 'resize':
            r = rect(ROOT) or [0, 0, 0, 0]
            Atspi.Component.set_extents(ROOT, r[0], r[1], int(a['width']), int(a['height']), Atspi.CoordType.SCREEN)
        elif cmd == 'screenshot':
            res['result'] = screenshot(a)
        elif cmd == 'close':
            if PROC is not None and PROC.poll() is None:
                PROC.send_signal(signal.SIGTERM)
                try:
                    PROC.wait(5)
                except Exception:
                    PROC.kill()
        else:
            raise Exception('unknown command ' + cmd)
    except Exception as e:
        res = {'id': q['id'], 'ok': False, 'error': str(e)}
    out(res)
