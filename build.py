"""Build a static GitHub Pages tree using Python's standard library."""
from pathlib import Path
import hashlib
import json
import shutil
import zipfile

root = Path(__file__).resolve().parent
site = Path('_site').resolve()
manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))

def destination(name):
    path = (site / name).resolve()
    if not path.is_relative_to(site):
        raise ValueError(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path

for name, path in manifest['files'].items():
    if Path(name).name != name:
        raise ValueError(name)
    shutil.copyfile(root / name, destination(path))

for name, expected in manifest['assets'].items():
    archive = root / name
    if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
        raise ValueError(f'Damaged archive: {name}')
    with zipfile.ZipFile(archive) as data:
        for path in data.namelist():
            destination(path).write_bytes(data.read(path))

print('Site ready:', site)
