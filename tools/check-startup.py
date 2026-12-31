"""Check the real Android/Capacitor path using debug logs, never the production SDK."""
from collections import defaultdict
import json
from pathlib import Path
import re
import sys

boots = defaultdict(list)
for line in Path(sys.argv[1]).read_text().splitlines():
    match = re.search(r'(boot_\w+) (\{.*\})', line)
    if not match:
        continue
    name = match[1]
    data = json.loads(match[2])
    assert data['build_channel'] == 'debug', data
    assert name not in ('boot_error', 'boot_timeout'), data
    boots[data['boot_id']].append((name, data))

for items in boots.values():
    names = [name for name, _ in items]
    print(items[0][1]['android_api'], items[0][1]['webview_version'], names)
    assert len(set(names)) == len(names), names

def matches(route, state, sequence):
    for items in boots.values():
        events = dict(items)
        if events.get('boot_board_ready', {}).get('route') != route:
            continue
        if events.get('boot_ready', {}).get('entry_state') != state:
            continue
        # A scripted instant resume may beat the second frame of the menu.
        # The first visible screen is then the board itself.
        actual = list(events)
        if events['boot_ready']['entry_screen'] == 'board' and actual[2:4] == ['boot_board_requested', 'boot_ready']:
            actual[2:4] = ['boot_ready', 'boot_board_requested']
        if actual[:len(sequence)] == sequence:
            return True
    return False

common = ['boot_start', 'boot_js', 'boot_ready', 'boot_board_requested', 'boot_board_ready']
assert matches('normal', 'fresh', common + ['boot_first_tap', 'boot_first_move']), 'missing cold start or saved input'
assert matches('resume', 'restored', common), 'missing restored game'
assert matches('daily', 'restored', common), 'missing daily field'
