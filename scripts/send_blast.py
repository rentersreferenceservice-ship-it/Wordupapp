# Sends one approved email to a list of people, each getting their own copy
# (nobody sees anyone else's address). Replies go to WORDUP_REPLY_TO, which
# also gets one copy at the end for the records.
# Usage: python scripts/send_blast.py <recipients.json> <message.json>
#   message.json: {"subject": "...", "text": "...", "html": "..."}
import json, os, sys, time, urllib.request

reply_to = os.environ.get('WORDUP_REPLY_TO', '').strip()
if '@' not in reply_to:
    sys.exit('Set WORDUP_REPLY_TO to your email first.')
recipients = json.load(open(sys.argv[1], encoding='utf-8'))
msg = json.load(open(sys.argv[2], encoding='utf-8'))
msg = {k: v.replace('{REPLY_TO}', reply_to) for k, v in msg.items()}

env = {}
for line in open(os.path.join(os.path.dirname(__file__), '..', '.env.local'), encoding='utf-8'):
    if '=' in line and not line.startswith('#'):
        k, v = line.rstrip('\n').split('=', 1)
        env[k] = v.strip().strip('"')

def send(to):
    body = {'from': 'Word Up <noreply@worduplessongenerator.com>', 'to': [to], 'reply_to': reply_to,
            'subject': msg['subject'], 'text': msg['text'], 'html': msg['html']}
    req = urllib.request.Request('https://api.resend.com/emails', data=json.dumps(body).encode(), method='POST',
                                 headers={'Authorization': 'Bearer ' + env['RESEND_API_KEY'], 'Content-Type': 'application/json', 'User-Agent': 'wordup-app'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status == 200, ''
    except urllib.error.HTTPError as e:
        return False, f'{e.code} {e.read()[:150]!r}'

ok, failed = 0, []
for i, to in enumerate(recipients):
    good, why = send(to)
    if good: ok += 1
    else: failed.append(f'#{i + 1}: {why}')
    time.sleep(0.6)  # stay under Resend's 2-per-second limit
copy_ok, _ = send(reply_to)
print(f'Sent {ok} of {len(recipients)}. Your copy sent: {copy_ok}')
for f in failed: print('Failed', f)
