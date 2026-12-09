const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
let server;
let browser;
let origin;

before(async () => {
  server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const filename = path.resolve(root, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
    if (!filename.startsWith(root + path.sep) || !fs.existsSync(filename) || !fs.statSync(filename).isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/html' });
      response.end('<h1>File not found</h1>');
      return;
    }
    response.writeHead(200, { 'Content-Type': mime[path.extname(filename)] || 'application/octet-stream' });
    fs.createReadStream(filename).pipe(response);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.CHROME_EXECUTABLE;
  // Loopback tests must not depend on the machine's proxy/PAC configuration.
  browser = await chromium.launch({ headless: true, executablePath, args: ['--no-proxy-server'] });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

async function openPage(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', ...options });
  t.after(() => page.close());
  await page.goto(origin, { waitUntil: 'networkidle' });
  return page;
}

test('contains the approved identity, factual content and named sections', async t => {
  const page = await openPage(t);
  assert.equal(await page.locator('h1').textContent(), 'Baojie Wang');
  const text = await page.locator('body').innerText();
  for (const content of ['王宝杰', 'Zhejiang University', 'Rethinking Vision in Computer-Use Agents', 'RoleMotion:', 'Junran Peng', '27,831', 'AIData Team', 'Jun 2028']) {
    assert.ok(text.includes(content), `Missing approved content: ${content}`);
  }
  assert.equal(await page.title(), 'Baojie Wang | Academic Homepage');
  assert.doesNotMatch(text, /Local preview|Not published/i);
  assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 0);
  for (const id of ['about', 'research', 'news', 'publications', 'posts', 'experience', 'education', 'honors']) {
    assert.equal(await page.locator(`main section#${id}`).count(), 1, `Missing section ${id}`);
  }
  assert.equal(await page.locator('main h2').count(), 8);
  assert.doesNotMatch(text, /EvoPatient|12\.7% improvement/);
  assert.equal(await page.locator('.page-nav a[href="#projects"]').count(), 0);
  assert.equal(await page.locator('a[href="mailto:22560450@zju.edu.cn"]').count() >= 1, true);
  assert.equal(await page.locator('a[href="https://github.com/Carry-wang"]').count() >= 1, true);
  assert.ok(!/Zhuoyun Du|THUNLP|Incoming Ph\.D\.|CoSWE/.test(text), 'Do not import reference identity or unpublished projects');
});

test('all anchors and local assets resolve, and rendering makes no external requests', async t => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  t.after(() => page.close());
  const requests = [];
  const errors = [];
  page.on('request', request => requests.push(request.url()));
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(origin, { waitUntil: 'networkidle' });
  assert.equal(response.status(), 200);
  await page.locator('.honors-archive summary').click();
  await page.locator('.honor-card img').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = 'eager';
    return image.decode();
  })));
  const result = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
    return {
      duplicates: ids.filter((id, index) => ids.indexOf(id) !== index),
      brokenAnchors: [...document.querySelectorAll('a[href^="#"]')].map(link => link.getAttribute('href')).filter(href => href.length < 2 || !document.getElementById(href.slice(1))),
      assets: [...document.querySelectorAll('img[src], script[src], link[rel="stylesheet"], link[rel="icon"], [data-honor-preview]')].map(element => element.src || element.href),
      images: [...document.querySelectorAll('img[src]')].map(image => ({ src: image.getAttribute('src'), alt: image.hasAttribute('alt'), loaded: image.complete && image.naturalWidth > 0 })),
      externalTargets: [...document.querySelectorAll('a[target="_blank"]')].map(link => ({ href: link.href, secure: link.relList.contains('noopener') && link.relList.contains('noreferrer') }))
    };
  });
  assert.deepEqual(result.duplicates, []);
  assert.deepEqual(result.brokenAnchors, []);
  assert.ok(result.images.length >= 5);
  assert.ok(result.images.every(image => image.alt && image.loaded), JSON.stringify(result.images));
  for (const asset of result.assets) assert.equal((await page.request.get(asset)).status(), 200, asset);
  assert.ok(result.externalTargets.every(link => link.secure));
  assert.deepEqual(errors, []);
  assert.deepEqual(requests.filter(url => !url.startsWith(origin)), [], 'No trackers, remote fonts, or remote embeds');
});

test('the footer shows its date locally and counts only on the official site', async t => {
  const local = await openPage(t, { javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  assert.match(await local.locator('#site-last-updated').getAttribute('datetime'), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(await local.locator('#busuanzi_value_site_uv').innerText(), '—');
  assert.equal(await local.locator('#busuanzi_value_site_pv').innerText(), '—');
  assert.equal(await local.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route('https://carry-wang.github.io/**', async route => {
    const response = await page.request.get(origin + new URL(route.request().url()).pathname);
    await route.fulfill({ response });
  });
  let counterRequests = 0;
  await page.route('https://busuanzi.ibruce.info/busuanzi/2.3/busuanzi.pure.mini.js', async route => {
    counterRequests++;
    await route.fulfill({ contentType: 'application/javascript', body: `
      document.getElementById('busuanzi_value_site_uv').textContent = '12';
      document.getElementById('busuanzi_value_site_pv').textContent = '34';
    ` });
  });
  await page.goto('https://carry-wang.github.io/', { waitUntil: 'networkidle' });
  assert.equal(counterRequests, 1);
  assert.equal(await page.locator('#busuanzi_value_site_uv').innerText(), '12');
  assert.equal(await page.locator('#busuanzi_value_site_pv').innerText(), '34');
});

test('English benchmark post is discoverable and works on desktop and mobile', async t => {
  const page = await openPage(t);
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
  await page.locator('.page-nav a[href="#posts"]').click();
  await page.locator('#posts article a').click();
  assert.equal(new URL(page.url()).pathname, '/posts/benchmark-health/');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.match(await page.locator('h1').innerText(), /^Is Your Benchmark Still Measuring What Matters\?/);
  assert.equal(await page.locator('.byline').innerText(), 'Baojie Wang');
  assert.equal(await page.locator('.toc').evaluate(toc => toc.open), true);
  const images = page.locator('.post img');
  assert.equal(await images.count(), 11);
  await images.evaluateAll(nodes => Promise.all(nodes.map(img => {
    img.loading = 'eager';
    return img.decode();
  })));
  assert.deepEqual(await page.locator('.toc a').evaluateAll(links => links.filter(link => !document.getElementById(link.hash.slice(1))).map(link => link.href)), []);
  await page.locator('.toc a[href="#after-the-pass-how-to-evaluate-agent-traces"]').click();
  assert.equal(new URL(page.url()).hash, '#after-the-pass-how-to-evaluate-agent-traces');
  await page.waitForFunction(() => document.querySelector('.toc [aria-current]')?.hash.startsWith('#after-the-pass'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => !document.querySelector('.toc').open);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(failures, []);
});

test('desktop uses a sticky left profile and a white reading column', async t => {
  const page = await openPage(t);
  assert.equal(await page.locator('.profile').count(), 1);
  const initial = await page.evaluate(() => {
    const profile = document.querySelector('.profile');
    const main = document.querySelector('main');
    return {
      left: profile.getBoundingClientRect().left,
      right: profile.getBoundingClientRect().right,
      top: profile.getBoundingClientRect().top,
      mainLeft: main.getBoundingClientRect().left,
      position: getComputedStyle(profile).position,
      background: getComputedStyle(document.body).backgroundColor,
      overflow: document.documentElement.scrollWidth > innerWidth
    };
  });
  assert.equal(initial.position, 'sticky');
  assert.equal(initial.background, 'rgb(255, 255, 255)');
  assert.ok(initial.mainLeft - initial.right >= 40);
  assert.equal(initial.overflow, false);
  await page.locator('#experience').scrollIntoViewIfNeeded();
  const topAfter = await page.locator('.profile').evaluate(element => element.getBoundingClientRect().top);
  assert.ok(topAfter >= 20 && topAfter <= 90, `Profile left the viewport: ${topAfter}`);
});

test('375px, 390px, 768px and 1024px layouts do not overflow', async t => {
  const page = await openPage(t);
  for (const width of [375, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const layout = await page.evaluate(() => ({
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      profileBottom: document.querySelector('.profile').getBoundingClientRect().bottom,
      mainTop: document.querySelector('main').getBoundingClientRect().top
    }));
    assert.ok(layout.scrollWidth <= width, `Horizontal overflow at ${width}px: ${layout.scrollWidth}`);
    if (width <= 768) assert.ok(layout.mainTop > layout.profileBottom, `Mobile profile overlaps content at ${width}px`);
  }
});

test('navigation moves to a real section and updates its current state', async t => {
  const page = await openPage(t);
  assert.equal(await page.locator('.page-nav a[href="#publications"]').count(), 1);
  await page.locator('.page-nav a[href="#publications"]').click();
  await page.waitForTimeout(150);
  assert.equal(new URL(page.url()).hash, '#publications');
  assert.equal(await page.locator('.page-nav a[href="#publications"]').getAttribute('aria-current'), 'location');
  const top = await page.locator('#publications').evaluate(element => element.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 100, `Publication heading is not visible: ${top}`);
});

test('paper dialog supports Escape, focus return, close button and backdrop', async t => {
  const page = await openPage(t);
  const trigger = page.locator('[data-paper-preview]');
  assert.equal(await trigger.count(), 1);
  await trigger.click();
  const dialog = page.locator('#paper-preview');
  assert.equal(await dialog.evaluate(element => element.open), true);
  assert.ok(await dialog.locator('img').evaluate(image => image.complete && image.naturalWidth > 0));
  await page.keyboard.press('Escape');
  assert.equal(await dialog.evaluate(element => element.open), false);
  assert.equal(await trigger.evaluate(element => element === document.activeElement), true);
  await page.waitForFunction(() => !document.body.classList.contains('has-dialog'));
  await trigger.click();
  await dialog.locator('[data-close-preview]').click();
  assert.equal(await dialog.evaluate(element => element.open), false);
  await trigger.click();
  await page.mouse.click(5, 5);
  assert.equal(await dialog.evaluate(element => element.open), false);
});

test('honors show three national awards and let visitors enlarge every certificate', async t => {
  const page = await openPage(t, { viewport: { width: 390, height: 844 } });
  await page.locator('.page-nav a[href="#honors"]').click();
  assert.equal(new URL(page.url()).hash, '#honors');
  const honors = page.locator('#honors');
  assert.equal(await honors.locator('.honor-card:visible').count(), 3);
  assert.equal(await honors.locator('summary').innerText(), 'View 20 more certificates');
  await honors.locator('summary').click();
  const cards = honors.locator('.honor-card:visible');
  assert.equal(await cards.count(), 23);
  const competitionAwards = honors.locator('.honors-archive .honors-grid').first().locator('.honor-card__award');
  assert.deepEqual(await competitionAwards.allTextContents(), [
    'Beijing Gold Award', 'First Prize', 'Beijing First Prize',
    'Beijing Second Prize', 'Second Prize', 'Second Prize', 'Second Prize', 'Beijing Second Prize',
    'Beijing Bronze Award', 'Third Prize', 'Third Prize', 'Top 100 Entrepreneurship Teams'
  ]);
  const universityCards = honors.locator('.honors-archive .honors-grid').last().locator('.honor-card');
  assert.deepEqual(await universityCards.locator('.honor-card__award').evaluateAll(items => items.slice(0, 2).map(item => item.textContent)), ['Outstanding Graduate', 'Outstanding Student Leader']);
  const card = universityCards.first();
  const fullSize = await card.getAttribute('href');
  assert.equal(await card.locator('.honor-card__edition').innerText(), '2025');
  await card.press('Enter');
  const dialog = page.locator('#honor-preview');
  assert.equal(await dialog.evaluate(element => element.open), true);
  assert.equal(await dialog.locator('h2').innerText(), 'Outstanding Graduate');
  await dialog.locator('img').evaluate(image => image.decode());
  assert.equal(new URL(await dialog.locator('img').getAttribute('src')).pathname, `/${fullSize}`);
  assert.equal(await dialog.locator('a').getAttribute('href'), `${origin}/${fullSize}`);
  await page.keyboard.press('Escape');
  assert.equal(await dialog.evaluate(element => element.open), false);
  assert.equal(await card.evaluate(element => element === document.activeElement), true);
});

test('keyboard users can skip the sidebar and reach content', async t => {
  const page = await openPage(t);
  await page.keyboard.press('Tab');
  const skip = page.locator('.skip-link');
  assert.equal(await skip.count(), 1);
  assert.equal(await skip.evaluate(element => element === document.activeElement), true);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('main').evaluate(element => element === document.activeElement), true);
});

test('core content, navigation and paper fallback work with JavaScript disabled', async t => {
  const page = await openPage(t, { javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  assert.equal(await page.locator('h1').textContent(), 'Baojie Wang');
  assert.equal(await page.locator('main section').count(), 8);
  assert.equal(await page.locator('[data-paper-preview]').getAttribute('href'), 'assets/images/rolemotion-preview.png');
  assert.ok(await page.locator('a[href="https://arxiv.org/abs/2512.01582"]').count() >= 1);
  await page.locator('.page-nav a[href="#honors"]').click();
  assert.equal(new URL(page.url()).hash, '#honors');
  await page.locator('.honors-archive summary').click();
  const certificate = page.locator('[data-honor-preview]').last();
  const href = await certificate.getAttribute('href');
  assert.equal(href, 'assets/images/honors/outreach-2022.webp');
  await certificate.click();
  assert.equal(new URL(page.url()).pathname, `/${href}`);
});


test('recent publications have verified metadata, local figures and resource links', async t => {
  const page = await openPage(t);
  const papers = page.locator('#publications article.publication');
  assert.equal(await papers.count(), 4);
  assert.deepEqual(await papers.evaluateAll(entries => entries.slice(0, 3).map(entry => entry.id)), ['coevobench', 'rethinking-cua-vision', 'spec2repo']);
  const vision = papers.nth(1);
  assert.equal(await vision.getAttribute('id'), 'rethinking-cua-vision');
  assert.equal(await vision.locator('h3').innerText(), 'Rethinking Vision in Computer-Use Agents: Decoupling Perception from Action');
  assert.equal(await vision.locator('.paper-authors').innerText(), 'Chuan Xiao*, Zhengbo Jiao*, Baojie Wang, Juanxi Tian, Haizhao Fan, De Hua, Xander Xu†, Zhijiang Guo†');
  assert.equal(await vision.locator('.my-name').innerText(), 'Baojie Wang');
  assert.deepEqual(await vision.locator('.paper-link').evaluateAll(links => links.map(link => link.href)), [
    'https://www.alphaxiv.org/abs/2612.computer-use-agents-perception-action',
    'https://openenvision.org/Rethinking-CUA-Vision/',
    'https://github.com/OpenEnvision/MM-Coding'
  ]);
  assert.equal(await vision.locator('.paper-thumbnail').getAttribute('href'), 'assets/images/rethinking-cua-vision.jpg');
  assert.ok(await vision.locator('img').evaluate(image => image.complete && image.naturalWidth > 0));
  const visionNews = page.locator('#news .news-list li').first();
  assert.equal(await visionNews.locator('time').getAttribute('datetime'), '2026-12-02');
  assert.equal(await visionNews.locator('a').getAttribute('href'), '#rethinking-cua-vision');
  const paper = papers.first();
  assert.equal(await paper.getAttribute('id'), 'coevobench');
  assert.equal(await paper.locator('h3').innerText(), 'CoEvoBench: Can LLMs Drive Recursive Co-Evolution of Agentic Systems?');
  assert.equal(await paper.locator('.paper-authors').innerText(), 'Chuan Xiao*, Baojie Wang*, Haizhao Fan, Hongzhe Du, Xander Xu');
  assert.equal(await paper.locator('.my-name').innerText(), 'Baojie Wang');
  assert.match(await paper.locator('.paper-venue').innerText(), /arXiv preprint.*2026.*2611\.27116/);
  assert.equal(await paper.locator('a.paper-link[href="https://arxiv.org/abs/2611.27116"]').count(), 1);
  assert.equal(await paper.locator('a.paper-link[href="https://github.com/AlibabaResearch/CoEvoBench"]').count(), 1);
  assert.match(await paper.locator('.paper-summary').innerText(), /model and harness/);
  assert.equal(await paper.locator('img').getAttribute('src'), 'assets/images/coevobench-preview.png');
  assert.ok(await paper.locator('img').evaluate(image => image.complete && image.naturalWidth > 0));
  assert.equal(await paper.locator('.paper-thumbnail').getAttribute('href'), 'assets/images/coevobench-preview.png');
  const news = page.locator('#news .news-list li').filter({ hasText: 'CoEvoBench' });
  assert.equal(await news.locator('time').getAttribute('datetime'), '2026-11-20');
  assert.equal(await news.locator('a').getAttribute('href'), 'https://arxiv.org/abs/2611.27116');
  assert.match(await papers.last().innerText(), /RoleMotion:/);
});

test('Spec2Repo appears below CUA with official links, including without JavaScript', async t => {
  const page = await openPage(t, { javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await page.locator('.page-nav a[href="#publications"]').click();
  assert.equal(new URL(page.url()).hash, '#publications');
  const project = page.locator('#publications #spec2repo');
  assert.equal(await project.count(), 1);
  assert.equal(await project.locator('h3').innerText(), 'Spec2Repo: Benchmarking Repository Construction against Behavioral Specifications');
  assert.equal(await project.locator('.paper-authors').innerText(), 'Chuan Xiao, Zhengbo Jiao, Yiming Cheng, Juanxi Tian, Weiwei Xu, Bingxiang He, …, Baojie Wang, …');
  assert.equal(await project.locator('.paper-authors .my-name').innerText(), 'Baojie Wang');
  assert.deepEqual(await project.locator('a').evaluateAll(links => links.map(link => link.href)), [
    `${origin}/assets/images/spec2repo-pipeline.webp`,
    'https://openenvision.org/Spec2Repo/',
    'https://openenvision.org/Spec2Repo/#leaderboard',
    'https://openenvision.org/Spec2Repo/Spec2Repo.pdf',
    'https://github.com/OpenEnvision/Spec2Repo'
  ]);
  assert.equal(await page.locator('#projects').count(), 0);
  assert.ok(await project.locator('img').evaluate(image => image.complete && image.naturalWidth === 2400));
  await project.locator('.paper-thumbnail').click();
  assert.equal(new URL(page.url()).pathname, '/assets/images/spec2repo-pipeline.webp');
});

test('publication links and figures work on mobile without JavaScript', async t => {
  const page = await openPage(t, { javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  assert.equal(await page.locator('#rethinking-cua-vision a[href="https://openenvision.org/Rethinking-CUA-Vision/"]').count(), 1);
  assert.equal(await page.locator('#coevobench a[href="https://github.com/AlibabaResearch/CoEvoBench"]').count(), 1);
  const figures = page.locator('#publications article.publication img');
  assert.equal(await figures.count(), 4);
  assert.ok(await figures.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});


test('CoEvoBench marks exactly the two co-first authors with an explicit legend', async t => {
  for (const javaScriptEnabled of [true, false]) {
    const page = await openPage(t, { javaScriptEnabled, viewport: { width: 390, height: 844 } });
    const paper = page.locator('#coevobench');
    assert.deepEqual(await paper.locator('.co-first-author').allTextContents(), ['Chuan Xiao*', 'Baojie Wang*']);
    assert.equal(await paper.locator('.paper-authors sup').count(), 2);
    assert.deepEqual(await paper.locator('.paper-authors sup').allTextContents(), ['*', '*']);
    assert.equal(await paper.locator('.paper-contribution').innerText(), '* Equal contribution (co-first authors).');
    assert.equal(await paper.locator('.my-name').innerText(), 'Baojie Wang');
    assert.equal(await page.locator('#publications article.publication').last().locator('.paper-contribution').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
});
