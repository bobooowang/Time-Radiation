"""Build a static GitHub Pages tree using Python's standard library."""
from pathlib import Path
import hashlib
import json
import shutil
import zipfile

root = Path(__file__).resolve().parents[1]
site = root / '_site'
assets = root / 'assets'
checksums = json.loads((assets / 'checksums.json').read_text(encoding='utf-8'))

shutil.copytree(root / 'src', site, dirs_exist_ok=True)
shutil.copytree(root / 'data', site / 'data', dirs_exist_ok=True)

def destination(name):
    path = (site / name).resolve()
    if not path.is_relative_to(site):
        raise ValueError(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path

for name, expected in checksums.items():
    archive = assets / name
    if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
        raise ValueError(f'Damaged archive: {name}')
    with zipfile.ZipFile(archive) as data:
        for path in data.namelist():
            destination(path).write_bytes(data.read(path))

print('Site ready:', site)
