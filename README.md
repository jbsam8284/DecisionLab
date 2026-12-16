# DecisionLab

Make choices you can explain. DecisionLab compares options against weighted criteria and shows which choice wins, why, and how sure you can be. It runs entirely in the browser: no server, no database, no sign-in. Decisions are saved on the device (browser storage) and can be saved to and opened from a file.

## What it does

- Options and criteria, each criterion with a unit, a direction (higher or lower is better) and an importance slider. Shares always add up to 100%.
- Weights by pairwise comparison (AHP, Saaty 1 to 9 scale) with lambda max, CI and the consistency ratio.
- Data table that takes real values or ratings, and pasting a block of cells from a spreadsheet.
- Results by Weighted Sum (ratio-to-best or min-max scaling), Weighted Product and TOPSIS, with a comparison of all three, a radar chart, the points each criterion contributes, strengths and weaknesses, and Pareto (dominated options).
- Sensitivity analysis: the score of every option as one criterion's share moves from 0% to 100%, the exact shares where the best option changes, and how far each share can move before it does.
- Monte Carlo analysis: thousands of reruns with values and weights moved at random within the uncertainty you set; chance of each rank and the range of scores. Seeded, so the same settings give the same answer.
- Templates: laptop, car or scooter, holiday package, hotel, job offer, college, house or flat to rent, supplier, and a custom decision.
- Report as a single web page to download, or print and save as PDF.
- Installs as an app on phones and computers and works offline.

## Files

- `index.html` the page
- `js/methods.js` all decision maths (no page code; can be tested on its own with Node)
- `js/app.js` screens, saving, reports
- `js/charts.js` radar and line charts (plain SVG, no chart library)
- `js/templates.js` the ready-made templates
- `css/app.css`, `css/report.css` styles
- `sw.js` offline support; `manifest.webmanifest` and `icons/` for installing

## Putting it on GitHub Pages

1. Create a repository and upload everything in this folder, keeping the folders as they are. Include the empty `.nojekyll` file.
2. In the repository's Settings, open Pages, choose "Deploy from a branch", pick the main branch and the root folder, and save.
3. After a minute the app is live at `https://<your-user-name>.github.io/<repository-name>/`.

It also works from a sub-folder of an existing site.

## After changing any file

Open `sw.js` and change `VERSION` (for example from `v1` to `v2`). Installed copies then pick up the new files the next time they open with internet.
