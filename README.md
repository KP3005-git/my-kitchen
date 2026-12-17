# My Kitchen

My Kitchen is Kaelen’s personal cookbook app. It is a vanilla PWA with the home-screen name **Kitchen**.

This repo is public. It is **not published** to GitHub Pages yet. Do not enable Pages or deploy until Kaelen explicitly says to push it live.

The Library searches and filters Maria’s catalog and recipes you add on this device. Recipe detail includes a serving scaler and step-by-step cook mode. Grocery combines ingredients from selected recipes into a list grouped by department. The app works offline after its first successful load.

Warm herb and citrus glass uses translucent panels, a bright rim, and soft shadows over layered lemon and sage light. The reduced-transparency setting switches to solid surfaces.

## Local use

Node.js 22 or newer:

```sh
npm test
npm run dev
```

Open <http://127.0.0.1:4173/my-kitchen/>.

## Install after publishing

After Kaelen says “push it live” and the site is published, open <https://kp3005-git.github.io/my-kitchen/> on your phone.

- **iPhone:** Open in Safari and choose **Share → Add to Home Screen**.
- **Android:** Tap **Install** when prompted or use the browser menu’s **Install** or **Add to Home Screen** option.

The home-screen name is **Kitchen**.

## Add a recipe and send it to Maria

Open **Add**, enter the recipe, and save it. Enter one ingredient or one complete step per line. The recipe appears in the Library with **Added on this device** and is saved in the current browser’s local storage.

Under **Export for Maria**, open the saved recipe or use the controls shown in Add right after saving. Choose **Copy text** for a readable message or **Copy JSON** for a catalog card. You can also download either format. If clipboard access is unavailable, select and copy the text the app shows. Send the copy to Maria so she can add it to her Page.

## Sync Maria’s Page

Copy a snapshot of Maria’s cookbook Page to the private notes directory on the box and rebuild the catalog locally.

```sh
KITCHEN_SNAPSHOT=/workspace/my-kitchen-notes/page-source.txt npm run sync
npm test
npm run build
```

The sync sanitizes the content, checks for blocked private patterns, and writes the catalog to `data/recipes.json`. Keep the raw snapshot outside the repo. Review the catalog diff and submit it in a PR with the repo’s required evidence.

## Skills

The Matt Pocock skills in `.agents/skills` and `.cursor/skills` are copies from [mattpocock/skills](https://github.com/mattpocock/skills) (commit `61703f8f71d668e40369940cc95e0d758d02e67b`) under the MIT License. Copyright (c) 2026 Matt Pocock. See `.agents/skills/THIRD_PARTY_NOTICES.md`.
