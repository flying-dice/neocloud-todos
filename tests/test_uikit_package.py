"""The release carries the built window: the Vite bundle with the Fleet UI Kit, its fonts and notices.

Run `npm run build` first; the build writes app/public.
"""

import base64
import hashlib
from pathlib import Path
import re
import tarfile
import tempfile
import unittest

from scripts.package_release import package


APP = Path(__file__).resolve().parents[1] / "app"


@unittest.skipUnless((APP / "public/index.html").exists(), "run `npm run build` to assemble app/public")
class UIKitPackageTests(unittest.TestCase):
    def test_release_contains_fleet_components_fonts_and_notices(self):
        with tempfile.TemporaryDirectory() as output:
            with tarfile.open(package(APP, "v0.0.0-test", Path(output))) as archive:
                names = archive.getnames()
                scripts = [name for name in names if re.fullmatch(r"public/assets/[^/]+\.js", name)]
                styles = [name for name in names if re.fullmatch(r"public/assets/[^/]+\.css", name)]
                self.assertEqual((len(scripts), len(styles)), (1, 1), names)
                self.assertIn("public/index.html", names)
                js = archive.extractfile(scripts[0]).read()
                css = archive.extractfile(styles[0]).read()
                notices = archive.extractfile("public/notices.txt").read().decode()
                self.assertEqual(js, (APP / scripts[0]).read_bytes())
                for selector in (b".ui-workspace", b".ui-toolbar-icon", b".ui-list-row", b".ui-workspace-pane--plain"):
                    self.assertIn(selector, css)
                # Light-dark() stays native so each element resolves Kit tokens in its own appearance.
                self.assertIn(b"light-dark(", css)
                # The source-deployment path accepts 8 MiB of UTF-8 modules and public files.
                files = [f for f in archive.getmembers() if f.isfile()]
                self.assertLessEqual(sum(f.size for f in files), 8 * 1024 * 1024)
                for member in files:
                    archive.extractfile(member).read().decode("utf-8")

        for name in (b"ui-window", b"ui-button", b"ui-switch", b"ui-image-view", b"ui-text-field", b"ui-text-view",
                     b"ui-date-picker", b"ui-activity-indicator-view", b"ui-content-unavailable-view"):
            self.assertIn(name, js)
        self.assertTrue(b"M232,56V176a8,8,0,0,1-2.76,6" in js, "The package must include the Phosphor filled flag")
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
                       "SIL OPEN FONT LICENSE", "lit-html", "kiwi.js", "svelte"):
            self.assertIn(credit, notices)
