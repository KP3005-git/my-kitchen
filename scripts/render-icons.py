"""Render the app icons with Python Playwright, Chrome and Pillow."""
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright


assets = Path(__file__).resolve().parents[1] / "assets"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/google-chrome")
    page = browser.new_page(viewport={"width": 2560, "height": 2560})
    page.set_content('<style>body {margin:0} svg {width:100%;height:100%}</style>'
                     + (assets / "icon.svg").read_text())

    def render():
        return Image.open(BytesIO(page.screenshot())).convert("RGB")

    tile = render()
    for size in (180, 192, 512, 1254):
        name = "source" if size == 1254 else size
        tile.resize((size, size), Image.Resampling.LANCZOS).save(assets / f"icon-{name}.png")

    # Keep the rim out of launcher masks and the silver inside the 40% radius.
    page.locator("#border").evaluate("el => el.remove()")
    page.locator("#utensils").evaluate("el => el.setAttribute('transform', 'scale(.89)')")
    render().resize((512, 512), Image.Resampling.LANCZOS).save(assets / "icon-maskable-512.png")
    browser.close()
