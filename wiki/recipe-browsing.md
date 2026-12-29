# Recipe browsing

The [Library](../src/app.js) counts recipes across the [active cookbook and device recipes](cookbook-sources.md) before filtering or grouping. Its tiles show Breakfast, Drinks, Lunch, Dinner, Soup, and Sauce and sides. Choose a tile to narrow the list or All categories to return. The [course list](../src/library.js) also supplies catalog, sheet, and device validation and the Add form.

Without a search, names containing “overnight oats” in any capitalization share an expandable Overnight Oats card. Its count reflects the matching flavors. Search shows individual recipes.

The [browsing store](../src/browsing.js) keeps favorite IDs in `my-kitchen:favorites` and the last six distinct recipe details opened, newest first, in `my-kitchen:recents`. Both use localStorage. Home hides empty rows and skips missing recipes. The Favorites button opens the full saved list.
