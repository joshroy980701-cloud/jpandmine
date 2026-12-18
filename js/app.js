const bootApp = () => {
  const fallbackCfg = {
    baseUrl: 'https://sites.google.com/view/jpandmine/',
    fallbackLogo: './日麥商標.png',
    adminEmail: '',
    firebaseConfig: {},
    links: {
      officialSite: 'https://sites.google.com/view/jpandmine/',
      supplementForm: 'https://sites.google.com/view/jpandmine/%E8%A1%A8%E5%96%AE%E5%8D%80',
      instagram: 'https://www.instagram.com/jpandmine?igsh=MXpudjd5azcxNmI1',
      threads: 'https://www.threads.com/@jpandmine'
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
  const APP_VER = 'v54';
  const CACHE_DATA_KEY = 'jpmine_firebase_cache_v54';
  const FALLBACK_IMG_MAP_KEY = 'jpmine_img_fallback_map_v1';
  const IMAGE_CACHE_NAME = 'jpmine-images-v1';
  const ADMIN_HINT_KEY = 'jpmine_was_admin';

  const BIRTHDAY_CATS = {
    jpop: { key: 'jpop', icon: '🟦', label: 'J-POP 藝人' },
    anime: { key: 'anime', icon: '🟨', label: '動漫角色' },
    seiyuu: { key: 'seiyuu', icon: '🟪', label: '聲優' }
  };

  const newsCache = new Map();
  let kingItems = [];
  let slides = [...cfg.defaultSlides];
  let siteJson = null;
  let calendarEventsData = { birthdayCalendarUrl: [], concertCalendarUrl: [] };
  let isAdmin = false;
  let currentAdminUser = null;
  let draftData = null;
  let dataBust = '';
  let activeNews = 'anime';
  let isPullingSite = false;
  let lastPullError = '';
  let lastPullDurationMs = 0;
  let toastTimer = null;
  const repairedCatsSet = new Set();
  const repairAttemptsMap = new Map();
  const lastDiagnosticsByCat = new Map();
  let lastDiagTime = '';
  const loadedImgUrls = new Set();
  const failedImgUrls = new Set();
  let lastImgLoadTest = '尚未測試';

  let fbCtx = { ready: false, authReady: false, app: null, auth: null, db: null, fns: null, error: '' };
  let firestoreInitPromise = null;
  let authInitPromise = null;
  let firstSnapshotResolved = false;
  let resolveFirstSnapshot = () => {};
  const firstSnapshotPromise = new Promise((resolve) => {
    resolveFirstSnapshot = () => {
      if (!firstSnapshotResolved) {
        firstSnapshotResolved = true;
        resolve();
      }
    };
  });

  // 離線備援圖片對應表
  let imgFallbackMap = {};
  try {
    const savedMap = JSON.parse(localStorage.getItem(FALLBACK_IMG_MAP_KEY) || '{}');
    if (savedMap && typeof savedMap === 'object') imgFallbackMap = savedMap;
  } catch (_) {}

  const persistFallbackMap = () => {
    try {
      const keys = Object.keys(imgFallbackMap);
      if (keys.length > 250) {
        keys.slice(0, keys.length - 250).forEach((k) => delete imgFallbackMap[k]);
      }
      localStorage.setItem(FALLBACK_IMG_MAP_KEY, JSON.stringify(imgFallbackMap));
    } catch (_) {}
  };

  const saveFallbackMapEntry = (origUrl, workingUrl) => {
    if (!origUrl || !workingUrl || origUrl === workingUrl) return;
    if (imgFallbackMap[origUrl] === workingUrl) return;
    imgFallbackMap[origUrl] = workingUrl;
    persistFallbackMap();
  };

  const removeFallbackMapEntry = (origUrl) => {
    if (!origUrl || !(origUrl in imgFallbackMap)) return;
    delete imgFallbackMap[origUrl];
    persistFallbackMap();
  };

  const postSwMessage = (msg) => {
    try {
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage(msg);
      }
    } catch (_) {}
  };

  const fetchWithTimeout = (url, options = {}, timeoutMs = 10000) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  };

  const escAttr = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escHtml = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const showToast = (msg, duration = 2800) => {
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
    let url = cleanUrl(trimmed)
      .replace(/\\u003d/gi, '=')
      .replace(/\\u0026/gi, '&')
      .replace(/\\x3d/gi, '=')
      .replace(/\\x26/gi, '&')
      .replace(/\\\//g, '/')
      .replace(/[.,;)\]]+$/, '');
    if (url.startsWith('//')) url = `https:${url}`;

    const driveMatch =
      url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
      url.match(/drive\.google\.com\/uc\?(?:export=view&)?id=([a-zA-Z0-9_-]+)/);
    if (driveMatch) {
      return `https://lh3.googleusercontent.com/d/${driveMatch[1]}=w${w}`;
    }

    if (!url.startsWith('http') && !url.startsWith('./')) return '';
    return url;
  };

  const isValidContentImage = (raw = '') => {
    const url = normImg(raw);
    if (!url || url.includes('日麥商標') || url.includes('gstatic.com') || url.includes('favicon')) return false;
    return true;
  };

  const isTinyOrAvatarImg = (u = '') =>
    /^https?:\/\/lh\d*\.googleusercontent\.com\/a\//i.test(u) ||
    /=s(?:16|24|32|40|48)(?:-|$|\b)|=w(?:16|24|32|48)(?:-|$|\b)|default-user/i.test(u);

  const decodeEscapedHtml = (raw = '') =>
    String(raw)
      .replace(/\\u003d/gi, '=')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u0022/gi, '"')
      .replace(/\\u0027/gi, "'")
      .replace(/\\u003c/gi, '<')
      .replace(/\\u003e/gi, '>')
      .replace(/\\x3d/gi, '=')
      .replace(/\\x26/gi, '&')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"');

  const isBrokenSitesvUrl = (raw = '') =>
    typeof raw === 'string' && raw.includes('/sitesv/') && raw.endsWith('=w1200');

  const getImgFallbacks = (src = '') => {
    const fallbacks = [];
    if (isBrokenSitesvUrl(src)) {
      fallbacks.push(src.replace(/=w1200$/, '=w1280'));
      fallbacks.push(src.replace(/=w1200$/, '=w16383'));
    }
    if (src.startsWith('http') && !src.includes('wsrv.nl')) {
      fallbacks.push(`https://wsrv.nl/?url=${encodeURIComponent(src)}&w=1200&output=jpg`);
    }
    return fallbacks;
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

  const makeImg = (raw, alt, eager = true, highPriority = false) => {
    const origNorm = normImg(raw);
    let baseSrc = origNorm || cfg.fallbackLogo;
    if (baseSrc.startsWith('./data/')) {
      baseSrc = dataBust ? `${baseSrc}?v=54&t=${dataBust}` : `${baseSrc}?v=54`;
    }

    const mappedFb = origNorm && imgFallbackMap[origNorm] ? imgFallbackMap[origNorm] : '';
    const startSrc = mappedFb || baseSrc;
    let currentAttemptUrl = startSrc;
    const trackUrl = origNorm && !origNorm.includes('日麥商標.png') ? origNorm : '';

    const img = document.createElement('img');
    img.alt = alt || '日麥共同娛樂';
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    if (highPriority) img.fetchPriority = 'high';
    if (startSrc.includes('日麥商標.png')) img.classList.add('is-fallback-logo');

    const candidates = [];
    if (mappedFb && baseSrc && mappedFb !== baseSrc) {
      candidates.push(baseSrc);
    }
    for (const fb of getImgFallbacks(baseSrc)) {
      if (fb !== startSrc && !candidates.includes(fb)) candidates.push(fb);
    }

    let retryIdx = 0;
    img.onload = () => {
      if (img.naturalWidth > 0) {
        if (trackUrl) {
          loadedImgUrls.add(trackUrl);
          failedImgUrls.delete(trackUrl);
        }
        if (origNorm && currentAttemptUrl !== origNorm && currentAttemptUrl.startsWith('http')) {
          saveFallbackMapEntry(origNorm, currentAttemptUrl);
        }
      }
    };
    img.onerror = () => {
      const failedUrl = currentAttemptUrl;
      if (navigator.onLine && failedUrl.startsWith('http')) {
        postSwMessage({ type: 'DELETE_CACHED_IMAGE', url: failedUrl });
      }
      if (navigator.onLine && mappedFb && failedUrl === mappedFb && origNorm) {
        removeFallbackMapEntry(origNorm);
      }
      if (retryIdx < candidates.length) {
        currentAttemptUrl = candidates[retryIdx++];
        img.src = currentAttemptUrl;
        return;
      }
      if (trackUrl) failedImgUrls.add(trackUrl);
      img.onerror = null;
      const box = img.closest('.news-media-thumb, .king-award-thumb');
      if (box) box.remove();
      else {
        img.src = cfg.fallbackLogo;
        img.classList.add('is-fallback-logo');
      }
    };

    img.src = startSrc;
    return img;
  };

  // ==================== 啟動背景圖片預載與離線快取引擎（6 併發加速版） ====================
  const preloadConfirmedSet = new Set();
  const preloadQueuedSet = new Set();
  const preloadQueue = [];
  let preloadWorkerActive = false;
  let didRecacheAfterSwControl = false;

  const waitForSwReadyShort = () => {
    if (!('serviceWorker' in navigator)) return Promise.resolve();
    if (navigator.serviceWorker.controller) return Promise.resolve();
    return Promise.race([
      navigator.serviceWorker.ready.catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 900))
    ]);
  };

  const tryLoadImageCandidate = (url, timeoutMs = 6000) =>
    new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      img.onload = () => finish(img.naturalWidth > 0);
      img.onerror = () => finish(false);
      img.src = url;
    });

  const preloadSingleImage = async (origNorm) => {
    let baseSrc = origNorm;
    if (baseSrc.startsWith('./data/')) {
      baseSrc = dataBust ? `${baseSrc}?v=54&t=${dataBust}` : `${baseSrc}?v=54`;
    }

    const mappedFb = imgFallbackMap[origNorm] || '';
    const candidates = [];
    if (mappedFb) candidates.push(mappedFb);
    if (!candidates.includes(baseSrc)) candidates.push(baseSrc);
    for (const fb of getImgFallbacks(baseSrc)) {
      if (!candidates.includes(fb)) candidates.push(fb);
    }

    for (const candidate of candidates) {
      const ok = await tryLoadImageCandidate(candidate, 6000);
      if (ok) {
        if (candidate !== origNorm && candidate.startsWith('http')) {
          saveFallbackMapEntry(origNorm, candidate);
        }
        return true;
      }
      if (navigator.onLine && candidate.startsWith('http')) {
        postSwMessage({ type: 'DELETE_CACHED_IMAGE', url: candidate });
      }
      if (navigator.onLine && mappedFb && candidate === mappedFb) {
        removeFallbackMapEntry(origNorm);
      }
    }
    return false;
  };

  const runPreloadWorkers = () => {
    if (preloadWorkerActive) return;
    preloadWorkerActive = true;
    const concurrency = 6;

    const worker = async () => {
      while (preloadQueue.length > 0) {
        const target = preloadQueue.shift();
        preloadQueuedSet.delete(target);
        const ok = await preloadSingleImage(target);
        if (ok) preloadConfirmedSet.add(target);
      }
    };

    Promise.all(Array.from({ length: concurrency }, worker)).finally(() => {
      preloadWorkerActive = false;
      if (preloadQueue.length > 0) runPreloadWorkers();
    });
  };

  const collectAllImageUrls = () => {
    const out = [];
    const seen = new Set();
    const push = (raw) => {
      const norm = normImg(raw);
      if (!norm || norm.startsWith('data:') || norm.includes('日麥商標.png') || seen.has(norm)) return;
      seen.add(norm);
      out.push(norm);
    };

    (slides || []).forEach((s) => push(s?.image));
    ['anime', 'jpop', 'about'].forEach((k) => {
      (newsCache.get(k) || []).forEach((it) => push(it?.image));
    });
    (kingItems || []).forEach((it) => push(it?.image));
    return out;
  };

  const enqueueImagePreload = (rawUrls = [], forceRetry = false) => {
    let added = 0;
    for (const raw of rawUrls) {
      const norm = normImg(raw);
      if (!norm || norm.startsWith('data:') || norm.includes('日麥商標.png')) continue;
      if (!forceRetry && (preloadConfirmedSet.has(norm) || preloadQueuedSet.has(norm))) continue;
      if (preloadQueuedSet.has(norm)) continue;
      preloadQueuedSet.add(norm);
      preloadQueue.push(norm);
      added++;
    }
    if (added > 0 && !preloadWorkerActive) {
      waitForSwReadyShort().then(runPreloadWorkers);
    }
  };

  // ==================== 原網站（Google Sites）高速並發抓取與圖片配對引擎 ====================
  const NAV_NOISE = new Set([
    '日麥共同娛樂', '首頁', '日麥歷年新聞', '動漫', 'J-POP', '關於日麥',
    '日麥盃人氣王', '得獎名單', '得獎名單🏆', '表單區', 'More',
    'Search this site', 'Embedded Files', 'Skip to main content',
    'Skip to navigation', 'Google Sites', 'Report abuse', 'Page details', 'Page updated'
  ]);

  const isNoiseLine = (s = '') => {
    const t = s.trim();
    if (!t || NAV_NOISE.has(t)) return true;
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

  const fetchViaJinaReader = async (targetUrl, force = false) => {
    try {
      // 不加自訂 X-* 標頭避免 CORS 預檢失敗；非強制同步時交由瀏覽器與 Jina 伺服器快取加速
      const res = await fetchWithTimeout(
        `https://r.jina.ai/${targetUrl}`,
        { cache: force ? 'no-store' : 'default' },
        10000
      );
      if (!res.ok) return { text: '', source: '', error: `HTTP ${res.status}` };
      const text = await res.text();
      if (!text || text.length < 180) return { text: '', source: '', error: `內容過短(${text?.length || 0})` };
      if (text.startsWith('{"code":429') || text.includes('Rate limit exceeded')) {
        return { text: '', source: '', error: '429 限流' };
      }
      return { text, source: 'jina', error: '' };
    } catch (e) {
      return { text: '', source: '', error: e.name === 'AbortError' ? '逾時' : (e.message || '失敗') };
    }
  };

  const parseJinaMarkdown = (mdText, mode, fallbackUrl, metaOut = null) => {
    if (!mdText) return [];
    const marker = 'Markdown Content:';
    const idx = mdText.indexOf(marker);
    const body = idx >= 0 ? mdText.slice(idx + marker.length) : mdText;

    // 將同一行內的多張圖／包覆連結圖與標題拆開（不使用 lookbehind 以相容舊版 iOS Safari）
    const expandedLines = [];
    for (const raw of body.split(/\r?\n/)) {
      const splitLine = raw
        .replace(/(\[!\[[^\]]*\]\([^)]+\)\]\([^)]+\))|(!\[[^\]]*\]\([^)]+\))/g, '\n$&\n')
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
        const key = `${currentEdition}|${currentKingType}|${finalTitle}|${text.slice(0, 40)}|${image.slice(-30)}`;
        if (seen.has(key)) {
          if (metaOut && image) metaOut.filteredOut.push(`去重丟棄:${finalTitle.slice(0, 12)}`);
          return;
        }
        seen.add(key);
        results.push({ edition: currentEdition, kingType: currentKingType, title: finalTitle, text, image, link });
        return;
      }

      if (!title && !text && !image) return;
      if (isNoiseLine(title) && !text && !image) return;
      if (!title && text.length < 4 && !image) return;

      const key = `${currentMonth}|${title}|${text.slice(0, 40)}|${image.slice(-30)}`;
      if (seen.has(key)) {
        if (metaOut && image) metaOut.filteredOut.push(`去重丟棄:${title.slice(0, 12)}`);
        return;
      }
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

    for (let i = 0; i < expandedLines.length; i++) {
      let line = expandedLines[i].trim();
      if (!line || /^[|=\-:\s]+$/.test(line)) continue;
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
        const rawImgUrl = imgMatch[1];
        const imgUrl = normImg(rawImgUrl, 1200);
        if (metaOut) metaOut.rawImgs.push(rawImgUrl);
        if (!isValidContentImage(imgUrl)) {
          if (metaOut) metaOut.filteredOut.push(`無效/商標:${rawImgUrl.slice(-26)}`);
          continue;
        }
        if (isTinyOrAvatarImg(imgUrl)) {
          if (metaOut) metaOut.filteredOut.push(`過小/頭像:${rawImgUrl.slice(-26)}`);
          continue;
        }
        if (draft && draft.image) flushDraft();
        const d = ensureDraft();
        d.image = imgUrl;
        const wrapLink = line.match(/\[!\[[^\]]*\]\([^)]+\)\]\((https?:\/\/[^)\s]+)\)/);
        if (wrapLink && !wrapLink[1].includes('sites.google.com/view/jpandmine')) {
          d.link = cleanUrl(wrapLink[1]);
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

  // 3 個 HTML 備援代理同時競速（最長只等 3.5 秒，誰先成功立刻取消其他代理）
  const fetchHtmlViaProxy = (targetUrl) => {
    const proxies = [
      {
        name: 'allorigins',
        url: `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`,
        extract: async (r) => (await r.json())?.contents || ''
      },
      {
        name: 'codetabs',
        url: `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`,
        extract: async (r) => await r.text()
      },
      {
        name: 'allorigins-raw',
        url: `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
        extract: async (r) => await r.text()
      }
    ];

    const controllers = [];
    const errs = [];
    let resolved = false;
    let remaining = proxies.length;

    return new Promise((resolve) => {
      proxies.forEach((p) => {
        const ctrl = new AbortController();
        controllers.push(ctrl);
        const timer = setTimeout(() => ctrl.abort(), 3500);

        fetch(p.url, { cache: 'no-store', signal: ctrl.signal })
          .then(async (res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const html = await p.extract(res);
            if (!html || html.length <= 500 || !html.includes('<')) {
              throw new Error(`過短(${html?.length || 0})`);
            }
            if (!resolved) {
              resolved = true;
              controllers.forEach((c) => { if (c !== ctrl) c.abort(); });
              resolve({ html, source: p.name, error: '' });
            }
          })
          .catch((e) => {
            if (!resolved) {
              errs.push(`${p.name}:${e.name === 'AbortError' ? '逾時' : (e.message || '失敗')}`);
            }
          })
          .finally(() => {
            clearTimeout(timer);
            remaining--;
            if (!resolved && remaining === 0) {
              resolved = true;
              resolve({ html: '', source: '', error: errs.join(' / ') });
            }
          });
      });
    });
  };

  const extractImagesFromGoogleSitesHtml = (html) => {
    const orderedImages = [];
    const titleToImage = new Map();
    if (!html) return { orderedImages, titleToImage };

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ogImg = normImg(doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '');
    doc.querySelectorAll('header, nav, footer, script, style, noscript').forEach((n) => n.remove());
    const main = doc.querySelector('[role="main"]') || doc.body;

    const getImgFromEl = (el) => {
      if (el.tagName === 'IMG') {
        const w = Number(el.getAttribute('width') || 0);
        const h = Number(el.getAttribute('height') || 0);
        if ((w > 0 && w < 48) || (h > 0 && h < 48)) return '';
        const rawSrc =
          el.getAttribute('src') ||
          el.getAttribute('data-src') ||
          el.getAttribute('data-url') ||
          el.getAttribute('data-image-url') ||
          (el.getAttribute('srcset') || '').split(',')[0]?.trim().split(/\s+/)[0] ||
          '';
        const u = normImg(rawSrc, 1200);
        return isValidContentImage(u) && !isTinyOrAvatarImg(u) ? u : '';
      }
      const st = el.getAttribute('style') || '';
      const m = st.match(/background-image\s*:\s*url\((['"]?)(.*?)\1\)/i);
      if (m) {
        const u = normImg(m[2], 1200);
        return isValidContentImage(u) && !isTinyOrAvatarImg(u) ? u : '';
      }
      return '';
    };

    let currentTitle = '';
    let pendingImg = '';
    const seenImgs = new Set();

    const walker = doc.createTreeWalker(main, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    while (node) {
      const tag = node.tagName;
      if (tag === 'IMG' || (node.getAttribute('style') || '').includes('background-image')) {
        const u = getImgFromEl(node);
        if (u && !seenImgs.has(u)) {
          seenImgs.add(u);
          orderedImages.push(u);
          if (currentTitle && !titleToImage.has(currentTitle)) {
            titleToImage.set(currentTitle, u);
          } else if (!pendingImg) {
            pendingImg = u;
          }
        }
      } else if (tag === 'H1' || tag === 'H2' || tag === 'H3' || node.getAttribute('role') === 'heading') {
        const t = node.textContent.replace(/\s+/g, ' ').trim();
        const cleanMonth = t.replace(/[⬇️⬇↓\s]+/g, '');
        const isMonth = /^(\d{4}年\d{1,2}月|\d{4}[\/.-]\d{1,2}|\d{1,2}月)$/.test(cleanMonth);
        if (t && !isNoiseLine(t) && !isMonth) {
          currentTitle = t;
          if (pendingImg && !titleToImage.has(currentTitle)) {
            titleToImage.set(currentTitle, pendingImg);
            pendingImg = '';
          }
        }
      }
      node = walker.nextNode();
    }

    if (orderedImages.length === 0) {
      const decoded = decodeEscapedHtml(html);
      const rawMatches = decoded.match(/https:\/\/(?:[a-z0-9-]+\.)?googleusercontent\.com\/[^\s"'<>\\),;\]]+/gi) || [];
      for (const m of rawMatches) {
        const u = normImg(m, 1200);
        if (isValidContentImage(u) && !isTinyOrAvatarImg(u) && !seenImgs.has(u)) {
          seenImgs.add(u);
          orderedImages.push(u);
        }
      }
    }

    if (orderedImages.length === 0 && isValidContentImage(ogImg) && !isTinyOrAvatarImg(ogImg)) {
      orderedImages.push(ogImg);
    }

    return { orderedImages, titleToImage };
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

      const tagImgs = [...sec.querySelectorAll('img')]
        .map((im) => {
          const rawSrc =
            im.getAttribute('src') ||
            im.getAttribute('data-src') ||
            im.getAttribute('data-url') ||
            im.getAttribute('data-image-url') ||
            (im.getAttribute('srcset') || '').split(',')[0]?.trim().split(/\s+/)[0] ||
            '';
          return normImg(rawSrc, 1200);
        });

      const bgImgs = [...sec.querySelectorAll('[style*="background-image"]')]
        .map((el) => {
          const m = (el.getAttribute('style') || '').match(/background-image\s*:\s*url\((['"]?)(.*?)\1\)/i);
          return m ? normImg(m[2], 1200) : '';
        });

      const imgs = [...tagImgs, ...bgImgs].filter((u) => isValidContentImage(u) && !isTinyOrAvatarImg(u));

      if (!secText && !imgs.length) continue;

      const cleanMonth = secText.replace(/[⬇️⬇↓\s]+/g, '');
      const monthOnly = cleanMonth.match(/^(\d{4}年\d{1,2}月|\d{4}[\/.-]\d{1,2}|\d{1,2}月)$/);
      if (monthOnly) {
        currentMonth = monthOnly[1];
        pendingImage = '';
        continue;
      }

      if (!secText && imgs.length) {
        if (results.length > 0 && !results[results.length - 1].image && !pendingImage) {
          results[results.length - 1].image = imgs[0];
        } else {
          pendingImage = imgs[0];
        }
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
        results.push({ edition: currentEdition, kingType: currentKingType, title: finalTitle || `${currentEdition} ${currentKingType} 得獎名單`, text: finalText, image, link: extLink });
      } else {
        results.push({ month: mode === 'about' ? '關於日麥' : currentMonth, title: finalTitle, text: finalText, image, link: extLink });
      }
    }
    return results;
  };

  const mergeHtmlImagesIntoParsed = (parsedList, html, preExtracted = null) => {
    if (!parsedList.length || (!html && !preExtracted)) return parsedList;
    const { orderedImages, titleToImage } = preExtracted || extractImagesFromGoogleSitesHtml(html);
    if (!orderedImages.length && !titleToImage.size) return parsedList;

    let imgCursor = 0;
    return parsedList.map((item) => {
      if (isValidContentImage(item.image) && !isBrokenSitesvUrl(item.image)) {
        return item;
      }
      const cleanT = (item.title || '').replace(/\s+/g, ' ').trim();
      let matched = titleToImage.get(cleanT) || '';
      if (!matched && cleanT) {
        for (const [k, v] of titleToImage.entries()) {
          if (k.includes(cleanT) || cleanT.includes(k)) {
            matched = v;
            break;
          }
        }
      }
      if (!matched && imgCursor < orderedImages.length) {
        matched = orderedImages[imgCursor++];
      }
      return matched ? { ...item, image: matched } : item;
    });
  };

  const fetchLocalRepoJson = async () => {
    try {
      const res = await fetchWithTimeout('./data/site-data.json', {}, 3000);
      if (res.ok) return await res.json();
    } catch (_) {}
    return null;
  };

  const pullOriginalSiteContent = async (categories = ['anime', 'jpop', 'about', 'king'], force = false) => {
    const totalStart = Date.now();
    const out = {
      anime: newsCache.get('anime') || [],
      jpop: newsCache.get('jpop') || [],
      about: newsCache.get('about') || [],
      king: kingItems || [],
      fetchedCount: 0,
      imagesFoundCount: 0,
      diagnostics: []
    };
    lastPullError = '';

    // 預讀本地備份檔（不阻塞 Jina 抓取）
    const repoBackupPromise = fetchLocalRepoJson();

    // 所有分類改為 Promise.all 並發抓取（4 頁同時進行，遠低於 Jina 20 RPM 免費上限）
    const taskResults = await Promise.all(
      categories.map(async (cat) => {
        const isKing = cat === 'king';
        const url = isKing ? cfg.pages.king.url : cfg.pages.news[cat]?.url;
        if (!url) return null;

        const catStart = Date.now();
        const jinaRes = await fetchViaJinaReader(url, force);
        const md = jinaRes.text || '';
        const jinaImgHits = md ? (md.match(/!\[[^\]]*\]\([^)]+\)/g) || []).length : 0;

        const parseMeta = { rawImgs: [], filteredOut: [] };
        let parsed = parseJinaMarkdown(md, cat, url, parseMeta);
        let parseSource = parsed.length ? 'jina' : 'none';
        let htmlRes = { html: '', source: '略過(Jina已有圖)', error: '' };
        let extractedHtml = null;
        let htmlImgHits = 0;

        const jinaImgCount = parsed.filter((it) => isValidContentImage(it.image)).length;
        if (!parsed.length || jinaImgCount === 0) {
          htmlRes = await fetchHtmlViaProxy(url);
          const html = htmlRes.html || '';
          extractedHtml = html ? extractImagesFromGoogleSitesHtml(html) : null;
          htmlImgHits = extractedHtml ? extractedHtml.orderedImages.length : 0;

          if (!parsed.length && html) {
            parsed = parseGoogleSitesHtml(html, cat, url);
            if (parsed.length) parseSource = 'html';
          } else if (parsed.length && html) {
            parsed = mergeHtmlImagesIntoParsed(parsed, html, extractedHtml);
            parseSource = 'jina+html';
          }
        }

        if (!parsed.length) {
          const repoBackup = await repoBackupPromise;
          if (repoBackup) {
            const backupList = isKing ? repoBackup.king : repoBackup.news?.[cat];
            if (Array.isArray(backupList) && backupList.length) {
              parsed = backupList;
              parseSource = 'site-data.json';
            }
          }
        }

        const imgCnt = parsed.filter((it) => isValidContentImage(it.image)).length;
        const sampleImg =
          parsed.find((it) => isValidContentImage(it.image))?.image ||
          extractedHtml?.orderedImages?.[0] ||
          '';
        const samplePreview = sampleImg
          ? sampleImg.length > 92
            ? `${sampleImg.slice(0, 52)}...${sampleImg.slice(-34)}`
            : sampleImg
          : '(無)';
        const missingTitles = parsed
          .filter((it) => !isValidContentImage(it.image))
          .slice(0, 3)
          .map((it) => (it.title || '無標題').slice(0, 18));

        const elapsedSec = ((Date.now() - catStart) / 1000).toFixed(1);
        const diag = {
          cat,
          elapsedSec,
          jinaStatus: jinaRes.source ? `OK(${md.length}字/圖${jinaImgHits})` : `失敗(${jinaRes.error})`,
          htmlStatus: htmlRes.source
            ? (htmlRes.html ? `${htmlRes.source}(${htmlRes.html.length}字/圖${htmlImgHits})` : htmlRes.source)
            : `失敗(${htmlRes.error})`,
          parseSource,
          articles: parsed.length,
          images: imgCnt,
          droppedInfo: parseMeta.filteredOut.length ? parseMeta.filteredOut.join(', ') : '',
          missingTitles: missingTitles.length ? missingTitles.join('、') : '',
          sampleImg: samplePreview,
          sampleFull: sampleImg
        };

        return { cat, parsed, imgCnt, diag };
      })
    );

    for (const r of taskResults) {
      if (!r) continue;
      lastDiagnosticsByCat.set(r.cat, r.diag);
      out.diagnostics.push(r.diag);
      if (r.parsed.length) {
        out[r.cat] = r.parsed;
        out.fetchedCount += r.parsed.length;
        out.imagesFoundCount += r.imgCnt;
      }
    }

    lastPullDurationMs = Date.now() - totalStart;
    lastDiagTime = new Date().toLocaleTimeString('zh-TW', { hour12: false });

    if (out.fetchedCount === 0) {
      lastPullError = '代理伺服器暫時忙碌，請點擊右上角「↻」重試（或連點右上標籤 3 下查看診斷）。';
    }
    return out;
  };

  // ==================== 手機內建診斷視窗（連點右上角膠囊標籤 3 下或網址加 ?debug=1） ====================
  const copyDiagText = async (txt) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(txt);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;top:-999px;left:-999px;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  };

  const getCachedImageCount = async () => {
    try {
      if (!('caches' in window)) return -1;
      const cache = await caches.open(IMAGE_CACHE_NAME);
      const keys = await cache.keys();
      return keys.length;
    } catch (_) {
      return -1;
    }
  };

  const buildDiagReportText = (imgCacheCount) => {
    const swStatus = !('serviceWorker' in navigator)
      ? '不支援'
      : navigator.serviceWorker.controller
        ? '已控制頁面'
        : '尚未接管（重整一次即可）';
    const lines = [
      `=== 日麥抓圖診斷 (${APP_VER}) ===`,
      `時間：${lastDiagTime || '尚未執行抓取'}`,
      `總耗時：${lastPullDurationMs ? `${(lastPullDurationMs / 1000).toFixed(1)} 秒（並發模式）` : '尚未執行'}`,
      `網路：${navigator.onLine ? '連線中' : '離線'}`,
      `離線快取 SW：${swStatus}`,
      `已快取離線圖片：${imgCacheCount >= 0 ? `${imgCacheCount} 張` : '無法讀取'}`,
      `畫面實測：成功 ${loadedImgUrls.size} 張 / 失敗 ${failedImgUrls.size} 張`,
      `圖床測試：${lastImgLoadTest}`,
      '',
      '【目前畫面資料統計】',
      ...['anime', 'jpop', 'about', 'king'].map((k) => {
        const list = k === 'king' ? kingItems : (newsCache.get(k) || []);
        const imgs = list.filter((it) => isValidContentImage(it.image)).length;
        return `- ${k}: ${list.length} 篇 / ${imgs} 張有圖`;
      }),
      '',
      '【最近一次代理抓取結果】'
    ];

    for (const k of ['anime', 'jpop', 'about', 'king']) {
      const d = lastDiagnosticsByCat.get(k);
      if (!d) {
        lines.push(`- ${k}: 尚未觸發抓取`);
      } else {
        lines.push(`- ${k} [${d.parseSource} | ${d.elapsedSec || '?'}s] 篇=${d.articles} 圖=${d.images}`);
        lines.push(`  Jina: ${d.jinaStatus}`);
        lines.push(`  HTML: ${d.htmlStatus}`);
        if (d.droppedInfo) lines.push(`  過濾/丟棄: ${d.droppedInfo}`);
        if (d.missingTitles) lines.push(`  缺圖例: ${d.missingTitles}`);
        lines.push(`  圖例: ${d.sampleImg}`);
      }
    }
    return lines.join('\n');
  };

  const runFullDiagCheck = async (preEl, forceFresh = false) => {
    try {
      const pulled = await pullOriginalSiteContent(['anime', 'jpop', 'about', 'king'], forceFresh);
      if (pulled.fetchedCount > 0) {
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
          calendarEvents: siteJson?.calendarEvents || calendarEventsData,
          news: {
            anime: pulled.anime.length ? pulled.anime : (newsCache.get('anime') || []),
            jpop: pulled.jpop.length ? pulled.jpop : (newsCache.get('jpop') || []),
            about: pulled.about.length ? pulled.about : (newsCache.get('about') || [])
          },
          king: pulled.king.length ? pulled.king : kingItems
        };
        applySiteContent(merged, false);
      }

      const testUrl =
        lastDiagnosticsByCat.get('anime')?.sampleFull ||
        [...lastDiagnosticsByCat.values()].find((d) => d.sampleFull)?.sampleFull ||
        (newsCache.get('anime') || []).find((it) => isValidContentImage(it.image))?.image ||
        '';
      if (testUrl && testUrl.startsWith('http')) {
        const wsrvUrl = `https://wsrv.nl/?url=${encodeURIComponent(testUrl)}&w=1200&output=jpg`;
        const [directOk, wsrvOk] = await Promise.all([
          tryLoadImageCandidate(testUrl, 6000),
          tryLoadImageCandidate(wsrvUrl, 6000)
        ]);
        lastImgLoadTest = `直連=${directOk ? '成功' : '失敗'} | wsrv=${wsrvOk ? '成功' : '失敗'} | 尾端=${testUrl.slice(-36)}`;
      } else {
        lastImgLoadTest = '找不到可測試的 http 圖片網址';
      }
    } catch (err) {
      if (preEl) preEl.textContent = `執行發生錯誤：${err.message}`;
      return;
    }
    const imgCnt = await getCachedImageCount();
    if (preEl) preEl.textContent = buildDiagReportText(imgCnt);
  };

  const openMobileDiagModal = async () => {
    let overlay = $('jpMobileDiagOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'jpMobileDiagOverlay';
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.62);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;';
      overlay.innerHTML = `
        <div style="width:100%;max-width:460px;max-height:86vh;background:#fff;color:#222;border-radius:16px;padding:16px;box-shadow:0 16px 40px rgba(0,0,0,0.28);display:flex;flex-direction:column;gap:10px;box-sizing:border-box;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:15px;">手機抓圖診斷 (${APP_VER})</strong>
            <button id="jpDiagCloseBtn" type="button" style="border:none;background:#eee;color:#333;border-radius:999px;padding:6px 12px;font-size:13px;">關閉</button>
          </div>
          <pre id="jpDiagPre" style="margin:0;padding:12px;background:#f6f7f9;border:1px solid #e3e6eb;border-radius:10px;font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-all;overflow-y:auto;max-height:46vh;color:#111;font-family:ui-monospace,Menlo,Consolas,monospace;">讀取中...</pre>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="jpDiagRunBtn" type="button" style="flex:1;min-width:120px;border:none;background:#d83b84;color:#fff;border-radius:999px;padding:10px 12px;font-size:13px;font-weight:600;">重新抓圖並診斷</button>
            <button id="jpDiagCopyBtn" type="button" style="flex:1;min-width:120px;border:1px solid #d83b84;background:#fff;color:#d83b84;border-radius:999px;padding:10px 12px;font-size:13px;font-weight:600;">複製診斷報告</button>
          </div>
          <button id="jpDiagClearBtn" type="button" style="width:100%;border:1px solid #ccc;background:#fafafa;color:#333;border-radius:999px;padding:9px 12px;font-size:12.5px;font-weight:600;">清圖片快取並重測（排除 403 舊快取）</button>
        </div>
      `;
      document.body.appendChild(overlay);

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.style.display = 'none';
      });
      $('jpDiagCloseBtn').onclick = () => { overlay.style.display = 'none'; };
      $('jpDiagCopyBtn').onclick = async () => {
        const ok = await copyDiagText($('jpDiagPre').textContent || '');
        showToast(ok ? '已複製診斷報告，可直接貼回對話' : '複製失敗，請長按上方文字手動複製');
      };
      $('jpDiagRunBtn').onclick = async () => {
        const btn = $('jpDiagRunBtn');
        const clearBtn = $('jpDiagClearBtn');
        const pre = $('jpDiagPre');
        btn.disabled = true;
        clearBtn.disabled = true;
        btn.textContent = '並發抓取中...';
        pre.textContent = '正在並發抓取 4 個分類並實測圖床載入...';
        await runFullDiagCheck(pre, true);
        btn.disabled = false;
        clearBtn.disabled = false;
        btn.textContent = '重新抓圖並診斷';
      };
      $('jpDiagClearBtn').onclick = async () => {
        const clearBtn = $('jpDiagClearBtn');
        const runBtn = $('jpDiagRunBtn');
        const pre = $('jpDiagPre');
        clearBtn.disabled = true;
        runBtn.disabled = true;
        clearBtn.textContent = '清快取並重測中...';
        pre.textContent = '正在清除離線圖片快取並並發重測直連與 wsrv.nl...';
        try {
          if ('caches' in window) await caches.delete(IMAGE_CACHE_NAME);
          imgFallbackMap = {};
          persistFallbackMap();
          loadedImgUrls.clear();
          failedImgUrls.clear();
          preloadConfirmedSet.clear();
        } catch (_) {}
        await runFullDiagCheck(pre, true);
        clearBtn.disabled = false;
        runBtn.disabled = false;
        clearBtn.textContent = '清圖片快取並重測（排除 403 舊快取）';
      };
    }

    overlay.style.display = 'flex';
    const imgCnt = await getCachedImageCount();
    $('jpDiagPre').textContent = buildDiagReportText(imgCnt);
  };

  // 綁定右上角狀態膠囊連點 3 下開啟診斷
  const diagTriggerEl = $('headerStatusBadge');
  if (diagTriggerEl) {
    let tapCount = 0;
    let tapTimer = null;
    diagTriggerEl.style.cursor = 'pointer';
    diagTriggerEl.style.userSelect = 'none';
    diagTriggerEl.style.touchAction = 'manipulation';
    diagTriggerEl.addEventListener('click', () => {
      tapCount++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { tapCount = 0; }, 1400);
      if (tapCount >= 3) {
        tapCount = 0;
        openMobileDiagModal();
      }
    });
  }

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

  // ==================== 2. 首頁輪播（背景自動休眠省電） ====================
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
    if (track) track.style.transform = `translate3d(-${curIdx * 100}%, 0, 0)`;
    dotsWrap?.querySelectorAll('.carousel-dot').forEach((d, idx) => d.classList.toggle('active', idx === curIdx));
    updateCaption(curIdx);
  };

  const startAuto = () => {
    clearInterval(autoTimer);
    if (slides.length > 1 && !document.hidden) {
      autoTimer = setInterval(() => goTo(curIdx + 1), 4500);
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInterval(autoTimer);
    else startAuto();
  });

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

    slides.forEach((s, i) => {
      const slide = document.createElement('div');
      slide.className = 'carousel-slide';
      const isFirst = i === 0;
      const img = makeImg(s.image, s.title, true, isFirst);
      slide.appendChild(img);
      track.appendChild(slide);

      const dot = Object.assign(document.createElement('button'), {
        className: `carousel-dot ${isFirst ? 'active' : ''}`,
        ariaLabel: `第 ${i + 1} 張`
      });
      dot.onclick = () => { goTo(i); startAuto(); };
      dotsWrap.appendChild(dot);
    });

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

  // ==================== 3. 輕量高質感原生月曆 ====================
  const pad2 = (n) => String(n).padStart(2, '0');
  const toDateStr = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;

  const expandEventsForYear = (rawList = [], targetYear, isBirthday) => {
    const out = [];
    for (const item of rawList) {
      if (!item?.dateStr || !item?.title) continue;
      const parts = String(item.dateStr).split('-').map(Number);
      if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) continue;

      const yearly = isBirthday ? item.yearly !== false : Boolean(item.yearly);
      if (!yearly && parts[0] !== targetYear) continue;

      const dStr = toDateStr(targetYear, parts[1], parts[2]);
      const catKey = isBirthday && BIRTHDAY_CATS[item.category] ? item.category : isBirthday ? 'jpop' : '';
      out.push({
        dateStr: dStr,
        mmddLabel: `${pad2(parts[1])}月${pad2(parts[2])}日`,
        title: item.title,
        desc: item.desc || '',
        timeStr: item.timeStr || '',
        category: catKey
      });
    }
    return out.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  };

  const buildCalendarEventsHtml = (st, monthEvents, isBirthday) => {
    const visibleEvents = st.selectedDate
      ? monthEvents.filter((e) => e.dateStr === st.selectedDate)
      : monthEvents;

    let listHtml = '';
    if (visibleEvents.length) {
      listHtml = visibleEvents
        .map((ev) => {
          const catInfo = isBirthday && ev.category ? BIRTHDAY_CATS[ev.category] : null;
          const badgeHtml = catInfo
            ? `<span class="jp-cal-item-badge">${catInfo.icon} ${escHtml(catInfo.label)}</span>`
            : ev.timeStr
              ? `<span class="jp-cal-item-badge">${escHtml(ev.timeStr)}</span>`
              : '';
          return `
            <div class="jp-cal-event-item ${ev.category ? `cat-${ev.category}` : ''}">
              <div class="jp-cal-event-meta">
                <span class="jp-cal-event-date">${isBirthday ? `🎂 ${escHtml(ev.mmddLabel)}` : `📅 ${escHtml(ev.dateStr)}`}</span>
                ${badgeHtml}
              </div>
              <div class="jp-cal-event-title">${escHtml(ev.title)}</div>
              ${ev.desc ? `<div class="jp-cal-event-desc">${escHtml(ev.desc)}</div>` : ''}
            </div>`;
        })
        .join('');
    } else {
      const emptyText = st.selectedDate
        ? `${escHtml(st.selectedDate)} 尚無排定${isBirthday ? '壽星' : '活動'}`
        : `${st.year} 年 ${st.month} 月尚無排定${isBirthday ? '壽星' : '活動'}`;
      listHtml = `<div class="jp-cal-empty-msg">${emptyText}</div>`;
    }

    const barLabel = st.selectedDate
      ? `📌 ${escHtml(st.selectedDate)} ${isBirthday ? '當日壽星' : '當日活動'}`
      : `📋 ${st.month} 月${isBirthday ? '壽星名單' : '活動行程'}（共 ${monthEvents.length} 項）`;

    return `
      <div class="jp-cal-events-bar">
        <span>${barLabel}</span>
        ${st.selectedDate ? `<button type="button" class="jp-cal-nav-btn" data-cal-act="clear-day">顯示整月</button>` : ''}
      </div>
      ${listHtml}
    `;
  };

  const updateCalendarSelectionOnly = (box) => {
    const st = box._calState;
    const isBirthday = box.dataset.calendarKey === 'birthdayCalendarUrl';
    box.querySelectorAll('[data-cal-day]').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.calDay === st.selectedDate);
    });
    const eventsPane = box.querySelector('.jp-cal-events');
    if (eventsPane) {
      eventsPane.innerHTML = buildCalendarEventsHtml(st, box._monthEvents || [], isBirthday);
    }
  };

  const renderCalendarWidget = (box) => {
    if (!box) return;
    const calKey = box.dataset.calendarKey || 'birthdayCalendarUrl';
    const isBirthday = calKey === 'birthdayCalendarUrl';
    const today = new Date();
    const todayStr = toDateStr(today.getFullYear(), today.getMonth() + 1, today.getDate());

    if (!box._calState) {
      box._calState = {
        year: today.getFullYear(),
        month: today.getMonth() + 1,
        selectedDate: '',
        activeCategory: 'ALL'
      };
    }

    const st = box._calState;
    const rawList = calendarEventsData[calKey] || [];
    const yearEvents = expandEventsForYear(rawList, st.year, isBirthday);
    const filteredYearEvents =
      isBirthday && st.activeCategory !== 'ALL'
        ? yearEvents.filter((e) => e.category === st.activeCategory)
        : yearEvents;

    const monthPrefix = `${st.year}-${pad2(st.month)}`;
    const monthEvents = filteredYearEvents.filter((e) => e.dateStr.startsWith(monthPrefix));
    box._monthEvents = monthEvents;

    const dayCatMap = new Map();
    for (const ev of monthEvents) {
      if (!dayCatMap.has(ev.dateStr)) dayCatMap.set(ev.dateStr, new Set());
      dayCatMap.get(ev.dateStr).add(ev.category || 'default');
    }

    const firstWeekday = new Date(st.year, st.month - 1, 1).getDay();
    const daysInMonth = new Date(st.year, st.month, 0).getDate();

    let cellsHtml = '';
    for (let i = 0; i < firstWeekday; i++) {
      cellsHtml += `<div class="jp-cal-day is-empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = toDateStr(st.year, st.month, d);
      const catsOnDay = dayCatMap.get(dStr);
      const hasEv = Boolean(catsOnDay && catsOnDay.size > 0);
      const isToday = dStr === todayStr;
      const isSel = st.selectedDate === dStr;

      let dotsHtml = '';
      if (hasEv) {
        const dots = [...catsOnDay]
          .slice(0, 3)
          .map((c) => `<span class="jp-cal-dot ${c !== 'default' ? `cat-${c}` : ''}"></span>`)
          .join('');
        dotsHtml = `<span class="jp-cal-dots">${dots}</span>`;
      }

      cellsHtml += `<button type="button" class="jp-cal-day ${hasEv ? 'has-event' : ''} ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}" data-cal-day="${dStr}"><span>${d}</span>${dotsHtml}</button>`;
    }

    let filterHtml = '';
    if (isBirthday) {
      const pills = [
        { key: 'ALL', text: '全部' },
        ...Object.values(BIRTHDAY_CATS).map((c) => ({ key: c.key, text: `${c.icon} ${c.label}` }))
      ];
      filterHtml = `<div class="jp-cal-filter-bar">${pills
        .map(
          (p) =>
            `<button type="button" class="jp-cal-tag-pill ${st.activeCategory === p.key ? 'active' : ''}" data-cal-tag="${p.key}">${p.text}</button>`
        )
        .join('')}</div>`;
    }

    box.innerHTML = `
      <div class="jp-cal-widget">
        ${filterHtml}
        <div class="jp-cal-header">
          <span class="jp-cal-month-title">${st.year} 年 ${st.month} 月</span>
          <div class="jp-cal-nav-group">
            <button type="button" class="jp-cal-nav-btn" data-cal-act="prev">◀</button>
            <button type="button" class="jp-cal-nav-btn" data-cal-act="today">今天</button>
            <button type="button" class="jp-cal-nav-btn" data-cal-act="next">▶</button>
          </div>
        </div>
        <div class="jp-cal-weekdays">
          <span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span>
        </div>
        <div class="jp-cal-days">${cellsHtml}</div>
        <div class="jp-cal-events">${buildCalendarEventsHtml(st, monthEvents, isBirthday)}</div>
      </div>
    `;

    if (!box._calDelegated) {
      box._calDelegated = true;
      box.addEventListener('click', (e) => {
        const tagBtn = e.target.closest('[data-cal-tag]');
        if (tagBtn) {
          const picked = tagBtn.dataset.calTag;
          st.activeCategory = st.activeCategory === picked && picked !== 'ALL' ? 'ALL' : picked;
          st.selectedDate = '';
          renderCalendarWidget(box);
          return;
        }

        const actBtn = e.target.closest('[data-cal-act]');
        if (actBtn) {
          const act = actBtn.dataset.calAct;
          if (act === 'clear-day') {
            st.selectedDate = '';
            updateCalendarSelectionOnly(box);
            return;
          }
          if (act === 'prev') {
            st.selectedDate = '';
            if (st.month === 1) { st.year -= 1; st.month = 12; }
            else st.month -= 1;
          } else if (act === 'next') {
            st.selectedDate = '';
            if (st.month === 12) { st.year += 1; st.month = 1; }
            else st.month += 1;
          } else if (act === 'today') {
            const now = new Date();
            st.year = now.getFullYear();
            st.month = now.getMonth() + 1;
            st.selectedDate = '';
          }
          renderCalendarWidget(box);
          return;
        }

        const dayBtn = e.target.closest('[data-cal-day]');
        if (dayBtn) {
          const clicked = dayBtn.dataset.calDay;
          st.selectedDate = st.selectedDate === clicked ? '' : clicked;
          updateCalendarSelectionOnly(box);
        }
      });
    }
  };

  const refreshAllCalendarWidgets = () => {
    document.querySelectorAll('[data-calendar-key], .lazy-frame').forEach(renderCalendarWidget);
  };
  refreshAllCalendarWidgets();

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
      pane.innerHTML = `<div class="skeleton-loader"><span>正在並發同步「${escHtml(cfg.pages.news[key].label)}」...</span></div>`;
      return;
    }

    if (!items.length) {
      const msg = lastPullError || (navigator.onLine ? '尚未建立此分類文章，可點擊右上角「↻」同步或前往官方原網頁查看。' : '目前為離線狀態，連線後會自動載入此分類文章。');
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
          thumb.appendChild(makeImg(it.image, it.title, true));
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
      pane.innerHTML = `<div class="skeleton-loader"><span>正在並發同步得獎名單...</span></div>`;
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
        thumb.appendChild(makeImg(it.image, it.title, true));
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

  const backfillMissingImagesFromOriginal = async (targetCats) => {
    if (!navigator.onLine) return;
    const pendingCats = targetCats.filter(
      (c) => !repairedCatsSet.has(c) && (repairAttemptsMap.get(c) || 0) < 2
    );
    if (!pendingCats.length) return;
    pendingCats.forEach((c) => repairAttemptsMap.set(c, (repairAttemptsMap.get(c) || 0) + 1));

    try {
      const pulled = await pullOriginalSiteContent(pendingCats, false);
      let anyUpdated = false;
      for (const cat of pendingCats) {
        const isKing = cat === 'king';
        const currentList = isKing ? kingItems : (newsCache.get(cat) || []);
        const pulledList = pulled[cat] || [];
        if (!currentList.length || !pulledList.length) continue;

        const imgByTitle = new Map();
        const orderedPulledImgs = [];
        pulledList.forEach((p) => {
          if (isValidContentImage(p.image)) {
            if (p.title) imgByTitle.set(p.title.trim(), p.image);
            orderedPulledImgs.push(p.image);
          }
        });

        let cursor = 0;
        let catUpdated = false;
        const patched = currentList.map((item) => {
          const needsRepair = !isValidContentImage(item.image) || isBrokenSitesvUrl(item.image);
          if (!needsRepair) return item;
          const cleanT = (item.title || '').trim();
          let found = imgByTitle.get(cleanT) || '';
          if (!found && cursor < orderedPulledImgs.length) {
            found = orderedPulledImgs[cursor++];
          }
          if (found) {
            catUpdated = true;
            anyUpdated = true;
            return { ...item, image: found };
          }
          return item;
        });

        if (catUpdated) {
          repairedCatsSet.add(cat);
          if (isKing) kingItems = patched;
          else newsCache.set(cat, patched);
        }
      }

      if (anyUpdated) {
        if (siteJson) {
          siteJson.news = {
            anime: newsCache.get('anime') || siteJson.news?.anime || [],
            jpop: newsCache.get('jpop') || siteJson.news?.jpop || [],
            about: newsCache.get('about') || siteJson.news?.about || []
          };
          siteJson.king = kingItems.length ? kingItems : (siteJson.king || []);
          try {
            localStorage.setItem(CACHE_DATA_KEY, JSON.stringify({ ...siteJson, _cachedAt: Date.now() }));
          } catch (_) {}
        }
        renderNews(activeNews);
        renderKing();
        enqueueImagePreload(collectAllImageUrls());
      }
    } catch (_) {}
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
      calendarEventsData = {
        birthdayCalendarUrl: Array.isArray(data.calendarEvents.birthdayCalendarUrl)
          ? data.calendarEvents.birthdayCalendarUrl
          : [],
        concertCalendarUrl: Array.isArray(data.calendarEvents.concertCalendarUrl)
          ? data.calendarEvents.concertCalendarUrl
          : []
      };
      refreshAllCalendarWidgets();
    }

    const catsNeedingRepair = [];
    ['anime', 'jpop', 'about'].forEach((k) => {
      const incoming = Array.isArray(data.news?.[k]) ? data.news[k] : [];
      if (incoming.length > 0 || allowEmptyOverwrite || !(newsCache.get(k)?.length)) {
        newsCache.set(k, incoming);
      }
      const list = newsCache.get(k) || [];
      const anyMissing = list.length > 0 && list.some((it) => !isValidContentImage(it.image));
      const hasBroken = list.some((it) => isBrokenSitesvUrl(it.image));
      if ((anyMissing || hasBroken) && !repairedCatsSet.has(k)) {
        catsNeedingRepair.push(k);
      }
    });
    renderNews(activeNews);

    const incomingKing = Array.isArray(data.king) ? data.king : [];
    if (incomingKing.length > 0 || allowEmptyOverwrite || !kingItems.length) {
      kingItems = incomingKing;
    }
    const kingAnyMissing = kingItems.length > 0 && kingItems.some((it) => !isValidContentImage(it.image));
    const kingHasBroken = kingItems.some((it) => isBrokenSitesvUrl(it.image));
    if ((kingAnyMissing || kingHasBroken) && !repairedCatsSet.has('king')) {
      catsNeedingRepair.push('king');
    }
    renderKing();

    enqueueImagePreload(collectAllImageUrls());

    if (catsNeedingRepair.length > 0 && navigator.onLine) {
      backfillMissingImagesFromOriginal(catsNeedingRepair);
    }
  };

  const autoSyncFromOriginalSite = async (force = false, priorityOrder = ['anime', 'jpop', 'about', 'king']) => {
    if (isPullingSite || (!navigator.onLine && !force)) return;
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
      const pulled = await pullOriginalSiteContent(priorityOrder, force);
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
        calendarEvents: siteJson?.calendarEvents || calendarEventsData,
        news: {
          anime: pulled.anime.length ? pulled.anime : (newsCache.get('anime') || []),
          jpop: pulled.jpop.length ? pulled.jpop : (newsCache.get('jpop') || []),
          about: pulled.about.length ? pulled.about : (newsCache.get('about') || [])
        },
        king: pulled.king.length ? pulled.king : kingItems
      };
      isPullingSite = false;
      applySiteContent(merged, false);
      if (force) {
        const imgCount = pulled.imagesFoundCount || 0;
        const secStr = lastPullDurationMs ? `${(lastPullDurationMs / 1000).toFixed(1)} 秒` : '';
        const msg =
          pulled.fetchedCount > 0
            ? imgCount > 0
              ? `已同步 ${pulled.fetchedCount} 筆文章（${imgCount} 張圖／${secStr}）`
              : `抓到 ${pulled.fetchedCount} 筆文章但 0 張圖（連點右上標籤 3 下看診斷）`
            : '抓取失敗（連點右上標籤 3 下看診斷）';
        showToast(msg, 3400);
      }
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
      autoSyncFromOriginalSite(false, [key]);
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
      autoSyncFromOriginalSite(false, ['king']);
    }
    renderKing();
  };

  if (edSel) edSel.onchange = renderKing;
  if (tpSel) tpSel.onchange = renderKing;
  if ($('kingRefreshBtn')) $('kingRefreshBtn').onclick = () => loadKing(true);

  // 立即從本機快取還原首屏資料
  const readInitialCachedData = () => {
    const keys = [
      CACHE_DATA_KEY,
      'jpmine_firebase_cache_v53',
      'jpmine_firebase_cache_v52',
      'jpmine_firebase_cache_v51',
      'jpmine_firebase_cache_v50',
      'jpmine_firebase_cache_v49'
    ];
    for (const k of keys) {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (_) {}
    }
    return null;
  };

  const initialCached = readInitialCachedData();
  if (initialCached) applySiteContent(initialCached, false);
  else {
    renderCarousel(cfg.defaultSlides);
    enqueueImagePreload(collectAllImageUrls());
  }

  // ==================== 5. 管理員介面與日曆後台編輯 ====================
  const ensureCalendarQuickButtons = () => {
    const loggedIn = Boolean(isAdmin && currentAdminUser);

    document.querySelectorAll('[data-calendar-key], .lazy-frame').forEach((frame) => {
      const calKey = frame.dataset.calendarKey || 'birthdayCalendarUrl';
      const card = frame.closest('.calendar-card, .card') || frame.parentElement;
      if (!card) return;

      let btn = card.querySelector('.admin-cal-quick-btn');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'admin-inline-edit-btn pill-btn admin-cal-quick-btn';
        btn.textContent = '✏️ 編輯日曆';
        btn.style.display = 'none';
        btn.style.flexShrink = '0';
        btn.onclick = () => openAdminEditor('calendar', calKey);

        const header = card.querySelector('.card-header');
        if (header) {
          header.style.display = 'flex';
          header.style.alignItems = 'flex-start';
          header.style.justifyContent = 'space-between';
          header.style.gap = '8px';
          header.appendChild(btn);
        } else {
          const bar = document.createElement('div');
          bar.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:8px;';
          bar.appendChild(btn);
          card.insertBefore(bar, frame);
        }
      }
      btn.style.display = loggedIn ? 'inline-flex' : 'none';
    });
  };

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
    ensureCalendarQuickButtons();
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
        ? (dataBust ? `${s.image}?v=54&t=${dataBust}` : `${s.image}?v=54`)
        : s.image;

      card.innerHTML = `
        <div class="admin-item-head">
          <strong class="admin-card-heading">第 ${idx + 1} 則輪播（固定對應第 ${idx + 1} 張圖）</strong>
        </div>
        <div class="admin-img-row">
          <img class="admin-preview-img" src="${escAttr(previewSrc)}" alt="預覽 ${idx + 1}" onerror="this.src='./日麥商標.png'" />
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
  let adminCalCatFilter = 'ALL';
  let adminCalSearch = '';
  let adminCalBatchOpen = false;

  const parseBatchCalendarLines = (rawText, isBday) => {
    const nowYear = new Date().getFullYear();
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const added = [];

    for (const line of lines) {
      const cols = line.split(/\s*[|｜\t]\s*/).map((c) => c.trim());
      if (cols.length < 2) continue;

      const rawDate = cols[0].replace(/\//g, '-');
      let dateStr = '';
      const fullMatch = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      const mdMatch = rawDate.match(/^(\d{1,2})-(\d{1,2})$/);
      if (fullMatch) {
        dateStr = toDateStr(Number(fullMatch[1]), Number(fullMatch[2]), Number(fullMatch[3]));
      } else if (mdMatch) {
        dateStr = toDateStr(isBday ? 2000 : nowYear, Number(mdMatch[1]), Number(mdMatch[2]));
      }
      if (!dateStr) continue;

      if (isBday) {
        let category = 'jpop';
        let title = '';
        let desc = '';

        if (cols.length >= 3 && /(j-?pop|藝人|動漫|角色|聲優)/i.test(cols[1])) {
          if (/動漫|角色/.test(cols[1])) category = 'anime';
          else if (/聲優/.test(cols[1])) category = 'seiyuu';
          title = cols[2] || '';
          desc = cols[3] || '';
        } else {
          title = cols[1] || '';
          desc = cols[2] || '';
        }
        if (title) added.push({ dateStr, category, title, desc, yearly: true });
      } else {
        const title = cols[1] || '';
        const timeStr = cols[2] || '';
        const desc = cols[3] || '';
        if (title) added.push({ dateStr, timeStr, title, desc, yearly: false });
      }
    }
    return added;
  };

  const renderAdminCalendarForm = () => {
    const wrap = $('admin-pane-calendar');
    if (!wrap) return;
    if (!draftData.calendarEvents) {
      draftData.calendarEvents = { birthdayCalendarUrl: [], concertCalendarUrl: [] };
    }
    const isBday = activeAdminCalKey === 'birthdayCalendarUrl';
    const list = draftData.calendarEvents[activeAdminCalKey] || [];

    const indexedList = list.map((ev, realIdx) => ({ ev, realIdx }));
    const filteredList = indexedList.filter(({ ev }) => {
      if (isBday && adminCalCatFilter !== 'ALL' && (ev.category || 'jpop') !== adminCalCatFilter) return false;
      if (adminCalSearch) {
        const kw = adminCalSearch.toLowerCase();
        const hay = `${ev.dateStr || ''} ${ev.title || ''} ${ev.desc || ''} ${ev.timeStr || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    const bdayFilterHtml = isBday
      ? `<select id="adminCalCatFilter" class="admin-input" style="max-width:150px;">
          <option value="ALL" ${adminCalCatFilter === 'ALL' ? 'selected' : ''}>全部分類</option>
          <option value="jpop" ${adminCalCatFilter === 'jpop' ? 'selected' : ''}>🟦 J-POP 藝人</option>
          <option value="anime" ${adminCalCatFilter === 'anime' ? 'selected' : ''}>🟨 動漫角色</option>
          <option value="seiyuu" ${adminCalCatFilter === 'seiyuu' ? 'selected' : ''}>🟪 聲優</option>
        </select>`
      : '';

    const batchPlaceholder = isBday
      ? '每行一筆，格式：MM-DD | 分類 | 壽星名稱 | 備註（選填）\n範例：\n05-12 | 聲優 | 花澤香菜 | 代表作：物語系列\n08-15 | 動漫角色 | 初音未來 | VOCALOID\n10-20 | J-POP | 米津玄師'
      : '每行一筆，格式：YYYY-MM-DD | 活動名稱 | 時間地點（選填） | 說明（選填）\n範例：\n2026-07-18 | YOASOBI 台北演唱會 | 19:00 ・ 台北小巨蛋 | 亞洲巡迴台北場';

    wrap.innerHTML = `
      <div class="admin-item-card" style="margin-bottom:10px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <select id="adminCalSelect" class="admin-input" style="max-width:220px;">
            <option value="birthdayCalendarUrl" ${isBday ? 'selected' : ''}>🎂 誕生日曆（含分類標籤）</option>
            <option value="concertCalendarUrl" ${!isBday ? 'selected' : ''}>🎤 演唱會／活動日曆</option>
          </select>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="adminToggleBatchCalBtn" type="button" class="admin-upload-btn pill-btn">📋 批次貼上</button>
            <button id="adminAddCalEventBtn" type="button" class="admin-upload-btn pill-btn">＋ 新增${isBday ? '壽星' : '活動'}</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <input id="adminCalSearchInput" class="admin-input" type="search" placeholder="🔍 搜尋名稱、備註或日期（如 05-12）..." value="${escAttr(adminCalSearch)}" style="flex:1;min-width:160px;" />
          ${bdayFilterHtml}
        </div>
        ${adminCalBatchOpen ? `
          <div style="margin-top:8px;padding-top:8px;border-top:1px dashed rgba(216,59,132,0.2);">
            <textarea id="adminCalBatchText" class="admin-textarea" style="min-height:92px;" placeholder="${escAttr(batchPlaceholder)}"></textarea>
            <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px;">
              <button id="adminRunBatchCalBtn" type="button" class="admin-save-btn pill-btn" style="padding:6px 14px;font-size:0.78rem;">匯入至列表</button>
            </div>
          </div>
        ` : ''}
        <p style="margin:6px 0 0;font-size:12px;color:#666;">目前共 ${list.length} 筆（顯示 ${filteredList.length} 筆）。編輯完成後請點擊下方「儲存並發布全站」。</p>
      </div>
      <div id="adminCalListWrap"></div>
    `;

    const listWrap = $('adminCalListWrap');
    if (!filteredList.length) {
      listWrap.innerHTML = `<div class="empty-state-card"><p>${list.length ? '沒有符合搜尋／篩選條件的項目。' : `目前尚無排定${isBday ? '壽星' : '活動'}，點擊右上角「＋ 新增${isBday ? '壽星' : '活動'}」即可建立。`}</p></div>`;
    } else {
      filteredList.forEach(({ ev, realIdx }) => {
        const card = document.createElement('div');
        card.className = 'admin-item-card';
        const catFieldHtml = isBday
          ? `<label class="admin-label">分類標籤
              <select class="admin-input" data-cal-field="category" data-idx="${realIdx}">
                <option value="jpop" ${(ev.category || 'jpop') === 'jpop' ? 'selected' : ''}>🟦 J-POP 藝人</option>
                <option value="anime" ${ev.category === 'anime' ? 'selected' : ''}>🟨 動漫角色</option>
                <option value="seiyuu" ${ev.category === 'seiyuu' ? 'selected' : ''}>🟪 聲優</option>
              </select>
            </label>`
          : `<label class="admin-label">時間／地點（選填）
              <input class="admin-input" type="text" placeholder="例：19:00 ・ 台北小巨蛋" value="${escAttr(ev.timeStr || '')}" data-cal-field="timeStr" data-idx="${realIdx}" />
            </label>`;

        card.innerHTML = `
          <div class="admin-item-head">
            <strong class="admin-card-heading">#${realIdx + 1} ${escHtml(ev.title || (isBday ? '新壽星' : '新活動'))}</strong>
            <button class="admin-del-btn pill-btn" type="button" data-cal-del="${realIdx}">刪除</button>
          </div>
          <div class="admin-grid-2">
            <label class="admin-label">${isBday ? '生日日期' : '活動日期'}
              <input class="admin-input" type="date" value="${escAttr(ev.dateStr || '')}" data-cal-field="dateStr" data-idx="${realIdx}" />
            </label>
            ${catFieldHtml}
          </div>
          <label class="admin-label">${isBday ? '壽星名稱（藝人／角色／聲優）' : '活動名稱'}
            <input class="admin-input" type="text" value="${escAttr(ev.title || '')}" data-cal-field="title" data-idx="${realIdx}" />
          </label>
          <label class="admin-label">${isBday ? '作品／團體備註（選填）' : '活動說明（選填）'}
            <input class="admin-input" type="text" value="${escAttr(ev.desc || '')}" data-cal-field="desc" data-idx="${realIdx}" />
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-top:4px;cursor:pointer;">
            <input type="checkbox" ${isBday ? (ev.yearly !== false ? 'checked' : '') : ev.yearly ? 'checked' : ''} data-cal-yearly="${realIdx}" /> 每年同月同日重複
          </label>
        `;
        listWrap.appendChild(card);
      });
    }

    $('adminCalSelect').onchange = (e) => {
      activeAdminCalKey = e.target.value;
      adminCalCatFilter = 'ALL';
      adminCalSearch = '';
      renderAdminCalendarForm();
    };

    $('adminToggleBatchCalBtn').onclick = () => {
      adminCalBatchOpen = !adminCalBatchOpen;
      renderAdminCalendarForm();
    };

    if ($('adminRunBatchCalBtn')) {
      $('adminRunBatchCalBtn').onclick = () => {
        const raw = $('adminCalBatchText')?.value || '';
        const parsed = parseBatchCalendarLines(raw, isBday);
        if (!parsed.length) {
          showToast('⚠️ 格式不符，請確認每行至少有「日期 | 名稱」');
          return;
        }
        draftData.calendarEvents[activeAdminCalKey].unshift(...parsed);
        adminCalBatchOpen = false;
        renderAdminCalendarForm();
        showToast(`✅ 已批次匯入 ${parsed.length} 筆資料`);
      };
    }

    $('adminCalSearchInput').oninput = (e) => {
      adminCalSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderAdminCalendarForm();
      const nextInp = $('adminCalSearchInput');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(pos, pos);
      }
    };

    if ($('adminCalCatFilter')) {
      $('adminCalCatFilter').onchange = (e) => {
        adminCalCatFilter = e.target.value;
        renderAdminCalendarForm();
      };
    }

    $('adminAddCalEventBtn').onclick = () => {
      const now = new Date();
      const todayStr = toDateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());
      adminCalSearch = '';
      draftData.calendarEvents[activeAdminCalKey].unshift({
        dateStr: todayStr,
        category: isBday ? (adminCalCatFilter !== 'ALL' ? adminCalCatFilter : 'jpop') : '',
        timeStr: '',
        title: '',
        desc: '',
        yearly: isBday
      });
      renderAdminCalendarForm();
    };

    listWrap.querySelectorAll('[data-cal-field]').forEach((inp) => {
      const handler = (e) => {
        const realIdx = Number(e.target.dataset.idx);
        const field = e.target.dataset.calField;
        draftData.calendarEvents[activeAdminCalKey][realIdx][field] = e.target.value;
        if (field === 'title') {
          const heading = inp.closest('.admin-item-card')?.querySelector('.admin-card-heading');
          if (heading) heading.textContent = `#${realIdx + 1} ${e.target.value || (isBday ? '新壽星' : '新活動')}`;
        }
      };
      inp.oninput = handler;
      inp.onchange = handler;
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
  ensureAdminCalendarTab();

  const openAdminEditor = (defaultTab = 'slides', targetCalKey = null) => {
    if (!isAdmin) return;
    ensureAdminCalendarTab();
    if (targetCalKey) {
      activeAdminCalKey = targetCalKey;
      adminCalCatFilter = 'ALL';
      adminCalSearch = '';
    }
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
          birthdayCalendarUrl: base.calendarEvents?.birthdayCalendarUrl || calendarEventsData.birthdayCalendarUrl || [],
          concertCalendarUrl: base.calendarEvents?.concertCalendarUrl || calendarEventsData.concertCalendarUrl || []
        },
        news: {
          anime: newsCache.get('anime')?.length ? newsCache.get('anime') : (base.news?.anime || []),
          jpop: newsCache.get('jpop')?.length ? newsCache.get('jpop') : (base.news?.jpop || []),
          about: newsCache.get('about')?.length ? newsCache.get('about') : (base.news?.about || [])
        },
        king: kingItems.length ? kingItems : (base.king || [])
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
        triggerBtn.textContent = '⏳ 並發抓取中...';
      }
      if (statusEl) statusEl.textContent = '⏳ 正在並發同步原網站文章與圖片...';

      const pulled = await pullOriginalSiteContent(cats, true);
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
        const secStr = lastPullDurationMs ? `${(lastPullDurationMs / 1000).toFixed(1)} 秒` : '';
        const okMsg = `✅ 已載入共 ${totalCount} 筆資料（含 ${pulled.imagesFoundCount} 張圖片／耗時 ${secStr}），請按「儲存並發布全站」。`;
        if (statusEl) statusEl.textContent = okMsg;
        if ($('firebaseStatusInfo')) $('firebaseStatusInfo').textContent = okMsg;
        showToast(`✅ 已載入 ${totalCount} 筆資料（${pulled.imagesFoundCount} 張圖／${secStr}）`);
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
      ensureAuthReady();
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
    if (fbCtx.authReady && fbCtx.auth) await fbCtx.fns.signOut(fbCtx.auth).catch(() => {});
    try { localStorage.removeItem(ADMIN_HINT_KEY); } catch (_) {}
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
      await ensureAuthReady();

      if (!fbCtx.authReady || !fbCtx.auth) {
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
        try { localStorage.setItem(ADMIN_HINT_KEY, '1'); } catch (_) {}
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
      await ensureFirestoreReady();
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
        draftData.calendarEvents[ck] = (draftData.calendarEvents?.[ck] || [])
          .filter((ev) => ev.dateStr && ev.title?.trim())
          .sort((a, b) => a.dateStr.slice(5).localeCompare(b.dateStr.slice(5)));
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

  // ==================== 6. 分層初始化 Firebase ====================
  const ensureFirestoreReady = () => {
    if (firestoreInitPromise) return firestoreInitPromise;
    firestoreInitPromise = (async () => {
      const hasValidFirebase =
        Boolean(cfg.firebaseConfig?.apiKey) &&
        !String(cfg.firebaseConfig.apiKey).includes('你的_API_KEY');

      if (!hasValidFirebase) {
        fbCtx.error = '尚未填入 Firebase 設定，請先更新 js/config.js 的 firebaseConfig 與 adminEmail。';
        resolveFirstSnapshot();
        return;
      }

      try {
        const [appMod, dbMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')
        ]);

        const fbApp = appMod.initializeApp(cfg.firebaseConfig);
        const db = dbMod.getFirestore(fbApp);
        fbCtx.app = fbApp;
        fbCtx.db = db;
        fbCtx.fns = { ...(fbCtx.fns || {}), ...dbMod };
        fbCtx.ready = true;

        dbMod.onSnapshot(
          dbMod.doc(db, 'siteContent', 'main'),
          (snap) => {
            if (snap.exists()) applySiteContent(snap.data(), false);
            resolveFirstSnapshot();
          },
          () => {
            resolveFirstSnapshot();
          }
        );
      } catch (err) {
        fbCtx.error = `Firebase 連線失敗（請檢查網路連線）：${err.message}`;
        resolveFirstSnapshot();
      }
    })();
    return firestoreInitPromise;
  };

  const ensureAuthReady = () => {
    if (authInitPromise) return authInitPromise;
    authInitPromise = (async () => {
      await ensureFirestoreReady();
      if (!fbCtx.app) return;
      try {
        const authMod = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js');
        const auth = authMod.getAuth(fbCtx.app);
        fbCtx.auth = auth;
        fbCtx.fns = { ...(fbCtx.fns || {}), ...authMod };
        fbCtx.authReady = true;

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
      } catch (err) {
        fbCtx.error = `驗證模組載入失敗：${err.message}`;
      }
    })();
    return authInitPromise;
  };

  // ==================== 7. 啟動時自動預載全站資料與離線圖片 ====================
  const startupPreloadAll = async () => {
    if (!navigator.onLine) return;

    await Promise.race([
      firstSnapshotPromise,
      new Promise((resolve) => setTimeout(resolve, 2500))
    ]);

    const emptyCats = [];
    if (!(newsCache.get('anime')?.length)) emptyCats.push('anime');
    if (!(newsCache.get('jpop')?.length)) emptyCats.push('jpop');
    if (!(newsCache.get('about')?.length)) emptyCats.push('about');
    if (!kingItems.length) emptyCats.push('king');

    if (emptyCats.length > 0 && navigator.onLine) {
      await autoSyncFromOriginalSite(false, emptyCats);
    }

    enqueueImagePreload(collectAllImageUrls());
  };

  if (window.location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=54').then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {});

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (didRecacheAfterSwControl) return;
      didRecacheAfterSwControl = true;
      enqueueImagePreload(collectAllImageUrls(), true);
    });
  }

  navigator.storage?.persist?.().catch(() => {});
  ensureFirestoreReady();
  try {
    if (localStorage.getItem(ADMIN_HINT_KEY) === '1') ensureAuthReady();
  } catch (_) {}

  setTimeout(() => {
    startupPreloadAll();
  }, 150);

  if (window.location.search.includes('debug=1')) {
    setTimeout(() => openMobileDiagModal(), 1000);
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
