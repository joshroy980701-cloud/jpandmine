import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'https://sites.google.com/view/jpandmine/';

function cleanGoogleUrl(rawUrl) {
  if (!rawUrl) return '';
  let url = rawUrl.trim();
  if (url.startsWith('/')) url = `https://sites.google.com${url}`;
  if (url.includes('google.com/url?')) {
    try {
      const q = new URL(url).searchParams.get('q');
      if (q) url = q;
    } catch (_) {}
  }
  return url;
}

function upgradeGoogleImage(url, width = 1280) {
  if (!url) return '';
  if (url.startsWith('//')) url = `https:${url}`;
  if (url.includes('googleusercontent.com') && /=w\d+/.test(url)) {
    return url.replace(/=w\d+[^&"']*/, `=w${width}`);
  }
  return url;
}

async function downloadImageToLocal(context, imgUrl, baseFilePath) {
  try {
    const res = await context.request.get(imgUrl, { timeout: 25000 });
    if (!res.ok()) return '';
    const buf = await res.body();
    if (!buf || buf.length < 1024) return '';

    const ctype = (res.headers()['content-type'] || '').toLowerCase();
    let ext = '.jpg';
    if (ctype.includes('png')) ext = '.png';
    else if (ctype.includes('webp')) ext = '.webp';

    const fullPath = `${baseFilePath}${ext}`;
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buf);
    return `./${fullPath.replace(/\\/g, '/')}`;
  } catch (_) {
    return '';
  }
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();

  console.log('1. Loading homepage:', BASE_URL);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(4000);

  // 擷取導覽列各子分頁真實網址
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

  // 精準鎖定 Google Sites 輪播容器抓取 4 張不同海報
  const collectedCarouselUrls = new Map();

  const scanCarousel = async () => {
    const found = await page.evaluate(() => {
      const main = document.querySelector('[role="main"]') || document.body;
      const carouselRoot =
        main.querySelector('[aria-roledescription="carousel"]') ||
        main.querySelector('[data-carousel-id]') ||
        main;

      const urls = [];
      const add = (raw) => {
        if (!raw || !raw.startsWith('http')) return;
        if (raw.includes('gstatic.com/images/icons')) return;
        urls.push(raw);
      };

      carouselRoot.querySelectorAll('img').forEach((img) => {
        if (img.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
        add(img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '');
      });

      carouselRoot.querySelectorAll('*').forEach((el) => {
        if (el.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
        const bg = getComputedStyle(el).backgroundImage;
        if (!bg || bg === 'none') return;
        for (const m of bg.matchAll(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/g)) {
          add(m[1]);
        }
      });

      return { hasDedicatedRoot: carouselRoot !== main, urls };
    });

    for (const raw of found.urls) {
      if (/=[sw]([1-7]\d|80)(?:[^0-9]|$)/.test(raw)) continue;
      const upgraded = upgradeGoogleImage(raw, 1280);
      const baseKey = upgraded.split('=')[0];
      if (!collectedCarouselUrls.has(baseKey)) {
        collectedCarouselUrls.set(baseKey, upgraded);
      }
    }
    return found.hasDedicatedRoot;
  };

  const hasDedicatedRoot = await scanCarousel();

  // 逐一點擊輪播分頁點與下一張按鈕，觸發所有投影片圖片載入
  const dots = await page.$$('[role="main"] [role="tab"], [role="main"] button[aria-label*="Slide"], [role="main"] button[aria-label*="投影片"]');
  for (const dot of dots) {
    await dot.click().catch(() => {});
    await page.waitForTimeout(700);
    await scanCarousel();
  }

  for (let i = 0; i < 5; i++) {
    const nextBtn = await page.$(
      '[role="main"] [aria-roledescription="carousel"] button:last-of-type, [role="main"] button[aria-label*="Next"], [role="main"] button[aria-label*="下一"]'
    );
    if (!nextBtn) break;
    await nextBtn.click().catch(() => {});
    await page.waitForTimeout(700);
    await scanCarousel();
  }

  let carouselList = Array.from(collectedCarouselUrls.values());
  if (!hasDedicatedRoot && carouselList.length >= 5) {
    carouselList = carouselList.slice(1, 5);
  }
  console.log('2. Captured distinct carousel images:', carouselList.length);

  const presetCaptions = [
    {
      tag: '聯名企劃',
      title: '日麥共同娛樂×動漫角推推 合作決定',
      description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。'
    },
    {
      tag: '角色登場',
      title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
      description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！'
    },
    {
      tag: '人氣票選',
      title: '第二屆日麥盃人氣王進行中',
      description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。'
    },
    {
      tag: '品牌升級',
      title: '商標已換新',
      description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。'
    }
  ];

  const slides = [];
  for (let i = 0; i < presetCaptions.length; i++) {
    const cap = presetCaptions[i];
    const remoteUrl = carouselList[i];
    let localImg = '';
    if (remoteUrl) {
      localImg = await downloadImageToLocal(context, remoteUrl, `data/slide-${i + 1}`);
    }
    slides.push({
      ...cap,
      image: localImg || remoteUrl || './日麥商標.jpg'
    });
  }

  // 通用子分頁抓取函式（支援單欄與多欄並排卡片）
  async function scrapePageBlocks(targetUrl) {
    try {
      console.log('3. Scraping subpage:', targetUrl);
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(3000);

      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 500) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 150));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(1000);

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
    } catch (err) {
      console.warn('Subpage skipped:', targetUrl, err.message);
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

      // 若單一橫排包含多張圖片（多欄文章），逐一配對圖片、標題與超連結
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

  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/site-data.json', JSON.stringify(output, null, 2), 'utf-8');
  console.log('4. Sync finished! Slides:', slides.length, 'King items:', kingItems.length);
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
