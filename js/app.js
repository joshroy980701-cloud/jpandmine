document.addEventListener('DOMContentLoaded', () => {
  const cfg = window.JPMINE_CONFIG;
  const loadedWebviews = new Set();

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
    slideEl.innerHTML = `<img src="${slide.image}" alt="${slide.title}" loading="${idx === 0 ? 'eager' : 'lazy'}" />`;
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

    // 觸發文字切換過渡動畫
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

  // 手勢滑動支援 (Touch Swipe)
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

  // ==================== 3. Google 日曆 IntersectionObserver 懶載入 ====================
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

  // ==================== 4. WebView 按需掛載 + Keep-Alive 快取 ====================
  function mountWebviewOnce(paneId, url, title) {
    if (loadedWebviews.has(paneId)) return;
    const pane = document.getElementById(paneId);
    pane.innerHTML = `
      <div class="skeleton-loader"><span>正在載入「${title}」網頁資料...</span></div>
      <iframe src="${url}" title="${title}" referrerpolicy="no-referrer-when-downgrade"></iframe>
    `;
    const iframe = pane.querySelector('iframe');
    iframe.onload = () => {
      const loader = pane.querySelector('.skeleton-loader');
      if (loader) loader.remove();
    };
    loadedWebviews.add(paneId);
  }

  // 新聞三子分頁切換
  const newsTabs = document.querySelectorAll('.sub-tab');
  let activeNewsKey = 'anime';

  function switchNewsTab(key) {
    activeNewsKey = key;
    const info = cfg.webviews.news[key];
    document.getElementById('newsCurrentLabel').textContent = info.label;
    document.getElementById('newsExternalOpen').href = info.url;

    newsTabs.forEach((btn) => {
      const isMatch = btn.dataset.newsTab === key;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });

    ['anime', 'jpop', 'about'].forEach((k) => {
      document.getElementById(`webview-news-${k}`).classList.toggle('active', k === key);
    });

    mountWebviewOnce(`webview-news-${key}`, info.url, info.label);
  }

  newsTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchNewsTab(btn.dataset.newsTab));
  });

  // ==================== 5. 底部三頁籤主導覽切換 ====================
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

    // 進入對應頁面時才觸發該 WebView 載入
    if (target === 'news') {
      switchNewsTab(activeNewsKey);
    } else if (target === 'king') {
      const kingInfo = cfg.webviews.king;
      document.getElementById('kingExternalOpen').href = kingInfo.url;
      mountWebviewOnce('webview-king-list', kingInfo.url, kingInfo.label);
    }
  }

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => switchMainPage(btn.dataset.target));
  });

  // 點擊左上角「← 日麥共同娛樂」返回首頁
  document.getElementById('headerBackBtn').addEventListener('click', () => {
    switchMainPage('home');
  });

  // 註冊 Service Worker 提升二次開啟效能
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
