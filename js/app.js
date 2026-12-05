document.addEventListener('DOMContentLoaded', () => {
  const cfg = window.JPMINE_CONFIG;
  const $ = (id) => document.getElementById(id);
  const newsCache = new Map();
  let kingItems = [];
  let slides = [...cfg.defaultSlides];
  let siteJson = null;

  const bindLinks = (links = {}) => {
    $('btnFormLink').href = links.form || cfg.links.supplementForm;
    $('btnSiteLink').href = cfg.links.officialSite;
    $('btnInstagram').href = cfg.links.instagram;
    $('btnThreads').href = cfg.links.threads;
    if (links.anime) cfg.pages.news.anime.url = links.anime;
    if (links.jpop) cfg.pages.news.jpop.url = links.jpop;
    if (links.about) cfg.pages.news.about.url = links.about;
    if (links.king) cfg.pages.king.url = links.king;
  };
  bindLinks();

  const cleanUrl = (raw = '') => {
    let url = raw.replace(/&amp;/g, '&').trim();
    if (url.startsWith('/')) url = `https://sites.google.com${url}`;
    if (url.includes('google.com/url?')) {
      try { url = new URL(url).searchParams.get('q') || url; } catch (_) {}
    }
    return url;
  };

  const normImg = (raw = '', w = 1200) => {
    let url = cleanUrl(raw).replace(/[,;]+$/, '');
    if (url.startsWith('//')) url = `https:${url}`;
    if (!url.startsWith('http') && !url.startsWith('./')) return '';
    return url.includes('googleusercontent.com') ? url.replace(/=w\d+[^&"']*/, `=w${w}`) : url;
  };

  const makeImg = (raw, alt, eager = false) => {
    const src = normImg(raw) || cfg.fallbackLogo;
    const img = Object.assign(document.createElement('img'), {
      src, alt: alt || '日麥共同娛樂', loading: eager ? 'eager' : 'lazy', referrerPolicy: 'no-referrer'
    });
    if (src === cfg.fallbackLogo) img.classList.add('is-fallback-logo');

    let triedProxy = false;
    img.onerror = () => {
      if (!triedProxy && src.startsWith('http')) {
        triedProxy = true;
        img.src = `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=1200&output=jpg`;
        return;
      }
      img.onerror = null;
      const box = img.closest('.news-media-thumb, .king-award-thumb');
      if (box) box.style.display = 'none';
      else { img.src = cfg.fallbackLogo; img.classList.add('is-fallback-logo'); }
    };
    return img;
  };

  const getSiteData = async (bust = false) => {
    if (siteJson && !bust) return siteJson;
    try {
      const res = await fetch(`./data/site-data.json?t=${Date.now()}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(6000)
      });
      if (res.ok) {
        siteJson = await res.json();
        bindLinks(siteJson.links);
        return siteJson;
      }
    } catch (_) {}
    return null;
  };

  // 首頁輪播控制
  const track = $('carouselTrack');
  const dotsWrap = $('carouselDots');
  const capBox = document.querySelector('.carousel-caption-box');
  let curIdx = 0, curPct = 0, tgtPct = 0, rafId = null, autoTimer = null;

  const updateCaption = (i) => {
    const item = slides[i] || slides[0];
    $('captionTag').textContent = item.tag;
    $('captionTitle').textContent = item.title;
    $('captionDesc').textContent = item.description;
    capBox.classList.remove('caption-swap');
    void capBox.offsetWidth;
    capBox.classList.add('caption-swap');
  };

  const animateTrack = () => {
    if (rafId) return;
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
    dotsWrap.querySelectorAll('.carousel-dot').forEach((d, idx) => d.classList.toggle('active', idx === curIdx));
    updateCaption(curIdx);
  };

  const startAuto = () => {
    clearInterval(autoTimer);
    if (slides.length > 1) autoTimer = setInterval(() => goTo(curIdx + 1), 4500);
  };

  const renderCarousel = (list) => {
    slides = list;
    track.innerHTML = '';
    dotsWrap.innerHTML = '';
    curIdx = curPct = tgtPct = 0;
    track.style.transform = 'translate3d(0,0,0)';

    slides.forEach((s, i) => {
      const slide = document.createElement('div');
      slide.className = 'carousel-slide';
            const imgUrl = s.image.startsWith('./data/') ? `${s.image}?v=15` : s.image;
      slide.appendChild(makeImg(imgUrl, s.title, i === 0));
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

  $('carouselPrev').onclick = () => goTo(curIdx - 1);
  $('carouselNext').onclick = () => goTo(curIdx + 1);

  let touchX = 0;
  const vp = $('carouselViewport');
  vp.addEventListener('touchstart', (e) => { touchX = e.changedTouches[0].screenX; clearInterval(autoTimer); }, { passive: true });
  vp.addEventListener('touchend', (e) => {
    const dx = touchX - e.changedTouches[0].screenX;
    if (Math.abs(dx) > 36) goTo(dx > 0 ? curIdx + 1 : curIdx - 1);
    startAuto();
  }, { passive: true });

  // 初始化首頁輪播：若同步檔已有非商標真圖直接顯示，否則即時從官方網站擷取 4 張海報
  updateCaption(0);
  (async () => {
    const data = await getSiteData();
    const hasRealSlides = data?.slides?.some((s) => s.image && !s.image.includes('日麥商標'));
    if (hasRealSlides) return renderCarousel(data.slides);

    try {
      const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(cfg.baseUrl)}`, { signal: AbortSignal.timeout(8000) });
      const rawHtml = await res.text();
      const decoded = rawHtml
        .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/\\\//g, '/');
      const all = decoded.match(/https:\/\/lh[1-6]\.googleusercontent\.com\/[^\s"'<>\\)\]]+/g) || [];
      const unique = [];
      const seen = new Set();
      for (const u of all) {
        if (/=[sw]([1-8]\d|9\d)(?:$|[^0-9])/.test(u)) continue;
        const key = u.split('=')[0];
        if (!seen.has(key)) { seen.add(key); unique.push(normImg(u, 1280)); }
      }
      const posters = unique.length >= 5 ? unique.slice(1, 5) : unique.slice(0, 4);
      if (posters.length) return renderCarousel(cfg.defaultSlides.map((s, i) => ({ ...s, image: posters[i % posters.length] })));
    } catch (_) {}

    renderCarousel(data?.slides || cfg.defaultSlides);
  })();

  // Google 日曆懶載入
  const calObs = new IntersectionObserver((entries, obs) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const box = en.target;
      const iframe = Object.assign(document.createElement('iframe'), {
        src: cfg.calendars[box.dataset.calendarKey], title: box.dataset.title, loading: 'lazy'
      });
      iframe.onload = () => box.querySelector('.skeleton-loader')?.remove();
      box.appendChild(iframe);
      obs.unobserve(box);
    });
  }, { rootMargin: '200px' });
  document.querySelectorAll('.lazy-frame').forEach((el) => calObs.observe(el));

  // 新聞頁面
  const newsTabs = document.querySelectorAll('.sub-tab');
  const monthBar = $('newsMonthBar');
  let activeNews = 'anime';

  const renderNews = (key, selMonth = 'ALL') => {
    const pane = $(`reader-news-${key}`);
    const items = newsCache.get(key) || [];
    const fallbackUrl = cfg.pages.news[key].url;
    monthBar.innerHTML = '';

    if (!items.length) {
      pane.innerHTML = `<div class="empty-state-card"><p>尚未同步到此分類文章，可直接前往官方原網頁查看。</p><a class="fallback-cta-btn pill-btn" href="${fallbackUrl}" target="_blank" rel="noopener noreferrer">前往原網頁 ↗</a></div>`;
      return;
    }

    const months = [...new Set(items.map((it) => it.month))];
    if (key !== 'about') {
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
        sec.innerHTML = `<div class="month-section-header"><span class="month-section-title">📅 ${m}</span><span class="month-section-count">${list.length} 則情報</span></div>`;
      }
      const grid = document.createElement('div');
      grid.className = 'sites-news-grid';

      list.forEach((it) => {
        const card = document.createElement('article');
        card.className = 'news-media-card';
        if (it.image) {
          const thumb = document.createElement('div');
          thumb.className = 'news-media-thumb';
          thumb.appendChild(makeImg(it.image, it.title));
          card.appendChild(thumb);
        }
        const body = document.createElement('div');
        body.className = 'news-media-body';
        body.innerHTML = `<h3 class="news-media-title">${it.title}</h3>${it.text ? `<p class="news-media-text">${it.text}</p>` : ''}<a class="news-media-link pill-btn" href="${cleanUrl(it.link) || fallbackUrl}" target="_blank" rel="noopener noreferrer">查看文章來源 ↗</a>`;
        card.appendChild(body);
        grid.appendChild(card);
      });
      sec.appendChild(grid);
      pane.appendChild(sec);
    });
  };

  const loadNews = async (key, force = false) => {
    activeNews = key;
    const info = cfg.pages.news[key];
    $('newsCurrentLabel').textContent = info.label;
    $('newsExternalOpen').href = info.url;
    newsTabs.forEach((b) => {
      const on = b.dataset.newsTab === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    ['anime', 'jpop', 'about'].forEach((k) => $(`reader-news-${k}`).classList.toggle('active', k === key));

    if (newsCache.has(key) && !force) return renderNews(key);
    $(`reader-news-${key}`).innerHTML = `<div class="skeleton-loader"><span>正在載入「${info.label}」...</span></div>`;
    const data = await getSiteData(force);
    newsCache.set(key, data?.news?.[key] || []);
    renderNews(key);
  };

  newsTabs.forEach((b) => { b.onclick = () => loadNews(b.dataset.newsTab); });
  $('newsRefreshBtn').onclick = () => loadNews(activeNews, true);

  // 人氣王頁面
  const edSel = $('kingEditionSelect');
  const tpSel = $('kingTypeSelect');

  const renderKing = () => {
    const isFirst = edSel.value === '第一屆';
    const dailyOpt = tpSel.querySelector('option[data-second-only="true"]');
    if (dailyOpt) {
      dailyOpt.disabled = dailyOpt.hidden = isFirst;
      if (isFirst && tpSel.value === '每日一首') tpSel.value = 'ALL';
    }

    const pane = $('reader-king-list');
    const list = kingItems.filter((it) =>
      (edSel.value === 'ALL' || it.edition === edSel.value) &&
      (tpSel.value === 'ALL' || it.kingType === tpSel.value)
    );

    if (!list.length) {
      pane.innerHTML = `<div class="empty-state-card"><p>目前篩選條件尚無對應得獎紀錄。</p><a class="fallback-cta-btn pill-btn" href="${cfg.pages.king.url}" target="_blank" rel="noopener noreferrer">前往得獎名單原網頁 ↗</a></div>`;
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'king-showcase-grid';
    list.forEach((it) => {
      const card = document.createElement('article');
      card.className = 'king-award-card';
      if (it.image) {
        const thumb = document.createElement('div');
        thumb.className = 'king-award-thumb';
        thumb.appendChild(makeImg(it.image, it.title));
        card.appendChild(thumb);
      }
      const body = document.createElement('div');
      body.className = 'king-award-body';
      body.innerHTML = `<div class="king-badges-row"><span class="king-badge edition">🏆 ${it.edition}日麥盃</span><span class="king-badge type">${it.kingType}</span></div><h3 class="king-winner-title">${it.title}</h3>${it.text ? `<p class="king-winner-desc">${it.text}</p>` : ''}`;
      card.appendChild(body);
      grid.appendChild(card);
    });
    pane.innerHTML = '';
    pane.appendChild(grid);
  };

  const loadKing = async (force = false) => {
    $('kingExternalOpen').href = cfg.pages.king.url;
    if (kingItems.length && !force) return renderKing();
    $('reader-king-list').innerHTML = `<div class="skeleton-loader"><span>正在載入得獎名單...</span></div>`;
    const data = await getSiteData(force);
    kingItems = data?.king || [];
    renderKing();
  };

  edSel.onchange = tpSel.onchange = renderKing;
  $('kingRefreshBtn').onclick = () => loadKing(true);

  // 底部導覽列
  const navBtns = document.querySelectorAll('.nav-item');
  const badges = { home: '首頁', news: '新聞', king: '人氣王' };

  const switchPage = (target) => {
    navBtns.forEach((b) => {
      const on = b.dataset.target === target;
      b.classList.toggle('active', on);
      on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    });
    document.querySelectorAll('.page-view').forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
    $('headerStatusBadge').textContent = badges[target];
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (target === 'news') loadNews(activeNews);
    if (target === 'king') loadKing();
  };

  navBtns.forEach((b) => { b.onclick = () => switchPage(b.dataset.target); });
  $('headerBackBtn').onclick = () => switchPage('home');
  navigator.serviceWorker?.register('./sw.js?v=14').catch(() => {});
});
