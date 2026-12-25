"""Builds book.bin from every over-the-board game found where BOTH players are rated 2400+."""
import io, re, glob, struct, zipfile, subprocess, time, chess.pgn
MIN_ELO, PLIES, FIRST_ISSUE = 2400, 30, 920
book, seen = {}, set()

def fnv(s):
    h = 0xcbf29ce484222325
    for c in s.encode(): h = ((h ^ c) * 0x100000001b3) & 0xffffffffffffffff
    return h

def use(text):
    h = dict(re.findall(r'\[(\w+) "([^"]*)"\]', text))
    try:
        if min(int(h['WhiteElo']), int(h['BlackElo'])) < MIN_ELO: return
    except (KeyError, ValueError): return
    if h.get('Site', '').endswith(' INT') or 'online' in h.get('Event', '').lower() or 'FEN' in h or 'Variant' in h: return
    game = chess.pgn.read_game(io.StringIO(text))
    if not game or game.errors: return
    moves = list(game.mainline_moves())
    name = lambda k: h.get(k, '').split(',')[0].lower()
    sig = hash((name('White'), name('Black'), h.get('Date', '')[:4], tuple(moves)))
    if sig in seen: return
    seen.add(sig)
    b = game.board()
    for m in moves[:PLIES]:
        k = fnv(b.epd()) << 16 | m.from_square | m.to_square << 6 | (m.promotion or 0) << 12
        book[k] = book.get(k, 0) + 1
        b.push(m)

def add(stream):
    game = []
    for line in stream:
        if line.startswith('[Event ') and game:
            use(''.join(game)); game = []
        game.append(line)
    use(''.join(game))

def add_file(source, name):
    if name.lower().endswith('.zip'):
        with zipfile.ZipFile(source) as z:
            for f in z.namelist():
                if f.lower().endswith('.pgn'): add(io.TextIOWrapper(z.open(f), encoding='latin-1'))
    elif name.lower().endswith('.pgn'):
        with open(source, encoding='latin-1') as f: add(f)

# Your own collections first: files in the repository or in the "games" release
for f in glob.glob('*.pgn') + glob.glob('extra/**/*', recursive=True):
    add_file(f, f); print(f, len(seen), flush=True)

AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
def fetch(n):
    for attempt in range(4):
        r = subprocess.run(['curl', '-sL', '-o', 'twic.zip', '-w', '%{http_code}', '-A', AGENT, '-H', 'Accept: */*',
                            '-e', 'https://theweekinchess.com/twic', f'https://theweekinchess.com/zips/twic{n}g.zip'], capture_output=True, text=True)
        if r.stdout == '200' and zipfile.is_zipfile('twic.zip'): return True
        print(n, 'HTTP', r.stdout, flush=True)
        if r.stdout == '404': return False
        time.sleep(5 * (attempt + 1))
    return False

uploaded = len(seen)
n, misses, failed = FIRST_ISSUE, 0, []
while misses < 3:
    if fetch(n):
        add_file('twic.zip', 'twic.zip'); failed += range(n - misses, n); misses = 0; print(n, len(seen), flush=True)
    else:
        misses += 1
        if n < 1650: failed.append(n); misses = 0
        if len(failed) > 10 and len(seen) == uploaded: break
    n += 1
    time.sleep(1)

print('issues that failed:', failed)
if failed and not uploaded: raise SystemExit(f'Could not download TWIC issues {failed[:10]}. Attach PGN files to a release tagged "games" and run again.')
print('games used:', len(seen))
if len(seen) < 1000: raise SystemExit('Too few games found - see the messages above')
with open('book.bin', 'wb') as out:
    for k in sorted(book): out.write(struct.pack('>QHI', k >> 16, k & 0xffff, book[k]))
