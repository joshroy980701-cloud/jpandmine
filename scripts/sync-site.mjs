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

async function downloadImageToLocal(context, imgUrl, filePath) {
  try {
    const res = await context.request.get(imgUrl, { timeout: 20000 });
    if (!res.ok()) return false;
    const buf = await res.body();
    if (!buf || buf.length < 1024) return false;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, buf);
    return true;
  } catch (_) {
    return false;
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();

  console.log('Opening homepage:', BASE_URL);
  await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);

  // 1. 自動擷取導覽列子分頁真實網址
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

  // 2. 擷取首頁輪播區塊的所有不同圖片（掃描計算後 background-image + img + 點擊輪播切換）
  const collectedCarouselUrls = new Map(); // baseKey -> fullUrl

  const scanCarouselSection = async () => {
    const found = await page.evaluate(() => {
      const main = document.querySelector('[role="main"]') || document.body;
      const sections = Array.from(main.querySelectorAll('section'));
      const urls = [];

      for (const sec of sections) {
        const txt = sec.textContent || '';
        // 遇到「生日一覽」即停止，只掃描上方主視覺與輪播區塊
        if (txt.includes('生日一覽')) break;

        // 掃描所有 <img>
        sec.querySelectorAll('img').forEach((img) => {
          if (img.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
          const src = img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '';
          if (src.startsWith('http') && !src.includes('gstatic.com/images/icons')) {
            urls.push(src);
          }
        });

        // 掃描所有元素的計算後 CSS background-image
        sec.querySelectorAll('*').forEach((el) => {
          if (el.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
          const bg = getComputedStyle(el).backgroundImage;
          if (!bg || bg === 'none') return;
          const matches = bg.matchAll(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/g);
          for (const m of matches) {
            if (!m[1].includes('gstatic.com/images/icons')) {
              urls.push(m[1]);
            }
          }
        });
      }
      return urls;
    });

    for (const raw of found) {
      if (/=[sw]([1-7]\d|80)(?:[^0-9]|$)/.test(raw)) continue;
      const upgraded = upgradeGoogleImage(raw, 1280);
      const baseKey = upgraded.split('=')[0];
      if (!collectedCarouselUrls.has(baseKey)) {
        collectedCarouselUrls.set(baseKey, upgraded);
      }
    }
  };

  await scanCarouselSection();

  // 點擊輪播指示點與下一張按鈕，讓隱藏的投影片全部渲染出來
  const carouselControls = await page.$$('[role="main"] [role="tab"], [role="main"] button[aria-label*="Slide"], [role="main"] button[aria-label*="投影片"], [role="main"] button[aria-label*="Next"], [role="main"] button[aria-label*="下一"]');
  for (const ctrl of carouselControls) {
    await ctrl.click().catch(() => {});
    await page.waitForTimeout(800);
    await scanCarouselSection();
  }

  // 再額外點擊輪播右側切換箭頭 5 次確保全數觸發
  for (let i = 0; i < 5; i++) {
    const nextArrow = await page.$('[role="main"] [aria-roledescription="carousel"] button:last-of-type, [role="main"] button[aria-label*="Next"], [role="main"] button[aria-label*="下一"]');
    if (nextArrow) {
      await nextArrow.click().catch(() => {});
      await page.waitForTimeout(800);
      await scanCarouselSection();
    }
  }

  let carouselList = Array.from(collectedCarouselUrls.values());
  // 若第一張是網站頁首橫幅商標且後面還有 4 張輪播圖，自動略過頁首橫幅
  if (carouselList.length >= 5) {
    carouselList = carouselList.slice(1, 5);
  }
  console.log('Extracted carousel image count:', carouselList.length, carouselList);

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

  // 將抓到的不同輪播圖片直接下載成站內圖檔 data/slide-1.jpg ~ slide-4.jpg，徹底杜絕破圖與重複
  const slides = [];
  for (let idx = 0; idx < presetCaptions.length; idx++) {
    const cap = presetCaptions[idx];
    const remoteUrl = carouselList[idx];
    let finalImg = './日麥商標.jpg';

    if (remoteUrl) {
      const localRel = `./data/slide-${idx + 1}.jpg`;
      const saved = await downloadImageToLocal(context, remoteUrl, `data/slide-${idx + 1}.jpg`);
      finalImg = saved ? localRel : remoteUrl;
    }

    slides.push({ ...cap, image: finalImg });
  }

  // 3. 通用子頁面區塊擷取函式（新聞與人氣王）
  async function scrapePageBlocks(targetUrl) {
    console.log('Scraping subpage:', targetUrl);
    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(2000);

    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 450) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 180));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1200);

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

      const title = h0 || sec.texts[0] || '日麥情報';
      const body = h0 ? sec.texts.join(' ') : sec.texts.slice(1).join(' ');
      const articleLink = sec.links.length > 0 ? sec.links[0].href : fallbackUrl;

      items.push({
        month: currentMonth,
        title,
        text: body,
        image: sec.images[0] || '',
        link: articleLink
      });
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
    kingItems.push({
      edition: finalEdition,
      kingType: currentCategory,
      title: h0 || sec.texts[0] || '得獎名單',
      text: h0 ? sec.texts.join(' ') : sec.texts.slice(1).join(' '),
      image: sec.images[0] || '',
      link: sec.links.length > 0 ? sec.links[0].href : resolvedLinks.king
    });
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
  console.log('Saved data/site-data.json and local carousel images!');
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
