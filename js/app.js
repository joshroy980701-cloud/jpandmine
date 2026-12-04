document.addEventListener('DOMContentLoaded', () => {
  const cfg = window.JPMINE_CONFIG;
  const newsDataCache = new Map();
  let kingAwardItems = [];
  let activeSlides = [...cfg.defaultSlides];

  // ==================== 0. 最高螢幕更新率 (120Hz / 144Hz) rAF 動畫調度器 ====================
  const HighRefreshScheduler = (() => {
    const tasks = new Set();
    let rafId = null;
    let lastTime = performance.now();

    function loop(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      tasks.forEach((task) => {
        const keepRunning = task(dt, now);
        if (!keepRunning) tasks.delete(task);
      });

      if (tasks.size > 0 && !document.hidden) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = null;
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && tasks.size > 0 && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(loop);
      }
    });

    return {
      add(fn) {
        tasks.add(fn);
        if (!rafId && !document.hidden) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      }
    };
  })();

  // ==================== 1. 綁定外部按鈕與社群連結 ====================
  document.getElementById('btnFormLink').href = cfg.links.supplementForm;
  document.getElementById('btnSiteLink').href = cfg.links.officialSite;
  document.getElementById('btnInstagram').href = cfg.links.instagram;
  document.getElementById('btnThreads').href = cfg.links.threads;

  // ==================== 2. 網站資料擷取引擎 ====================
  async function fetchRawSiteMarkdownOrHtml(targetUrl) {
    try {
      const res = await fetch(`https://r.jina.ai/${targetUrl}`, {
        headers: { 'Accept': 'text/plain' },
        signal: AbortSignal.timeout(10000)
      });
      if (res.ok) {
        const text = await res.text();
        if (text && text.length > 60) return { type: 'md', content: text };
      }
    } catch (_) {}

    try {
      const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`, {
        signal: AbortSignal.timeout(9000)
      });
      if (res.ok) {
        const html = await res.text();
        if (html && html.includes('<body')) return { type: 'html', content: html };
      }
    } catch (_) {}

    try {
      const res = await fetch(`https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`, {
        signal: AbortSignal.timeout(9000)
      });
      if (res.ok) {
        const html = await res.text();
        if (html && html.includes('<body')) return { type: 'html', content: html };
      }
    } catch (_) {}

    throw new Error('Fetch failed');
  }

  // 從官方首頁 (https://sites.google.com/view/jpandmine/) 擷取輪播區塊的真實圖片與文字
  function extractHomepageCarousel(payload) {
    const rawImages = [];
    const extractedCaptions = [];

    const addUniqueImage = (url) => {
      if (!url || !url.startsWith('http')) return;
      // 去除 Google CDN 尺寸後綴以比對是否為同一張原圖
      const baseKey = url.split('=')[0];
      if (!rawImages.some((existing) => existing.split('=')[0] === baseKey)) {
        rawImages.push(url);
      }
    };

    if (payload.type === 'md') {
      const lines = payload.content.split('\n');
      for (const raw of lines) {
        const line = raw.trim();
        // 遇到生日一覽或社群帳號連結即停止，確保只抓首頁輪播區的圖片
        if (line.includes('生日一覽') || line.includes('社群媒體帳號連結')) break;
        // 排除帶超連結的社群小圖示 [![Instagram](...)](...)
        if (/^\[!\[/.test(line)) continue;

        const imgMatch = line.match(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/);
        if (imgMatch) {
          addUniqueImage(imgMatch[2]);
          if (imgMatch[1] && imgMatch[1].trim() && imgMatch[1] !== 'Image') {
            extractedCaptions.push(imgMatch[1].trim());
          }
        }
      }
    } else {
      const doc = new DOMParser().parseFromString(payload.content, 'text/html');
      const main = doc.querySelector('[role="main"]') || doc.body;
      main.querySelectorAll('nav, header, footer, [role="navigation"]').forEach((el) => el.remove());

      // 1. 檢查 <img> 與 data-src
      main.querySelectorAll('img').forEach((img) => {
        if (img.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
        const src = img.getAttribute('src') || img.getAttribute('data-src');
        if (src && src.includes('googleusercontent.com')) {
          addUniqueImage(src);
        }
      });

      // 2. 檢查 Google Sites 輪播使用的背景圖 (style="background-image: url(...)")
      main.querySelectorAll('[style*="background-image"]').forEach((el) => {
        if (el.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
        const style = el.getAttribute('style') || '';
        const bgMatch = style.match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/);
        if (bgMatch && bgMatch[1].includes('googleusercontent.com')) {
          addUniqueImage(bgMatch[1]);
        }
      });
    }

    if (rawImages.length === 0) return null;

    return rawImages.map((imgUrl, idx) => {
      const preset = cfg.defaultSlides[idx];
      return {
        tag: preset ? preset.tag : `官方公告 #${idx + 1}`,
        title: extractedCaptions[idx] || (preset ? preset.title : '日麥共同娛樂最新情報'),
        description: preset ? preset.description : '點擊上方或前往官方網站查看更多活動詳情。',
        image: imgUrl
      };
    });
  }

  // ==================== 3. 首頁輪播控制器（120Hz/144Hz 物理阻尼 + 同步文字） ====================
  const track = document.getElementById('carouselTrack');
  const dotsWrap = document.getElementById('carouselDots');
  const captionBox = document.querySelector('.carousel-caption-box');
  const captionTag = document.getElementById('captionTag');
  const captionTitle = document.getElementById('captionTitle');
  const captionDesc = document.getElementById('captionDesc');

  let currentSlide = 0;
  let currentPercent = 0;
  let targetPercent = 0;
  let autoplayTimer = null;

  function renderCarouselSlides(slidesData) {
    activeSlides = slidesData;
    track.innerHTML = '';
    dotsWrap.innerHTML = '';
    currentSlide = 0;
    currentPercent = 0;
    targetPercent = 0;
    track.style.transform = 'translate3d(0, 0, 0)';

    activeSlides.forEach((slide, idx) => {
      const slideEl = document.createElement('div');
      slideEl.className = 'carousel-slide';

      const img = document.createElement('img');
      img.src = slide.image;
      img.alt = slide.title;
      img.loading = idx === 0 ? 'eager' : 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => {
        img.onerror = null;
        img.src = cfg.fallbackLogo;
      };

      slideEl.appendChild(img);
      track.appendChild(slideEl);

      const dot = document.createElement('button');
      dot.className = `carousel-dot ${idx === 0 ? 'active' : ''}`;
      dot.setAttribute('aria-label', `切換至第 ${idx + 1} 張`);
      dot.addEventListener('click', () => goToSlide(idx));
      dotsWrap.appendChild(dot);
    });

    updateCaption(0);
    startAutoplay();
  }

  function animateCarouselTrack() {
    HighRefreshScheduler.add((dt) => {
      const diff = targetPercent - currentPercent;
      if (Math.abs(diff) < 0.05) {
        currentPercent = targetPercent;
        track.style.transform = `translate3d(-${currentPercent}%, 0, 0)`;
        return false;
      }
      const factor = 1 - Math.exp(-16 * dt);
      currentPercent += diff * factor;
      track.style.transform = `translate3d(-${currentPercent}%, 0, 0)`;
      return true;
    });
  }

  function updateCaption(index) {
    const item = activeSlides[index] || activeSlides[0];
    if (!item) return;
    captionTag.textContent = item.tag;
    captionTitle.textContent = item.title;
    captionDesc.textContent = item.description;

    captionBox.classList.remove('caption-swap');
    void captionBox.offsetWidth;
    captionBox.classList.add('caption-swap');
  }

  function goToSlide(index) {
    const total = activeSlides.length;
    if (total === 0) return;
    currentSlide = (index + total) % total;
    targetPercent = currentSlide * 100;
    animateCarouselTrack();

    dotsWrap.querySelectorAll('.carousel-dot').forEach((d, i) => {
      d.classList.toggle('active', i === currentSlide);
    });
    updateCaption(currentSlide);
  }

  document.getElementById('carouselPrev').addEventListener('click', () => goToSlide(currentSlide - 1));
  document.getElementById('carouselNext').addEventListener('click', () => goToSlide(currentSlide + 1));

  let touchStartX = 0;
  const viewport = document.getElementById('carouselViewport');
  viewport.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    clearInterval(autoplayTimer);
  }, { passive: true });

  viewport.addEventListener('touchend', (e) => {
    const diff = touchStartX - e.changedTouches[0].screenX;
    if (Math.abs(diff) > 36) {
      goToSlide(diff > 0 ? currentSlide + 1 : currentSlide - 1);
    }
    startAutoplay();
  }, { passive: true });

  function startAutoplay() {
    clearInterval(autoplayTimer);
    if (activeSlides.length <= 1) return;
    autoplayTimer = setInterval(() => goToSlide(currentSlide + 1), 4500);
  }

  // 啟動時先顯示第一則標題，並立即從官方網站抓取真實輪播圖片
  updateCaption(0);
  (async function initSiteCarousel() {
    try {
      const payload = await fetchRawSiteMarkdownOrHtml(cfg.baseUrl);
      const siteSlides = extractHomepageCarousel(payload);
      if (siteSlides && siteSlides.length > 0) {
        renderCarouselSlides(siteSlides);
        return;
      }
    } catch (_) {}
    renderCarouselSlides(cfg.defaultSlides);
  })();

  // ==================== 4. Google 日曆視口懶載入 ====================
  const lazyFrames = document.querySelectorAll('.lazy-frame');
  const calendarObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const box = entry.target;
      const key = box.dataset.calendarKey;
      const iframe = document.createElement('iframe');
      iframe.src = cfg.calendars[key];
      iframe.title = box.dataset.title;
      iframe.loading = 'lazy';
      iframe.onload = () => {
        const loader = box.querySelector('.skeleton-loader');
        if (loader) loader.remove();
      };
      box.appendChild(iframe);
      obs.unobserve(box);
    });
  }, { rootMargin: '200px' });

  lazyFrames.forEach((el) => calendarObserver.observe(el));

  // ==================== 5. 解析網站文章與月份/屆數結構 ====================
  function parseStructuredSections(payload) {
    const items = [];
    const skipWords = [
      'Title:', 'URL Source:', 'Markdown Content:', 'Search this site',
      'Embedded Files', 'Skip to main content', 'Skip to navigation',
      'Google Sites', 'Report abuse', 'Page details', 'Page updated', '日麥共同娛樂'
    ];

    if (payload.type === 'md') {
      const lines = payload.content.split('\n');
      let currentMonth = '最新情報';
      let currentTitle = '';
      let currentTexts = [];
      let currentImage = '';
      let currentLink = '';

      const flushItem = () => {
        if (currentTitle || currentTexts.length > 0 || currentImage) {
          items.push({
            month: currentMonth,
            title: currentTitle || '日麥精選資訊',
            text: currentTexts.join(' ').trim(),
            image: currentImage,
            link: currentLink
          });
        }
        currentTitle = '';
        currentTexts = [];
        currentImage = '';
        currentLink = '';
      };

      lines.forEach((raw) => {
        const line = raw.trim();
        if (!line || line === '---' || line === '===') return;
        if (skipWords.some((w) => line === w || line.startsWith(w))) return;
        if (/^\*\s+\[(首頁|表單區|日麥盃人氣王|得獎名單|日麥歷年新聞|動漫|J-POP|關於日麥|More)\]/i.test(line)) return;

        const monthMatch = line.match(/^(?:#{1,4}\s*)?((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)(?:份|新聞|情報|資訊)?$/);
        if (monthMatch) {
          flushItem();
          currentMonth = monthMatch[1].replace(/\s+/g, '');
          return;
        }

        const hMatch = line.match(/^#{1,4}\s+(.+)/);
        if (hMatch) {
          flushItem();
          currentTitle = hMatch[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
          return;
        }

        const imgMatch = line.match(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/);
        if (imgMatch) {
          if (currentImage) flushItem();
          currentImage = imgMatch[2];
          if (!currentTitle && imgMatch[1]) currentTitle = imgMatch[1];
          return;
        }

        const linkMatch = line.match(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/);
        if (linkMatch) {
          currentLink = linkMatch[2];
          currentTexts.push(linkMatch[1]);
          return;
        }

        currentTexts.push(line.replace(/^[-*]\s+/, ''));
      });
      flushItem();
    } else {
      const doc = new DOMParser().parseFromString(payload.content, 'text/html');
      const main = doc.querySelector('[role="main"]') || doc.body;
      main.querySelectorAll('script, style, nav, header, footer, [role="navigation"]').forEach((el) => el.remove());

      let currentMonth = '最新情報';
      main.querySelectorAll('section').forEach((sec) => {
        const rawTxt = sec.textContent.replace(/\s+/g, ' ').trim();
        if (!rawTxt || skipWords.includes(rawTxt)) return;

        const mMatch = rawTxt.match(/^((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)(?:份|新聞)?$/);
        if (mMatch) {
          currentMonth = mMatch[1].replace(/\s+/g, '');
          return;
        }

        const h = sec.querySelector('h1, h2, h3');
        const img = sec.querySelector('img[src^="http"]');
        const a = sec.querySelector('a[href^="http"]');
        const ps = Array.from(sec.querySelectorAll('p, li'))
          .map((el) => el.textContent.trim())
          .filter((t) => t && !skipWords.includes(t));

        items.push({
          month: currentMonth,
          title: h ? h.textContent.trim() : (ps[0] || '日麥情報'),
          text: h ? ps.join(' ') : ps.slice(1).join(' '),
          image: img ? img.src : '',
          link: a ? a.href : ''
        });
      });
    }

    return items;
  }

  // ==================== 6. 新聞頁面：按月份分類 + 網站同排版網格 ====================
  const newsTabs = document.querySelectorAll('.sub-tab');
  const newsMonthBar = document.getElementById('newsMonthBar');
  let activeNewsKey = 'anime';

  function renderNewsView(key, selectedMonth = 'ALL') {
    const pane = document.getElementById(`reader-news-${key}`);
    const items = newsDataCache.get(key) || [];

    if (items.length === 0) {
      newsMonthBar.innerHTML = '';
      pane.innerHTML = `
        <div class="empty-state-card">
          <p>目前此分類尚無公開文章，或可前往官方原網頁檢視。</p>
          <a class="fallback-cta-btn pill-btn" href="${cfg.pages.news[key].url}" target="_blank" rel="noopener noreferrer">前往原網頁查看 ↗</a>
        </div>
      `;
      return;
    }

    const months = Array.from(new Set(items.map((it) => it.month)));

    if (key === 'about') {
      newsMonthBar.innerHTML = '';
    } else {
      newsMonthBar.innerHTML = '';
      const allBtn = document.createElement('button');
      allBtn.className = `month-chip pill-btn ${selectedMonth === 'ALL' ? 'active' : ''}`;
      allBtn.textContent = '全部月份';
      allBtn.addEventListener('click', () => renderNewsView(key, 'ALL'));
      newsMonthBar.appendChild(allBtn);

      months.forEach((m) => {
        const btn = document.createElement('button');
        btn.className = `month-chip pill-btn ${selectedMonth === m ? 'active' : ''}`;
        btn.textContent = m;
        btn.addEventListener('click', () => renderNewsView(key, m));
        newsMonthBar.appendChild(btn);
      });
    }

    const targetMonths = selectedMonth === 'ALL' ? months : [selectedMonth];
    pane.innerHTML = '';

    targetMonths.forEach((monthName) => {
      const groupItems = items.filter((it) => it.month === monthName);
      if (groupItems.length === 0) return;

      const section = document.createElement('section');
      section.className = 'month-section';

      if (key !== 'about') {
        section.innerHTML = `
          <div class="month-section-header">
            <span class="month-section-title">📅 ${monthName}</span>
            <span class="month-section-count">${groupItems.length} 則情報</span>
          </div>
        `;
      }

      const grid = document.createElement('div');
      grid.className = 'sites-news-grid';

      groupItems.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'news-media-card';

        const thumbHtml = item.image
          ? `<div class="news-media-thumb"><img src="${item.image}" alt="${item.title}" loading="lazy" referrerpolicy="no-referrer" /></div>`
          : '';

        const linkHtml = item.link
          ? `<a class="news-media-link pill-btn" href="${item.link}" target="_blank" rel="noopener noreferrer">查看原貼文 ↗</a>`
          : '';

        card.innerHTML = `
          ${thumbHtml}
          <div class="news-media-body">
            <h3 class="news-media-title">${item.title}</h3>
            ${item.text ? `<p class="news-media-text">${item.text}</p>` : ''}
            ${linkHtml}
          </div>
        `;
        grid.appendChild(card);
      });

      section.appendChild(grid);
      pane.appendChild(section);
    });
  }

  async function loadNewsTab(key, forceRefresh = false) {
    activeNewsKey = key;
    const info = cfg.pages.news[key];
    document.getElementById('newsCurrentLabel').textContent = info.label;
    document.getElementById('newsExternalOpen').href = info.url;

    newsTabs.forEach((btn) => {
      const isMatch = btn.dataset.newsTab === key;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });

    ['anime', 'jpop', 'about'].forEach((k) => {
      document.getElementById(`reader-news-${k}`).classList.toggle('active', k === key);
    });

    if (newsDataCache.has(key) && !forceRefresh) {
      renderNewsView(key, 'ALL');
      return;
    }

    const pane = document.getElementById(`reader-news-${key}`);
    newsMonthBar.innerHTML = '';
    pane.innerHTML = `<div class="skeleton-loader"><span>正在依月份整理「${info.label}」...</span></div>`;

    try {
      const payload = await fetchRawSiteMarkdownOrHtml(info.url);
      const parsed = parseStructuredSections(payload);
      newsDataCache.set(key, parsed);
      renderNewsView(key, 'ALL');
    } catch (_) {
      pane.innerHTML = `
        <div class="empty-state-card">
          <p>行動網路連線較慢，可直接點擊下方按鈕開啟原網頁：</p>
          <a class="fallback-cta-btn pill-btn" href="${info.url}" target="_blank" rel="noopener noreferrer">開啟「${info.label}」 ↗</a>
        </div>
      `;
    }
  }

  newsTabs.forEach((btn) => {
    btn.addEventListener('click', () => loadNewsTab(btn.dataset.newsTab));
  });

  document.getElementById('newsRefreshBtn').addEventListener('click', () => {
    loadNewsTab(activeNewsKey, true);
  });

  // ==================== 7. 人氣王頁面：雙膠囊下拉選單 ====================
  const kingEditionSelect = document.getElementById('kingEditionSelect');
  const kingTypeSelect = document.getElementById('kingTypeSelect');

  function detectEdition(text) {
    const match = text.match(/(第[一二三四五六七八九十\d]+屆)/);
    return match ? match[1] : '第二屆';
  }

  function detectKingType(text) {
    if (/J-?POP|藝人|歌手|樂團/i.test(text)) return 'J-POP';
    if (/聲優|配音|CV/i.test(text)) return '聲優';
    if (/動漫|角色|動畫/i.test(text)) return '動漫角色';
    return '綜合人氣王';
  }

  function syncKingDropdownOptions(items) {
    const editions = Array.from(new Set(items.map((it) => it.edition)));
    const types = Array.from(new Set(items.map((it) => it.kingType)));

    if (editions.length > 0) {
      kingEditionSelect.innerHTML = `<option value="ALL">📅 全部屆數</option>` +
        editions.map((ed) => `<option value="${ed}">🏆 ${ed}日麥盃</option>`).join('');
    }
    if (types.length > 0) {
      kingTypeSelect.innerHTML = `<option value="ALL">✨ 全部人氣王類型</option>` +
        types.map((tp) => `<option value="${tp}">🎯 ${tp}</option>`).join('');
    }
  }

  function renderKingShowcase() {
    const pane = document.getElementById('reader-king-list');
    const selectedEd = kingEditionSelect.value;
    const selectedTp = kingTypeSelect.value;

    const filtered = kingAwardItems.filter((item) => {
      const matchEd = selectedEd === 'ALL' || item.edition === selectedEd;
      const matchTp = selectedTp === 'ALL' || item.kingType === selectedTp;
      return matchEd && matchTp;
    });

    if (filtered.length === 0) {
      pane.innerHTML = `
        <div class="empty-state-card">
          <p>目前篩選條件下尚無對應得獎紀錄，請切換其他屆數或類型，或前往原網頁查看。</p>
          <a class="fallback-cta-btn pill-btn" href="${cfg.pages.king.url}" target="_blank" rel="noopener noreferrer">前往得獎名單原網頁 ↗</a>
        </div>
      `;
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'king-showcase-grid';

    filtered.forEach((item) => {
      const card = document.createElement('article');
      card.className = 'king-award-card';

      const thumbHtml = item.image
        ? `<div class="king-award-thumb"><img src="${item.image}" alt="${item.title}" loading="lazy" referrerpolicy="no-referrer" /></div>`
        : '';

      card.innerHTML = `
        ${thumbHtml}
        <div class="king-award-body">
          <div class="king-badges-row">
            <span class="king-badge edition">🏆 ${item.edition}日麥盃</span>
            <span class="king-badge type">${item.kingType}</span>
          </div>
          <h3 class="king-winner-title">${item.title}</h3>
          ${item.text ? `<p class="king-winner-desc">${item.text}</p>` : ''}
        </div>
      `;
      grid.appendChild(card);
    });

    pane.innerHTML = '';
    pane.appendChild(grid);
  }

  async function loadKingPage(forceRefresh = false) {
    const kingInfo = cfg.pages.king;
    document.getElementById('kingExternalOpen').href = kingInfo.url;

    if (kingAwardItems.length > 0 && !forceRefresh) {
      renderKingShowcase();
      return;
    }

    const pane = document.getElementById('reader-king-list');
    pane.innerHTML = `<div class="skeleton-loader"><span>正在載入歷屆日麥盃得獎名單...</span></div>`;

    try {
      const payload = await fetchRawSiteMarkdownOrHtml(kingInfo.url);
      const rawItems = parseStructuredSections(payload);
      let currentEd = '第二屆';
      let currentTp = '動漫角色';

      kingAwardItems = rawItems.map((it) => {
        const combined = `${it.month} ${it.title} ${it.text}`;
        if (/第[一二三四五六七八九十\d]+屆/.test(combined)) {
          currentEd = detectEdition(combined);
        }
        if (/J-?POP|藝人|聲優|動漫|角色/i.test(combined)) {
          currentTp = detectKingType(combined);
        }
        return {
          ...it,
          edition: currentEd,
          kingType: currentTp
        };
      });

      syncKingDropdownOptions(kingAwardItems);
      renderKingShowcase();
    } catch (_) {
      pane.innerHTML = `
        <div class="empty-state-card">
          <p>行動網路連線較慢，可直接前往官方網站查看得獎名單：</p>
          <a class="fallback-cta-btn pill-btn" href="${kingInfo.url}" target="_blank" rel="noopener noreferrer">開啟得獎名單 ↗</a>
        </div>
      `;
    }
  }

  kingEditionSelect.addEventListener('change', renderKingShowcase);
  kingTypeSelect.addEventListener('change', renderKingShowcase);
  document.getElementById('kingRefreshBtn').addEventListener('click', () => loadKingPage(true));

  // ==================== 8. 底部懸浮膠囊導覽列切換 ====================
  const navItems = document.querySelectorAll('.nav-item');
  const pageViews = document.querySelectorAll('.page-view');
  const statusBadge = document.getElementById('headerStatusBadge');
  const badgeNames = { home: '首頁', news: '新聞', king: '人氣王' };

  function switchMainPage(target) {
    navItems.forEach((btn) => {
      const isMatch = btn.dataset.target === target;
      btn.classList.toggle('active', isMatch);
      if (isMatch) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    pageViews.forEach((view) => {
      view.classList.toggle('active', view.id === `view-${target}`);
    });

    statusBadge.textContent = badgeNames[target];
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (target === 'news') {
      loadNewsTab(activeNewsKey);
    } else if (target === 'king') {
      loadKingPage();
    }
  }

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => switchMainPage(btn.dataset.target));
  });

  document.getElementById('headerBackBtn').addEventListener('click', () => {
    switchMainPage('home');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=5').catch(() => {});
  }
});