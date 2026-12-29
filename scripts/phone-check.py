import argparse
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=4173, help="Port of the local My Kitchen server")
parser.add_argument("--chrome", help="Path to a local Chrome executable")
parser.add_argument("--screenshots", type=Path, help="Directory for screenshots")
parser.add_argument("--add-screenshots-only", action="store_true", help="Preserve existing screenshots")
args = parser.parse_args()

URL = f"http://127.0.0.1:{args.port}/my-kitchen/"


def check_width(page):
    assert page.evaluate(
        "innerWidth === 390 && document.documentElement.scrollWidth === innerWidth"
    )


def screenshot(page, name, full_page=False):
    if args.screenshots and (not args.add_screenshots_only or name.startswith("add-")):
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
    context.route("https://**/*", lambda route: route.abort())
    page = context.new_page()
    page.goto(URL)
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    page.evaluate("localStorage.clear()")
    page.reload()
    expect(page.get_by_role("banner").get_by_text("My Kitchen")).to_be_visible()
    expect(page.get_by_role("link", name="Library", exact=True)).to_have_attribute(
        "aria-current", "page"
    )
    donuts = page.get_by_role("link", name="2-Ingredient Banana Donuts", exact=False)
    breakfast = page.get_by_role("button", name=re.compile("^Breakfast.*18 recipes"))
    expect(page.locator(".category")).to_have_count(6)
    expect(breakfast).to_be_in_viewport()
    expect(page.locator(".category").filter(has_text="Drinks")).to_contain_text("0 recipes")
    expect(page.locator(".shelf:visible")).to_have_count(0)
    expect(breakfast).to_have_css("backdrop-filter", "blur(16px) saturate(1.22)")
    expect(page.locator(".result-count")).to_have_text("41 of 41 recipes")
    check_width(page)
    screenshot(page, "library")

    breakfast.click()
    expect(donuts).to_be_in_viewport()
    expect(donuts).to_have_css("backdrop-filter", "blur(16px) saturate(1.22)")
    group = page.locator("summary")
    expect(group).to_contain_text("14 flavors")
    expect(page.get_by_role("link", name=re.compile("overnight oats", re.I))).to_have_count(0)
    group.click()
    expect(page.get_by_text("Time not listed").first).to_be_visible()
    expect(page.get_by_role("link", name=re.compile("overnight oats", re.I))).to_have_count(14)
    check_width(page)
    page.get_by_role("button", name="All categories").click()

    grocery_tab = page.get_by_role("link", name="Grocery", exact=True)
    library_tab = page.get_by_role("link", name="Library", exact=True)
    grocery_tab.click()
    expect(page.get_by_text("Add recipes from the Library or a recipe detail", exact=False)).to_be_visible()
    check_width(page)

    add_tab = page.get_by_role("link", name="Add", exact=True)
    add_tab.click()
    expect(page.get_by_role("heading", name="Add recipe")).to_be_focused()
    expect(page.get_by_text("No recipes added yet.", exact=False)).to_be_visible()
    form = page.locator("form")
    fields = {label: form.get_by_label(label, exact=True) for label in [
        "Recipe name", "Course", "Ingredients", "Steps", "Time", "Servings",
        "Substitutions", "Storage", "Why", "Source link",
    ]}
    for field in fields.values():
        expect(field).to_be_visible()
    expect(form).to_have_css("backdrop-filter", "blur(16px) saturate(1.22)")
    check_width(page)
    screenshot(page, "add-form")

    submit = form.get_by_role("button", name="Save recipe")
    submit.click()
    expect(fields["Recipe name"]).to_be_focused()
    for label in ["Recipe name", "Course", "Ingredients", "Steps"]:
        expect(fields[label]).to_have_attribute("aria-invalid", "true")
        expect(fields[label]).to_have_attribute("aria-describedby", re.compile("-error"))
    expect(form.get_by_role("status")).to_have_text("Check the highlighted fields before saving.")

    fixture = "Lemon breakfast oats"
    fields["Recipe name"].fill(fixture)
    fields["Course"].select_option("Drinks")
    expect(fields["Course"]).to_have_value("Drinks")
    fields["Course"].select_option("Breakfast")
    fields["Ingredients"].fill("1 cup rolled oats")
    fields["Steps"].fill("Simmer oats until tender.")
    page.evaluate("""() => {
        window.originalSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (key === 'my-kitchen:local-recipes') throw new DOMException('Quota', 'QuotaExceededError');
            return window.originalSetItem.call(this, key, value);
        };
    }""")
    submit.click()
    expect(form.get_by_role("status")).to_have_text(
        "The recipe could not be saved on this device. Your entries are still here."
    )
    expect(fields["Recipe name"]).to_have_value(fixture)
    page.evaluate("() => { Storage.prototype.setItem = window.originalSetItem; }")
    submit.click()
    expect(page.get_by_role("heading", name="Saved on this device")).to_be_focused()
    expect(page.get_by_role("button", name="Copy JSON")).to_be_visible()

    library_tab.click()
    search = page.get_by_role("searchbox", name="Search recipes")
    search.fill(fixture)
    local_card = page.get_by_role("link", name=fixture, exact=False)
    expect(local_card.get_by_text("Added on this device", exact=True)).to_be_visible()
    local_card.click()
    expect(page.get_by_role("heading", name=fixture)).to_be_focused()
    expect(page.get_by_role("button", name="Copy text")).to_be_in_viewport()
    expect(page.get_by_role("button", name="Download JSON")).to_be_visible()
    check_width(page)
    screenshot(page, "add-saved")

    page.evaluate("""Object.defineProperty(navigator, 'clipboard', { configurable: true,
        value: { writeText: async () => { throw new Error('Unavailable'); } } })""")
    page.get_by_role("button", name="Copy text").click()
    fallback = page.get_by_role("textbox", name="Recipe text")
    expect(fallback).to_be_focused()
    assert "1 cup rolled oats" in fallback.input_value()

    page.get_by_role("button", name=f"Add to grocery: {fixture}").click()
    grocery_tab.click()
    expect(page.get_by_text("1 cup rolled oats", exact=True)).to_be_visible()
    page.get_by_role("link", name=fixture, exact=True).click()
    page.get_by_role("link", name="Edit recipe").click()
    expect(fields["Recipe name"]).to_have_value(fixture)
    fields["Time"].fill("10 minutes")
    page.get_by_role("button", name="Save changes").click()
    page.get_by_role("link", name=fixture, exact=True).click()
    expect(page.get_by_text("10 minutes", exact=True)).to_be_visible()
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload()
    expect(page.get_by_role("heading", name=fixture)).to_be_visible()
    context.set_offline(False)
    page.once("dialog", lambda dialog: dialog.accept())
    page.get_by_role("button", name="Delete recipe").click()
    expect(page.get_by_text("No recipes added yet.", exact=False)).to_be_visible()
    grocery_tab.click()
    expect(page.get_by_text("Add recipes from the Library or a recipe detail", exact=False)).to_be_visible()

    library_tab.click()
    search.fill("pinwheels")
    page.get_by_role("button", name="Add to grocery: Chicken-and-cheddar pinwheels").click()
    expect(page.get_by_role("button", name="Remove from grocery: Chicken-and-cheddar pinwheels")).to_be_visible()
    search.fill("hot honey")
    hot_honey = page.get_by_role("link", name="Pizza hot honey drizzle", exact=False)
    expect(hot_honey.get_by_text("Spicy", exact=True)).to_be_visible()
    hot_honey.click()
    expect(page.get_by_text("Spicy", exact=True)).to_be_visible()

    page.get_by_role("link", name="← Library").click()
    expect(search).to_have_value("hot honey")
    search.clear()
    breakfast.click()
    search.fill("banana")
    expect(page.locator("summary")).to_have_count(0)
    expect(page.get_by_role("link", name="Banana Bread overnight oats", exact=False)).to_be_visible()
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

    page.get_by_role("button", name="Add to grocery: 2-Ingredient Banana Donuts").click()
    expect(page.get_by_role("button", name="Remove from grocery: 2-Ingredient Banana Donuts")).to_be_visible()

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
    expect(page.get_by_role("heading", name="Breakfast", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="All categories")).to_be_visible()

    grocery_tab.click()
    expect(page.get_by_role("heading", name="Grocery", exact=True)).to_be_visible()
    expect(page.get_by_text("10 servings", exact=True)).to_be_visible()
    expect(page.get_by_text("1 1/2 cups self-rising flour", exact=True)).to_be_visible()
    expect(page.get_by_text("2 bananas", exact=True)).to_be_visible()
    assert page.locator(".recipe-section h2").all_text_contents() == [
        "Selected recipes", "Produce", "Meat and eggs", "Dairy",
        "Bread and dry goods", "Sauces, spices, and frozen", "Relevant staples",
    ]
    expect(page.locator(".recipe-section").first).to_have_css("backdrop-filter", "blur(16px) saturate(1.22)")
    copy = page.get_by_role("button", name="Copy list")
    expect(copy).to_be_in_viewport()
    check_width(page)
    screenshot(page, "grocery")

    tortilla_note = page.get_by_text("Standard: regular tortillas", exact=True)
    expect(tortilla_note).to_be_visible()
    page.get_by_role("heading", name="Relevant staples").evaluate("el => el.scrollIntoView({block: 'start'})")
    expect(tortilla_note).to_be_in_viewport()
    screenshot(page, "grocery-tiers")

    bananas = page.get_by_role("checkbox", name="Already have it: Bananas", exact=True)
    banana_staple = page.locator(".staple").filter(has=bananas)
    expect(banana_staple.locator(".tier-note")).to_have_count(0)
    expect(bananas).not_to_be_checked()
    bananas.check()
    expect(bananas).to_be_checked()

    # Test both Clipboard API success and the fallback without relying on OS clipboard permissions.
    page.evaluate("""Object.defineProperty(navigator, 'clipboard', { configurable: true,
        value: { writeText: async text => { window.copiedGrocery = text; } } })""")
    copy.click()
    expect(page.get_by_text("List copied.", exact=True)).to_be_visible()
    assert "Bananas (already have it)" in page.evaluate("window.copiedGrocery")
    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw new Error('Unavailable'); }; }")
    copy.click()
    text = page.get_by_role("textbox", name="Grocery list text")
    expect(text).to_be_focused()
    expect(text).to_have_value(page.evaluate("window.copiedGrocery"))
    expect(page.get_by_text("List copied.", exact=True)).not_to_be_visible()
    check_width(page)

    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload()
    expect(bananas).to_be_checked()
    expect(page.get_by_text("1 1/2 cups self-rising flour", exact=True)).to_be_visible()
    page.get_by_role("link", name="2-Ingredient Banana Donuts", exact=True).click()
    expect(page.get_by_text("1 1/2 cup self-rising flour", exact=True)).to_be_visible()
    page.get_by_role("button", name="Increase servings").click()
    grocery_tab.click()
    expect(page.get_by_text("11 servings", exact=True)).to_be_visible()
    page.get_by_role("button", name="Remove Chicken-and-cheddar pinwheels").click()
    expect(tortilla_note).not_to_be_visible()
    page.get_by_role("button", name="Clear recipes").click()
    expect(page.get_by_text("Add recipes from the Library or a recipe detail", exact=False)).to_be_visible()
    library_tab.click()
    page.reload()
    expect(page.locator(".result-count")).to_have_text("41 of 41 recipes")
    expect(breakfast).to_be_in_viewport()
    expect(page.get_by_role("heading", name="Recently opened")).to_be_visible()
    recent = page.locator(".shelf:visible")
    recent.get_by_role("button", name="Add to favorites: 2-Ingredient Banana Donuts").click()
    page.reload()
    expect(page.locator(".shelf:visible")).to_have_count(2)
    check_width(page)
    favorites = page.get_by_role("button", name="Favorites", exact=True)
    for other_tab in (None, grocery_tab, add_tab):
        favorites.click()
        expect(page.locator(".result-count")).to_have_text("1 of 1 recipes")
        if other_tab:
            other_tab.click()
            expect(other_tab).to_have_attribute("aria-current", "page")
        library_tab.click()
        expect(page.get_by_role("heading", name="Recipe library", exact=True)).to_be_visible()
        expect(page.locator(".category:visible")).to_have_count(6)

    page.locator(".category").filter(has_text="Lunch").click()
    grocery_tab.click()
    expect(grocery_tab).to_have_attribute("aria-current", "page")
    library_tab.click()
    expect(page.get_by_role("heading", name="Lunch", exact=True)).to_be_visible()
    library_tab.click()
    expect(page.locator(".category:visible")).to_have_count(6)

    favorites.click()
    expect(page.locator(".result-count")).to_have_text("1 of 1 recipes")
    donuts.click()
    remove = page.get_by_role("button", name="Remove from favorites: 2-Ingredient Banana Donuts")
    expect(remove).to_have_attribute("aria-pressed", "true")
    remove.click()
    page.get_by_role("link", name="← Library").click()
    expect(page.locator(".result-count")).to_have_text("0 of 0 recipes")
    page.get_by_role("button", name="All categories").click()
    expect(page.locator(".shelf:visible")).to_have_count(1)
    breakfast.click()
    expect(donuts).to_be_in_viewport()
    check_width(page)
    browser.close()

print("390px phone check passed, including Add, Grocery, copy fallback, and offline reloads.")
