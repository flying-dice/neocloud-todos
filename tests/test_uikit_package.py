"""The release and editable app carry the same self-contained Fleet UI assets."""

import base64
import hashlib
from pathlib import Path
import re
import tarfile
import tempfile
import unittest

from scripts.package_release import package


APP = Path(__file__).resolve().parents[1] / "app"


class UIKitPackageTests(unittest.TestCase):
    def test_release_contains_fleet_components_fonts_and_notices(self):
        with tempfile.TemporaryDirectory() as output:
            with tarfile.open(package(APP, "v0.0.0-test", Path(output))) as archive:
                js = archive.extractfile("public/uikit.js").read()
                styles = archive.extractfile("public/uikit.css").read()
                notices = archive.extractfile("public/uikit-notices.txt").read().decode()
                self.assertEqual(js, (APP / "public/uikit.js").read_bytes())
                self.assertEqual(styles, (APP / "public/uikit.css").read_bytes())
                for selector in (b".ui-workspace", b".ui-toolbar-icon", b".ui-list-row"):
                    self.assertIn(selector, styles)
                # The source-deployment path accepts 8 MiB of UTF-8 modules and public files.
                files = [f for f in archive.getmembers() if f.isfile()]
                self.assertLessEqual(sum(f.size for f in files), 8 * 1024 * 1024)
                for member in files:
                    archive.extractfile(member).read().decode("utf-8")

        for name in (b"ui-window", b"ui-button", b"ui-switch", b"ui-image-view",
                     b"ui-date-picker", b"ui-activity-indicator-view"):
            self.assertIn(name, js)
        self.assertTrue(b"flag.fill" in js and b"M232,56V176a8,8,0,0,1-2.76,6" in js,
                        "The package must include the registered Phosphor filled flag")
        fonts = [base64.b64decode(data, validate=True)
                 for data in re.findall(rb"data:font/woff2;base64,([A-Za-z0-9+/=]+)", js)]
        self.assertTrue(all(font.startswith(b"wOF2") for font in fonts))
        hashes = {hashlib.sha256(font).hexdigest() for font in fonts}
        self.assertTrue({
            "3626eba547294501c8a4d662c7d9ea3b49734409a4c5a1ccf12fa86429b1687e",  # Geist
            "01115bfdb15e9aacfe1c950d81544061e0b0d2a5228755ec0b9e9ba3ab2c36a9",  # Geist Italic
            "18be452724bfdc236c074ca94a249a7f41a86752c7d04ab258ce9ed5651f6a7e",  # JetBrains Mono
            "a8afa085e9ca5e53434e2ee918ba6b65c7dd4dda56509976b36591478c99d62e",  # Mono Italic
        }.issubset(hashes))
        for credit in ("uikit-lit", "Geist", "JetBrains Mono", "Phosphor", "Framework7 Icons",
                       "SIL OPEN FONT LICENSE", "lit-html", "kiwi.js"):
            self.assertIn(credit, notices)
