import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


parser = argparse.ArgumentParser()
parser.add_argument("--chrome", help="Path to a local Chrome executable")
parser.add_argument("--screenshots", type=Path, help="Directory for screenshots")
args = parser.parse_args()

URL = "http://127.0.0.1:4173/my-kitchen/"


def check_width(page):
    assert page.evaluate(
        "innerWidth === 390 && document.documentElement.scrollWidth === innerWidth"
    )


def screenshot(page, name, full_page=False):
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=args.screenshots / f"{name}-390.png", full_page=full_page)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=args.chrome)
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        device_scale_factor=2,
        is_mobile=True,
        has_touch=True,
    )
    page = context.new_page()
    page.goto(URL)
    expect(page.get_by_role("banner").get_by_text("My Kitchen")).to_be_visible()
    expect(page.get_by_role("link", name="Library", exact=True)).to_have_attribute(
        "aria-current", "page"
    )
    donuts = page.get_by_role("link", name="2-Ingredient Banana Donuts", exact=False)
    expect(donuts).to_be_in_viewport()
    expect(page.get_by_text("Time not listed").first).to_be_visible()
    expect(page.locator(".recipe-card")).to_have_count(41)
    expect(donuts).to_have_css("backdrop-filter", "blur(16px) saturate(1.22)")
    check_width(page)
    screenshot(page, "library")

    for tab in ("Grocery", "Add"):
        page.get_by_role("link", name=tab, exact=True).click()
        expect(page.get_by_text("Coming in a later phase")).to_be_visible()
        expect(page.locator(".recipe-card")).to_have_count(0)
        check_width(page)

    page.get_by_role("link", name="Library", exact=True).click()
    search = page.get_by_role("searchbox", name="Search recipes")
    search.fill("hot honey")
    hot_honey = page.get_by_role("link", name="Pizza hot honey drizzle", exact=False)
    expect(hot_honey.get_by_text("Spicy", exact=True)).to_be_visible()
    hot_honey.click()
    expect(page.get_by_text("Spicy", exact=True)).to_be_visible()

    page.get_by_role("link", name="← Library").click()
    expect(search).to_have_value("hot honey")
    search.fill("banana")
    page.get_by_role("button", name="Breakfast", exact=True).click()
    donuts.click()

    expect(page.get_by_role("heading", name="2-Ingredient Banana Donuts")).to_be_visible()
    expect(page.get_by_role("heading", name="Ingredients")).to_be_visible()
    expect(page.get_by_role("heading", name="Method")).to_be_visible()
    expect(page.get_by_text("3/4 cup self-rising flour", exact=True)).to_be_visible()
    expect(page.get_by_text("Mash the banana", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Watch on TikTok")).to_have_attribute(
        "href", "https://www.tiktok.com/@timthetankofficial/video/7707453349410426143"
    )
    check_width(page)
    screenshot(page, "detail", full_page=True)

    increase = page.get_by_role("button", name="Increase servings")
    for _ in range(5):
        increase.click()
    expect(page.get_by_text("1 1/2 cup self-rising flour", exact=True)).to_be_visible()
    expect(page.get_by_text("Add 3/4 cup self-rising flour.", exact=False)).to_be_visible()

    page.get_by_role("link", name="Start cooking").click()
    expect(page.get_by_role("heading", name="Mash the banana")).to_be_visible()
    instruction = page.get_by_text("Mash 1 banana with a fork.")
    expect(instruction).to_be_visible()
    assert float(instruction.evaluate("el => parseFloat(getComputedStyle(el).fontSize)")) >= 20
    expect(page.get_by_text("Step 1 of 5")).to_be_visible()
    check_width(page)
    screenshot(page, "cook")
    page.get_by_role("button", name="Next").click()
    expect(page.get_by_role("heading", name="Add the flour")).to_be_visible()
    page.get_by_role("button", name="Previous").click()
    expect(page.get_by_role("heading", name="Mash the banana")).to_be_visible()
    page.get_by_role("link", name="Exit cook mode").click()
    expect(page.get_by_text("1 1/2 cup self-rising flour", exact=True)).to_be_visible()
    page.get_by_role("link", name="← Library").click()
    expect(search).to_have_value("banana")
    expect(page.get_by_role("button", name="Breakfast", exact=True)).to_have_attribute(
        "aria-pressed", "true"
    )

    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload()
    expect(page.locator(".recipe-card")).to_have_count(41)
    expect(donuts).to_be_in_viewport()
    check_width(page)
    browser.close()

print("390px phone check passed, including offline reload.")
