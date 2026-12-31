"""Zet de Maia-netwerken (https://github.com/CSSLab/maia-chess, GPL-3.0) om naar kleine bestanden voor lib/maia.js.

    python3 scripts/maia.py <map met maia-1100.pb.gz enz.> [1100 1500 1900]

Elk gewicht wordt één byte (per uitgangskanaal een schaal). De batchnormalisatie zit al in de gewichten verwerkt, en het deel
dat de winstkans voorspelt valt weg: we gebruiken alleen welke zet een mens zou doen. Alleen numpy is nodig.

Bestand: "MAIA", dan achter elkaar elke laag. Een 3x3-laag: schaal (float32 per kanaal), bias (float32 per kanaal), gewichten (int8,
kanaal uit x kanaal in x 9). Een blok heeft twee van die lagen en daarna w1, b1, w2, b2 (float32) van de squeeze-excitation.
"""
import gzip
import os
import struct
import sys

import numpy as np

PLANES, EPS = 112, 1e-5


def varint(b, i):
    r = s = 0
    while True:
        x = b[i]
        i += 1
        r |= (x & 127) << s
        s += 7
        if x < 128:
            return r, i


def fields(b):
    """Een protobuf-bericht uit elkaar halen: [(veldnummer, waarde)]"""
    i, out = 0, []
    while i < len(b):
        tag, i = varint(b, i)
        kind = tag & 7
        if kind == 0:
            v, i = varint(b, i)
        else:
            n = {1: 8, 5: 4}.get(kind)
            if n is None:
                n, i = varint(b, i)
            v = b[i:i + n]
            i += n
        out.append((tag >> 3, v))
    return out


def layer(b):
    d = dict(fields(b))
    lo, hi = (struct.unpack('<f', d[k])[0] if k in d else 0.0 for k in (1, 2))
    return lo + (hi - lo) * np.frombuffer(d[3], dtype='<u2').astype(np.float64) / 65535


def conv(b, cin):
    """3x3-laag met de batchnormalisatie erin verwerkt"""
    c = {f: layer(v) for f, v in fields(b)}
    w = c[1].reshape(-1, cin, 9)
    bias = c.get(2, np.zeros(len(w)))
    if 3 in c:
        g = c.get(5, 1.0) / np.sqrt(c[4] + EPS)
        w = w * np.reshape(g, (-1, 1, 1))
        bias = g * (bias - c[3]) + c.get(6, 0.0)
    return w, bias


def pack(w, bias):
    scale = np.abs(w).max(axis=(1, 2)) / 127
    scale[scale == 0] = 1
    q = np.rint(w / scale[:, None, None]).astype(np.int8)
    return scale.astype('<f4').tobytes() + bias.astype('<f4').tobytes() + q.tobytes()


def convert(path):
    net = fields(gzip.open(path).read())
    weights = fields(dict(net)[10])
    one = dict(weights)
    out = [b'MAIA', pack(*conv(one[1], PLANES))]
    width = len(conv(one[1], PLANES)[1])
    for f, v in weights:
        if f != 2:
            continue
        r = dict(fields(v))
        out += [pack(*conv(r[1], width)), pack(*conv(r[2], width))]
        se = {k: layer(x) for k, x in fields(r[3])}
        out += [se[k].astype('<f4').tobytes() for k in (1, 2, 3, 4)]
    out += [pack(*conv(one[11], width)), pack(*conv(one[3], width))]
    return b''.join(out)


if __name__ == '__main__':
    src = sys.argv[1]
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'maia')
    for level in sys.argv[2:] or ['1100', '1500', '1900']:
        data = convert(os.path.join(src, f'maia-{level}.pb.gz'))
        with open(os.path.join(here, f'{level}.bin'), 'wb') as f:
            f.write(data)
        print(level, len(data))
