#!/usr/bin/env python3
"""Build a matching fork frontend over a verified official Gamma image."""

import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
from urllib.error import HTTPError
from urllib.request import Request, urlopen

FORK = "LantoZheng/gamma"
BUNDLE = "gamma-theme.tgz"
FEATURE = "1f532794f065f5d38a211455f49d169face33ee7"


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True).strip()


def asset_for(version):
    request = Request(
        f"https://api.github.com/repos/{FORK}/releases/tags/gamma-theme-v{version}",
        headers={"User-Agent": "Gamma-fork-update", "Accept": "application/vnd.github+json"},
    )
    try:
        with urlopen(request, timeout=20) as response:
            release = json.load(response)
    except HTTPError as error:
        if error.code == 404:
            return None
        raise
    if release["draft"] or release["prerelease"]:
        return None
    return next((asset for asset in release["assets"] if asset["name"] == BUNDLE), None)


def build(version, revision, base, asset):
    digest = asset["digest"]
    if not re.fullmatch(r"sha256:[a-f0-9]{64}", digest):
        raise ValueError("Fork release asset has no SHA-256 digest")
    tag = f"gamma-local:{version}-pdf-theme-{digest[7:19]}"
    with tempfile.TemporaryDirectory(prefix="gamma-theme-") as scratch:
        root = Path(scratch)
        archive = root / BUNDLE
        url = f"https://github.com/{FORK}/releases/download/gamma-theme-v{version}/{BUNDLE}"
        with urlopen(url, timeout=30) as response, archive.open("wb") as output:
            shutil.copyfileobj(response, output)
        with archive.open("rb") as input_file:
            actual = hashlib.file_digest(input_file, "sha256").hexdigest()
        if f"sha256:{actual}" != digest:
            raise ValueError("Fork frontend digest mismatch")
        context = root / "context"
        context.mkdir()
        with tarfile.open(archive, "r:gz") as bundle:
            bundle.extractall(context, filter="data")
        manifest = json.loads((context / "manifest.json").read_text())
        if manifest != {"version": version, "revision": revision, "feature": FEATURE}:
            raise ValueError("Fork frontend does not match the official revision and theme feature")
        static = context / "static"
        if not (static / "index.html").is_file() or not any(
            "Follow interface theme" in bundle.read_text(encoding="utf-8")
            for bundle in (static / "assets").glob("SettingsDialog-*.js")
        ):
            raise ValueError("PDF theme setting missing from the fork frontend")
        base_tag = f"gamma-local:{version}-official-base"
        docker("image", "tag", base, base_tag)
        (context / "Dockerfile").write_text(
            f"FROM {base_tag}\n"
            'LABEL org.gammapdf.local.feature="pdf-follow-theme"\n'
            "COPY static/ /app/static-pdf-theme/\n"
            "ENV GAMMA_STATIC_DIR=/app/static-pdf-theme\n"
        )
        subprocess.run(
            ["docker", "build", "--network", "none", "--pull=false", "--tag", tag, str(context)],
            stdout=sys.stderr, check=True,
        )
    return docker("image", "inspect", "--format", "{{.Id}}", tag)


if __name__ == "__main__":
    version, revision, base = sys.argv[1:]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        sys.exit("Expected a stable Gamma version")
    if not re.fullmatch(r"[a-f0-9]{40}", revision) or not re.fullmatch(r"sha256:[a-f0-9]{64}", base):
        sys.exit("Expected the pinned official commit and image")
    asset = asset_for(version)
    if asset is None:
        print(f"Gamma {version}: waiting for the fork frontend", file=sys.stderr)
        sys.exit(3)
    print(build(version, revision, base, asset))
