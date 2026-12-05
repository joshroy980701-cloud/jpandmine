import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'https://sites.google.com/view/jpandmine/';

function cleanGoogleUrl(rawUrl = '') {
  let url = rawUrl.trim();
  if (!url) return '';
  if (url.startsWith('/')) url = `https://sites.google.com${url}`;
  if (url.includes('google.com/url?')) {
    try {
      const q = new URL(url).searchParams.get('q');
      if (q) url = q;
    } catch (_) {}
  }
  return url;
}

function upgradeGoogleImage(url = '', width = 1280) {
  if (!url) return '';
  if (url.startsWith('//')) url = `https:${url}`;
  if (url.includes('googleusercontent.com') && /=w\d+/.test(url)) {
    return url.replace(/=w\d+[^&"']*/, `=w${width}`);
  }
  return url;
}

async function main() {
  const launchOpts = {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  };
  if (fs.existsSync('/usr/bin/google-chrome')) {
    launchOpts.executablePath = '/usr/bin/google-chrome';
  }

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();

  console.log('Opening homepage:', BASE_URL);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(4500);

  // 1. 擷取導覽列各子分頁真實網址
  const navLinks = await page.evaluate(() => {
    const map = {};
    document.querySelectorAll('a[href]').forEach((a) => {
      const label = (a.textContent || '').replace(/\s+/g, ' ').trim();
      const href = a.getAttribute('href') || '';
      if (label && href) map[label] = href;
    });
    return map;
  });

  const resolvedLinks = {
    form: cleanGoogleUrl(navLinks['表單區'] || navLinks['補充表單連結'] || `${BASE_URL}表單區`),
    king: cleanGoogleUrl(navLinks['得獎名單'] || `${BASE_URL}日麥盃人氣王/得獎名單`),
    anime: cleanGoogleUrl(navLinks['動漫'] || `${BASE_URL}日麥歷年新聞/動漫`),
    jpop: cleanGoogleUrl(navLinks['J-POP'] || `${BASE_URL}日麥歷年新聞/j-pop`),
    about: cleanGoogleUrl(navLinks['關於日麥'] || `${BASE_URL}日麥歷年新聞/關於日麥`)
  };

  // 2. 依序編號 1 到 4 的輪播文章
  const carouselArticles = [
    {
      order: 1,
      tag: '聯名企劃',
      title: '日麥共同娛樂×動漫角推推 合作決定',
      description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。'
    },
    {
      order: 2,
      tag: '角色登場',
      title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
      description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！'
    },
    {
      order: 3,
      tag: '人氣票選',
      title: '第二屆日麥盃人氣王進行中',
      description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。'
    },
    {
      order: 4,
      tag: '品牌升級',
      title: '商標已換新',
      description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。'
    }
  ];

  // 先從輪播容器 DOM 順序擷取全部投影片圖片網址
  const domOrderedUrls = await page.evaluate(() => {
    const main = document.querySelector('[role="main"]') || document.body;
    const carousel =
      main.querySelector('[aria-roledescription="carousel"]') ||
      main.querySelector('section');
    if (!carousel) return [];

    const results = [];
    const seen = new Set();

    const extractFromEl = (root) => {
      root.querySelectorAll('img').forEach((img) => {
        const rect = img.getBoundingClientRect();
        if (rect.width > 0 && rect.width < 100) return;
        const src = img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '';
        if (src.startsWith('http') && !src.includes('gstatic.com/images/icons')) {
          const key = src.split('=')[0];
          if (!seen.has(key)) {
            seen.add(key);
            results.push(src);
          }
        }
      });

      root.querySelectorAll('*').forEach((el) => {
        const bg = getComputedStyle(el).backgroundImage;
        if (!bg || bg === 'none') return;
        const m = bg.match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/);
        if (m && !m[1].includes('gstatic.com/images/icons')) {
          const key = m[1].split('=')[0];
          if (!seen.has(key)) {
            seen.add(key);
            results.push(m[1]);
          }
        }
      });
    };

    const slideNodes = carousel.querySelectorAll('[aria-roledescription="slide"], [role="group"]');
    if (slideNodes.length >= 2) {
      slideNodes.forEach((node) => extractFromEl(node));
    } else {
      extractFromEl(carousel);
    }
    return results;
  });

  // 清除舊圖檔並依 1 -> 2 -> 3 -> 4 嚴格一對一下載或擷取
  fs.mkdirSync('data', { recursive: true });
  for (const f of fs.readdirSync('data')) {
    if (f.startsWith('slide-')) fs.unlinkSync(path.join('data', f));
  }

  const tabs = await page.$$('[role="main"] [role="tab"]');
  const slides = [];

  for (let i = 0; i < carouselArticles.length; i++) {
    const article = carouselArticles[i];
    const outPath = `data/slide-${article.order}.jpg`;

    // 若頁面上有對應的分頁點，依序點擊第 i 個分頁點
    if (tabs[i]) {
      await tabs[i].click().catch(() => {});
      await page.waitForTimeout(900);
    }

    // 取得當前顯示投影片的圖片網址
    const activeSlideUrl = await page.evaluate(() => {
      const main = document.querySelector('[role="main"]') || document.body;
      const carousel =
        main.querySelector('[aria-roledescription="carousel"]') ||
        main.querySelector('section');
      if (!carousel) return '';

      const candidates = [];
      carousel.querySelectorAll('img').forEach((img) => {
        const r = img.getBoundingClientRect();
        if (r.width >= 150 && r.height >= 80 && r.right > 0 && r.left < window.innerWidth) {
          const src = img.currentSrc || img.getAttribute('src') || '';
          if (src.startsWith('http')) candidates.push({ url: src, area: r.width * r.height });
        }
      });

      carousel.querySelectorAll('*').forEach((el) => {
        const bg = getComputedStyle(el).backgroundImage;
        if (!bg || bg === 'none') return;
        const m = bg.match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/);
        if (m) {
          const r = el.getBoundingClientRect();
          if (r.width >= 150 && r.height >= 80 && r.right > 0 && r.left < window.innerWidth) {
            candidates.push({ url: m[1], area: r.width * r.height });
          }
        }
      });

      candidates.sort((a, b) => b.area - a.area);
      return candidates[0]?.url || '';
    });

    const targetUrl = domOrderedUrls[i] || activeSlideUrl;
    let saved = false;

    if (targetUrl) {
      for (const tryUrl of [...new Set([targetUrl, upgradeGoogleImage(targetUrl, 1280)])]) {
        try {
          const res = await context.request.get(tryUrl, { timeout: 20000 });
          if (res.ok()) {
            const buf = await res.body();
            if (buf && buf.length > 2048) {
              fs.writeFileSync(outPath, buf);
              saved = true;
              console.log(`Slide #${article.order} downloaded (${buf.length} bytes)`);
              break;
            }
          }
        } catch (_) {}
      }
    }

    // 若原網址受限，直接對該張輪播畫面截圖存檔，確保圖檔 100% 存在
    if (!saved) {
      const carouselBox = await page.$('[role="main"] [aria-roledescription="carousel"], [role="main"] section');
      if (carouselBox) {
        await carouselBox.screenshot({ path: outPath, type: 'jpeg', quality: 92 }).catch(() => {});
        if (fs.existsSync(outPath)) {
          saved = true;
          console.log(`Slide #${article.order} captured via screenshot`);
        }
      }
    }

    slides.push({
      order: article.order,
      tag: article.tag,
      title: article.title,
      description: article.description,
      image: `./${outPath}`
    });
  }

  // 3. 擷取新聞 3 分類與人氣王得獎名單
  async function scrapePageBlocks(targetUrl) {
    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(3000);

      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 500) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(800);

      const rawSections = await page.evaluate(() => {
        const main = document.querySelector('[role="main"]') || document.body;
        const results = [];

        main.querySelectorAll('section').forEach((sec) => {
          const imgs = [];
          const addImg = (u) => {
            if (u && u.startsWith('http') && !u.includes('gstatic.com/images/icons') && !imgs.includes(u)) {
              imgs.push(u);
            }
          };

          sec.querySelectorAll('img').forEach((img) => {
            addImg(img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '');
          });

          sec.querySelectorAll('*').forEach((el) => {
            const bg = getComputedStyle(el).backgroundImage;
            if (!bg || bg === 'none') return;
            const m = bg.match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/);
            if (m) addImg(m[1]);
          });

          const headings = Array.from(sec.querySelectorAll('h1, h2, h3, h4'))
            .map((h) => h.textContent.replace(/\s+/g, ' ').trim())
            .filter(Boolean);

          const texts = Array.from(sec.querySelectorAll('p, li'))
            .map((p) => p.textContent.replace(/\s+/g, ' ').trim())
            .filter((t) => t && !headings.includes(t));

          const links = Array.from(sec.querySelectorAll('a[href]'))
            .map((a) => ({
              text: a.textContent.replace(/\s+/g, ' ').trim(),
              href: a.getAttribute('href') || ''
            }))
            .filter((l) => l.href && !l.href.startsWith('#'));

          if (imgs.length > 0 || headings.length > 0 || texts.length > 0) {
            results.push({ imgs, headings, texts, links });
          }
        });

        return results;
      });

      return rawSections.map((sec) => ({
        images: sec.imgs.map((u) => upgradeGoogleImage(u, 1000)),
        headings: sec.headings,
        texts: sec.texts,
        links: sec.links.map((l) => ({ text: l.text, href: cleanGoogleUrl(l.href) }))
      }));
    } catch (_) {
      return [];
    }
  }

  function buildNewsItems(sections, fallbackUrl) {
    const items = [];
    let currentMonth = '最新情報';

    for (const sec of sections) {
      const h0 = sec.headings[0] || '';
      const allText = `${h0} ${sec.texts.join(' ')}`.trim();
      if (!allText || allText === '日麥共同娛樂') continue;

      const monthOnly = allText.match(/^((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)(?:份|新聞|情報|資訊)?$/);
      if (monthOnly && sec.images.length === 0) {
        currentMonth = monthOnly[1].replace(/\s+/g, '');
        continue;
      }

      const embeddedMonth = h0.match(/((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)/);
      if (embeddedMonth) currentMonth = embeddedMonth[1].replace(/\s+/g, '');

      const cardCount = Math.max(1, sec.images.length);
      for (let i = 0; i < cardCount; i++) {
        const title = sec.headings[i] || (i === 0 ? h0 : '') || sec.texts[i] || '日麥情報';
        const body = sec.headings[i] ? (sec.texts[i] || '') : (i === 0 ? sec.texts.slice(1).join(' ') : '');
        const linkObj = sec.links[i] || sec.links[0];

        items.push({
          month: currentMonth,
          title,
          text: body,
          image: sec.images[i] || '',
          link: linkObj ? linkObj.href : fallbackUrl
        });
      }
    }
    return items;
  }

  const animeSections = await scrapePageBlocks(resolvedLinks.anime);
  const jpopSections = await scrapePageBlocks(resolvedLinks.jpop);
  const aboutSections = await scrapePageBlocks(resolvedLinks.about);
  const kingSections = await scrapePageBlocks(resolvedLinks.king);

  const kingItems = [];
  let currentEdition = '第二屆';
  let currentCategory = 'J-POP藝人';

  for (const sec of kingSections) {
    const h0 = sec.headings[0] || '';
    const scan = `${h0} ${sec.texts.join(' ')}`.trim();
    if (!scan || scan === '日麥共同娛樂' || scan === '得獎名單') continue;

    if (/第一屆/.test(scan)) currentEdition = '第一屆';
    else if (/第二屆/.test(scan)) currentEdition = '第二屆';

    if (/每日一首/.test(scan)) currentCategory = '每日一首';
    else if (/情侶/.test(scan)) currentCategory = '動漫情侶';
    else if (/作品/.test(scan)) currentCategory = '動漫作品';
    else if (/角色/.test(scan)) currentCategory = '動漫角色';
    else if (/J-?POP|藝人/i.test(scan)) currentCategory = 'J-POP藝人';

    if (sec.images.length === 0 && sec.texts.length === 0 && h0.length <= 24) continue;

    const finalEdition = currentCategory === '每日一首' ? '第二屆' : currentEdition;
    const cardCount = Math.max(1, sec.images.length);
    for (let i = 0; i < cardCount; i++) {
      kingItems.push({
        edition: finalEdition,
        kingType: currentCategory,
        title: sec.headings[i] || (i === 0 ? h0 : '') || sec.texts[i] || '得獎名單',
        text: sec.headings[i] ? (sec.texts[i] || '') : (i === 0 ? sec.texts.slice(1).join(' ') : ''),
        image: sec.images[i] || '',
        link: (sec.links[i] || sec.links[0])?.href || resolvedLinks.king
      });
    }
  }

  const output = {
    updatedAt: new Date().toISOString(),
    links: resolvedLinks,
    slides,
    news: {
      anime: buildNewsItems(animeSections, resolvedLinks.anime),
      jpop: buildNewsItems(jpopSections, resolvedLinks.jpop),
      about: buildNewsItems(aboutSections, resolvedLinks.about)
    },
    king: kingItems
  };

  fs.writeFileSync('data/site-data.json', JSON.stringify(output, null, 2), 'utf-8');
  console.log('Sync complete! Slides:', slides.map((s) => `${s.order}:${s.image}`));
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
