"""Validate the real committed catalog tree; test_check_catalog.py only uses
synthetic fixtures, and the Rust catalog-gate covers a different (stale)
surface. Nothing here qualifies the compiler or runtime."""
import re
import subprocess
import sys
import unittest
from pathlib import Path

from check_catalog import validate_catalog

SRC = Path(__file__).resolve().parents[1]


def _numbered_pattern_dirs():
    return [entry for entry in sorted((SRC / "patterns").iterdir())
            if entry.is_dir() and re.fullmatch(r"\d{2}-[a-z0-9-]+", entry.name)]


class RealCatalogTests(unittest.TestCase):
    def test_validate_catalog_accepts_committed_tree(self):
        # Defaults are 60 libraries / 91 patterns / 32 probes; the gate must
        # return the actual counts, not just raise.
        self.assertEqual(validate_catalog(SRC), (60, 91))

    def test_independent_inventory_matches_the_gate(self):
        # Re-count without validate_catalog so a bug inside the gate cannot
        # make both sides agree.
        libraries = [entry for entry in sorted((SRC / "libraries").iterdir())
                     if entry.name.startswith("oreslang-") and entry.is_dir()]
        patterns = _numbered_pattern_dirs()
        probes = [entry / "expected.stdout" for entry in libraries
                  if (entry / "expected.stdout").is_file()]
        self.assertEqual(len(libraries), 60)
        self.assertEqual(len(patterns), 91)
        self.assertEqual(len(probes), 32)

    def test_pattern_numbering_is_contiguous_without_duplicates(self):
        numbers = [int(entry.name[:2]) for entry in _numbered_pattern_dirs()]
        self.assertEqual(len(numbers), len(set(numbers)), "duplicate pattern numbers")
        self.assertEqual(numbers, list(range(1, 92)), "pattern numbering gaps")

    def test_every_pattern_has_exact_oracle_and_source(self):
        for entry in _numbered_pattern_dirs():
            source = entry / "example.atto"
            oracle = entry / "expected.stdout"
            self.assertTrue(source.is_file(), f"missing source: {source}")
            self.assertTrue(source.read_text(encoding="utf-8").strip(),
                            f"empty source: {source}")
            self.assertEqual(oracle.read_bytes(), f"PASS:{int(entry.name[:2])}\n".encode("utf-8"),
                             f"invalid oracle: {oracle}")

    def test_catalog_gate_script_exits_zero(self):
        result = subprocess.run(
            [sys.executable, str(Path(__file__).parent / "check_catalog.py")],
            capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("60 libraries and 91 patterns", result.stdout)


if __name__ == "__main__":
    unittest.main()