"""Run against scripts/serve.mjs after npm run build."""
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:4173/my-kitchen/"


def capture(page, state):
    width = page.evaluate("document.documentElement.scrollWidth")
    print(f"{state}: scrollWidth={width}px, overflow={width - 390}px")
    assert width == 390
    page.screenshot(path=ROOT / "docs/screenshots" / f"reorg-{state}-390.png")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/google-chrome")
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, service_workers="block",
    )
    context.route("https://**/*", lambda route: route.abort())
    page = context.new_page()
    page.goto(URL)
    recipes = json.loads((ROOT / "data/recipes.json").read_text())["recipes"]
    fixtures = {tab: (ROOT / "test/fixtures" / f"{tab}.csv").read_text()
                for tab in ("recipes", "ingredients", "steps")}
    page.evaluate("""async ({recipes, fixtures}) => {
        const {buildSheetRecipes, sheetCacheKey} = await import('./src/cookbook-sheet.js');
        const {assertCatalogRecipes} = await import('./src/catalog.js');
        const drinks = buildSheetRecipes(fixtures)
            .filter(recipe => ['dragon-fruit-smoothie', 'basic-milkshake', 'biscoff-milkshake'].includes(recipe.id))
            .map(recipe => ({...recipe, course: 'Drinks'}));
        const catalog = [...recipes, ...drinks];
        assertCatalogRecipes(catalog);
        localStorage.setItem(sheetCacheKey, JSON.stringify(catalog));
    }""", {"recipes": recipes, "fixtures": fixtures})
    page.reload()
    expect(page.locator(".result-count")).to_have_text("44 of 44 recipes")
    capture(page, "home-tiles")

    back = page.get_by_role("button", name="All categories")
    page.locator(".category").filter(has_text="Breakfast").click()
    group = page.locator("summary")
    expect(group).to_contain_text("14 flavors")
    group.evaluate("el => el.scrollIntoView({block: 'end'})")
    page.evaluate("window.scrollBy(0, 32)")
    capture(page, "breakfast-oats-group")
    group.click()
    expect(page.locator("details[open] a")).to_have_count(14)
    group.evaluate("el => el.scrollIntoView({block: 'start'})")
    capture(page, "oats-expanded")
    back.click()

    page.locator(".category").filter(has_text="Drinks").click()
    expect(page.locator(".card")).to_have_count(3)
    capture(page, "drinks")
    page.get_by_role("button", name="Add to favorites: Biscoff Milkshake").click()
    page.get_by_role("link", name="Dragon Fruit Smoothie").click()
    page.get_by_role("link", name="← Library").click()
    back.click()
    page.locator(".category").filter(has_text="Breakfast").click()
    page.get_by_role("button", name="Add to favorites: Brown sugar coffee").click()
    page.get_by_role("link", name="2-Ingredient Banana Donuts").click()
    page.get_by_role("button", name="Add to favorites: 2-Ingredient Banana Donuts").click()
    expect(page.locator(".heart")).to_have_attribute("aria-pressed", "true")
    capture(page, "detail-favorite")

    page.goto(URL + "#/")
    page.reload()
    expect(page.locator(".shelf")).to_have_count(2)
    page.get_by_role("heading", name="Favorites").evaluate(
        "el => window.scrollBy(0, el.getBoundingClientRect().top - 150)"
    )
    capture(page, "home-favorites-recent")
    page.get_by_role("button", name="Favorites", exact=True).click()
    expect(page.locator(".heart[aria-pressed=true]")).to_have_count(3)
    capture(page, "favorites")
    browser.close()
