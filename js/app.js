const bootApp = () => {
  const fallbackCfg = {
    baseUrl: 'https://sites.google.com/view/jpandmine/',
    fallbackLogo: './日麥商標.jpg',
    adminEmail: '',
    appsScriptUrl: '',
    firebaseConfig: {},
    links: {
      officialSite: 'https://sites.google.com/view/jpandmine/',
      supplementForm: 'https://sites.google.com/view/jpandmine/%E8%A1%A8%E5%96%AE%E5%8D%80',
      instagram: 'https://www.instagram.com/jpandmine?igsh=MXpudjd5azcxNmI1',
      threads: 'https://www.threads.com/@jpandmine'
    },
    calendars: {
      birthdayCalendarUrl:
        'https://calendar.google.com/calendar/embed?src=08876d5336381cf5cd414712ee303c6df1d31161e26293d3f83f62c7be8fa647%40group.calendar.google.com&ctz=Asia%2FTaipei&showTitle=0&showPrint=0&showCalendars=0&showTz=0',
      concertCalendarUrl:
        'https://calendar.google.com/calendar/embed?src=7b0586d6d268c652580e16d73c1735455d18e35001637e728b40f17b249e05f8%40group.calendar.google.com&ctz=Asia%2FTaipei&showTitle=0&showPrint=0&showCalendars=0&showTz=0'
    },
    defaultSlides: [
      {
        order: 1,
        tag: '聯名企劃',
        title: '日麥共同娛樂×動漫角推推 合作決定',
        description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。',
        image: './data/slide-1.jpg'
      },
      {
        order: 2,
        tag: '角色登場',
        title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
        description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！',
        image: './data/slide-2.jpg'
      },
      {
        order: 3,
        tag: '人氣票選',
        title: '第二屆日麥盃人氣王進行中',
        description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。',
        image: './data/slide-3.jpg'
      },
      {
        order: 4,
        tag: '品牌升級',
        title: '商標已換新',
        description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。',
        image: './data/slide-4.jpg'
      }
    ],
    pages: {
      news: {
        anime: { label: '日麥歷年新聞 — 動漫', url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E6%AD%B7%E5%B9%B4%E6%96%B0%E8%81%9E/%E5%8B%95%E6%BC%AB' },
        jpop: { label: '日麥歷年新聞 — J-POP', url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E6%AD%B7%E5%B9%B4%E6%96%B0%E8%81%9E/j-pop' },
        about: { label: '日麥歷年新聞 — 關於日麥', url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E6%AD%B7%E5%B9%B4%E6%96%B0%E8%81%9E/%E9%97%9C%E6%96%BC%E6%97%A5%E9%BA%A5' }
      },
      king: { label: '日麥盃人氣王 — 得獎名單', url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E7%9B%83%E4%BA%BA%E6%B0%A3%E7%8E%8B/%E5%BE%97%E7%8D%8E%E5%90%8D%E5%96%AE' }
    }
  };

  const cfg = window.JPMINE_CONFIG ? { ...fallbackCfg, ...window.JPMINE_CONFIG } : fallbackCfg;
  const $ = (id) => document.getElementById(id);
  const CACHE_DATA_KEY = 'jpmine_firebase_cache_v27';
  const SCRIPT_URL_KEY = 'jpmine_apps_script_url_v27';

  const newsCache = new Map();
  let kingItems = [];
  let slides = [...cfg.defaultSlides];
  let siteJson = null;
  let isAdmin = false;
  let currentAdminUser = null;
  let draftData = null;
  let dataBust = Date.now();
  let activeNews = 'anime';
  let isPullingSite = false;
  let lastPullError = '';

  let fbCtx = { ready: false, auth: null, db: null, fns: null, error: '' };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const escAttr = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escHtml = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const cleanUrl = (raw = '') => {
    let url = String(raw).replace(/&amp;/g, '&').trim();
    if (url.startsWith('/')) url = `https://sites.google.com${url}`;
    if (url.includes('google.com/url?')) {
      try { url = new URL(url).searchParams.get('q') || url; } catch (_) {}
    }
    return url;
  };

  const normImg = (raw = '', w = 1200) => {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('data:image/')) return trimmed;
    let url = cleanUrl(trimmed).replace(/[,;)]+$/, '');
    if (url.startsWith('//')) url = `https:${url}`;

    // 自動轉換 Google 雲端硬碟分享連結為可直接顯示的圖片網址
    const driveMatch =
      url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
      url.match(/drive\.google\.com\/uc\?(?:export=view&)?id=([a-zA-Z0-9_-]+)/);
    if (driveMatch) {
      return `https://lh3.googleusercontent.com/d/${driveMatch[1]}=w${w}`;
    }

    if (!url.startsWith('http') && !url.startsWith('./')) return '';
    return url.includes('googleusercontent.com') ? url.replace(/=w\d+[^&"'\s]*/, `=w${w}`) : url;
  };

  const isValidContentImage = (raw = '') => {
    const url = normImg(raw);
    if (!url) return false;
    if (url.includes('日麥商標')) return false;
    return true;
  };

  const getSavedScriptUrl = () =>
    (siteJson?.links?.appsScriptUrl || localStorage.getItem(SCRIPT_URL_KEY) || cfg.appsScriptUrl || '').trim();

  const bindLinks = (links = {}) => {
    if ($('btnFormLink')) $('btnFormLink').href = links.form || cfg.links.supplementForm;
    if ($('btnSiteLink')) $('btnSiteLink').href = links.officialSite || cfg.links.officialSite;
    if ($('btnInstagram')) $('btnInstagram').href = links.instagram || cfg.links.instagram;
    if ($('btnThreads')) $('btnThreads').href = links.threads || cfg.links.threads;
    if (links.anime) cfg.pages.news.anime.url = links.anime;
    if (links.jpop) cfg.pages.news.jpop.url = links.jpop;
    if (links.about) cfg.pages.news.about.url = links.about;
    if (links.king) cfg.pages.king.url = links.king;
    if (links.appsScriptUrl) {
      try { localStorage.setItem(SCRIPT_URL_KEY, links.appsScriptUrl.trim()); } catch (_) {}
    }
  };
  bindLinks();

  const makeImg = (raw, alt, eager = false) => {
    let src = normImg(raw) || cfg.fallbackLogo;
    if (src.startsWith('./data/')) src = `${src}?v=27&t=${dataBust}`;
    const img = Object.assign(document.createElement('img'), {
      src,
      alt: alt || '日麥共同娛樂',
      loading: eager ? 'eager' : 'lazy',
      referrerPolicy: 'no-referrer'
    });
    if (src.includes('日麥商標.jpg')) img.classList.add('is-fallback-logo');

    let triedProxy = false;
    img.onerror = () => {
      if (!triedProxy && src.startsWith('http')) {
        triedProxy = true;
        img.src = `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=1200&output=jpg`;
        return;
      }
      img.onerror = null;
      const box = img.closest('.news-media-thumb, .king-award-thumb');
      if (box) box.remove();
      else {
        img.src = cfg.fallbackLogo;
        img.classList.add('is-fallback-logo');
      }
    };
    return img;
  };

  // ==================== 原網站（Google Sites）多通道抓取與解析引擎 ====================
  const NAV_NOISE = new Set([
    '日麥共同娛樂',
    '首頁',
    '日麥歷年新聞',
    '動漫',
    'J-POP',
    '關於日麥',
    '日麥盃人氣王',
    '得獎名單',
    '得獎名單🏆',
    '表單區',
    'More',
    'Search this site',
    'Embedded Files',
    'Skip to main content',
    'Skip to navigation',
    'Google Sites',
    'Report abuse',
    'Page details',
    'Page updated'
  ]);

  const isNoiseLine = (s = '') => {
    const t = s.trim();
    if (!t) return true;
    if (NAV_NOISE.has(t)) return true;
    if (/^(Search this site|Skip to|Report abuse|Page details|Page updated|More)$/i.test(t)) return true;
    if (/社群媒體帳號連結|歡迎追蹤/.test(t)) return true;
    return false;
  };

  const mapKingCategory = (rawHeading = '') => {
    const clean = rawHeading.replace(/[^\u4e00-\u9fa5A-Za-z0-9-]/g, '');
    if (!clean) return '';
    if (clean.includes('每日一首')) return '每日一首';
    if (clean.includes('動漫角色')) return '動漫角色';
    if (clean.includes('動漫情侶')) return '動漫情侶';
    if (clean.includes('動漫作品')) return '動漫作品';
    if (clean.toUpperCase().includes('J-POP') || clean.toUpperCase().includes('JPOP')) return 'J-POP藝人';
    return '';
  };

  // 通道 0：專屬 Google Apps Script 私人代理（可完整抓回原網頁圖文，不受限流影響）
  const fetchViaAppsScript = async (targetUrl, overrideScriptUrl = '') => {
    const scriptUrl = (overrideScriptUrl || getSavedScriptUrl()).trim();
    if (!scriptUrl || !scriptUrl.startsWith('http')) return '';
    try {
      const sep = scriptUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${scriptUrl}${sep}url=${encodeURIComponent(targetUrl)}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) return '';
      const html = await res.text();
      if (html && html.length > 500 && html.includes('<')) return html;
    } catch (_) {}
    return '';
  };

  // 通道 1：Jina Reader
  const fetchViaJinaReader = async (targetUrl) => {
    try {
      const res = await fetch(`https://r.jina.ai/${targetUrl}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(18000)
      });
      if (!res.ok) return '';
      const text = await res.text();
      if (!text || text.length < 180) return '';
      if (text.startsWith('{"code":429') || text.includes('Rate limit exceeded')) return '';
      return text;
    } catch (_) {
      return '';
    }
  };

  const parseJinaMarkdown = (mdText, mode, fallbackUrl) => {
    if (!mdText) return [];
    const marker = 'Markdown Content:';
    const idx = mdText.indexOf(marker);
    const body = idx >= 0 ? mdText.slice(idx + marker.length) : mdText;

    const expandedLines = [];
    for (const raw of body.split(/\r?\n/)) {
      const splitLine = raw
        .replace(/(!\[[^\]]*\]\([^)]+\))\s*(#{1,4}\s+.+)/g, '$1\n$2')
        .replace(/(!\[[^\]]*\]\([^)]+\))\s*(\*\*[^*]+\*\*)/g, '$1\n$2');
      expandedLines.push(...splitLine.split(/\r?\n/));
    }

    const results = [];
    const seen = new Set();
    let currentMonth = '最新情報';
    let currentEdition = '第二屆';
    let currentKingType = 'J-POP藝人';
    let draft = null;

    const flushDraft = () => {
      if (!draft) return;
      const title = draft.title.trim();
      const text = draft.texts.join('\n').trim();
      const image = isValidContentImage(draft.image) ? normImg(draft.image) : '';
      const link = draft.link || fallbackUrl;
      draft = null;

      if (mode === 'king') {
        if (!text && !image) return;
        const finalTitle = title || `${currentEdition} ${currentKingType} 得獎名單`;
        const key = `${currentEdition}|${currentKingType}|${finalTitle}|${text.slice(0, 40)}`;
        if (seen.has(key)) return;
        seen.add(key);
        results.push({
          edition: currentEdition,
          kingType: currentKingType,
          title: finalTitle,
          text,
          image,
          link
        });
        return;
      }

      if (!title && !text && !image) return;
      if (isNoiseLine(title) && !text && !image) return;
      if (!title && text.length < 4 && !image) return;

      const key = `${currentMonth}|${title}|${text.slice(0, 40)}|${image.slice(-30)}`;
      if (seen.has(key)) return;
      seen.add(key);

      results.push({
        month: mode === 'about' ? '關於日麥' : currentMonth,
        title: title || (mode === 'about' ? '關於日麥共同娛樂' : text.slice(0, 42)),
        text: title ? text : text.slice(42),
        image,
        link
      });
    };

    const ensureDraft = () => {
      if (!draft) draft = { title: '', texts: [], image: '', link: '' };
      return draft;
    };

    const peekNextContentLine = (startIdx) => {
      for (let j = startIdx + 1; j < expandedLines.length; j++) {
        const l = expandedLines[j].trim();
        if (!l || /^[=-]{3,}$/.test(l)) continue;
        if (isNoiseLine(l.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, ''))) continue;
        return l;
      }
      return '';
    };

    for (let i = 0; i < expandedLines.length; i++) {
      let line = expandedLines[i].trim();
      if (!line) continue;
      if (/^[=-]{3,}$/.test(line)) continue;
      if (/社群媒體帳號連結|歡迎追蹤|instagram\.com\/jpandmine|threads\.com\/@jpandmine/i.test(line)) continue;

      const nextLine = (expandedLines[i + 1] || '').trim();
      const isSetextHeading = nextLine.length >= 3 && /^[=-]{3,}$/.test(nextLine);
      const hashMatch = line.match(/^#{1,4}\s+(.+)$/);

      if (hashMatch || isSetextHeading) {
        const headingText = (hashMatch ? hashMatch[1] : line).replace(/\*\*/g, '').trim();
        if (isNoiseLine(headingText)) continue;

        const cleanMonthText = headingText.replace(/[⬇️⬇↓\s]+/g, '');
        const monthMatch = cleanMonthText.match(/^(\d{4}年\d{1,2}月|\d{4}[\/.-]\d{1,2}|\d{1,2}月)$/);
        if (monthMatch) {
          flushDraft();
          currentMonth = monthMatch[1];
          continue;
        }

        if (mode === 'king') {
          const matchedType = mapKingCategory(headingText);
          if (matchedType && headingText.length < 24) {
            flushDraft();
            currentKingType = matchedType;
            continue;
          }
          if (/^第[一二三四五]屆[：:]?$/.test(headingText)) {
            flushDraft();
            currentEdition = headingText.replace(/[：:]/g, '');
            draft = { title: `${currentEdition} ${currentKingType} 得獎名單`, texts: [], image: '', link: '' };
            continue;
          }
        }

        if (draft && draft.image && !draft.title && draft.texts.length === 0) {
          draft.title = headingText;
        } else {
          flushDraft();
          draft = { title: headingText, texts: [], image: '', link: '' };
        }
        continue;
      }

      const imgMatch = line.match(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/);
      if (imgMatch) {
        const imgUrl = normImg(imgMatch[1], 1200);
        if (isValidContentImage(imgUrl) && !imgUrl.includes('gstatic.com') && !imgUrl.includes('favicon')) {
          if (draft) {
            if (draft.image || draft.texts.length > 0) {
              flushDraft();
            } else if (draft.title) {
              const upcoming = peekNextContentLine(i);
              const upcomingClean = upcoming.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '').trim();
              const isUpcomingNewTitle =
                /^#{1,4}\s+/.test(upcoming) ||
                /^\*\*.+\*\*$/.test(upcoming) ||
                (upcomingClean.length > 0 && upcomingClean.length <= 50 && !upcoming.startsWith('!['));
              if (isUpcomingNewTitle) {
                flushDraft();
              }
            }
          }
          const d = ensureDraft();
          d.image = imgUrl;
          const wrapLink = line.match(/\[!\[[^\]]*\]\([^)]+\)\]\((https?:\/\/[^)\s]+)\)/);
          if (wrapLink && !wrapLink[1].includes('sites.google.com/view/jpandmine')) {
            d.link = cleanUrl(wrapLink[1]);
          }
        }
        continue;
      }

      const bulletNavMatch = line.match(/^[-*+]\s+\[([^\]]+)\]\((https?:\/\/sites\.google\.com\/view\/jpandmine[^)]*)\)$/);
      if (bulletNavMatch) continue;

      const linkMatch = line.match(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/);
      if (linkMatch) {
        const label = linkMatch[1].trim();
        const href = cleanUrl(linkMatch[2]);
        if (isNoiseLine(label)) continue;
        if (href && !href.includes('sites.google.com/view/jpandmine')) {
          ensureDraft().link = href;
        }
        line = line.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1').trim();
        if (!line || /^(文章網址|文章來源|新聞網址|連結網址|查看|點此|前往|連結|來源|原網頁)\d*源?$/.test(line)) continue;
      }

      const plainMonthCandidate = line.replace(/\*\*/g, '').replace(/[⬇️⬇↓\s]+/g, '');
      const plainMonthMatch = plainMonthCandidate.match(/^(\d{4}年\d{1,2}月|\d{4}[\/.-]\d{1,2}|\d{1,2}月)$/);
      if (plainMonthMatch) {
        flushDraft();
        currentMonth = plainMonthMatch[1];
        continue;
      }

      const cleanEditionLine = line.replace(/\*\*/g, '').trim();
      if (mode === 'king' && /^第[一二三四五]屆[：:]?$/.test(cleanEditionLine)) {
        flushDraft();
        currentEdition = cleanEditionLine.replace(/[：:]/g, '');
        draft = { title: `${currentEdition} ${currentKingType} 得獎名單`, texts: [], image: '', link: '' };
        continue;
      }

      const plain = line.replace(/^[-*•]\s+/, '').replace(/\*\*/g, '').trim();
      if (isNoiseLine(plain)) continue;

      if (mode === 'king') {
        const matchedType = mapKingCategory(plain);
        if (matchedType && plain.length < 24) {
          flushDraft();
          currentKingType = matchedType;
          continue;
        }
      }

      const d = ensureDraft();
      if (d.title && (plain === d.title || d.title.startsWith(plain) || plain.startsWith(d.title))) {
        if (plain.length > d.title.length && plain.length <= 65) d.title = plain;
        continue;
      }

      if (!d.title && plain.length <= 50 && mode !== 'king') {
        d.title = plain;
      } else {
        if (mode === 'king' && !d.title) {
          d.title = `${currentEdition} ${currentKingType} 得獎名單`;
        }
        d.texts.push(plain);
      }
    }

    flushDraft();
    return results;
  };

  // 通道 2：公共 HTML 代理備援
  const fetchHtmlViaProxy = async (targetUrl) => {
    const proxies = [
      async (u) => {
        const r = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`, { signal: AbortSignal.timeout(12000) });
        return r.ok ? await r.text() : '';
      },
      async (u) => {
        const r = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`, { signal: AbortSignal.timeout(12000) });
        return r.ok ? await r.text() : '';
      }
    ];
    for (const fn of proxies) {
      try {
        const html = await fn(targetUrl);
        if (html && html.length > 500 && html.includes('<')) return html;
      } catch (_) {}
    }
    return '';
  };

  const parseGoogleSitesHtml = (html, mode, fallbackUrl) => {
    if (!html) return [];
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('header, nav, footer, script, style, noscript').forEach((n) => n.remove());
    const main = doc.querySelector('[role="main"]') || doc.body;
    const sections = [...main.querySelectorAll('section')];
    const blocks = sections.length ? sections : [main];

    const results = [];
    const seen = new Set();
    let currentMonth = '最新情報';
    let currentEdition = '第二屆';
    let currentKingType = 'J-POP藝人';
    let pendingImage = '';

    for (const sec of blocks) {
      const secText = (sec.textContent || '').replace(/\s+/g, ' ').trim();
      if (/社群媒體帳號連結|歡迎追蹤/.test(secText)) continue;

      const imgs = [...sec.querySelectorAll('img')]
        .map((im) => {
          const rawSrc =
            im.getAttribute('src') ||
            im.getAttribute('data-src') ||
            (im.getAttribute('srcset') || '').split(',')[0]?.trim().split(/\s+/)[0] ||
            '';
          return normImg(rawSrc, 1200);
        })
        .filter((u) => isValidContentImage(u) && !u.includes('gstatic.com') && !u.includes('favicon'));

      if (!secText && !imgs.length) continue;

      const cleanMonth = secText.replace(/[⬇️⬇↓\s]+/g, '');
      const monthOnly = cleanMonth.match(/^(\d{4}年\d{1,2}月|\d{4}[\/.-]\d{1,2}|\d{1,2}月)$/);
      if (monthOnly) {
        currentMonth = monthOnly[1];
        pendingImage = '';
        continue;
      }

      if (!secText && imgs.length) {
        pendingImage = imgs[0];
        continue;
      }

      const hEl = sec.querySelector('h1, h2, h3, [role="heading"]');
      const title = hEl ? hEl.textContent.replace(/\s+/g, ' ').trim() : '';
      if (isNoiseLine(title) && secText.length < 30 && !imgs.length) continue;

      if (mode === 'king') {
        const kt = mapKingCategory(title || secText);
        if (kt) currentKingType = kt;
        if (secText.includes('第一屆')) currentEdition = '第一屆';
        if (secText.includes('第二屆')) currentEdition = '第二屆';
      }

      const textParts = [...sec.querySelectorAll('p, li, span.C9DxTc')]
        .map((el) => el.textContent.replace(/\s+/g, ' ').trim())
        .filter((t) => t && t !== title && !isNoiseLine(t));
      const uniqueParts = [...new Set(textParts)];
      const text = uniqueParts.join('\n') || secText.replace(title, '').trim();

      const extLink = [...sec.querySelectorAll('a[href]')]
        .map((a) => cleanUrl(a.getAttribute('href') || ''))
        .find((u) => u.startsWith('http') && !u.includes('sites.google.com/view/jpandmine')) || fallbackUrl;

      const image = imgs[0] || pendingImage || '';
      pendingImage = '';

      const finalTitle = title || (mode === 'about' ? '關於日麥共同娛樂' : text.slice(0, 40));
      const finalText = title ? text : text.slice(40);
      if (!finalTitle && !finalText && !image) continue;
      if (mode === 'king' && !finalText && !image) continue;

      const key = `${finalTitle}|${finalText.slice(0, 40)}|${image.slice(-30)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      if (mode === 'king') {
        results.push({
          edition: currentEdition,
          kingType: currentKingType,
          title: finalTitle || `${currentEdition} ${currentKingType} 得獎名單`,
          text: finalText,
          image,
          link: extLink
        });
      } else {
        results.push({
          month: mode === 'about' ? '關於日麥' : currentMonth,
          title: finalTitle,
          text: finalText,
          image,
          link: extLink
        });
      }
    }
    return results;
  };

  const fetchLocalRepoJson = async () => {
    try {
      const res = await fetch(`./data/site-data.json?t=${Date.now()}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000)
      });
      if (res.ok) return await res.json();
    } catch (_) {}
    return null;
  };

  const pullOriginalSiteContent = async (categories = ['anime', 'jpop', 'about', 'king'], overrideScriptUrl = '') => {
    const out = {
      anime: newsCache.get('anime') || [],
      jpop: newsCache.get('jpop') || [],
      about: newsCache.get('about') || [],
      king: kingItems || [],
      fetchedCount: 0,
      usedAppsScript: false
    };
    lastPullError = '';

    const repoBackup = await fetchLocalRepoJson();

    for (let idx = 0; idx < categories.length; idx++) {
      const cat = categories[idx];
      const isKing = cat === 'king';
      const url = isKing ? cfg.pages.king.url : cfg.pages.news[cat]?.url;
      if (!url) continue;

      if (idx > 0) await sleep(250);

      let parsed = [];

      // 優先透過 Google Apps Script 私人代理抓取完整圖文 HTML
      const scriptHtml = await fetchViaAppsScript(url, overrideScriptUrl);
      if (scriptHtml) {
        parsed = parseGoogleSitesHtml(scriptHtml, cat, url);
        if (parsed.length) out.usedAppsScript = true;
      }

      // 備援 1：Jina Reader
      if (!parsed.length) {
        const md = await fetchViaJinaReader(url);
        parsed = parseJinaMarkdown(md, cat, url);
      }

      // 備援 2：公共 HTML 代理
      if (!parsed.length) {
        const html = await fetchHtmlViaProxy(url);
        parsed = parseGoogleSitesHtml(html, cat, url);
      }

      // 備援 3：倉庫內建 data/site-data.json
      if (!parsed.length && repoBackup) {
        const backupList = isKing ? repoBackup.king : repoBackup.news?.[cat];
        if (Array.isArray(backupList) && backupList.length) {
          parsed = backupList;
        }
      }

      if (parsed.length) {
        out[cat] = parsed;
        out.fetchedCount += parsed.length;
      }
    }

    if (out.fetchedCount === 0) {
      lastPullError = '代理伺服器暫時忙碌，請貼入 Google Apps Script 網址或點擊「↻」重試。';
    }
    return out;
  };

  // ==================== 1. 底部導覽列 ====================
  const navBtns = document.querySelectorAll('.nav-item');
  const badges = { home: '首頁', news: '新聞', king: '人氣王' };

  const switchPage = (target) => {
    navBtns.forEach((b) => {
      const on = b.dataset.target === target;
      b.classList.toggle('active', on);
      on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    });
    document.querySelectorAll('.page-view').forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
    if ($('headerStatusBadge')) $('headerStatusBadge').textContent = badges[target] || '首頁';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (target === 'news') loadNews(activeNews);
    if (target === 'king') loadKing();
  };

  navBtns.forEach((b) => { b.onclick = () => switchPage(b.dataset.target); });
  if ($('headerBackBtn')) $('headerBackBtn').onclick = () => switchPage('home');

  // ==================== 2. 首頁輪播 ====================
  const track = $('carouselTrack');
  const dotsWrap = $('carouselDots');
  const capBox = document.querySelector('.carousel-caption-box');
  let curIdx = 0;
  let curPct = 0;
  let tgtPct = 0;
  let rafId = null;
  let autoTimer = null;

  const updateCaption = (i) => {
    const item = slides[i] || slides[0];
    if ($('captionTag')) $('captionTag').textContent = item.tag;
    if ($('captionTitle')) $('captionTitle').textContent = item.title;
    if ($('captionDesc')) $('captionDesc').textContent = item.description;
    if (capBox) {
      capBox.classList.remove('caption-swap');
      void capBox.offsetWidth;
      capBox.classList.add('caption-swap');
    }
  };

  const animateTrack = () => {
    if (rafId || !track) return;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const diff = tgtPct - curPct;
      if (Math.abs(diff) < 0.05) {
        curPct = tgtPct;
        track.style.transform = `translate3d(-${curPct}%,0,0)`;
        rafId = null;
        return;
      }
      curPct += diff * (1 - Math.exp(-16 * dt));
      track.style.transform = `translate3d(-${curPct}%,0,0)`;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  };

  const goTo = (i) => {
    curIdx = (i + slides.length) % slides.length;
    tgtPct = curIdx * 100;
    animateTrack();
    dotsWrap?.querySelectorAll('.carousel-dot').forEach((d, idx) => d.classList.toggle('active', idx === curIdx));
    updateCaption(curIdx);
  };

  const startAuto = () => {
    clearInterval(autoTimer);
    if (slides.length > 1) autoTimer = setInterval(() => goTo(curIdx + 1), 4500);
  };

  const renderCarousel = (list) => {
    slides = list;
    if (!track || !dotsWrap) return;
    track.innerHTML = '';
    dotsWrap.innerHTML = '';
    curIdx = curPct = tgtPct = 0;
    track.style.transform = 'translate3d(0,0,0)';

    slides.forEach((s, i) => {
      const slide = document.createElement('div');
      slide.className = 'carousel-slide';
      slide.appendChild(makeImg(s.image, s.title, i === 0));
      track.appendChild(slide);

      const dot = Object.assign(document.createElement('button'), {
        className: `carousel-dot ${i === 0 ? 'active' : ''}`,
        ariaLabel: `第 ${i + 1} 張`
      });
      dot.onclick = () => goTo(i);
      dotsWrap.appendChild(dot);
    });
    updateCaption(0);
    startAuto();
  };

  if ($('carouselPrev')) $('carouselPrev').onclick = () => goTo(curIdx - 1);
  if ($('carouselNext')) $('carouselNext').onclick = () => goTo(curIdx + 1);

  let touchX = 0;
  const vp = $('carouselViewport');
  if (vp) {
    vp.addEventListener('touchstart', (e) => { touchX = e.changedTouches[0].screenX; clearInterval(autoTimer); }, { passive: true });
    vp.addEventListener('touchend', (e) => {
      const dx = touchX - e.changedTouches[0].screenX;
      if (Math.abs(dx) > 36) goTo(dx > 0 ? curIdx + 1 : curIdx - 1);
      startAuto();
    }, { passive: true });
  }

  // ==================== 3. Google 日曆懶載入 ====================
  const mountCalendar = (box) => {
    if (box.dataset.loaded) return;
    box.dataset.loaded = '1';
    const iframe = Object.assign(document.createElement('iframe'), {
      src: cfg.calendars[box.dataset.calendarKey],
      title: box.dataset.title,
      loading: 'lazy'
    });
    iframe.onload = () => box.querySelector('.skeleton-loader')?.remove();
    box.appendChild(iframe);
  };

  if ('IntersectionObserver' in window) {
    const calObs = new IntersectionObserver((entries, obs) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        mountCalendar(en.target);
        obs.unobserve(en.target);
      });
    }, { rootMargin: '250px' });
    document.querySelectorAll('.lazy-frame').forEach((el) => calObs.observe(el));
  } else {
    document.querySelectorAll('.lazy-frame').forEach(mountCalendar);
  }

  // ==================== 4. 新聞與人氣王渲染 ====================
  const newsTabs = document.querySelectorAll('.sub-tab');
  const monthBar = $('newsMonthBar');

  const renderNews = (key, selMonth = 'ALL') => {
    const pane = $(`reader-news-${key}`);
    if (!pane) return;
    const items = newsCache.get(key) || [];
    const fallbackUrl = cfg.pages.news[key].url;
    if (monthBar) monthBar.innerHTML = '';

    if (isPullingSite && !items.length) {
      pane.innerHTML = `<div class="skeleton-loader"><span>正在從原網站同步「${escHtml(cfg.pages.news[key].label)}」...</span></div>`;
      return;
    }

    if (!items.length) {
      const msg = lastPullError || '尚未建立此分類文章，可直接前往官方原網頁查看。';
      pane.innerHTML = `<div class="empty-state-card"><p>${escHtml(msg)}</p><a class="fallback-cta-btn pill-btn" href="${fallbackUrl}" target="_blank" rel="noopener noreferrer">前往原網頁 ↗</a></div>`;
      return;
    }

    const months = [...new Set(items.map((it) => it.month))];
    if (key !== 'about' && monthBar && months.length > 1) {
      ['ALL', ...months].forEach((m) => {
        const btn = Object.assign(document.createElement('button'), {
          className: `month-chip pill-btn ${selMonth === m ? 'active' : ''}`,
          textContent: m === 'ALL' ? '全部月份' : m
        });
        btn.onclick = () => renderNews(key, m);
        monthBar.appendChild(btn);
      });
    }

    pane.innerHTML = '';
    (selMonth === 'ALL' ? months : [selMonth]).forEach((m) => {
      const list = items.filter((it) => it.month === m);
      if (!list.length) return;
      const sec = document.createElement('section');
      sec.className = 'month-section';
      if (key !== 'about') {
        sec.innerHTML = `<div class="month-section-header"><span class="month-section-title">📅 ${escHtml(m)}</span><span class="month-section-count">${list.length} 則情報</span></div>`;
      }
      const grid = document.createElement('div');
      grid.className = 'sites-news-grid';

      list.forEach((it) => {
        const card = document.createElement('article');
        card.className = 'news-media-card';

        if (isValidContentImage(it.image)) {
          const thumb = document.createElement('div');
          thumb.className = 'news-media-thumb';
          thumb.appendChild(makeImg(it.image, it.title));
          card.appendChild(thumb);
        }

        const body = document.createElement('div');
        body.className = 'news-media-body';
        body.innerHTML = `<h3 class="news-media-title">${escHtml(it.title)}</h3>${it.text ? `<p class="news-media-text" style="white-space:pre-line;">${escHtml(it.text)}</p>` : ''}<a class="news-media-link pill-btn" href="${cleanUrl(it.link) || fallbackUrl}" target="_blank" rel="noopener noreferrer">查看文章來源 ↗</a>`;
        card.appendChild(body);
        grid.appendChild(card);
      });
      sec.appendChild(grid);
      pane.appendChild(sec);
    });
  };

  const edSel = $('kingEditionSelect');
  const tpSel = $('kingTypeSelect');

  const renderKing = () => {
    const pane = $('reader-king-list');
    if (!pane) return;
    const isFirst = edSel?.value === '第一屆';
    const dailyOpt = tpSel?.querySelector('option[data-second-only="true"]');
    if (dailyOpt) {
      dailyOpt.disabled = dailyOpt.hidden = isFirst;
      if (isFirst && tpSel.value === '每日一首') tpSel.value = 'ALL';
    }

    if (isPullingSite && !kingItems.length) {
      pane.innerHTML = `<div class="skeleton-loader"><span>正在從原網站同步得獎名單...</span></div>`;
      return;
    }

    const list = kingItems.filter((it) =>
      (!edSel || edSel.value === 'ALL' || it.edition === edSel.value) &&
      (!tpSel || tpSel.value === 'ALL' || it.kingType === tpSel.value)
    );

    if (!list.length) {
      const msg = !kingItems.length && lastPullError ? lastPullError : '目前篩選條件尚無對應得獎紀錄。';
      pane.innerHTML = `<div class="empty-state-card"><p>${escHtml(msg)}</p><a class="fallback-cta-btn pill-btn" href="${cfg.pages.king.url}" target="_blank" rel="noopener noreferrer">前往得獎名單原網頁 ↗</a></div>`;
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'king-showcase-grid';
    list.forEach((it) => {
      const card = document.createElement('article');
      card.className = 'king-award-card';

      if (isValidContentImage(it.image)) {
        const thumb = document.createElement('div');
        thumb.className = 'king-award-thumb';
        thumb.appendChild(makeImg(it.image, it.title));
        card.appendChild(thumb);
      }

      const body = document.createElement('div');
      body.className = 'king-award-body';
      body.innerHTML = `<div class="king-badges-row"><span class="king-badge edition">🏆 ${escHtml(it.edition)}日麥盃</span><span class="king-badge type">${escHtml(it.kingType)}</span></div><h3 class="king-winner-title">${escHtml(it.title)}</h3>${it.text ? `<p class="king-winner-desc" style="white-space:pre-line;">${escHtml(it.text)}</p>` : ''}`;
      card.appendChild(body);
      grid.appendChild(card);
    });
    pane.innerHTML = '';
    pane.appendChild(grid);
  };

  const applySiteContent = (data, allowEmptyOverwrite = false) => {
    if (!data) return;
    siteJson = data;
    try { localStorage.setItem(CACHE_DATA_KEY, JSON.stringify(data)); } catch (_) {}

    bindLinks(data.links);
    renderCarousel(data.slides?.length ? data.slides : cfg.defaultSlides);

    ['anime', 'jpop', 'about'].forEach((k) => {
      const incoming = Array.isArray(data.news?.[k]) ? data.news[k] : [];
      if (incoming.length > 0 || allowEmptyOverwrite || !(newsCache.get(k)?.length)) {
        newsCache.set(k, incoming);
      }
    });
    renderNews(activeNews);

    const incomingKing = Array.isArray(data.king) ? data.king : [];
    if (incomingKing.length > 0 || allowEmptyOverwrite || !kingItems.length) {
      kingItems = incomingKing;
    }
    renderKing();
  };

  const autoSyncFromOriginalSite = async (force = false, priorityOrder = ['anime', 'king', 'jpop', 'about']) => {
    if (isPullingSite) return;
    const hasContent =
      (newsCache.get('anime')?.length || 0) > 0 &&
      (newsCache.get('jpop')?.length || 0) > 0 &&
      (newsCache.get('about')?.length || 0) > 0 &&
      kingItems.length > 0;
    if (hasContent && !force) return;

    isPullingSite = true;
    renderNews(activeNews);
    renderKing();

    try {
      const pulled = await pullOriginalSiteContent(priorityOrder);
      const merged = {
        updatedAt: new Date().toISOString(),
        links: {
          form: cfg.links.supplementForm,
          officialSite: cfg.links.officialSite,
          instagram: cfg.links.instagram,
          threads: cfg.links.threads,
          ...(siteJson?.links || {})
        },
        slides: siteJson?.slides?.length ? siteJson.slides : cfg.defaultSlides,
        news: {
          anime: pulled.anime.length ? pulled.anime : (newsCache.get('anime') || []),
          jpop: pulled.jpop.length ? pulled.jpop : (newsCache.get('jpop') || []),
          about: pulled.about.length ? pulled.about : (newsCache.get('about') || [])
        },
        king: pulled.king.length ? pulled.king : kingItems
      };
      isPullingSite = false;
      applySiteContent(merged, false);
    } catch (_) {
      isPullingSite = false;
      renderNews(activeNews);
      renderKing();
    }
  };

  const loadNews = async (key, force = false) => {
    activeNews = key;
    const info = cfg.pages.news[key];
    if ($('newsCurrentLabel')) $('newsCurrentLabel').textContent = info.label;
    if ($('newsExternalOpen')) $('newsExternalOpen').href = info.url;
    newsTabs.forEach((b) => {
      const on = b.dataset.newsTab === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    ['anime', 'jpop', 'about'].forEach((k) => $(`reader-news-${k}`)?.classList.toggle('active', k === key));

    if (force) {
      await autoSyncFromOriginalSite(true, [key]);
    } else if (!(newsCache.get(key)?.length)) {
      autoSyncFromOriginalSite(false, [key, 'king', 'anime', 'jpop', 'about'].filter((v, i, a) => a.indexOf(v) === i));
    }
    renderNews(key);
  };

  newsTabs.forEach((b) => { b.onclick = () => loadNews(b.dataset.newsTab); });
  if ($('newsRefreshBtn')) $('newsRefreshBtn').onclick = () => loadNews(activeNews, true);

  const loadKing = async (force = false) => {
    if ($('kingExternalOpen')) $('kingExternalOpen').href = cfg.pages.king.url;
    if (force) {
      await autoSyncFromOriginalSite(true, ['king']);
    } else if (!kingItems.length) {
      autoSyncFromOriginalSite(false, ['king', 'anime', 'jpop', 'about']);
    }
    renderKing();
  };

  if (edSel) edSel.onchange = renderKing;
  if (tpSel) tpSel.onchange = renderKing;
  if ($('kingRefreshBtn')) $('kingRefreshBtn').onclick = () => loadKing(true);

  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_DATA_KEY) || 'null');
    if (cached) applySiteContent(cached, false);
    else renderCarousel(cfg.defaultSlides);
  } catch (_) {
    renderCarousel(cfg.defaultSlides);
  }
  autoSyncFromOriginalSite(false, ['anime', 'king', 'jpop', 'about']);

  // ==================== 5. 管理員介面與登入事件綁定 ====================
  const applyAdminUiState = () => {
    const btn = $('adminTriggerBtn');
    const icon = $('adminTriggerIcon');
    const txt = $('adminTriggerText');
    const quickBtns = [$('adminQuickCarouselBtn'), $('adminQuickNewsBtn'), $('adminQuickKingBtn')];

    if (isAdmin && currentAdminUser) {
      btn?.classList.add('is-admin');
      if (icon) icon.textContent = '👑';
      if (txt) txt.textContent = '管理員';
      if ($('adminAccountDisplay')) $('adminAccountDisplay').textContent = `Firebase 管理員：${currentAdminUser.email}`;
      quickBtns.forEach((el) => el && (el.style.display = 'inline-flex'));
    } else {
      btn?.classList.remove('is-admin');
      if (icon) icon.textContent = '🔐';
      if (txt) txt.textContent = '登入';
      quickBtns.forEach((el) => el && (el.style.display = 'none'));
    }
  };

  const compressImageFile = (file, maxWidth = 900, quality = 0.72) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  // 即時更新管理員卡片內的預覽圖與錯誤提示
  const bindAdminLiveImagePreview = (card, imgInput, getTargetItem) => {
    const imgRow = card.querySelector('.admin-img-row');
    if (!imgRow || !imgInput) return;

    let warnEl = card.querySelector('.admin-img-warn');
    if (!warnEl) {
      warnEl = document.createElement('p');
      warnEl.className = 'admin-img-warn';
      warnEl.style.cssText = 'margin:4px 0 0;font-size:12px;color:#c62828;display:none;';
      imgRow.insertAdjacentElement('afterend', warnEl);
    }

    const updatePreview = (rawVal) => {
      const item = getTargetItem();
      item.image = rawVal;
      const resolved = normImg(rawVal);
      let previewImg = imgRow.querySelector('.admin-preview-img');

      if (!isValidContentImage(resolved)) {
        if (previewImg) previewImg.remove();
        warnEl.style.display = 'none';
        return;
      }

      if (!previewImg) {
        previewImg = document.createElement('img');
        previewImg.className = 'admin-preview-img';
        previewImg.alt = '預覽';
        previewImg.referrerPolicy = 'no-referrer';
        imgRow.prepend(previewImg);
      }

      warnEl.style.display = 'none';
      let triedWsrv = false;
      previewImg.onerror = () => {
        if (!triedWsrv && resolved.startsWith('http')) {
          triedWsrv = true;
          previewImg.src = `https://wsrv.nl/?url=${encodeURIComponent(resolved)}&w=600&output=jpg`;
          return;
        }
        previewImg.remove();
        warnEl.textContent = '⚠️ 此網址無法載入圖片（可能為網頁連結而非圖片檔，請改貼圖片網址、Google 雲端硬碟連結或點「📷 選擇圖片」）。';
        warnEl.style.display = 'block';
      };
      previewImg.src = resolved;
    };

    imgInput.addEventListener('input', (e) => updatePreview(e.target.value));
    if (isValidContentImage(imgInput.value)) updatePreview(imgInput.value);
  };

  const renderAdminSlidesForm = () => {
    const wrap = $('admin-pane-slides');
    if (!wrap) return;
    wrap.innerHTML = '';
    draftData.slides.forEach((s, idx) => {
      const card = document.createElement('div');
      card.className = 'admin-item-card';
      const previewSrc = s.image.startsWith('./data/') ? `${s.image}?v=27&t=${dataBust}` : s.image;

      card.innerHTML = `
        <div class="admin-item-head">
          <strong class="admin-card-heading">第 ${idx + 1} 則輪播（固定對應第 ${idx + 1} 張圖）</strong>
        </div>
        <div class="admin-img-row">
          <img class="admin-preview-img" src="${escAttr(previewSrc)}" alt="預覽 ${idx + 1}" onerror="this.src='./日麥商標.jpg'" />
          <label class="admin-upload-btn pill-btn">
            📷 選擇手機/電腦圖片
            <input type="file" accept="image/*" hidden data-slide-file="${idx}" />
          </label>
        </div>
        <label class="admin-label">圖片網址或路徑
          <input class="admin-input" type="text" value="${escAttr(s.image)}" data-slide-field="image" data-idx="${idx}" />
        </label>
        <div class="admin-grid-2">
          <label class="admin-label">分類標籤
            <input class="admin-input" type="text" value="${escAttr(s.tag)}" data-slide-field="tag" data-idx="${idx}" />
          </label>
          <label class="admin-label">輪播標題
            <input class="admin-input" type="text" value="${escAttr(s.title)}" data-slide-field="title" data-idx="${idx}" />
          </label>
        </div>
        <label class="admin-label">內容說明
          <textarea class="admin-textarea" data-slide-field="description" data-idx="${idx}">${escHtml(s.description || '')}</textarea>
        </label>
      `;
      wrap.appendChild(card);
    });

    wrap.querySelectorAll('[data-slide-field]').forEach((inp) => {
      inp.oninput = (e) => { draftData.slides[Number(e.target.dataset.idx)][e.target.dataset.slideField] = e.target.value; };
    });
    wrap.querySelectorAll('[data-slide-file]').forEach((fileInp) => {
      fileInp.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        draftData.slides[Number(e.target.dataset.slideFile)].image = await compressImageFile(file, 900, 0.72);
        renderAdminSlidesForm();
      };
    });
  };

  const renderAdminNewsForm = () => {
    const cat = $('adminNewsCatSelect')?.value || 'anime';
    const list = draftData.news[cat] || [];
    const wrap = $('adminNewsList');
    if (!wrap) return;
    wrap.innerHTML = '';

    if (!list.length) {
      wrap.innerHTML = `<div class="empty-state-card"><p>目前草稿尚無文章，可點擊上方「🌐 抓取原網站」自動匯入，或按「＋ 新增文章」手動建立。</p></div>`;
      return;
    }

    list.forEach((it, idx) => {
      const hasImg = isValidContentImage(it.image);
      const card = document.createElement('div');
      card.className = 'admin-item-card';
      card.innerHTML = `
        <div class="admin-item-head">
          <strong class="admin-card-heading">#${idx + 1} ${escHtml(it.title || '新文章')}</strong>
          <button class="admin-del-btn pill-btn" type="button" data-news-del="${idx}">刪除</button>
        </div>
        <div class="admin-img-row">
          ${hasImg ? `<img class="admin-preview-img" src="${escAttr(normImg(it.image))}" alt="預覽" referrerPolicy="no-referrer" />` : ''}
          <label class="admin-upload-btn pill-btn">
            📷 選擇圖片
            <input type="file" accept="image/*" hidden data-news-file="${idx}" />
          </label>
          ${hasImg ? `<button class="admin-del-btn pill-btn" type="button" data-news-clear-img="${idx}">移除圖片</button>` : ''}
        </div>
        <div class="admin-grid-2">
          <label class="admin-label">月份標記
            <input class="admin-input" type="text" value="${escAttr(it.month || '')}" data-news-field="month" data-idx="${idx}" />
          </label>
          <label class="admin-label">文章標題
            <input class="admin-input" type="text" value="${escAttr(it.title || '')}" data-news-field="title" data-idx="${idx}" />
          </label>
        </div>
        <label class="admin-label">內文摘要
          <textarea class="admin-textarea" data-news-field="text" data-idx="${idx}">${escHtml(it.text || '')}</textarea>
        </label>
        <div class="admin-grid-2">
          <label class="admin-label">圖片網址（支援 Google 雲端硬碟連結，留空則無圖）
            <input class="admin-input" type="text" placeholder="貼上圖片網址或雲端硬碟分享連結" value="${escAttr(hasImg ? it.image : '')}" data-news-field="image" data-idx="${idx}" />
          </label>
          <label class="admin-label">原文章連結
            <input class="admin-input" type="url" value="${escAttr(it.link || '')}" data-news-field="link" data-idx="${idx}" />
          </label>
        </div>
      `;
      wrap.appendChild(card);
      const imgInp = card.querySelector('[data-news-field="image"]');
      bindAdminLiveImagePreview(card, imgInp, () => draftData.news[cat][idx]);
    });

    wrap.querySelectorAll('[data-news-field]').forEach((inp) => {
      if (inp.dataset.newsField === 'image') return;
      inp.oninput = (e) => { draftData.news[cat][Number(e.target.dataset.idx)][e.target.dataset.newsField] = e.target.value; };
    });
    wrap.querySelectorAll('[data-news-del]').forEach((btn) => {
      btn.onclick = (e) => { draftData.news[cat].splice(Number(e.target.dataset.newsDel), 1); renderAdminNewsForm(); };
    });
    wrap.querySelectorAll('[data-news-clear-img]').forEach((btn) => {
      btn.onclick = (e) => { draftData.news[cat][Number(e.target.dataset.newsClearImg)].image = ''; renderAdminNewsForm(); };
    });
    wrap.querySelectorAll('[data-news-file]').forEach((fileInp) => {
      fileInp.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        draftData.news[cat][Number(e.target.dataset.newsFile)].image = await compressImageFile(file, 760, 0.7);
        renderAdminNewsForm();
      };
    });
  };

  const renderAdminKingForm = () => {
    const wrap = $('adminKingList');
    if (!wrap) return;
    wrap.innerHTML = '';

    if (!draftData.king.length) {
      wrap.innerHTML = `<div class="empty-state-card"><p>目前草稿尚無得獎名單，可點擊上方「🌐 抓取原網站」自動匯入，或按「＋ 新增名單」建立。</p></div>`;
      return;
    }

    draftData.king.forEach((it, idx) => {
      const hasImg = isValidContentImage(it.image);
      const card = document.createElement('div');
      card.className = 'admin-item-card';
      card.innerHTML = `
        <div class="admin-item-head">
          <strong class="admin-card-heading">#${idx + 1} ${escHtml(it.title || '得獎名單')}</strong>
          <button class="admin-del-btn pill-btn" type="button" data-king-del="${idx}">刪除</button>
        </div>
        <div class="admin-img-row">
          ${hasImg ? `<img class="admin-preview-img" src="${escAttr(normImg(it.image))}" alt="預覽" referrerPolicy="no-referrer" />` : ''}
          <label class="admin-upload-btn pill-btn">
            📷 選擇圖片
            <input type="file" accept="image/*" hidden data-king-file="${idx}" />
          </label>
          ${hasImg ? `<button class="admin-del-btn pill-btn" type="button" data-king-clear-img="${idx}">移除圖片</button>` : ''}
        </div>
        <div class="admin-grid-2">
          <label class="admin-label">屆數
            <select class="admin-input" data-king-field="edition" data-idx="${idx}">
              <option value="第二屆" ${it.edition === '第二屆' ? 'selected' : ''}>第二屆</option>
              <option value="第一屆" ${it.edition === '第一屆' ? 'selected' : ''}>第一屆</option>
            </select>
          </label>
          <label class="admin-label">類型
            <select class="admin-input" data-king-field="kingType" data-idx="${idx}">
              <option value="J-POP藝人" ${it.kingType === 'J-POP藝人' ? 'selected' : ''}>J-POP藝人</option>
              <option value="動漫角色" ${it.kingType === '動漫角色' ? 'selected' : ''}>動漫角色</option>
              <option value="動漫情侶" ${it.kingType === '動漫情侶' ? 'selected' : ''}>動漫情侶</option>
              <option value="動漫作品" ${it.kingType === '動漫作品' ? 'selected' : ''}>動漫作品</option>
              <option value="每日一首" ${it.kingType === '每日一首' ? 'selected' : ''}>每日一首（第二屆限定）</option>
            </select>
          </label>
        </div>
        <label class="admin-label">得獎標題
          <input class="admin-input" type="text" value="${escAttr(it.title || '')}" data-king-field="title" data-idx="${idx}" />
        </label>
        <label class="admin-label">得獎說明
          <textarea class="admin-textarea" data-king-field="text" data-idx="${idx}">${escHtml(it.text || '')}</textarea>
        </label>
        <label class="admin-label">圖片網址（支援 Google 雲端硬碟連結，留空則無圖）
          <input class="admin-input" type="text" placeholder="貼上圖片網址或雲端硬碟分享連結" value="${escAttr(hasImg ? it.image : '')}" data-king-field="image" data-idx="${idx}" />
        </label>
      `;
      wrap.appendChild(card);
      const imgInp = card.querySelector('[data-king-field="image"]');
      bindAdminLiveImagePreview(card, imgInp, () => draftData.king[idx]);
    });

    wrap.querySelectorAll('[data-king-field]').forEach((inp) => {
      if (inp.dataset.kingField === 'image') return;
      inp.oninput = inp.onchange = (e) => {
        const i = Number(e.target.dataset.idx);
        const f = e.target.dataset.kingField;
        draftData.king[i][f] = e.target.value;
        if (draftData.king[i].kingType === '每日一首') draftData.king[i].edition = '第二屆';
      };
    });
    wrap.querySelectorAll('[data-king-del]').forEach((btn) => {
      btn.onclick = (e) => { draftData.king.splice(Number(e.target.dataset.kingDel), 1); renderAdminKingForm(); };
    });
    wrap.querySelectorAll('[data-king-clear-img]').forEach((btn) => {
      btn.onclick = (e) => { draftData.king[Number(e.target.dataset.kingClearImg)].image = ''; renderAdminKingForm(); };
    });
    wrap.querySelectorAll('[data-king-file]').forEach((fileInp) => {
      fileInp.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        draftData.king[Number(e.target.dataset.kingFile)].image = await compressImageFile(file, 760, 0.7);
        renderAdminKingForm();
      };
    });
  };

  // 在「連結與工具」分頁動態加入 Google Apps Script 抓取網址欄位
  const ensureAppsScriptField = () => {
    const pullAllBtn = $('adminPullAllSitesBtn');
    if (!pullAllBtn || $('adminAppsScriptUrl')) return;
    const label = document.createElement('label');
    label.className = 'admin-label';
    label.style.marginBottom = '10px';
    label.innerHTML = `專屬 Google Apps Script 抓取網址（貼上後可完整抓回原網站所有圖片與文字）
      <input id="adminAppsScriptUrl" class="admin-input" type="url" placeholder="https://script.google.com/macros/s/.../exec" />`;
    pullAllBtn.parentElement.insertBefore(label, pullAllBtn);
    $('adminAppsScriptUrl').oninput = (e) => {
      const val = e.target.value.trim();
      if (draftData?.links) draftData.links.appsScriptUrl = val;
      try { localStorage.setItem(SCRIPT_URL_KEY, val); } catch (_) {}
    };
  };

  const openAdminEditor = (defaultTab = 'slides') => {
    if (!isAdmin) return;
    ensureAppsScriptField();
    const base = siteJson || {};
    draftData = JSON.parse(
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        links: {
          form: base.links?.form || cfg.links.supplementForm,
          officialSite: base.links?.officialSite || cfg.links.officialSite,
          instagram: base.links?.instagram || cfg.links.instagram,
          threads: base.links?.threads || cfg.links.threads,
          appsScriptUrl: base.links?.appsScriptUrl || getSavedScriptUrl(),
          anime: cfg.pages.news.anime.url,
          jpop: cfg.pages.news.jpop.url,
          about: cfg.pages.news.about.url,
          king: cfg.pages.king.url
        },
        slides: base.slides?.length === 4 ? base.slides : cfg.defaultSlides,
        news: {
          anime: base.news?.anime?.length ? base.news.anime : (newsCache.get('anime') || []),
          jpop: base.news?.jpop?.length ? base.news.jpop : (newsCache.get('jpop') || []),
          about: base.news?.about?.length ? base.news.about : (newsCache.get('about') || [])
        },
        king: base.king?.length ? base.king : kingItems
      })
    );

    if ($('adminLinkForm')) $('adminLinkForm').value = draftData.links.form;
    if ($('adminLinkSite')) $('adminLinkSite').value = draftData.links.officialSite;
    if ($('adminLinkIg')) $('adminLinkIg').value = draftData.links.instagram;
    if ($('adminLinkThreads')) $('adminLinkThreads').value = draftData.links.threads;
    if ($('adminAppsScriptUrl')) $('adminAppsScriptUrl').value = draftData.links.appsScriptUrl || '';

    renderAdminSlidesForm();
    renderAdminNewsForm();
    renderAdminKingForm();

    document.querySelectorAll('.admin-tab').forEach((t) => t.classList.toggle('active', t.dataset.adminTab === defaultTab));
    document.querySelectorAll('.admin-pane').forEach((p) => p.classList.toggle('active', p.id === `admin-pane-${defaultTab}`));

    if ($('adminSaveStatus')) $('adminSaveStatus').textContent = '';
    if ($('adminEditorModal')) $('adminEditorModal').style.display = 'flex';
  };

  const handleAdminPullOriginal = async (cats, triggerBtn) => {
    const statusEl = $('adminSaveStatus');
    const oldText = triggerBtn?.textContent || '';
    const scriptUrl = ($('adminAppsScriptUrl')?.value || getSavedScriptUrl()).trim();
    if (scriptUrl) {
      try { localStorage.setItem(SCRIPT_URL_KEY, scriptUrl); } catch (_) {}
      if (draftData?.links) draftData.links.appsScriptUrl = scriptUrl;
    }

    try {
      if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.textContent = '⏳ 抓取中...';
      }
      if (statusEl) {
        statusEl.textContent = scriptUrl
          ? '⏳ 正在透過 Google Apps Script 抓取原網站完整圖文...'
          : '⏳ 正在嘗試從原網站抓取資料...';
      }

      const pulled = await pullOriginalSiteContent(cats, scriptUrl);
      if (cats.includes('anime')) draftData.news.anime = pulled.anime;
      if (cats.includes('jpop')) draftData.news.jpop = pulled.jpop;
      if (cats.includes('about')) draftData.news.about = pulled.about;
      if (cats.includes('king')) draftData.king = pulled.king;

      renderAdminNewsForm();
      renderAdminKingForm();

      const withImgCount = [
        ...(pulled.anime || []),
        ...(pulled.jpop || []),
        ...(pulled.about || []),
        ...(pulled.king || [])
      ].filter((x) => isValidContentImage(x.image)).length;

      const totalCount =
        (pulled.anime?.length || 0) +
        (pulled.jpop?.length || 0) +
        (pulled.about?.length || 0) +
        (pulled.king?.length || 0);

      if (pulled.fetchedCount === 0 && totalCount === 0) {
        const warnMsg = '⚠️ 代理伺服器暫時忙碌，請貼入 Google Apps Script 網址後再按抓取。';
        if (statusEl) statusEl.textContent = warnMsg;
        if ($('firebaseStatusInfo')) $('firebaseStatusInfo').textContent = warnMsg;
      } else {
        const okMsg = `✅ 已抓回共 ${totalCount} 筆資料（含圖片 ${withImgCount} 筆；動漫 ${pulled.anime.length}、J-POP ${pulled.jpop.length}、關於日麥 ${pulled.about.length}、人氣王 ${pulled.king.length}），請按「儲存並發布全站」。`;
        if (statusEl) statusEl.textContent = okMsg;
        if ($('firebaseStatusInfo')) $('firebaseStatusInfo').textContent = okMsg;
      }
    } catch (err) {
      if (statusEl) statusEl.textContent = `❌ 抓取失敗：${err.message}`;
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = oldText;
      }
    }
  };

  if ($('adminPullNewsBtn')) {
    $('adminPullNewsBtn').onclick = () =>
      handleAdminPullOriginal([$('adminNewsCatSelect')?.value || 'anime'], $('adminPullNewsBtn'));
  }
  if ($('adminPullKingBtn')) {
    $('adminPullKingBtn').onclick = () =>
      handleAdminPullOriginal(['king'], $('adminPullKingBtn'));
  }
  if ($('adminPullAllSitesBtn')) {
    $('adminPullAllSitesBtn').onclick = () =>
      handleAdminPullOriginal(['anime', 'jpop', 'about', 'king'], $('adminPullAllSitesBtn'));
  }

  if ($('adminTriggerBtn')) {
    $('adminTriggerBtn').onclick = () => {
      if (isAdmin) return openAdminEditor('slides');
      if ($('loginStatusMsg')) $('loginStatusMsg').style.display = 'none';
      if ($('adminLoginEmail') && cfg.adminEmail && !cfg.adminEmail.includes('你的管理員信箱')) {
        $('adminLoginEmail').value = cfg.adminEmail;
      }
      if ($('adminLoginModal')) $('adminLoginModal').style.display = 'flex';
    };
  }
  if ($('closeLoginModalBtn')) $('closeLoginModalBtn').onclick = () => ($('adminLoginModal').style.display = 'none');
  if ($('closeEditorModalBtn')) $('closeEditorModalBtn').onclick = () => ($('adminEditorModal').style.display = 'none');
  if ($('adminQuickCarouselBtn')) $('adminQuickCarouselBtn').onclick = () => openAdminEditor('slides');
  if ($('adminQuickNewsBtn')) $('adminQuickNewsBtn').onclick = () => openAdminEditor('news');
  if ($('adminQuickKingBtn')) $('adminQuickKingBtn').onclick = () => openAdminEditor('king');

  document.querySelectorAll('.admin-tab').forEach((tab) => {
    tab.onclick = () => {
      const target = tab.dataset.adminTab;
      document.querySelectorAll('.admin-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.admin-pane').forEach((p) => p.classList.toggle('active', p.id === `admin-pane-${target}`));
    };
  });

  if ($('adminNewsCatSelect')) $('adminNewsCatSelect').onchange = renderAdminNewsForm;
  if ($('adminAddNewsBtn')) {
    $('adminAddNewsBtn').onclick = () => {
      const cat = $('adminNewsCatSelect').value;
      draftData.news[cat].unshift({ month: '最新情報', title: '', text: '', image: '', link: cfg.pages.news[cat].url });
      renderAdminNewsForm();
    };
  }
  if ($('adminAddKingBtn')) {
    $('adminAddKingBtn').onclick = () => {
      draftData.king.unshift({ edition: '第二屆', kingType: 'J-POP藝人', title: '', text: '', image: '', link: cfg.pages.king.url });
      renderAdminKingForm();
    };
  }
  if ($('adminExportJsonBtn')) {
    $('adminExportJsonBtn').onclick = () => {
      const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'site-data.json';
      a.click();
    };
  }

  const logoutAdmin = async () => {
    if (fbCtx.ready && fbCtx.auth) await fbCtx.fns.signOut(fbCtx.auth).catch(() => {});
    isAdmin = false;
    currentAdminUser = null;
    applyAdminUiState();
    if ($('adminEditorModal')) $('adminEditorModal').style.display = 'none';
    if ($('adminLoginModal')) $('adminLoginModal').style.display = 'none';
  };
  if ($('adminLogoutFromEditorBtn')) $('adminLogoutFromEditorBtn').onclick = logoutAdmin;

  if ($('firebaseLoginForm')) {
    $('firebaseLoginForm').onsubmit = async (e) => {
      e.preventDefault();
      const msgBox = $('loginStatusMsg');
      const submitBtn = $('adminLoginSubmitBtn');

      if (!fbCtx.ready || !fbCtx.auth) {
        msgBox.style.display = 'block';
        msgBox.textContent = fbCtx.error || 'Firebase 尚未設定或仍在連線中，請確認 js/config.js 已填入 firebaseConfig。';
        return;
      }

      const email = $('adminLoginEmail').value.trim();
      const password = $('adminLoginPassword').value;
      const targetEmail = (cfg.adminEmail || '').trim().toLowerCase();

      if (targetEmail && email.toLowerCase() !== targetEmail) {
        msgBox.style.display = 'block';
        msgBox.textContent = '❌ 此信箱非指定的管理員帳號。';
        return;
      }

      try {
        submitBtn.disabled = true;
        submitBtn.textContent = '驗證中...';
        msgBox.style.display = 'none';
        const cred = await fbCtx.fns.signInWithEmailAndPassword(fbCtx.auth, email, password);
        isAdmin = true;
        currentAdminUser = { email: cred.user.email, uid: cred.user.uid };
        applyAdminUiState();
        $('adminLoginModal').style.display = 'none';
        $('adminLoginPassword').value = '';
        openAdminEditor('slides');
      } catch (err) {
        msgBox.style.display = 'block';
        msgBox.textContent = `❌ 登入失敗：${err.message}`;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '登入管理員模式';
      }
    };
  }

  if ($('adminSavePublishBtn')) {
    $('adminSavePublishBtn').onclick = async () => {
      if (!isAdmin || !fbCtx.ready || !fbCtx.db) return;
      const statusEl = $('adminSaveStatus');
      const saveBtn = $('adminSavePublishBtn');

      draftData.links.form = $('adminLinkForm').value.trim() || cfg.links.supplementForm;
      draftData.links.officialSite = $('adminLinkSite').value.trim() || cfg.links.officialSite;
      draftData.links.instagram = $('adminLinkIg').value.trim() || cfg.links.instagram;
      draftData.links.threads = $('adminLinkThreads').value.trim() || cfg.links.threads;
      if ($('adminAppsScriptUrl')) {
        draftData.links.appsScriptUrl = $('adminAppsScriptUrl').value.trim();
      }
      draftData.updatedAt = new Date().toISOString();
      draftData.slides.forEach((s, i) => { s.order = i + 1; });

      ['anime', 'jpop', 'about'].forEach((k) => {
        draftData.news[k] = (draftData.news[k] || []).map((item) => ({
          ...item,
          image: isValidContentImage(item.image) ? normImg(item.image) : ''
        }));
      });
      draftData.king = (draftData.king || []).map((item) => ({
        ...item,
        image: isValidContentImage(item.image) ? normImg(item.image) : ''
      }));

      const byteSize = new Blob([JSON.stringify(draftData)]).size;
      if (byteSize > 980000) {
        statusEl.textContent = '⚠️ 圖片總容量超過免費資料庫 1MB 上限，請改用圖片網址或減少本機上傳張數';
        return;
      }

      try {
        saveBtn.disabled = true;
        statusEl.textContent = '⏳ 正在發布至 Firebase...';
        await fbCtx.fns.setDoc(fbCtx.fns.doc(fbCtx.db, 'siteContent', 'main'), draftData);
        dataBust = Date.now();
        applySiteContent(draftData, true);
        statusEl.textContent = '🎉 已成功發布！所有訪客已即時同步';
      } catch (err) {
        statusEl.textContent = `❌ 發布失敗：${err.message}`;
      } finally {
        saveBtn.disabled = false;
      }
    };
  }

  // ==================== 6. 背景非同步初始化 Firebase ====================
  (async () => {
    const hasValidFirebase =
      Boolean(cfg.firebaseConfig?.apiKey) &&
      !String(cfg.firebaseConfig.apiKey).includes('你的_API_KEY');

    if (!hasValidFirebase) {
      fbCtx.error = '尚未填入 Firebase 設定，請先更新 js/config.js 的 firebaseConfig 與 adminEmail。';
      return;
    }

    try {
      const [appMod, authMod, dbMod] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')
      ]);

      const fbApp = appMod.initializeApp(cfg.firebaseConfig);
      const auth = authMod.getAuth(fbApp);
      const db = dbMod.getFirestore(fbApp);
      fbCtx = {
        ready: true,
        auth,
        db,
        fns: { ...authMod, ...dbMod },
        error: ''
      };

      authMod.onAuthStateChanged(auth, async (user) => {
        const targetEmail = (cfg.adminEmail || '').trim().toLowerCase();
        const userEmail = (user?.email || '').trim().toLowerCase();
        if (user && targetEmail && userEmail === targetEmail) {
          isAdmin = true;
          currentAdminUser = { email: user.email, uid: user.uid };
          applyAdminUiState();
        } else {
          isAdmin = false;
          currentAdminUser = null;
          applyAdminUiState();
          if (user) await authMod.signOut(auth).catch(() => {});
        }
      });

      dbMod.onSnapshot(
        dbMod.doc(db, 'siteContent', 'main'),
        (snap) => {
          if (snap.exists()) applySiteContent(snap.data(), false);
        }
      );
    } catch (err) {
      fbCtx.error = `Firebase 連線失敗（請檢查網路連線）：${err.message}`;
    }
  })();

  navigator.serviceWorker?.register('./sw.js?v=27').catch(() => {});
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
