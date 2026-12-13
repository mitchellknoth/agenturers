"""Run with the local Playwright setup used by the packaged browser proofs."""

import os
from pathlib import Path
import subprocess

from playwright.sync_api import sync_playwright


def measure():
    root = Path(__file__).resolve().parent.parent
    bundle = subprocess.check_output(
        [str(root / "node_modules/.bin/esbuild"), "grok/eye-proof.mjs", "--bundle",
         "--loader:.webp=dataurl", "--target=es2022"],
        cwd=root,
        text=True,
    )
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM_BIN"), args=["--enable-unsafe-swiftshader"]
        )
        page = browser.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_script_tag(content=bundle)
        samples = page.evaluate("window.inspectEyes")
        browser.close()
    assert not errors, errors[:1]
    return samples


def verify(samples):
    assert len(samples) == 26
    assert len({(s["name"], s["painted"]) for s in samples}) == len(samples)
    for sample in samples:
        opened, closing, half, shut = sample["frames"]
        for side in range(2):
            # Compare the chromatic change across the blink to the pilot's
            # own open eye, allowing different complexions and iris sizes.
            values = [f["change"][side] for f in (opened, closing, half, shut)]
            assert values[0] > values[1] > values[2] >= values[3] == 0, sample
            assert values[2] < 0.2 * values[0], sample
            assert opened["light"][side] > 60 and shut["light"][side] < 25, sample
        if not sample["painted"]:
            continue
        assert set(sample["mouth"]) == {"grin", "concern", "alert"}
        for mood, shapes in sample["mouth"].items():
            context = sample["name"], mood, shapes
            m, a, o, u, i = (shapes[k] for k in "maoui")
            # M seals. A stays full at the sides instead of pinching into
            # a triangle. A smiling cheek cannot invert the arch of O or U.
            assert m["height"] < 0.15 * u["height"], context
            assert a["flanks"] > 0.68 * a["height"], context
            assert min(o["arc"], u["arc"]) >= -1, context
            assert a["height"] > o["height"] > u["height"], context
            assert i["width"] > o["width"] > u["width"], context
    print(f"Passed {len(samples)} blinks and {len(samples) // 2 * 3 * 5} posed speech samples")


if __name__ == "__main__":
    verify(measure())
