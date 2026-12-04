document.addEventListener('DOMContentLoaded', () => {
  const cfg = window.JPMINE_CONFIG;
  const loadedPanes = new Set();

  // ==================== 1. 綁定外部按鈕與社群連結 ====================
  document.getElementById('btnFormLink').href = cfg.links.supplementForm;
  document.getElementById('btnSiteLink').href = cfg.links.officialSite;
  document.getElementById('btnInstagram').href = cfg.links.instagram;
  document.getElementById('btnThreads').href = cfg.links.threads;

  // ==================== 2. 網路圖片輪播 + 同步文字切換 ====================
  const track = document.getElementById('carouselTrack');
  const dotsWrap = document.getElementById('carouselDots');
  const captionBox = document.querySelector('.carousel-caption-box');
  const captionTag = document.getElementById('captionTag');
  const captionTitle = document.getElementById('captionTitle');
  const captionDesc = document.getElementById('captionDesc');

  let currentSlide = 0;
  let autoplayTimer = null;

  cfg.slides.forEach((slide, idx) => {
    const slideEl = document.createElement('div');
    slideEl.className = 'carousel-slide';

    const img = document.createElement('img');
    img.src = slide.image;
    img.alt = slide.title;
    img.loading = idx === 0 ? 'eager' : 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => {
      img.onerror = null;
      img.src = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80';
    };

    slideEl.appendChild(img);
    track.appendChild(slideEl);

    const dot = document.createElement('button');
    dot.className = `carousel-dot ${idx === 0 ? 'active' : ''}`;
    dot.setAttribute('aria-label', `切換至第 ${idx + 1} 張`);
    dot.addEventListener('click', () => goToSlide(idx));
    dotsWrap.appendChild(dot);
  });

  function updateCaption(index) {
    const item = cfg.slides[index];
    captionTag.textContent = item.tag;
    captionTitle.textContent = item.title;
    captionDesc.textContent = item.description;

    captionBox.classList.remove('caption-swap');
    void captionBox.offsetWidth;
    captionBox.classList.add('caption-swap');
  }

  function goToSlide(index) {
    const total = cfg.slides.length;
    currentSlide = (index + total) % total;
    track.style.transform = `translate3d(-${currentSlide * 100}%, 0, 0)`;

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
    if (Math.abs(diff) > 40) {
      goToSlide(diff > 0 ? currentSlide + 1 : currentSlide - 1);
    }
    startAutoplay();
  }, { passive: true });

  function startAutoplay() {
    clearInterval(autoplayTimer);
    autoplayTimer = setInterval(() => goToSlide(currentSlide + 1), 4500);
  }

  updateCaption(0);
  startAutoplay();

  // ==================== 3. Google 日曆視口懶載入 ====================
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

  // ==================== 4. 新聞與人氣王：多重引擎擷取與原生卡片渲染 ====================
  function renderMarkdownToBlocks(markdownText) {
    const lines = markdownText.split('\n');
    const blocks = [];
    let currentCard = null;
    const skipKeywords = [
      'Title:', 'URL Source:', 'Markdown Content:', 'Search this site',
      'Embedded Files', 'Skip to main content', 'Skip to navigation',
      'Google Sites', 'Report abuse', 'Page details', 'Page updated'
    ];

    function ensureCard() {
      if (!currentCard) {
        currentCard = document.createElement('div');
        currentCard.className = 'site-article-block';
      }
      return currentCard;
    }

    function flushCard() {
      if (currentCard && currentCard.children.length > 0) {
        blocks.push(currentCard);
      }
      currentCard = null;
    }

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line || line === '---' || line === '===') return;
      if (skipKeywords.some((kw) => line.startsWith(kw) || line === kw)) return;
      // 略過 Google Sites 頂部選單列項目
      if (/^\*\s+\[(首頁|表單區|日麥盃人氣王|得獎名單|日麥歷年新聞|動漫|J-POP|關於日麥|More)\]/i.test(line)) return;

      // 標題 (#, ##, ###)
      const headingMatch = line.match(/^#{1,4}\s+(.+)/);
      if (headingMatch) {
        const titleText = headingMatch[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
        if (titleText && titleText !== '日麥共同娛樂') {
          flushCard();
          const card = ensureCard();
          const h3 = document.createElement('h3');
          h3.textContent = titleText;
          card.appendChild(h3);
        }
        return;
      }

      // 圖片 ![alt](url)
      const imgMatch = line.match(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/);
      if (imgMatch) {
        const card = ensureCard();
        const img = document.createElement('img');
        img.src = imgMatch[2];
        img.alt = imgMatch[1] || '日麥共同娛樂圖片';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        card.appendChild(img);
        return;
      }

      // 列表項目 (* item 或 - item)
      const listMatch = line.match(/^[-*]\s+(.+)/);
      if (listMatch) {
        const card = ensureCard();
        let ul = card.querySelector('ul:last-child');
        if (!ul) {
          ul = document.createElement('ul');
          card.appendChild(ul);
        }
        const li = document.createElement('li');
        li.innerHTML = formatInlineLinks(listMatch[1]);
        ul.appendChild(li);
        return;
      }

      // 一般段落
      const card = ensureCard();
      const p = document.createElement('p');
      p.innerHTML = formatInlineLinks(line);
      card.appendChild(p);
    });

    flushCard();
    return blocks;
  }

  function formatInlineLinks(text) {
    const escaped = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return escaped.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }

  function extractFromRawHtml(rawHtml) {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const mainArea = doc.querySelector('[role="main"]') || doc.body;
    mainArea.querySelectorAll('script, style, nav, header, footer, [role="navigation"], [role="banner"]').forEach((el) => el.remove());

    const card = document.createElement('div');
    card.className = 'site-article-block';

    mainArea.querySelectorAll('h1, h2, h3, p, li, img').forEach((node) => {
      if (node.tagName === 'IMG') {
        const src = node.getAttribute('src');
        if (src && src.startsWith('http')) {
          const img = document.createElement('img');
          img.src = src;
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          card.appendChild(img);
        }
        return;
      }
      const txt = node.textContent.trim();
      if (!txt || ['Report abuse', 'Page details', 'Page updated', 'Google Sites'].includes(txt)) return;

      if (['H1', 'H2', 'H3'].includes(node.tagName)) {
        const h3 = document.createElement('h3');
        h3.textContent = txt;
        card.appendChild(h3);
      } else {
        const p = document.createElement('p');
        p.textContent = txt;
        card.appendChild(p);
      }
    });

    return card.children.length > 0 ? [card] : [];
  }

  async function fetchPageBlocks(targetUrl) {
    // 引擎 1：Jina Reader（可執行 JS 並穿透 X-Frame-Options）
    try {
      const res = await fetch(`https://r.jina.ai/${targetUrl}`, {
        headers: { 'Accept': 'text/plain' },
        signal: AbortSignal.timeout(10000)
      });
      if (res.ok) {
        const md = await res.text();
        const blocks = renderMarkdownToBlocks(md);
        if (blocks.length > 0) return blocks;
      }
    } catch (_) {}

    // 引擎 2：AllOrigins Raw HTML
    try {
      const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`, {
        signal: AbortSignal.timeout(9000)
      });
      if (res.ok) {
        const html = await res.text();
        const blocks = extractFromRawHtml(html);
        if (blocks.length > 0) return blocks;
      }
    } catch (_) {}

    // 引擎 3：CorsProxy.io
    try {
      const res = await fetch(`https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`, {
        signal: AbortSignal.timeout(9000)
      });
      if (res.ok) {
        const html = await res.text();
        const blocks = extractFromRawHtml(html);
        if (blocks.length > 0) return blocks;
      }
    } catch (_) {}

    throw new Error('All fetch engines failed');
  }

  async function loadPageContent(paneId, url, title, forceRefresh = false) {
    if (loadedPanes.has(paneId) && !forceRefresh) return;
    const pane = document.getElementById(paneId);
    pane.innerHTML = `<div class="skeleton-loader"><span>正在同步「${title}」最新內容...</span></div>`;

    try {
      const blocks = await fetchPageBlocks(url);
      pane.innerHTML = '';
      blocks.forEach((b) => pane.appendChild(b));
      loadedPanes.add(paneId);
    } catch (_) {
      pane.innerHTML = `
        <div class="empty-state-card">
          <p>目前網路連線較慢，可直接點擊下方按鈕瀏覽完整頁面：</p>
          <a class="fallback-cta-btn pill-btn" href="${url}" target="_blank" rel="noopener noreferrer">開啟「${title}」 ↗</a>
        </div>
      `;
    }
  }

  // ==================== 5. 新聞三子分頁切換 ====================
  const newsTabs = document.querySelectorAll('.sub-tab');
  let activeNewsKey = 'anime';

  function switchNewsTab(key, force = false) {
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

    loadPageContent(`reader-news-${key}`, info.url, info.label, force);
  }

  newsTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchNewsTab(btn.dataset.newsTab));
  });

  document.getElementById('newsRefreshBtn').addEventListener('click', () => {
    switchNewsTab(activeNewsKey, true);
  });

  document.getElementById('kingRefreshBtn').addEventListener('click', () => {
    const kingInfo = cfg.pages.king;
    loadPageContent('reader-king-list', kingInfo.url, kingInfo.label, true);
  });

  // ==================== 6. 底部懸浮膠囊導覽列切換 ====================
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
      switchNewsTab(activeNewsKey);
    } else if (target === 'king') {
      const kingInfo = cfg.pages.king;
      document.getElementById('kingExternalOpen').href = kingInfo.url;
      loadPageContent('reader-king-list', kingInfo.url, kingInfo.label);
    }
  }

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => switchMainPage(btn.dataset.target));
  });

  document.getElementById('headerBackBtn').addEventListener('click', () => {
    switchMainPage('home');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=3').catch(() => {});
  }
});
