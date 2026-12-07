"""Integration checks against the configured Supabase project.

Creates temporary test entries and removes their public data in finally.
Uses curl's system certificate store; needs Python 3 and curl only.
"""
import json
import re
import secrets
import subprocess
from pathlib import Path

config = (Path(__file__).resolve().parents[1] / 'leaderboard-config.js').read_text()
url = re.search(r"url: '([^']+)'", config).group(1)
key = re.search(r"key: '([^']+)'", config).group(1)


def request(path, body, method='POST'):
    command = ['curl', '--silent', '--show-error', '--max-time', '20',
               '-X', method, '-H', 'apikey: ' + key,
               '-H', 'Content-Type: application/json',
               '-w', '\n%{http_code}', url + '/rest/v1/' + path]
    if body is not None:
        command += ['--data-binary', '@-']
    output = subprocess.run(command, input=json.dumps(body) if body is not None else None,
                            text=True, capture_output=True, check=True).stdout
    payload, status = output.rsplit('\n', 1)
    return int(status), json.loads(payload) if payload else None


def rpc(name, **args):
    return request('rpc/butter_' + name, args)


tokens = [secrets.token_hex(32) for _ in range(3)]
nickname = 'test_' + secrets.token_hex(4)
checks = []
try:
    status, board = rpc('board')
    assert status == 200 and board['player'] is None
    checks.append('Public board can be viewed without joining')
    status, result = request('butter_scores?select=*', None, 'GET')
    assert status in (401, 403), result
    checks.append('Direct table access is denied; no tokens exposed')
    status, result = rpc('join', p_token=tokens[0], p_nickname='<script>oops')
    assert status == 400, result
    status, result = rpc('join', p_token='bad-token', p_nickname=nickname)
    assert status == 400, result
    checks.append('Invalid names and tokens rejected on the server')
    status, board = rpc('join', p_token=tokens[0], p_nickname=nickname)
    assert status == 200 and board['player']['score'] == 0, board
    assert all(set(row) == {'nickname', 'score', 'rank', 'is_you'} for row in board['entries'])
    status, duplicate = rpc('join', p_token=tokens[1], p_nickname=nickname.upper())
    assert status == 409 and duplicate['code'] == '23505', duplicate
    checks.append('Case-insensitive nickname uniqueness enforced')
    status, board = rpc('sync', p_token=tokens[0], p_score=3)
    assert status == 200 and board['player']['score'] == 3, board
    status, board = rpc('sync', p_token=tokens[0], p_score=1)
    assert status == 200 and board['player']['score'] == 3, board
    checks.append('Scores sync and stale updates cannot lower them')
    status, result = rpc('sync', p_token=tokens[2], p_score=3)
    assert status != 200, result
    status, result = rpc('sync', p_token=tokens[0], p_score=100000000)
    assert status == 400, result
    status, result = rpc('sync', p_token=tokens[0], p_score=-1)
    assert status == 400, result
    checks.append('Unjoined tokens, negative scores and impossible bursts rejected')
    rpc('leave', p_token=tokens[2])
    status, board = rpc('board', p_token=tokens[0])
    assert board['player']['nickname'] == nickname
    checks.append('A different token cannot remove another player')
    assert rpc('leave', p_token=tokens[0])[0] == 200
    status, board = rpc('board', p_token=tokens[0])
    assert board['player'] is None
    assert all(row['nickname'] != nickname for row in board['entries'])
    assert rpc('sync', p_token=tokens[0], p_score=4)[0] != 200
    checks.append('Opt-out removes public entry and stops future score writes')
    status, board = rpc('join', p_token=tokens[0], p_nickname=nickname)
    assert status == 200 and board['player']['score'] == 0
    checks.append('Explicit rejoining starts fresh')
    for check in checks:
        print('PASS:', check)
finally:
    for token in tokens:
        rpc('leave', p_token=token)
