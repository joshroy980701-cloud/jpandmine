const bootApp = () => {
  const fallbackCfg = {
    baseUrl: 'https://sites.google.com/view/jpandmine/',
    fallbackLogo: './日麥商標.jpg',
    adminEmail: '',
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
  const CACHE_DATA_KEY = 'jpmine_firebase_cache_v39';
  const CACHE_TTL_MS = 20 * 60 * 1000;

  const newsCache = new Map();
  let kingItems = [];
  let slides = [...cfg.defaultSlides];
  let siteJson = null;
  let customCalendarEvents = { birthdayCalendarUrl: [], concertCalendarUrl: [] };
  let isAdmin = false;
  let currentAdminUser = null;
  let draftData = null;
  let dataBust = '';
  let activeNews = 'anime';
  let isPullingSite = false;
  let lastPullError = '';
  let toastTimer = null;

  let fbCtx = { ready: false, auth: null, db: null, fns: null, error: '' };
  let firebaseInitPromise = null;

  const runWhenIdle = (fn, timeout = 1200) => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => fn(), { timeout });
    } else {
      setTimeout(fn, Math.min(timeout, 600));
    }
  };

  const escAttr = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escHtml = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const showToast = (msg, duration = 2600) => {
    if (!msg) return;
    let el = document.querySelector('.jp-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'jp-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  };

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

  const fixSocialIconFallback = () => {
    const igImg = $('btnInstagram')?.querySelector('img');
    if (igImg) {
      igImg.onerror = () => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', '#e1306c');
        svg.setAttribute('stroke-width', '2.2');
        svg.innerHTML = '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="#e1306c" stroke="none"/>';
        igImg.replaceWith(svg);
      };
      if (igImg.complete && igImg.naturalWidth === 0) igImg.onerror();
    }
  };
  fixSocialIconFallback();

  const bindLinks = (links = {}) => {
    if ($('btnFormLink')) $('btnFormLink').href = links.form || cfg.links.supplementForm;
    if ($('btnSiteLink')) $('btnSiteLink').href = links.officialSite || cfg.links.officialSite;
    if ($('btnInstagram')) $('btnInstagram').href = links.instagram || cfg.links.instagram;
    if ($('btnThreads')) $('btnThreads').href = links.threads || cfg.links.threads;
    if (links.anime) cfg.pages.news.anime.url = links.anime;
    if (links.jpop) cfg.pages.news.jpop.url = links.jpop;
    if (links.about) cfg.pages.news.about.url = links.about;
    if (links.king) cfg.pages.king.url = links.king;
  };
  bindLinks();

  const makeImg = (raw, alt, eager = false, highPriority = false) => {
    let src = normImg(raw) || cfg.fallbackLogo;
    if (src.startsWith('./data/')) {
      src = dataBust ? `${src}?v=39&t=${dataBust}` : `${src}?v=39`;
    }
    const img = Object.assign(document.createElement('img'), {
      src,
      alt: alt || '日麥共同娛樂',
      loading: eager ? 'eager' : 'lazy',
      decoding: 'async',
      referrerPolicy: 'no-referrer'
    });
    if (highPriority) img.fetchPriority = 'high';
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

  const fetchViaJinaReader = async (targetUrl) => {
    try {
      const res = await fetch(`https://r.jina.ai/${targetUrl}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(14000)
      });
      if (!res.ok) return '';
      const text = await res.text();
      if (!text || text.length < 120) return '';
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

  // 多通道並行競速抓取（縮短至 7 秒內回傳，並偵測 404 未公開狀態）
  const fetchExternalResource = async (targetUrl, validator) => {
    let sawNotFound = false;

    const tasks = [
      (async () => {
        const r = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(7500)
        });
        if (!r.ok) throw new Error('err');
        const json = await r.json();
        if (json?.status?.http_code === 404) sawNotFound = true;
        const txt = json?.contents || '';
        if (!validator(txt)) throw new Error('invalid');
        return txt;
      })(),
      (async () => {
        const r = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(7500)
        });
        if (r.status === 404) sawNotFound = true;
        if (!r.ok) throw new Error('err');
        const txt = await r.text();
        if (!validator(txt)) throw new Error('invalid');
        return txt;
      })(),
      (async () => {
        const r = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(7500)
        });
        if (r.status === 404) sawNotFound = true;
        if (!r.ok) throw new Error('err');
        const txt = await r.text();
        if (!validator(txt)) throw new Error('invalid');
        return txt;
      })(),
      (async () => {
        const txt = await fetchViaJinaReader(targetUrl);
        if (txt.includes('404') && txt.includes('Not Found')) sawNotFound = true;
        if (!validator(txt)) throw new Error('invalid');
        return txt;
      })()
    ];

    try {
      const text = await Promise.any(tasks);
      return { text, notFound: false };
    } catch (_) {
      return { text: '', notFound: sawNotFound };
    }
  };

  const fetchHtmlViaProxy = async (targetUrl) => {
    const res = await fetchExternalResource(targetUrl, (html) => html.length > 500 && html.includes('<'));
    return res.text;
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
      const res = await fetch('./data/site-data.json', {
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) return await res.json();
    } catch (_) {}
    return null;
  };

  const pullOriginalSiteContent = async (categories = ['anime', 'jpop', 'about', 'king']) => {
    const out = {
      anime: newsCache.get('anime') || [],
      jpop: newsCache.get('jpop') || [],
      about: newsCache.get('about') || [],
      king: kingItems || [],
      fetchedCount: 0
    };
    lastPullError = '';

    const repoBackup = await fetchLocalRepoJson();

    await Promise.all(
      categories.map(async (cat) => {
        const isKing = cat === 'king';
        const url = isKing ? cfg.pages.king.url : cfg.pages.news[cat]?.url;
        if (!url) return;

        let parsed = [];
        const md = await fetchViaJinaReader(url);
        parsed = parseJinaMarkdown(md, cat, url);

        if (!parsed.length) {
          const html = await fetchHtmlViaProxy(url);
          parsed = parseGoogleSitesHtml(html, cat, url);
        }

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
      })
    );

    if (out.fetchedCount === 0) {
      lastPullError = '代理伺服器暫時忙碌，請點擊右上角「↻」重試，或於管理員後台直接新增文章與圖片。';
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
  const vp = $('carouselViewport');
  let curIdx = 0;
  let autoTimer = null;

  const updateCaption = (i) => {
    const item = slides[i] || slides[0];
    if ($('captionTag')) $('captionTag').textContent = item.tag;
    if ($('captionTitle')) $('captionTitle').textContent = item.title;
    if ($('captionDesc')) $('captionDesc').textContent = item.description;
  };

  const goTo = (i) => {
    if (!slides.length) return;
    curIdx = (i + slides.length) % slides.length;
    if (track) {
      track.style.transform = `translate3d(-${curIdx * 100}%, 0, 0)`;
    }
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
    curIdx = 0;
    track.style.transition = 'none';
    track.style.transform = 'translate3d(0, 0, 0)';
    void track.offsetWidth;
    track.style.transition = '';

    const deferredImgs = [];
    slides.forEach((s, i) => {
      const slide = document.createElement('div');
      slide.className = 'carousel-slide';
      const isFirst = i === 0;
      const img = makeImg(s.image, s.title, isFirst, isFirst);
      if (isFirst) img.decode?.().catch(() => {});
      else deferredImgs.push(img);
      slide.appendChild(img);
      track.appendChild(slide);

      const dot = Object.assign(document.createElement('button'), {
        className: `carousel-dot ${isFirst ? 'active' : ''}`,
        ariaLabel: `第 ${i + 1} 張`
      });
      dot.onclick = () => {
        goTo(i);
        startAuto();
      };
      dotsWrap.appendChild(dot);
    });

    if (deferredImgs.length) {
      setTimeout(() => {
        deferredImgs.forEach((img) => {
          img.loading = 'eager';
          img.decode?.().catch(() => {});
        });
      }, 800);
    }

    updateCaption(0);
    startAuto();
  };

  if ($('carouselPrev')) $('carouselPrev').onclick = () => { goTo(curIdx - 1); startAuto(); };
  if ($('carouselNext')) $('carouselNext').onclick = () => { goTo(curIdx + 1); startAuto(); };

  let touchStartX = 0;
  let touchStartY = 0;
  let isHorizontalSwipe = false;
  let dragRafId = null;
  let latestDragPct = 0;

  if (vp && track) {
    vp.addEventListener('touchstart', (e) => {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      isHorizontalSwipe = false;
      clearInterval(autoTimer);
    }, { passive: true });

    vp.addEventListener('touchmove', (e) => {
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (!isHorizontalSwipe) {
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) {
          isHorizontalSwipe = true;
          track.style.transition = 'none';
        } else {
          return;
        }
      }
      const width = vp.clientWidth || 360;
      latestDragPct = curIdx * 100 - (dx / width) * 100;
      if (!dragRafId) {
        dragRafId = requestAnimationFrame(() => {
          track.style.transform = `translate3d(-${latestDragPct}%, 0, 0)`;
          dragRafId = null;
        });
      }
    }, { passive: true });

    const finishSwipe = (e) => {
      if (dragRafId) {
        cancelAnimationFrame(dragRafId);
        dragRafId = null;
      }
      track.style.transition = '';
      if (isHorizontalSwipe) {
        const endX = e.changedTouches?.[0]?.clientX ?? touchStartX;
        const dx = endX - touchStartX;
        if (dx < -36) goTo(curIdx + 1);
        else if (dx > 36) goTo(curIdx - 1);
        else goTo(curIdx);
      }
      isHorizontalSwipe = false;
      startAuto();
    };

    vp.addEventListener('touchend', finishSwipe, { passive: true });
    vp.addEventListener('touchcancel', finishSwipe, { passive: true });
  }

  // ==================== 3. 原生 Google 日曆（.ics 並行解析＋Firebase 自訂行程） ====================
  const pad2 = (n) => String(n).padStart(2, '0');
  const toDateStr = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;

  const unescapeIcsText = (s = '') =>
    String(s)
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim();

  const parseIcsDateTime = (rawVal = '') => {
    const val = rawVal.trim();
    const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
    if (!m) return null;
    let y = Number(m[1]);
    let mo = Number(m[2]);
    let d = Number(m[3]);
    const hasTime = Boolean(m[4]);
    let hh = hasTime ? Number(m[4]) : 0;
    let mm = hasTime ? Number(m[5]) : 0;
    const isUtc = m[7] === 'Z';

    if (hasTime && isUtc) {
      const dt = new Date(Date.UTC(y, mo - 1, d, hh + 8, mm, 0));
      y = dt.getUTCFullYear();
      mo = dt.getUTCMonth() + 1;
      d = dt.getUTCDate();
      hh = dt.getUTCHours();
      mm = dt.getUTCMinutes();
    }

    return {
      y,
      m: mo,
      d,
      dateStr: toDateStr(y, mo, d),
      isAllDay: !hasTime,
      timeStr: hasTime ? `${pad2(hh)}:${pad2(mm)}` : '全天'
    };
  };

  const expandCustomCalendarEvents = (list = []) => {
    const nowYear = new Date().getFullYear();
    const out = [];
    for (const item of list) {
      if (!item?.dateStr || !item?.title) continue;
      const parts = String(item.dateStr).split('-').map(Number);
      if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) continue;
      const base = {
        title: item.title,
        desc: item.desc || '',
        location: item.location || '',
        timeStr: item.timeStr || '全天'
      };
      if (item.yearly) {
        for (let yr = nowYear - 1; yr <= nowYear + 1; yr++) {
          out.push({ ...base, dateStr: toDateStr(yr, parts[1], parts[2]) });
        }
      } else {
        out.push({ ...base, dateStr: toDateStr(parts[0], parts[1], parts[2]) });
      }
    }
    return out;
  };

  const parseIcsEvents = (icsText = '') => {
    if (!icsText || !icsText.includes('BEGIN:VCALENDAR')) return [];
    const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
    const lines = unfolded.split(/\r?\n/);
    const nowYear = new Date().getFullYear();
    const events = [];
    let ev = null;

    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') {
        ev = { summary: '', description: '', location: '', dtstart: '', dtend: '', rrule: '' };
        continue;
      }
      if (line === 'END:VEVENT') {
        if (ev && ev.dtstart && ev.summary) {
          const start = parseIcsDateTime(ev.dtstart);
          if (start) {
            const baseItem = {
              title: unescapeIcsText(ev.summary),
              desc: unescapeIcsText(ev.description),
              location: unescapeIcsText(ev.location),
              isAllDay: start.isAllDay,
              timeStr: start.timeStr
            };

            if (ev.rrule && ev.rrule.includes('FREQ=YEARLY')) {
              const untilMatch = ev.rrule.match(/UNTIL=(\d{8})/);
              const untilStr = untilMatch
                ? `${untilMatch[1].slice(0, 4)}-${untilMatch[1].slice(4, 6)}-${untilMatch[1].slice(6, 8)}`
                : '9999-12-31';
              for (let yr = nowYear - 1; yr <= nowYear + 1; yr++) {
                if (yr < start.y) continue;
                const dStr = toDateStr(yr, start.m, start.d);
                if (dStr <= untilStr) {
                  events.push({ ...baseItem, dateStr: dStr });
                }
              }
            } else if (ev.rrule && ev.rrule.includes('FREQ=MONTHLY')) {
              const untilMatch = ev.rrule.match(/UNTIL=(\d{8})/);
              const untilStr = untilMatch
                ? `${untilMatch[1].slice(0, 4)}-${untilMatch[1].slice(4, 6)}-${untilMatch[1].slice(6, 8)}`
                : '9999-12-31';
              for (let offset = -6; offset <= 12; offset++) {
                const dt = new Date(nowYear, new Date().getMonth() + offset, start.d);
                const dStr = toDateStr(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
                if (dStr >= start.dateStr && dStr <= untilStr) {
                  events.push({ ...baseItem, dateStr: dStr });
                }
              }
            } else {
              events.push({ ...baseItem, dateStr: start.dateStr });
            }
          }
        }
        ev = null;
        continue;
      }
      if (!ev) continue;

      const colonIdx = line.indexOf(':');
      if (colonIdx < 0) continue;
      const propKey = line.slice(0, colonIdx).split(';')[0].toUpperCase();
      const propVal = line.slice(colonIdx + 1);

      if (propKey === 'SUMMARY') ev.summary = propVal;
      else if (propKey === 'DESCRIPTION') ev.description = propVal;
      else if (propKey === 'LOCATION') ev.location = propVal;
      else if (propKey === 'DTSTART') ev.dtstart = propVal;
      else if (propKey === 'DTEND') ev.dtend = propVal;
      else if (propKey === 'RRULE') ev.rrule = propVal;
    }

    return events.sort((a, b) => a.dateStr.localeCompare(b.dateStr) || a.timeStr.localeCompare(b.timeStr));
  };

  const mergeCalendarEvents = (icsList = [], customList = []) => {
    const merged = [...icsList, ...expandCustomCalendarEvents(customList)];
    const seen = new Set();
    return merged
      .filter((ev) => {
        const key = `${ev.dateStr}|${ev.title}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.dateStr.localeCompare(b.dateStr) || a.timeStr.localeCompare(b.timeStr));
  };

  const renderNativeCalendarWidget = (box, calKey, calUrl, title, rawIcsEvents, statusState = 'ready') => {
    const events = mergeCalendarEvents(rawIcsEvents, customCalendarEvents[calKey] || []);
    const today = new Date();
    const todayStr = toDateStr(today.getFullYear(), today.getMonth() + 1, today.getDate());

    if (!box._calState) {
      box._calState = {
        year: today.getFullYear(),
        month: today.getMonth() + 1,
        selectedDate: ''
      };
    }

    const st = box._calState;
    const monthPrefix = `${st.year}-${pad2(st.month)}`;
    const monthEvents = events.filter((e) => e.dateStr.startsWith(monthPrefix));
    const eventDaysSet = new Set(events.filter((e) => e.dateStr.startsWith(monthPrefix)).map((e) => e.dateStr));

    const firstWeekday = new Date(st.year, st.month - 1, 1).getDay();
    const daysInMonth = new Date(st.year, st.month, 0).getDate();

    let cellsHtml = '';
    for (let i = 0; i < firstWeekday; i++) {
      cellsHtml += `<div class="jp-cal-day is-empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = toDateStr(st.year, st.month, d);
      const hasEv = eventDaysSet.has(dStr);
      const isToday = dStr === todayStr;
      const isSel = st.selectedDate === dStr;
      cellsHtml += `<button type="button" class="jp-cal-day ${hasEv ? 'has-event' : ''} ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}" data-cal-day="${dStr}"><span>${d}</span>${hasEv ? '<span class="jp-cal-dot"></span>' : ''}</button>`;
    }

    let visibleEvents = st.selectedDate
      ? monthEvents.filter((e) => e.dateStr === st.selectedDate)
      : monthEvents;
    let showingAllFallback = false;

    if (!st.selectedDate && visibleEvents.length === 0 && events.length > 0) {
      const upcoming = events.filter((e) => e.dateStr >= todayStr);
      visibleEvents = upcoming.length ? upcoming.slice(0, 12) : events.slice(-12);
      showingAllFallback = true;
    }

    let listHtml = '';
    if (statusState === 'loading' && !events.length) {
      listHtml = `<div class="jp-cal-empty-msg">⏳ 正在同步「${escHtml(title || 'Google 日曆')}」行程...</div>`;
    } else if (visibleEvents.length) {
      listHtml = visibleEvents
        .map(
          (ev) => `
          <div class="jp-cal-event-item">
            <div class="jp-cal-event-date">📅 ${escHtml(ev.dateStr)} ・ ${escHtml(ev.timeStr)}${ev.location ? ` ・ 📍${escHtml(ev.location)}` : ''}</div>
            <div class="jp-cal-event-title">${escHtml(ev.title)}</div>
            ${ev.desc ? `<div class="jp-cal-event-desc">${escHtml(ev.desc)}</div>` : ''}
          </div>`
        )
        .join('');
    } else if (statusState === 'not_public' && !events.length) {
      listHtml = `<div class="jp-cal-empty-msg">⚠️ Google 日曆尚未設為「公開」，App 無法自動讀取；請至 Google 日曆設定開啟公開權限，或點擊右下角開啟原日曆。</div>`;
    } else if (statusState === 'error' && !events.length) {
      listHtml = `<div class="jp-cal-empty-msg">⚠️ 暫時無法連線同步，請點左下角「↻ 重新整理」或右下角開啟 Google 日曆。</div>`;
    } else {
      listHtml = `<div class="jp-cal-empty-msg">${st.selectedDate ? `${escHtml(st.selectedDate)} 無排定行程` : `${st.year}年${st.month}月尚無排定行程`}</div>`;
    }

    const barTitle = st.selectedDate
      ? `📌 ${escHtml(st.selectedDate)} 行程`
      : showingAllFallback
        ? `📋 ${st.year}年${st.month}月無行程（顯示近期活動）`
        : `📋 ${st.month}月行程（共 ${monthEvents.length} 項）`;

    const agendaUrl = calUrl.includes('mode=') ? calUrl : `${calUrl}&mode=AGENDA`;

    box.innerHTML = `
      <div class="jp-cal-widget">
        <div class="jp-cal-header">
          <span class="jp-cal-month-title">${st.year} 年 ${st.month} 月</span>
          <div class="jp-cal-nav-group">
            <button type="button" class="jp-cal-nav-btn" data-cal-act="prev">◀ 上月</button>
            <button type="button" class="jp-cal-nav-btn" data-cal-act="today">今天</button>
            <button type="button" class="jp-cal-nav-btn" data-cal-act="next">下月 ▶</button>
          </div>
        </div>
        <div class="jp-cal-weekdays">
          <span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span>
        </div>
        <div class="jp-cal-days">${cellsHtml}</div>
        <div class="jp-cal-events">
          <div class="jp-cal-events-bar">
            <span>${barTitle}</span>
            ${st.selectedDate ? `<button type="button" class="jp-cal-nav-btn" data-cal-act="clear-day">顯示整月</button>` : ''}
          </div>
          ${listHtml}
        </div>
        <div class="jp-cal-footer">
          <button type="button" class="jp-cal-nav-btn" data-cal-act="reload">↻ 重新整理</button>
          <a class="jp-cal-nav-btn" href="${escAttr(agendaUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">📅 開啟 Google 日曆 ↗</a>
        </div>
      </div>
    `;

    box.querySelector('[data-cal-act="prev"]')?.addEventListener('click', () => {
      st.selectedDate = '';
      if (st.month === 1) { st.year -= 1; st.month = 12; }
      else st.month -= 1;
      renderNativeCalendarWidget(box, calKey, calUrl, title, rawIcsEvents, statusState);
    });

    box.querySelector('[data-cal-act="next"]')?.addEventListener('click', () => {
      st.selectedDate = '';
      if (st.month === 12) { st.year += 1; st.month = 1; }
      else st.month += 1;
      renderNativeCalendarWidget(box, calKey, calUrl, title, rawIcsEvents, statusState);
    });

    box.querySelector('[data-cal-act="today"]')?.addEventListener('click', () => {
      const now = new Date();
      st.year = now.getFullYear();
      st.month = now.getMonth() + 1;
      st.selectedDate = '';
      renderNativeCalendarWidget(box, calKey, calUrl, title, rawIcsEvents, statusState);
    });

    box.querySelector('[data-cal-act="clear-day"]')?.addEventListener('click', () => {
      st.selectedDate = '';
      renderNativeCalendarWidget(box, calKey, calUrl, title, rawIcsEvents, statusState);
    });

    box.querySelector('[data-cal-act="reload"]')?.addEventListener('click', () => {
      box.dataset.loaded = '';
      mountNativeCalendar(box);
    });

    box.querySelectorAll('[data-cal-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clicked = btn.dataset.calDay;
        st.selectedDate = st.selectedDate === clicked ? '' : clicked;
        renderNativeCalendarWidget(box, calKey, calUrl, title, rawIcsEvents, statusState);
      });
    });
  };

  const fetchCalendarIcsByKey = async (calKey) => {
    const calUrl = cfg.calendars[calKey];
    if (!calUrl) return { events: [], status: 'error' };
    let calSrc = '';
    try {
      calSrc = new URL(calUrl).searchParams.get('src') || '';
    } catch (_) {}
    if (!calSrc) return { events: [], status: 'error' };

    const icsUrl = `https://calendar.google.com/calendar/ical/${encodeURIComponent(calSrc)}/public/basic.ics`;
    const { text, notFound } = await fetchExternalResource(icsUrl, (t) => t.includes('BEGIN:VCALENDAR'));
    if (text) {
      return { events: parseIcsEvents(text), status: 'ready' };
    }
    return { events: [], status: notFound ? 'not_public' : 'error' };
  };

  const mountNativeCalendar = async (box) => {
    if (!box || box.dataset.loaded) return;
    const calKey = box.dataset.calendarKey;
    const calUrl = cfg.calendars[calKey];
    const title = box.dataset.title || 'Google 日曆';
    if (!calUrl) return;

    box.dataset.loaded = '1';
    const calCacheKey = `jpmine_cal_ics_v39_${calKey}`;
    let cachedEvents = [];
    try {
      const saved = JSON.parse(localStorage.getItem(calCacheKey) || 'null');
      if (Array.isArray(saved?.events)) cachedEvents = saved.events;
    } catch (_) {}

    box._rawIcsEvents = cachedEvents;
    renderNativeCalendarWidget(box, calKey, calUrl, title, cachedEvents, 'loading');

    const { events, status } = await fetchCalendarIcsByKey(calKey);
    if (events.length || status === 'ready') {
      box._rawIcsEvents = events;
      try {
        localStorage.setItem(calCacheKey, JSON.stringify({ events, updatedAt: Date.now() }));
      } catch (_) {}
      renderNativeCalendarWidget(box, calKey, calUrl, title, events, 'ready');
    } else {
      renderNativeCalendarWidget(
        box,
        calKey,
        calUrl,
        title,
        cachedEvents,
        cachedEvents.length ? 'ready' : status
      );
    }
  };

  const refreshAllCalendarWidgets = () => {
    document.querySelectorAll('.lazy-frame').forEach((box) => {
      const calKey = box.dataset.calendarKey;
      const calUrl = cfg.calendars[calKey];
      const title = box.dataset.title || 'Google 日曆';
      if (calUrl) {
        renderNativeCalendarWidget(box, calKey, calUrl, title, box._rawIcsEvents || [], 'ready');
      }
    });
  };

  document.querySelectorAll('.lazy-frame').forEach(mountNativeCalendar);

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
      pane.innerHTML = `<div class="skeleton-loader"><span>正在同步「${escHtml(cfg.pages.news[key].label)}」...</span></div>`;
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
    let staggerIdx = 0;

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
        card.style.setProperty('--stagger-idx', Math.min(staggerIdx++, 8));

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
      pane.innerHTML = `<div class="skeleton-loader"><span>正在同步得獎名單...</span></div>`;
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
    list.forEach((it, idx) => {
      const card = document.createElement('article');
      card.className = 'king-award-card';
      card.style.setProperty('--stagger-idx', Math.min(idx, 8));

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
    try {
      localStorage.setItem(CACHE_DATA_KEY, JSON.stringify({ ...data, _cachedAt: Date.now() }));
    } catch (_) {}

    bindLinks(data.links);
    renderCarousel(data.slides?.length ? data.slides : cfg.defaultSlides);

    if (data.calendarEvents) {
      customCalendarEvents = {
        birthdayCalendarUrl: Array.isArray(data.calendarEvents.birthdayCalendarUrl)
          ? data.calendarEvents.birthdayCalendarUrl
          : [],
        concertCalendarUrl: Array.isArray(data.calendarEvents.concertCalendarUrl)
          ? data.calendarEvents.concertCalendarUrl
          : []
      };
      refreshAllCalendarWidgets();
    }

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
        calendarEvents: siteJson?.calendarEvents || customCalendarEvents,
        news: {
          anime: pulled.anime.length ? pulled.anime : (newsCache.get('anime') || []),
          jpop: pulled.jpop.length ? pulled.jpop : (newsCache.get('jpop') || []),
          about: pulled.about.length ? pulled.about : (newsCache.get('about') || [])
        },
        king: pulled.king.length ? pulled.king : kingItems
      };
      isPullingSite = false;
      applySiteContent(merged, false);
      if (force) showToast(pulled.fetchedCount > 0 ? '✨ 已同步最新內容' : '⚠️ 代理忙碌中，顯示目前快取內容');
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

  let isCacheFresh = false;
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_DATA_KEY) || 'null');
    if (cached) {
      isCacheFresh = Boolean(cached._cachedAt && Date.now() - cached._cachedAt < CACHE_TTL_MS);
      applySiteContent(cached, false);
    } else {
      renderCarousel(cfg.defaultSlides);
    }
  } catch (_) {
    renderCarousel(cfg.defaultSlides);
  }

  if (!isCacheFresh) {
    runWhenIdle(() => autoSyncFromOriginalSite(false, ['anime', 'king', 'jpop', 'about']), 2500);
  }

  // ==================== 5. 管理員介面與日曆後台管理 ====================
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

  const compressImageFile = (file, maxWidth = 800, quality = 0.68) =>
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
        warnEl.textContent = '⚠️ 此網址無法載入圖片（請確認複製的是「圖片位址」或「Google 雲端硬碟分享連結」，而非網頁網址）。';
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
      const previewSrc = s.image.startsWith('./data/')
        ? (dataBust ? `${s.image}?v=39&t=${dataBust}` : `${s.image}?v=39`)
        : s.image;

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
        showToast('📷 已套用壓縮圖片');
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
          <label class="admin-label">圖片網址（支援原網頁複製圖片位址或 Google 雲端硬碟連結）
            <input class="admin-input" type="text" placeholder="貼上圖片位址或雲端硬碟連結（留空則無圖）" value="${escAttr(hasImg ? it.image : '')}" data-news-field="image" data-idx="${idx}" />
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
        draftData.news[cat][Number(e.target.dataset.newsFile)].image = await compressImageFile(file, 720, 0.68);
        renderAdminNewsForm();
        showToast('📷 已套用文章封面圖');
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
        <label class="admin-label">圖片網址（支援原網頁複製圖片位址或 Google 雲端硬碟連結）
          <input class="admin-input" type="text" placeholder="貼上圖片位址或雲端硬碟連結（留空則無圖）" value="${escAttr(hasImg ? it.image : '')}" data-king-field="image" data-idx="${idx}" />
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
        draftData.king[Number(e.target.dataset.kingFile)].image = await compressImageFile(file, 720, 0.68);
        renderAdminKingForm();
        showToast('📷 已套用得獎名單圖片');
      };
    });
  };

  let activeAdminCalKey = 'birthdayCalendarUrl';

  const renderAdminCalendarForm = () => {
    const wrap = $('admin-pane-calendar');
    if (!wrap) return;
    if (!draftData.calendarEvents) {
      draftData.calendarEvents = { birthdayCalendarUrl: [], concertCalendarUrl: [] };
    }
    const list = draftData.calendarEvents[activeAdminCalKey] || [];

    wrap.innerHTML = `
      <div class="admin-item-card" style="margin-bottom:10px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <select id="adminCalSelect" class="admin-input" style="max-width:210px;">
            <option value="birthdayCalendarUrl" ${activeAdminCalKey === 'birthdayCalendarUrl' ? 'selected' : ''}>🎂 角色／藝人誕生日曆</option>
            <option value="concertCalendarUrl" ${activeAdminCalKey === 'concertCalendarUrl' ? 'selected' : ''}>🎤 演唱會／活動日曆</option>
          </select>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="adminSyncCalIcsBtn" type="button" class="admin-upload-btn pill-btn">🔄 抓取公開日曆</button>
            <button id="adminAddCalEventBtn" type="button" class="admin-upload-btn pill-btn">＋ 新增行程</button>
          </div>
        </div>
        <p style="margin:6px 0 0;font-size:12px;color:#666;">新增後按下方「儲存並發布全站」，即使 Google 日曆未設公開，AppMint 訪客也能立即看到行程。</p>
      </div>
      <div id="adminCalListWrap"></div>
    `;

    const listWrap = $('adminCalListWrap');
    if (!list.length) {
      listWrap.innerHTML = `<div class="empty-state-card"><p>目前此日曆尚無自訂行程，可點「🔄 抓取公開日曆」或「＋ 新增行程」。</p></div>`;
    } else {
      list.forEach((ev, idx) => {
        const card = document.createElement('div');
        card.className = 'admin-item-card';
        card.innerHTML = `
          <div class="admin-item-head">
            <strong class="admin-card-heading">#${idx + 1} ${escHtml(ev.title || '新行程')}</strong>
            <button class="admin-del-btn pill-btn" type="button" data-cal-del="${idx}">刪除</button>
          </div>
          <div class="admin-grid-2">
            <label class="admin-label">日期（YYYY-MM-DD）
              <input class="admin-input" type="date" value="${escAttr(ev.dateStr || '')}" data-cal-field="dateStr" data-idx="${idx}" />
            </label>
            <label class="admin-label">時間（例：全天 或 19:00）
              <input class="admin-input" type="text" value="${escAttr(ev.timeStr || '全天')}" data-cal-field="timeStr" data-idx="${idx}" />
            </label>
          </div>
          <label class="admin-label">活動／壽星名稱
            <input class="admin-input" type="text" value="${escAttr(ev.title || '')}" data-cal-field="title" data-idx="${idx}" />
          </label>
          <label class="admin-label">備註說明（選填）
            <input class="admin-input" type="text" value="${escAttr(ev.desc || '')}" data-cal-field="desc" data-idx="${idx}" />
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-top:4px;cursor:pointer;">
            <input type="checkbox" ${ev.yearly ? 'checked' : ''} data-cal-yearly="${idx}" /> 每年同月同日重複（適合生日）
          </label>
        `;
        listWrap.appendChild(card);
      });
    }

    $('adminCalSelect').onchange = (e) => {
      activeAdminCalKey = e.target.value;
      renderAdminCalendarForm();
    };

    $('adminAddCalEventBtn').onclick = () => {
      const now = new Date();
      const todayStr = toDateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());
      draftData.calendarEvents[activeAdminCalKey].unshift({
        dateStr: todayStr,
        timeStr: '全天',
        title: '',
        desc: '',
        yearly: activeAdminCalKey === 'birthdayCalendarUrl'
      });
      renderAdminCalendarForm();
    };

    $('adminSyncCalIcsBtn').onclick = async () => {
      const btn = $('adminSyncCalIcsBtn');
      btn.disabled = true;
      btn.textContent = '⏳ 抓取中...';
      const { events, status } = await fetchCalendarIcsByKey(activeAdminCalKey);
      btn.disabled = false;
      btn.textContent = '🔄 抓取公開日曆';
      if (events.length) {
        const uniqueMap = new Map();
        events.forEach((e) => {
          const mmdd = e.dateStr.slice(5);
          const k = activeAdminCalKey === 'birthdayCalendarUrl' ? `${mmdd}|${e.title}` : `${e.dateStr}|${e.title}`;
          if (!uniqueMap.has(k)) {
            uniqueMap.set(k, {
              dateStr: e.dateStr,
              timeStr: e.timeStr,
              title: e.title,
              desc: e.desc || '',
              yearly: activeAdminCalKey === 'birthdayCalendarUrl'
            });
          }
        });
        draftData.calendarEvents[activeAdminCalKey] = [...uniqueMap.values()];
        renderAdminCalendarForm();
        showToast(`✅ 已匯入 ${uniqueMap.size} 筆日曆行程`);
      } else {
        showToast(status === 'not_public' ? '⚠️ 此 Google 日曆尚未設為公開' : '⚠️ 未抓到公開行程，可手動新增');
      }
    };

    listWrap.querySelectorAll('[data-cal-field]').forEach((inp) => {
      inp.oninput = (e) => {
        draftData.calendarEvents[activeAdminCalKey][Number(e.target.dataset.idx)][e.target.dataset.calField] = e.target.value;
      };
    });
    listWrap.querySelectorAll('[data-cal-yearly]').forEach((chk) => {
      chk.onchange = (e) => {
        draftData.calendarEvents[activeAdminCalKey][Number(e.target.dataset.calYearly)].yearly = e.target.checked;
      };
    });
    listWrap.querySelectorAll('[data-cal-del]').forEach((btn) => {
      btn.onclick = (e) => {
        draftData.calendarEvents[activeAdminCalKey].splice(Number(e.target.dataset.calDel), 1);
        renderAdminCalendarForm();
      };
    });
  };

  const ensureAdminCalendarTab = () => {
    const tabsBar = document.querySelector('.admin-tabs');
    const panesParent = $('admin-pane-slides')?.parentElement;
    if (!tabsBar || !panesParent || $('admin-pane-calendar')) return;

    const calTabBtn = document.createElement('button');
    calTabBtn.type = 'button';
    calTabBtn.className = 'admin-tab';
    calTabBtn.dataset.adminTab = 'calendar';
    calTabBtn.textContent = '📅 日曆';
    tabsBar.appendChild(calTabBtn);

    const calPane = document.createElement('div');
    calPane.id = 'admin-pane-calendar';
    calPane.className = 'admin-pane';
    panesParent.appendChild(calPane);

    document.querySelectorAll('.admin-tab').forEach((tab) => {
      tab.onclick = () => {
        const target = tab.dataset.adminTab;
        document.querySelectorAll('.admin-tab').forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.admin-pane').forEach((p) => p.classList.toggle('active', p.id === `admin-pane-${target}`));
      };
    });
  };

  const openAdminEditor = (defaultTab = 'slides') => {
    if (!isAdmin) return;
    ensureAdminCalendarTab();
    const base = siteJson || {};
    draftData = JSON.parse(
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        links: {
          form: base.links?.form || cfg.links.supplementForm,
          officialSite: base.links?.officialSite || cfg.links.officialSite,
          instagram: base.links?.instagram || cfg.links.instagram,
          threads: base.links?.threads || cfg.links.threads,
          anime: cfg.pages.news.anime.url,
          jpop: cfg.pages.news.jpop.url,
          about: cfg.pages.news.about.url,
          king: cfg.pages.king.url
        },
        slides: base.slides?.length === 4 ? base.slides : cfg.defaultSlides,
        calendarEvents: {
          birthdayCalendarUrl: base.calendarEvents?.birthdayCalendarUrl || customCalendarEvents.birthdayCalendarUrl || [],
          concertCalendarUrl: base.calendarEvents?.concertCalendarUrl || customCalendarEvents.concertCalendarUrl || []
        },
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

    renderAdminSlidesForm();
    renderAdminNewsForm();
    renderAdminKingForm();
    renderAdminCalendarForm();

    document.querySelectorAll('.admin-tab').forEach((t) => t.classList.toggle('active', t.dataset.adminTab === defaultTab));
    document.querySelectorAll('.admin-pane').forEach((p) => p.classList.toggle('active', p.id === `admin-pane-${defaultTab}`));

    if ($('adminSaveStatus')) $('adminSaveStatus').textContent = '';
    if ($('adminEditorModal')) $('adminEditorModal').style.display = 'flex';
  };

  const handleAdminPullOriginal = async (cats, triggerBtn) => {
    const statusEl = $('adminSaveStatus');
    const oldText = triggerBtn?.textContent || '';

    try {
      if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.textContent = '⏳ 抓取中...';
      }
      if (statusEl) statusEl.textContent = '⏳ 正在載入原網站資料...';

      const pulled = await pullOriginalSiteContent(cats);
      if (cats.includes('anime')) draftData.news.anime = pulled.anime;
      if (cats.includes('jpop')) draftData.news.jpop = pulled.jpop;
      if (cats.includes('about')) draftData.news.about = pulled.about;
      if (cats.includes('king')) draftData.king = pulled.king;

      renderAdminNewsForm();
      renderAdminKingForm();

      const totalCount =
        (pulled.anime?.length || 0) +
        (pulled.jpop?.length || 0) +
        (pulled.about?.length || 0) +
        (pulled.king?.length || 0);

      if (pulled.fetchedCount === 0 && totalCount === 0) {
        const warnMsg = '⚠️ 代理伺服器暫時忙碌，建議直接在此編輯文章並使用「📷 選擇圖片」或貼入圖片網址。';
        if (statusEl) statusEl.textContent = warnMsg;
        if ($('firebaseStatusInfo')) $('firebaseStatusInfo').textContent = warnMsg;
        showToast('⚠️ 代理忙碌中，可手動補圖或稍後再試');
      } else {
        const okMsg = `✅ 已載入共 ${totalCount} 筆資料（動漫 ${pulled.anime.length}、J-POP ${pulled.jpop.length}、關於日麥 ${pulled.about.length}、人氣王 ${pulled.king.length}），請按「儲存並發布全站」。`;
        if (statusEl) statusEl.textContent = okMsg;
        if ($('firebaseStatusInfo')) $('firebaseStatusInfo').textContent = okMsg;
        showToast(`✅ 已載入 ${totalCount} 筆資料`);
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
      ensureFirebaseReady();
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
      showToast('＋ 已新增空白文章卡片');
    };
  }
  if ($('adminAddKingBtn')) {
    $('adminAddKingBtn').onclick = () => {
      draftData.king.unshift({ edition: '第二屆', kingType: 'J-POP藝人', title: '', text: '', image: '', link: cfg.pages.king.url });
      renderAdminKingForm();
      showToast('＋ 已新增得獎名單卡片');
    };
  }
  if ($('adminExportJsonBtn')) {
    $('adminExportJsonBtn').onclick = () => {
      const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'site-data.json';
      a.click();
      showToast('📥 已匯出 site-data.json 備份');
    };
  }

  const logoutAdmin = async () => {
    if (fbCtx.ready && fbCtx.auth) await fbCtx.fns.signOut(fbCtx.auth).catch(() => {});
    isAdmin = false;
    currentAdminUser = null;
    applyAdminUiState();
    if ($('adminEditorModal')) $('adminEditorModal').style.display = 'none';
    if ($('adminLoginModal')) $('adminLoginModal').style.display = 'none';
    showToast('已登出管理員模式');
  };
  if ($('adminLogoutFromEditorBtn')) $('adminLogoutFromEditorBtn').onclick = logoutAdmin;

  if ($('firebaseLoginForm')) {
    $('firebaseLoginForm').onsubmit = async (e) => {
      e.preventDefault();
      const msgBox = $('loginStatusMsg');
      const submitBtn = $('adminLoginSubmitBtn');

      submitBtn.disabled = true;
      submitBtn.textContent = '連線驗證中...';
      await ensureFirebaseReady();

      if (!fbCtx.ready || !fbCtx.auth) {
        submitBtn.disabled = false;
        submitBtn.textContent = '登入管理員模式';
        msgBox.style.display = 'block';
        msgBox.textContent = fbCtx.error || 'Firebase 尚未設定，請確認 js/config.js 已填入 firebaseConfig。';
        return;
      }

      const email = $('adminLoginEmail').value.trim();
      const password = $('adminLoginPassword').value;
      const targetEmail = (cfg.adminEmail || '').trim().toLowerCase();

      if (targetEmail && email.toLowerCase() !== targetEmail) {
        submitBtn.disabled = false;
        submitBtn.textContent = '登入管理員模式';
        msgBox.style.display = 'block';
        msgBox.textContent = '❌ 此信箱非指定的管理員帳號。';
        return;
      }

      try {
        msgBox.style.display = 'none';
        const cred = await fbCtx.fns.signInWithEmailAndPassword(fbCtx.auth, email, password);
        isAdmin = true;
        currentAdminUser = { email: cred.user.email, uid: cred.user.uid };
        applyAdminUiState();
        $('adminLoginModal').style.display = 'none';
        $('adminLoginPassword').value = '';
        showToast('👑 管理員登入成功');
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
      await ensureFirebaseReady();
      if (!isAdmin || !fbCtx.ready || !fbCtx.db) return;
      const statusEl = $('adminSaveStatus');
      const saveBtn = $('adminSavePublishBtn');

      draftData.links.form = $('adminLinkForm').value.trim() || cfg.links.supplementForm;
      draftData.links.officialSite = $('adminLinkSite').value.trim() || cfg.links.officialSite;
      draftData.links.instagram = $('adminLinkIg').value.trim() || cfg.links.instagram;
      draftData.links.threads = $('adminLinkThreads').value.trim() || cfg.links.threads;
      draftData.updatedAt = new Date().toISOString();
      draftData.slides.forEach((s, i) => { s.order = i + 1; });

      ['birthdayCalendarUrl', 'concertCalendarUrl'].forEach((ck) => {
        draftData.calendarEvents[ck] = (draftData.calendarEvents?.[ck] || []).filter(
          (ev) => ev.dateStr && ev.title?.trim()
        );
      });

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
        statusEl.textContent = '⚠️ 圖片總容量超過免費資料庫 1MB 上限，請改用貼圖片網址或減少本機上傳張數';
        showToast('⚠️ 圖片總容量超過 1MB 上限');
        return;
      }

      try {
        saveBtn.disabled = true;
        statusEl.textContent = '⏳ 正在發布至 Firebase...';
        await fbCtx.fns.setDoc(fbCtx.fns.doc(fbCtx.db, 'siteContent', 'main'), draftData);
        dataBust = Date.now();
        applySiteContent(draftData, true);
        statusEl.textContent = '🎉 已成功發布！所有訪客已即時同步';
        showToast('🎉 已成功發布並同步全站！');
      } catch (err) {
        statusEl.textContent = `❌ 發布失敗：${err.message}`;
      } finally {
        saveBtn.disabled = false;
      }
    };
  }

  // ==================== 6. 首屏繪製完成後再初始化 Firebase ====================
  const ensureFirebaseReady = () => {
    if (firebaseInitPromise) return firebaseInitPromise;
    firebaseInitPromise = (async () => {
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
    return firebaseInitPromise;
  };

  runWhenIdle(() => ensureFirebaseReady(), 1200);
  if (window.location.protocol.startsWith('http')) {
    navigator.serviceWorker?.register('./sw.js?v=39').catch(() => {});
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
