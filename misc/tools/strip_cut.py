"""Remove die lines from a PDF: strokes painted in the /Separation /CUT spot colour.

The cut lines are vector strokes in a spot colour named CUT. This rewrites every page content
stream and Form XObject: while the stroke colour space is CUT, stroke operators become
no-ops (S/s -> n), fill+stroke keeps the fill (B -> f, b -> h f, ...). Everything else is untouched.

    strip_cut_lines(doc) -> number of strokes removed
"""
import re
import pymupdf

TOKEN = re.compile(rb"""
    (?P<ws>\s+)
  | (?P<comment>%[^\r\n]*)
  | (?P<string>\((?:\\.|[^\\()]|\((?:\\.|[^\\()])*\))*\))
  | (?P<dict><<|>>)
  | (?P<hex><[0-9A-Fa-f\s]*>)
  | (?P<arr>[\[\]{}])
  | (?P<name>/[^\s/\[\]()<>{}%]*)
  | (?P<word>[^\s/\[\]()<>{}%]+)
""", re.X | re.S)

STROKE_ONLY = {b'S': b'n', b's': b'n'}
FILL_STROKE = {b'B': b'f', b'B*': b'f*', b'b': b'h f', b'b*': b'h f*'}
STROKE_COLOUR = {b'K', b'RG', b'G'}


def cut_names(doc, res_xref_key):
    """Colour-space resource names that are /Separation /CUT."""
    names = set()
    t, val = res_xref_key
    if t != 'dict':
        return names
    for name, xref in re.findall(r'/(\w+)\s+(\d+)\s+0\s+R', val):
        obj = doc.xref_object(int(xref), compressed=True)
        if obj.startswith('[/Separation/CUT') or '/Separation/CUT' in obj[:40]:
            names.add(name.encode())
    for name, inline in re.findall(r'/(\w+)\s*\[\s*/Separation\s*/CUT', val):
        names.add(name.encode())
    return names


def rewrite(stream, cut):
    out, pos, stack, cur, removed = [], 0, [], False, 0
    operands = []
    while pos < len(stream):
        m = TOKEN.match(stream, pos)
        if not m:  # unknown byte: copy through
            out.append(stream[pos:pos + 1]); pos += 1
            continue
        tok = m.group(0)
        pos = m.end()
        if m.lastgroup == 'word' and tok == b'BI':  # inline image: copy verbatim up to EI
            end = re.search(rb'\sEI(?=\s|$)', stream[pos:])
            stop = pos + (end.end() if end else len(stream) - pos)
            out.append(tok + stream[pos:stop]); pos = stop; operands = []
            continue
        if m.lastgroup != 'word' or re.fullmatch(rb'[-+.\d]+', tok) or tok in (b'true', b'false', b'null'):
            if m.lastgroup not in ('ws', 'comment'):
                operands.append(tok)
            out.append(tok)
            continue
        op = tok
        if op == b'q':
            stack.append(cur)
        elif op == b'Q':
            cur = stack.pop() if stack else False
        elif op == b'CS':
            cur = bool(operands) and operands[-1][1:] in cut
        elif op in STROKE_COLOUR:
            cur = False
        if cur and op in STROKE_ONLY:
            out.append(STROKE_ONLY[op]); removed += 1
        elif cur and op in FILL_STROKE:
            out.append(FILL_STROKE[op]); removed += 1
        else:
            out.append(op)
        operands = []
    return b''.join(out), removed


def strip_cut_lines(doc):
    removed = 0
    done = set()
    for page in doc:
        cut = cut_names(doc, doc.xref_get_key(page.xref, 'Resources/ColorSpace'))
        if cut:
            for xref in page.get_contents():
                new, n = rewrite(doc.xref_stream(xref), cut)
                if n:
                    doc.update_stream(xref, new); removed += n
        for xref in {x for x in re.findall(r'(\d+) 0 R', doc.xref_get_key(page.xref, 'Resources/XObject')[1])}:
            xref = int(xref)
            if xref in done or doc.xref_get_key(xref, 'Subtype')[1] != '/Form':
                continue
            done.add(xref)
            fcut = cut | cut_names(doc, doc.xref_get_key(xref, 'Resources/ColorSpace'))
            if fcut:
                new, n = rewrite(doc.xref_stream(xref), fcut)
                if n:
                    doc.update_stream(xref, new); removed += n
    return removed


if __name__ == '__main__':
    import sys
    d = pymupdf.open(sys.argv[1])
    print('removed', strip_cut_lines(d), 'strokes')
    if len(sys.argv) > 2:
        d.save(sys.argv[2])
