#!/usr/bin/env python3
"""Signs the app on this computer (APK Signature Scheme v2), so the key is never uploaded.
Usage: python3 mobile/assinar.py input.apk output.apk"""
import hashlib, os, struct, subprocess, sys, tempfile

KEYS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'chave-android')
KEY, CERT = os.path.join(KEYS, 'tino.key.pem'), os.path.join(KEYS, 'tino.cert.pem')
RSA_PKCS1_SHA256 = 0x0103
u32 = lambda n: struct.pack('<I', n)
lp = lambda b: u32(len(b)) + b
ssl = lambda *a, i=None: subprocess.run(['openssl', *a], input=i, capture_output=True, check=True).stdout

src, dst = sys.argv[1:3]
apk = open(src, 'rb').read()
eocd = apk.rfind(b'PK\x05\x06')
cd_size, cd_off, comment = struct.unpack('<IIH', apk[eocd + 12:eocd + 22])
assert eocd + 22 + comment == len(apk) and cd_off + cd_size == eocd, 'unexpected zip layout'
assert apk[cd_off - 16:cd_off] != b'APK Sig Block 42', 'already signed'
entries, central, end = apk[:cd_off], apk[cd_off:eocd], apk[eocd:]

MB = 1 << 20
chunks = [s[i:i + MB] for s in (entries, central, end) for i in range(0, len(s), MB)]
digest = hashlib.sha256(b'\x5a' + u32(len(chunks)) + b''.join(hashlib.sha256(b'\xa5' + lp(c)).digest() for c in chunks)).digest()
cert = ssl('x509', '-in', CERT, '-outform', 'DER')
pub = ssl('pkey', '-in', KEY, '-pubout', '-outform', 'DER')
signed = lp(lp(u32(RSA_PKCS1_SHA256) + lp(digest))) + lp(lp(cert)) + lp(b'')
with tempfile.NamedTemporaryFile() as f:
    f.write(signed); f.flush()
    sig = ssl('dgst', '-sha256', '-sign', KEY, f.name)
signer = lp(signed) + lp(lp(u32(RSA_PKCS1_SHA256) + lp(sig))) + lp(pub)
value = lp(lp(signer))
pairs = struct.pack('<Q', len(value) + 4) + u32(0x7109871A) + value
size = struct.pack('<Q', len(pairs) + 24)
block = size + pairs + size + b'APK Sig Block 42'
new_end = end[:16] + u32(cd_off + len(block)) + end[20:]
open(dst, 'wb').write(entries + block + central + new_end)
print('assinado:', dst, len(apk) // 1024, 'KB')
