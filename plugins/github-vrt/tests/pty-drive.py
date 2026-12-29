"""擬似端末でコマンドを動かし、端末の応答と操作を再現して出力を返す。指示は標準入力の JSON。"""

import base64
import fcntl
import json
import os
import pty
import re
import select
import signal
import struct
import sys
import termios
import time

FRAME_END = b'\x1b[?2026l'
ATTRIBUTES_QUERY = b'\x1b[c'
TRANSMIT = re.compile(rb'\x1b_Ga=t,t=f,[^;\x1b]*?i=(\d+)[^;\x1b]*;([A-Za-z0-9+/=]+)\x1b\\')
QUIET_SECONDS = 0.3
STEP_SECONDS = 15
TOTAL_SECONDS = 50

spec = json.load(sys.stdin)
cell_width, cell_height = spec['cell']
output = bytearray()
state = {'captured': 0, 'open': True, 'status': None}


def winsize(cols, rows):
    return struct.pack('HHHH', rows, cols, cols * cell_width, rows * cell_height)


pid, fd = pty.fork()
if pid == 0:
    fcntl.ioctl(0, termios.TIOCSWINSZ, winsize(spec['cols'], spec['rows']))
    os.chdir(spec['cwd'])
    os.execvpe(spec['argv'][0], spec['argv'], spec['env'])


def timeout(*_):
    os.kill(pid, signal.SIGKILL)
    sys.exit('pty-drive: timeout')


signal.signal(signal.SIGALRM, timeout)
signal.alarm(TOTAL_SECONDS)


def capture():
    """送信命令が指す画像の一時ファイルを、手元の場所へ残す。"""
    for match in TRANSMIT.finditer(output, state['captured']):
        target = os.path.join(spec['capture'], match.group(1).decode() + '.rgba')
        try:
            os.link(base64.b64decode(match.group(2)), target)
        except OSError:
            pass
        state['captured'] = match.end()


def pump(wait):
    if not state['open']:
        time.sleep(wait)
        return False
    if not select.select([fd], [], [], wait)[0]:
        return False
    try:
        data = os.read(fd, 1 << 20)
    except OSError:
        data = b''
    if not data:
        state['open'] = False
        return False
    output.extend(data)
    capture()
    return True


def until(needle, start):
    deadline = time.time() + STEP_SECONDS
    while time.time() < deadline and state['open']:
        if output.find(needle, start) >= 0:
            return True
        pump(0.05)
    return output.find(needle, start) >= 0


def settle():
    quiet_since = time.time()
    while state['open'] and time.time() - quiet_since < QUIET_SECONDS:
        if pump(0.05):
            quiet_since = time.time()


def reap(seconds):
    deadline = time.time() + seconds
    while state['status'] is None and time.time() < deadline:
        pump(0.05)
        done, status = os.waitpid(pid, os.WNOHANG)
        if done:
            state['status'] = os.waitstatus_to_exitcode(status)


marks = []
missed = []
if until(ATTRIBUTES_QUERY, 0):
    reply = b''
    if spec['graphics']:
        reply += b'\x1b_Gi=31;OK\x1b\\'
    if spec['size']:
        reply += b'\x1b[6;%d;%dt' % (cell_height, cell_width)
    os.write(fd, reply + b'\x1b[?62c')
    if spec['graphics']:
        if not until(FRAME_END, 0):
            missed.append('start')
        settle()
marks.append(len(output))

for index, step in enumerate(spec['steps']):
    start = len(output)
    if 'close' in step:
        os.close(fd)
        state['open'] = False
    elif 'signal' in step:
        os.kill(pid, getattr(signal, step['signal']))
    else:
        if 'resize' in step:
            fcntl.ioctl(fd, termios.TIOCSWINSZ, winsize(*step['resize']))
        else:
            os.write(fd, step['keys'].encode())
        if 'until' in step and not until(step['until'].encode(), start):
            missed.append(index)
        if step.get('settle', True):
            if step.get('redraws', True) and not until(FRAME_END, start):
                missed.append(index)
            settle()
    marks.append(len(output))

if state['status'] is None:
    reap(STEP_SECONDS)
while state['open'] and pump(0.1):
    pass
hung = state['status'] is None
if hung:
    os.kill(pid, signal.SIGKILL)
    reap(5)

json.dump(
    {
        'output': base64.b64encode(bytes(output)).decode(),
        'marks': marks,
        'missed': missed,
        'status': state['status'],
        'hung': hung,
    },
    sys.stdout,
)
