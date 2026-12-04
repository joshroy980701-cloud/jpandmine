document.addEventListener('DOMContentLoaded', () => {
  const cfg = window.JPMINE_CONFIG;
  const loadedPanes = new Set();

  // ==================== 1. 綁定外部按鈕與社群連結 ====================
  document.getElementById('btnFormLink').href = cfg.links.supplementForm;
  document.getElementById('btnSiteLink').href = cfg.links.officialSite;
  document.getElementById('btnInstagram').href = cfg.links.instagram;
  document.getElementById('btnThreads').href = cfg.links.threads;

  // ==================== 2. 圖片輪播 + 同步文字切換 ====================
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
    // 若外部自訂圖片載入失敗，自動退回內建向量圖避免破圖
    img.onerror = () => {
      img.src = createBannerSvg('#0f172a', '#1e293b', '#38bdf8', slide.tag, slide.title, '日麥共同娛樂');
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

  // ==================== 4. 繞過 X-Frame-Options：即時網頁內容擷取引擎 ====================
  async function fetchGoogleSiteHtml(targetUrl) {
    const proxies = [
      async () => {
        const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`, { signal: AbortSignal.timeout(9000) });
        if (!res.ok) throw new Error('allorigins failed');
        const data = await res.json();
        return data.contents;
      },
      async () => {
        const res = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`, { signal: AbortSignal.timeout(9000) });
        if (!res.ok) throw new Error('codetabs failed');
        return await res.text();
      }
    ];

    for (const attempt of proxies) {
      try {
        const html = await attempt();
        if (html && html.includes('<body')) return html;
      } catch (_) {
        // 嘗試下一個節點
      }
    }
    throw new Error('無法取得網頁資料');
  }

  function extractCleanBlocks(rawHtml) {
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const mainArea = doc.querySelector('[role="main"]') || doc.body;

    // 移除 Google Sites 導覽列與系統雜訊
    mainArea.querySelectorAll('script, style, nav, header, footer, [role="navigation"], [role="banner"]').forEach((el) => el.remove());

    const blocks = [];
    const sections = mainArea.querySelectorAll('section');

    if (sections.length > 0) {
      sections.forEach((sec) => {
        const text = sec.textContent.replace(/\s+/g, ' ').trim();
        if (!text || text === 'Google Sites' || text === 'Report abuse' || text === 'Page details') return;

        const card = document.createElement('div');
        card.className = 'site-article-block';

        sec.querySelectorAll('h1, h2, h3, p, ul, ol, img').forEach((node) => {
          if (node.tagName === 'IMG') {
            const src = node.getAttribute('src');
            if (src && src.startsWith('http')) {
              const img = document.createElement('img');
              img.src = src;
              img.loading = 'lazy';
              card.appendChild(img);
            }
            return;
          }
          const cleanText = node.textContent.trim();
          if (!cleanText || ['Report abuse', 'Page details', 'Page updated'].includes(cleanText)) return;

          if (['H1', 'H2', 'H3'].includes(node.tagName)) {
            const h = document.createElement('h3');
            h.textContent = cleanText;
            card.appendChild(h);
          } else if (node.tagName === 'P') {
            const p = document.createElement('p');
            p.textContent = cleanText;
            card.appendChild(p);
          } else if (node.tagName === 'UL' || node.tagName === 'OL') {
            const ul = document.createElement('ul');
            node.querySelectorAll('li').forEach((li) => {
              const t = li.textContent.trim();
              if (t) {
                const item = document.createElement('li');
                item.textContent = t;
                ul.appendChild(item);
              }
            });
            if (ul.children.length > 0) card.appendChild(ul);
          }
        });

        if (card.children.length > 0) blocks.push(card);
      });
    }
    return blocks;
  }

  async function loadPageContent(paneId, url, title, forceRefresh = false) {
    if (loadedPanes.has(paneId) && !forceRefresh) return;
    const pane = document.getElementById(paneId);
    pane.innerHTML = `<div class="skeleton-loader"><span>正在同步「${title}」最新資料...</span></div>`;

    try {
      const html = await fetchGoogleSiteHtml(url);
      const blocks = extractCleanBlocks(html);
      pane.innerHTML = '';

      if (blocks.length > 0) {
        blocks.forEach((b) => pane.appendChild(b));
      } else {
        pane.innerHTML = `
          <div class="empty-state-card">
            <p>目前此分頁尚無文字內容，或需直接於 Google Sites 檢視。</p>
            <a class="fallback-cta-btn" href="${url}" target="_blank" rel="noopener noreferrer">前往原網頁查看 ↗</a>
          </div>
        `;
      }
      loadedPanes.add(paneId);
    } catch (_) {
      pane.innerHTML = `
        <div class="empty-state-card">
          <p>行動網路連線較慢，暫時無法自動同步內容。</p>
          <a class="fallback-cta-btn" href="${url}" target="_blank" rel="noopener noreferrer">直接開啟「${title}」 ↗</a>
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

  // ==================== 6. 底部三頁籤主導覽切換 ====================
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
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
