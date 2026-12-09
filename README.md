# Baojie Wang — Academic Website

A white-and-blue, two-column academic homepage for Baojie Wang, a Master's student at Zhejiang University. The redesign includes a sticky profile, section navigation, publications, research experience, education, and honors. Selected publications include Rethinking Vision in Computer-Use Agents (2026), CoEvoBench (2026), and RoleMotion (2025).

## Publication status

The public homepage is published at https://carry-wang.github.io/. Site changes pushed to `master` are deployed through GitHub Pages by the `Deploy academic homepage` workflow. The workflow deploys the static `posts/` directory alongside the homepage.

- [Is Your Benchmark Still Measuring What Matters?](https://carry-wang.github.io/posts/benchmark-health/) — a technical synthesis on benchmark audits, subset validation, and agent traces. Figure sources are linked in the article; images are served locally.

## Local preview

From the repository root:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open `http://127.0.0.1:4173/`. All essential content and links also work without JavaScript.

## Browser checks

Install Playwright in your development environment without committing downloaded dependencies:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node --test tests/homepage.test.cjs
```

For an already installed browser, set `CHROME_EXECUTABLE` to its executable path. Tests cover content, local assets, no external background requests, desktop/mobile layout, navigation, keyboard access, paper figure dialog, and no-JavaScript fallback.

## Public content and privacy

Existing content and image assets are retained from the public homepage. CoEvoBench metadata and the development-loop figure are sourced from its public arXiv paper. The public homepage uses [Busuanzi](https://busuanzi.ibruce.info/) to show its visitor and view totals. The browser sends a request to that service on the published homepage only; local previews do not load the counter. If the service is unavailable, the footer shows dashes rather than an estimated count. GitHub Actions sets the footer date from the latest commit affecting published site files, in Asia/Shanghai time. The site uses no remote fonts or embedded pages. BW is a typographic placeholder, not a photograph.

Layout inspiration: https://xiaodu-flying.github.io/. Its personal content, identity, and publications are not reused.

## Asset attribution

Institution marks identify affiliations only and do not imply endorsement. All marks and the existing RoleMotion figure are stored locally under `assets/images/`.

### CoEvoBench figure

`assets/images/coevobench-preview.png` is a rasterized copy of Figure 3 (the development loop) from https://arxiv.org/html/2611.27116v1, retrieved November 23, 2026. Paper metadata: https://arxiv.org/abs/2611.27116. Official code: https://github.com/AlibabaResearch/CoEvoBench. The figure is stored locally so rendering makes no background request to arXiv.

### Spec2Repo figure

`assets/images/spec2repo-pipeline.webp` is a WebP copy of the task construction pipeline from the [official Spec2Repo project page](https://openenvision.org/Spec2Repo/#benchmark). [Original figure](https://openenvision.org/Spec2Repo/static/images/pipeline.png).

### MM-Coding figure

The perception-on-demand figure is sourced from the paper's alphaXiv page and stored locally. [Paper](https://www.alphaxiv.org/abs/2612.computer-use-agents-perception-action) · [Project page](https://openenvision.org/Rethinking-CUA-Vision/) · [Code](https://github.com/OpenEnvision/MM-Coding)
