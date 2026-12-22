"""Builds book.bin from every over-the-board game found where BOTH players are rated 2400+."""
import io, re, glob, struct, zipfile, urllib.request, chess.pgn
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

n, misses = FIRST_ISSUE, 0
while misses < 5 or n < 1650:
    try:
        req = urllib.request.Request(f'https://theweekinchess.com/zips/twic{n}g.zip', headers={'User-Agent': 'Mozilla/5.0'})
        add_file(io.BytesIO(urllib.request.urlopen(req, timeout=60).read()), 'twic.zip')
        misses = 0; print(n, len(seen), flush=True)
    except Exception as e:
        misses += 1; print(n, 'skipped', e, flush=True)
    n += 1

print('games used:', len(seen))
if len(seen) < 1000: raise SystemExit('Too few games found - see the messages above')
with open('book.bin', 'wb') as out:
    for k in sorted(book): out.write(struct.pack('>QHI', k >> 16, k & 0xffff, book[k]))
