import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = 'https://sites.google.com/view/jpandmine/';
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Referer: 'https://sites.google.com/',
  'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8'
};
const IMG_URL_REGEX = /https:\/\/lh[1-6]\.googleusercontent\.com\/[^\s"'<>\\)\]]+/g;

function unescapeAndDecode(str = '') {
  return str
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripTags(html = '') {
  return unescapeAndDecode(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanRawImgUrl(raw = '') {
  return raw.replace(/[,;]+$/, '').trim();
}

function cleanGoogleUrl(rawUrl = '') {
  let url = unescapeAndDecode(rawUrl).trim();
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

function upgradeImageUrl(raw, width = 1280) {
  const clean = cleanRawImgUrl(raw);
  if (/=w\d+/.test(clean)) return clean.replace(/=w\d+[^&"'\s)]*/, `=w${width}`);
  if (/=s\d+/.test(clean)) return clean.replace(/=s\d+[^&"'\s)]*/, `=w${width}`);
  return clean;
}

function collectLogoBlacklist(decodedHtml) {
  const blacklist = new Set();
  const zones = [
    decodedHtml.match(/<head[\s\S]*?<\/head>/i)?.[0] || '',
    decodedHtml.match(/<header[\s\S]*?<\/header>/i)?.[0] || '',
    decodedHtml.match(/<nav[\s\S]*?<\/nav>/i)?.[0] || ''
  ];
  for (const zone of zones) {
    for (const m of zone.matchAll(IMG_URL_REGEX)) {
      const clean = cleanRawImgUrl(m[0]);
      blacklist.add(clean.split('=')[0]);
    }
  }
  return blacklist;
}

function extractMatchedCarouselSlides(decodedHtml, presetCaptions) {
  const logoBlacklist = collectLogoBlacklist(decodedHtml);
  const allImgs = [];

  for (const m of decodedHtml.matchAll(IMG_URL_REGEX)) {
    const raw = cleanRawImgUrl(m[0]);
    const pos = m.index ?? 0;
    if (/=[sw]([1-8]\d|9\d)(?:$|[^0-9])/.test(raw)) continue;

    const baseKey = raw.split('=')[0];
    if (logoBlacklist.has(baseKey)) continue;

    const nearby = decodedHtml.slice(Math.max(0, pos - 400), pos + raw.length + 400).toLowerCase();
    if (
      nearby.includes('instagram.com') ||
      nearby.includes('threads.com') ||
      nearby.includes('favicon')
    ) {
      continue;
    }

    allImgs.push({ raw, url: upgradeImageUrl(raw, 1280), baseKey, pos });
  }

  const usedKeys = new Set();
  const matched = new Array(presetCaptions.length).fill(null);

  // 第一輪：依標題關鍵字在頁面資料中配對距離最近的專屬輪播圖
  presetCaptions.forEach((cap, idx) => {
    let searchFrom = 0;
    let bestImg = null;
    let bestDist = Infinity;

    while (true) {
      const titlePos = decodedHtml.indexOf(cap.matchKey, searchFrom);
      if (titlePos === -1) break;
      searchFrom = titlePos + cap.matchKey.length;

      for (const item of allImgs) {
        if (usedKeys.has(item.baseKey)) continue;
        const dist = Math.abs(item.pos - titlePos);
        if (dist < 2500 && dist < bestDist) {
          bestDist = dist;
          bestImg = item;
        }
      }
    }

    if (bestImg) {
      matched[idx] = bestImg;
      usedKeys.add(bestImg.baseKey);
    }
  });

  // 第二輪：補齊尚未配對的輪播圖
  const remaining = [];
  const remSeen = new Set();
  for (const item of allImgs) {
    if (!usedKeys.has(item.baseKey) && !remSeen.has(item.baseKey)) {
      remSeen.add(item.baseKey);
      remaining.push(item);
    }
  }

  let remIdx = 0;
  for (let i = 0; i < matched.length; i++) {
    if (!matched[i] && remaining[remIdx]) {
      matched[i] = remaining[remIdx++];
    }
  }

  return matched;
}

function extractGoogleImages(decodedHtml, width = 1000) {
  const seen = new Set();
  const list = [];
  for (const m of decodedHtml.matchAll(IMG_URL_REGEX)) {
    const raw = cleanRawImgUrl(m[0]);
    if (/=[sw]([1-8]\d|9\d)(?:$|[^0-9])/.test(raw)) continue;
    const upgraded = upgradeImageUrl(raw, width);
    const baseKey = upgraded.split('=')[0];
    if (!seen.has(baseKey)) {
      seen.add(baseKey);
      list.push(upgraded);
    }
  }
  return list;
}

async function fetchHtml(url) {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25000) });
    if (!res.ok) return '';
    return unescapeAndDecode(await res.text());
  } catch (_) {
    return '';
  }
}

async function downloadImageToLocal(imgObj, baseFilePath) {
  if (!imgObj) return '';
  const candidates = [
    ...new Set([
      imgObj.raw,
      imgObj.url,
      imgObj.raw.split('=')[0],
      `https://wsrv.nl/?url=${encodeURIComponent(imgObj.raw)}&w=1280&output=jpg`
    ])
  ];

  for (const target of candidates) {
    try {
      const res = await fetch(target, { headers: HEADERS, signal: AbortSignal.timeout(25000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1024) continue;

      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      let ext = '.jpg';
      if (ctype.includes('png')) ext = '.png';
      else if (ctype.includes('webp')) ext = '.webp';

      const fullPath = `${baseFilePath}${ext}`;
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, buf);
      console.log(`Saved ${fullPath} (${buf.length} bytes)`);
      return `./${fullPath.replace(/\\/g, '/')}`;
    } catch (_) {}
  }
  return '';
}

function getMainBodyHtml(html) {
  const mainIdx = html.indexOf('role="main"');
  const sliced = mainIdx !== -1 ? html.slice(mainIdx) : html;
  return sliced.replace(/<footer[\s\S]*?<\/footer>/gi, '');
}

function parseSectionsFromHtml(mainHtml) {
  const sectionMatches = mainHtml.match(/<section\b[\s\S]*?<\/section>/gi) || [];
  const results = [];

  for (const secHtml of sectionMatches) {
    const images = extractGoogleImages(secHtml, 1000);
    const headings = [...secHtml.matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/gi)]
      .map((m) => stripTags(m[1]))
      .filter(Boolean);

    const texts = [...secHtml.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi)]
      .map((m) => stripTags(m[1]))
      .filter((t) => t && !headings.includes(t));

    const links = [...secHtml.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
      .map((m) => ({
        href: cleanGoogleUrl(m[1]),
        text: stripTags(m[2])
      }))
      .filter((l) => l.href.startsWith('http') && !l.href.includes('accounts.google.com'));

    if (images.length > 0 || headings.length > 0 || texts.length > 0) {
      results.push({ images, headings, texts, links });
    }
  }
  return results;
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

async function main() {
  console.log('Fetching homepage:', BASE_URL);
  const homeHtml = await fetchHtml(BASE_URL);

  const navMap = {};
  for (const m of homeHtml.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = stripTags(m[2]);
    const href = cleanGoogleUrl(m[1]);
    if (label && href) navMap[label] = href;
  }

  const resolvedLinks = {
    form: navMap['表單區'] || navMap['補充表單連結'] || `${BASE_URL}表單區`,
    king: navMap['得獎名單'] || `${BASE_URL}日麥盃人氣王/得獎名單`,
    anime: navMap['動漫'] || `${BASE_URL}日麥歷年新聞/動漫`,
    jpop: navMap['J-POP'] || `${BASE_URL}日麥歷年新聞/j-pop`,
    about: navMap['關於日麥'] || `${BASE_URL}日麥歷年新聞/關於日麥`
  };

  const presetCaptions = [
    {
      matchKey: '動漫角推推',
      tag: '聯名企劃',
      title: '日麥共同娛樂×動漫角推推 合作決定',
      description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。'
    },
    {
      matchKey: '日麥霸道總裁',
      tag: '角色登場',
      title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
      description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！'
    },
    {
      matchKey: '第二屆日麥盃人氣王進行中',
      tag: '人氣票選',
      title: '第二屆日麥盃人氣王進行中',
      description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。'
    },
    {
      matchKey: '商標已換新',
      tag: '品牌升級',
      title: '商標已換新',
      description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。'
    }
  ];

  if (fs.existsSync('data')) {
    for (const f of fs.readdirSync('data')) {
      if (f.startsWith('slide-')) fs.unlinkSync(path.join('data', f));
    }
  }

  const matchedObjs = extractMatchedCarouselSlides(homeHtml, presetCaptions);
  const slides = [];
  for (let i = 0; i < presetCaptions.length; i++) {
    const { matchKey, ...cap } = presetCaptions[i];
    const obj = matchedObjs[i];
    const localImg = await downloadImageToLocal(obj, `data/slide-${i + 1}`);
    slides.push({
      ...cap,
      image: localImg || obj?.raw || './日麥商標.jpg'
    });
  }

  const [animeHtml, jpopHtml, aboutHtml, kingHtml] = await Promise.all([
    fetchHtml(resolvedLinks.anime),
    fetchHtml(resolvedLinks.jpop),
    fetchHtml(resolvedLinks.about),
    fetchHtml(resolvedLinks.king)
  ]);

  const kingSections = parseSectionsFromHtml(getMainBodyHtml(kingHtml));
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
      anime: buildNewsItems(parseSectionsFromHtml(getMainBodyHtml(animeHtml)), resolvedLinks.anime),
      jpop: buildNewsItems(parseSectionsFromHtml(getMainBodyHtml(jpopHtml)), resolvedLinks.jpop),
      about: buildNewsItems(parseSectionsFromHtml(getMainBodyHtml(aboutHtml)), resolvedLinks.about)
    },
    king: kingItems
  };

  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/site-data.json', JSON.stringify(output, null, 2), 'utf-8');
  console.log('Slides result:', slides.map((s) => s.image));
}

main();
