#!/usr/bin/env python3
"""
Matts YouTube — Build script
Packages the app into a webOS IPK.
Run: python3 build.py
"""

import os
import sys
import shutil
import tempfile
import zipfile

APP_DIR = os.path.dirname(os.path.abspath(__file__))
APP_ID = 'org.mattkland.webosyoutube'
VERSION = '0.1.0'
IPK_NAME = f'{APP_ID}_{VERSION}_all.ipk'

def log(msg):
    print(f'  {msg}')

def build():
    log(f'Building {APP_ID} v{VERSION}...')

    # Create build directory
    build_dir = tempfile.mkdtemp(prefix='matt-yt-')
    log(f'Build dir: {build_dir}')

    # --- control/ ---
    control_dir = os.path.join(build_dir, 'control')
    os.makedirs(control_dir, exist_ok=True)

    package_content = f"""Package: {APP_ID}
Version: {VERSION}
Name: Matts YouTube
Architecture: all
Description: A lightweight YouTube player for webOS TVs
Vendor: Mattkland
Maintainer: Mattkland
Section: Entertainment
Priority: optional
"""
    with open(os.path.join(control_dir, 'package'), 'w') as f:
        f.write(package_content)

    # postinst
    with open(os.path.join(control_dir, 'postinst'), 'w') as f:
        f.write('#!/bin/sh\nexit 0\n')
    os.chmod(os.path.join(control_dir, 'postinst'), 0o755)

    # prerm
    with open(os.path.join(control_dir, 'prerm'), 'w') as f:
        f.write('#!/bin/sh\nexit 0\n')
    os.chmod(os.path.join(control_dir, 'prerm'), 0o755)

    # --- Copy app files ---
    app_dir = os.path.join(build_dir, 'app')
    os.makedirs(app_dir, exist_ok=True)

    skip = {'build.py', '.gitignore', IPK_NAME, 'release'}
    for fname in os.listdir(APP_DIR):
        full = os.path.join(APP_DIR, fname)
        if fname in skip:
            continue
        if os.path.isfile(full):
            shutil.copy2(full, os.path.join(app_dir, fname))
            log(f'  app/{fname}')
        elif os.path.isdir(full) and fname != '.git' and fname != 'release':
            shutil.copytree(full, os.path.join(app_dir, fname))
            log(f'  app/{fname}/')

    # --- Package as IPK (control.tar.gz + data.tar.gz in a zip) ---
    import tarfile
    import io

    # control.tar.gz
    control_tar = os.path.join(build_dir, 'control.tar.gz')
    with tarfile.open(control_tar, 'w:gz') as tf:
        tf.add(control_dir, arcname='control')

    # data.tar.gz (app/ directory)
    data_tar = os.path.join(build_dir, 'data.tar.gz')
    with tarfile.open(data_tar, 'w:gz') as tf:
        tf.add(app_dir, arcname='app')

    # IPK = zip of the two tar.gz files
    ipk_path = os.path.join(build_dir, IPK_NAME)
    with zipfile.ZipFile(ipk_path, 'w', zipfile.ZIP_STORED) as zf:
        zf.write(control_tar, 'control.tar.gz')
        zf.write(data_tar, 'data.tar.gz')

    # --- Output ---
    release_dir = os.path.join(APP_DIR, 'release')
    os.makedirs(release_dir, exist_ok=True)
    final_path = os.path.join(release_dir, IPK_NAME)

    # Copy to release dir
    with open(ipk_path, 'rb') as src:
        with open(final_path, 'wb') as dst:
            dst.write(src.read())

    size = os.path.getsize(final_path)
    log(f'✅ IPK: {final_path}')
    log(f'   Size: {size:,} bytes ({size/1024:.0f} KB)')

    # Cleanup
    shutil.rmtree(build_dir)
    log('Done!')

if __name__ == '__main__':
    build()
