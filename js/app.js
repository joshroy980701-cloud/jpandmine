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

  // ==================== 1. 工具函式：清理 Google Sites 圖片與解開跳轉超連結 ====================
  function cleanGoogleUrl(rawUrl) {
    if (!rawUrl) return '';
    let url = rawUrl
      .replace(/&amp;/g, '&')
      .replace(/\\u003d/gi, '=')
      .replace(/\\u0026/gi, '&')
      .trim();

    // 解開 Google Sites 外部連結跳轉包裝 (https://www.google.com/url?q=...)
    if (url.includes('google.com/url?')) {
      try {
        const parsed = new URL(url);
        const realTarget = parsed.searchParams.get('q');
        if (realTarget) url = realTarget;
      } catch (_) {}
    }
    return url;
  }

  function normalizeGoogleImage(rawSrc, targetWidth = 1000) {
    const url = cleanGoogleUrl(rawSrc);
    if (!url || !url.startsWith('http')) return '';
    // 針對 googleusercontent 圖片升級高解析寬度參數，避免縮圖模糊
    if (url.includes('googleusercontent.com') && /=w\d+/.test(url)) {
      return url.replace(/=w\d+[^&"']*/, `=w${targetWidth}`);
    }
    return url;
  }

  // 建立具備雙重防破圖機制的 <img> 元件
  function createResilientImage(rawUrl, altText, eager = false) {
    const cleanSrc = normalizeGoogleImage(rawUrl);
    const img = document.createElement('img');
    img.src = cleanSrc;
    img.alt = altText || '日麥共同娛樂';
    img.loading = eager ? 'eager' : 'lazy';
    img.referrerPolicy = 'no-referrer';

    let retryStep = 0;
    img.onerror = () => {
      retryStep += 1;
      if (retryStep === 1 && cleanSrc.startsWith('http')) {
        // 第一層備援：透過 wsrv.nl 全球 CDN 伺服器端代理抓取原圖並轉 WebP
        img.src = `https://wsrv.nl/?url=${encodeURIComponent(cleanSrc)}&w=1000&output=webp`;
      } else {
        // 若仍無法載入，隱藏破圖框避免出現破碎圖示
        img.onerror = null;
        const thumbBox = img.closest('.news-media-thumb, .king-award-thumb');
        if (thumbBox) thumbBox.style.display = 'none';
        else img.src = cfg.fallbackLogo;
      }
    };
    return img;
  }

  // ==================== 2. 綁定外部按鈕與社群連結 ====================
  document.getElementById('btnFormLink').href = cfg.links.supplementForm;
  document.getElementById('btnSiteLink').href = cfg.links.officialSite;
  document.getElementById('btnInstagram').href = cfg.links.instagram;
  document.getElementById('btnThreads').href = cfg.links.threads;

  // ==================== 3. 多節點原始 HTML / Markdown 擷取引擎 ====================
  async function fetchRawHtmlFirst(targetUrl) {
    const htmlProxies = [
      async () => {
        const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`, {
          signal: AbortSignal.timeout(10000)
        });
        if (!res.ok) throw new Error('allorigins get failed');
        const data = await res.json();
        return data.contents;
      },
      async () => {
        const res = await fetch(`https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`, {
          signal: AbortSignal.timeout(10000)
        });
        if (!res.ok) throw new Error('corsproxy failed');
        return await res.text();
      },
      async () => {
        const res = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`, {
          signal: AbortSignal.timeout(10000)
        });
        if (!res.ok) throw new Error('codetabs failed');
        return await res.text();
      }
    ];

    for (const attempt of htmlProxies) {
      try {
        const html = await attempt();
        if (html && html.includes('<body')) {
          return { type: 'html', content: html };
        }
      } catch (_) {}
    }

    // 備援：Jina Reader
    const res = await fetch(`https://r.jina.ai/${targetUrl}`, {
      headers: { 'Accept': 'text/plain' },
      signal: AbortSignal.timeout(10000)
    });
    if (res.ok) {
      const md = await res.text();
      if (md && md.length > 60) return { type: 'md', content: md };
    }

    throw new Error('All fetch nodes failed');
  }

  // ==================== 4. 從官方首頁精準擷取 4 張不同輪播圖片 ====================
  function extractHomepageCarousel(payload) {
    const uniqueImages = [];
    const seenIds = new Set();

    const pushCandidateImage = (rawUrl) => {
      const url = normalizeGoogleImage(rawUrl, 1280);
      if (!url || !url.includes('googleusercontent.com')) return;
      // 排除極小尺寸圖示 (=s32, =s48, =w40)
      if (/=[sw]([1-7]\d|80)(?:[^0-9]|$)/.test(rawUrl)) return;

      // 擷取圖片唯一識別碼以確保 4 張圖皆不重複
      const idMatch = url.match(/googleusercontent\.com\/(?:sitesv\/)?([^=?&#/]+)/);
      const uniqueKey = idMatch ? idMatch[1].slice(0, 48) : url.split('=')[0];
      if (!seenIds.has(uniqueKey)) {
        seenIds.add(uniqueKey);
        uniqueImages.push(url);
      }
    };

    if (payload.type === 'html') {
      const doc = new DOMParser().parseFromString(payload.content, 'text/html');
      // 排除頁首導覽列 LOGO 與頁尾社群按鈕
      doc.querySelectorAll('header, nav, footer, [role="banner"], [role="navigation"]').forEach((el) => el.remove());
      const main = doc.querySelector('[role="main"]') || doc.body;

      // 1. 優先抓取 Google Sites 輪播容器內的圖片
      const carouselContainers = main.querySelectorAll('[aria-roledescription="carousel"], [data-carousel-id], .carousel');
      const searchRoots = carouselContainers.length > 0 ? carouselContainers : [main];

      searchRoots.forEach((root) => {
        root.querySelectorAll('img').forEach((img) => {
          if (img.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
          pushCandidateImage(img.getAttribute('src') || img.getAttribute('data-src'));
        });

        root.querySelectorAll('[style*="background-image"]').forEach((el) => {
          if (el.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
          const style = el.getAttribute('style') || '';
          const m = style.match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/);
          if (m) pushCandidateImage(m[1]);
        });
      });

      // 2. 若輪播圖藏在 Google Sites 頁面內嵌資料腳本中，補充提取
      if (uniqueImages.length < 2) {
        const scriptMatches = payload.content.match(/https:\/\/lh[3-6]\.googleusercontent\.com\/[^"'\\\s<>]+/g) || [];
        // 略過第一張通常為網站頁首商標的圖片
        scriptMatches.slice(1).forEach((u) => pushCandidateImage(u));
      }
    } else {
      const lines = payload.content.split('\n');
      for (const raw of lines) {
        const line = raw.trim();
        if (line.includes('生日一覽') || line.includes('社群媒體帳號連結')) break;
        if (/^\[!\[/.test(line)) continue;
        const m = line.match(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/);
        if (m) pushCandidateImage(m[1]);
      }
    }

    if (uniqueImages.length === 0) return null;

    // 將抓到的不同網站圖片依序套用到對應的 4 則輪播說明上
    const count = Math.max(uniqueImages.length, cfg.defaultSlides.length);
    const result = [];
    for (let i = 0; i < Math.min(count, 6); i += 1) {
      const preset = cfg.defaultSlides[i];
      const imgUrl = uniqueImages[i] || uniqueImages[i % uniqueImages.length];
      result.push({
        tag: preset ? preset.tag : `官方精選 #${i + 1}`,
        title: preset ? preset.title : '日麥共同娛樂最新公告',
        description: preset ? preset.description : '鎖定日麥共同娛樂官方網站獲取最新動漫與 J-POP 情報。',
        image: imgUrl
      });
    }
    return result;
  }

  // ==================== 5. 首頁輪播控制器 ====================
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
      const img = createResilientImage(slide.image, slide.title, idx === 0);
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

  updateCaption(0);
  (async function initSiteCarousel() {
    try {
      const payload = await fetchRawHtmlFirst(cfg.baseUrl);
      const siteSlides = extractHomepageCarousel(payload);
      if (siteSlides && siteSlides.length > 0) {
        renderCarouselSlides(siteSlides);
        return;
      }
    } catch (_) {}
    renderCarouselSlides(cfg.defaultSlides);
  })();

  // ==================== 6. Google 日曆視口懶載入 ====================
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

  // ==================== 7. 網站區段解析引擎（精準配對圖片 + 標題 + 原文章超連結） ====================
  function parseGoogleSiteSections(payload, defaultFallbackLink) {
    const items = [];
    const skipWords = new Set([
      'Search this site', 'Embedded Files', 'Skip to main content',
      'Skip to navigation', 'Google Sites', 'Report abuse',
      'Page details', 'Page updated', '日麥共同娛樂'
    ]);

    if (payload.type === 'html') {
      const doc = new DOMParser().parseFromString(payload.content, 'text/html');
      doc.querySelectorAll('script, style, nav, header, footer, [role="navigation"], [role="banner"]').forEach((el) => el.remove());
      const main = doc.querySelector('[role="main"]') || doc.body;

      let currentMonth = '最新情報';
      let currentContextHeading = '';

      main.querySelectorAll('section').forEach((sec) => {
        const rawWholeText = sec.textContent.replace(/\s+/g, ' ').trim();
        if (!rawWholeText || skipWords.has(rawWholeText)) return;

        // 偵測純月份標題列（例如：2026年12月、11月）
        const monthOnly = rawWholeText.match(/^((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)(?:份|新聞|情報|資訊)?$/);
        if (monthOnly) {
          currentMonth = monthOnly[1].replace(/\s+/g, '');
          return;
        }

        // 檢查該區段是否為「純分類標題列」（沒有圖片且字數極短，例如：第二屆、J-POP藝人、動漫情侶）
        const imgs = Array.from(sec.querySelectorAll('img'))
          .map((img) => normalizeGoogleImage(img.getAttribute('src') || img.getAttribute('data-src')))
          .filter(Boolean);

        // 也檢查區段內的 background-image
        sec.querySelectorAll('[style*="background-image"]').forEach((el) => {
          const m = (el.getAttribute('style') || '').match(/url\(['"]?(https?:\/\/[^'")]+)['"]?\)/);
          if (m) {
            const bgUrl = normalizeGoogleImage(m[1]);
            if (bgUrl && !imgs.includes(bgUrl)) imgs.push(bgUrl);
          }
        });

        const headings = Array.from(sec.querySelectorAll('h1, h2, h3, h4'))
          .map((h) => h.textContent.replace(/\s+/g, ' ').trim())
          .filter((t) => t && !skipWords.has(t));

        const paragraphs = Array.from(sec.querySelectorAll('p, li'))
          .map((p) => p.textContent.replace(/\s+/g, ' ').trim())
          .filter((t) => t && !skipWords.has(t) && !headings.includes(t));

        // 抓取該區段內的文章超連結（優先取標題連結或按鈕連結）
        const anchors = Array.from(sec.querySelectorAll('a[href]'))
          .map((a) => ({
            text: a.textContent.replace(/\s+/g, ' ').trim(),
            href: cleanGoogleUrl(a.getAttribute('href'))
          }))
          .filter((a) => a.href.startsWith('http') && !a.href.includes('accounts.google.com'));

        if (imgs.length === 0 && paragraphs.length === 0 && headings.length === 1 && headings[0].length <= 24) {
          currentContextHeading = headings[0];
          // 若純標題裡包含月份，一併更新月份
          const embeddedMonth = headings[0].match(/((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)/);
          if (embeddedMonth) currentMonth = embeddedMonth[1].replace(/\s+/g, '');
          return;
        }

        // 若同一區段包含多個子卡片（例如多欄並排新聞），依圖片或標題數量拆解；否則整段作為一張完整文章卡片
        const titleText = headings[0] || paragraphs[0] || currentContextHeading || '日麥情報';
        const bodyText = headings[0] ? paragraphs.join(' ') : paragraphs.slice(1).join(' ');
        const articleUrl = anchors.length > 0 ? anchors[0].href : defaultFallbackLink;

        // 偵測文章內文或標題是否自帶月份標記
        const itemMonthMatch = `${currentContextHeading} ${titleText}`.match(/((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)/);
        const resolvedMonth = itemMonthMatch ? itemMonthMatch[1].replace(/\s+/g, '') : currentMonth;

        items.push({
          month: resolvedMonth,
          contextHeading: currentContextHeading,
          title: titleText,
          text: bodyText,
          image: imgs[0] || '',
          link: articleUrl
        });
      });
    } else {
      // Markdown 備援解析：圖片與緊接在後的標題合併為同一張文章卡片，不拆散
      const lines = payload.content.split('\n');
      let currentMonth = '最新情報';
      let currentContextHeading = '';
      let pendingImage = '';
      let currentTitle = '';
      let currentTexts = [];
      let currentLink = '';

      const flush = () => {
        if (currentTitle || currentTexts.length > 0 || pendingImage) {
          items.push({
            month: currentMonth,
            contextHeading: currentContextHeading,
            title: currentTitle || '日麥情報',
            text: currentTexts.join(' ').trim(),
            image: pendingImage,
            link: currentLink || defaultFallbackLink
          });
        }
        pendingImage = '';
        currentTitle = '';
        currentTexts = [];
        currentLink = '';
      };

      lines.forEach((raw) => {
        const line = raw.trim();
        if (!line || line === '---' || line === '===') return;
        if (Array.from(skipWords).some((w) => line === w || line.startsWith(w))) return;
        if (/^(Title:|URL Source:|Markdown Content:)/.test(line)) return;
        if (/^\*\s+\[(首頁|表單區|日麥盃人氣王|得獎名單|日麥歷年新聞|動漫|J-POP|關於日麥|More)\]/i.test(line)) return;

        const mMatch = line.match(/^(?:#{1,4}\s*)?((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)(?:份|新聞|情報|資訊)?$/);
        if (mMatch) {
          flush();
          currentMonth = mMatch[1].replace(/\s+/g, '');
          return;
        }

        const imgMatch = line.match(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/);
        if (imgMatch) {
          if (currentTitle || currentTexts.length > 0 || pendingImage) flush();
          pendingImage = normalizeGoogleImage(imgMatch[2]);
          return;
        }

        const hMatch = line.match(/^#{1,4}\s+(.+)/);
        if (hMatch) {
          if (currentTitle || currentTexts.length > 0) flush();
          const cleanH = hMatch[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
          const linkInH = hMatch[1].match(/\[[^\]]+\]\((https?:\/\/[^)]+)\)/);
          if (linkInH) currentLink = cleanGoogleUrl(linkInH[1]);
          currentTitle = cleanH;
          currentContextHeading = cleanH;
          return;
        }

        const linkMatch = line.match(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/);
        if (linkMatch) {
          currentLink = cleanGoogleUrl(linkMatch[2]);
          currentTexts.push(linkMatch[1]);
          return;
        }

        currentTexts.push(line.replace(/^[-*]\s+/, ''));
      });
      flush();
    }

    return items;
  }

  // ==================== 8. 新聞頁面：按月份分類 + 網站同排版 + 原文章超連結 ====================
  const newsTabs = document.querySelectorAll('.sub-tab');
  const newsMonthBar = document.getElementById('newsMonthBar');
  let activeNewsKey = 'anime';

  function renderNewsView(key, selectedMonth = 'ALL') {
    const pane = document.getElementById(`reader-news-${key}`);
    const items = newsDataCache.get(key) || [];
    const fallbackPageUrl = cfg.pages.news[key].url;

    if (items.length === 0) {
      newsMonthBar.innerHTML = '';
      pane.innerHTML = `
        <div class="empty-state-card">
          <p>目前此分類尚無公開文章，或可前往官方原網頁檢視。</p>
          <a class="fallback-cta-btn pill-btn" href="${fallbackPageUrl}" target="_blank" rel="noopener noreferrer">前往原網頁查看 ↗</a>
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

        if (item.image) {
          const thumbDiv = document.createElement('div');
          thumbDiv.className = 'news-media-thumb';
          thumbDiv.appendChild(createResilientImage(item.image, item.title, false));
          card.appendChild(thumbDiv);
        }

        const bodyDiv = document.createElement('div');
        bodyDiv.className = 'news-media-body';

        const h3 = document.createElement('h3');
        h3.className = 'news-media-title';
        h3.textContent = item.title;
        bodyDiv.appendChild(h3);

        if (item.text) {
          const p = document.createElement('p');
          p.className = 'news-media-text';
          p.textContent = item.text;
          bodyDiv.appendChild(p);
        }

        const sourceUrl = item.link || fallbackPageUrl;
        const a = document.createElement('a');
        a.className = 'news-media-link pill-btn';
        a.href = sourceUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = '查看文章來源 ↗';
        bodyDiv.appendChild(a);

        card.appendChild(bodyDiv);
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
      const payload = await fetchRawHtmlFirst(info.url);
      const parsed = parseGoogleSiteSections(payload, info.url);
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

  // ==================== 9. 人氣王頁面：完全依照網站文章標題五大分類 ====================
  const kingEditionSelect = document.getElementById('kingEditionSelect');
  const kingTypeSelect = document.getElementById('kingTypeSelect');

  function classifyKingEdition(text) {
    if (/第一屆/.test(text)) return '第一屆';
    if (/第二屆/.test(text)) return '第二屆';
    const m = text.match(/(第[一二三四五六七八九十\d]+屆)/);
    return m ? m[1] : '';
  }

  function classifyKingCategory(text) {
    if (/每日一首/.test(text)) return '每日一首';
    if (/動漫情侶|情侶/.test(text)) return '動漫情侶';
    if (/動漫作品|作品/.test(text)) return '動漫作品';
    if (/動漫角色|角色/.test(text)) return '動漫角色';
    if (/J-?POP\s*藝人|J-?POP|藝人/.test(text)) return 'J-POP藝人';
    return '';
  }

  // 當切換屆數下拉選單時，控制「每日一首（第二屆限定）」的可選狀態
  function syncSecondEditionOnlyOption() {
    const selectedEd = kingEditionSelect.value;
    const dailySongOption = kingTypeSelect.querySelector('option[data-second-only="true"]');
    if (!dailySongOption) return;

    if (selectedEd === '第一屆') {
      dailySongOption.disabled = true;
      dailySongOption.hidden = true;
      if (kingTypeSelect.value === '每日一首') {
        kingTypeSelect.value = 'ALL';
      }
    } else {
      dailySongOption.disabled = false;
      dailySongOption.hidden = false;
    }
  }

  function renderKingShowcase() {
    syncSecondEditionOnlyOption();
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
          <p>目前篩選條件（${selectedEd === 'ALL' ? '全部屆數' : selectedEd} / ${selectedTp === 'ALL' ? '全部類型' : selectedTp}）尚無對應得獎紀錄。</p>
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

      if (item.image) {
        const thumbDiv = document.createElement('div');
        thumbDiv.className = 'king-award-thumb';
        thumbDiv.appendChild(createResilientImage(item.image, item.title, false));
        card.appendChild(thumbDiv);
      }

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'king-award-body';
      bodyDiv.innerHTML = `
        <div class="king-badges-row">
          <span class="king-badge edition">🏆 ${item.edition}日麥盃</span>
          <span class="king-badge type">${item.kingType}</span>
        </div>
        <h3 class="king-winner-title">${item.title}</h3>
        ${item.text ? `<p class="king-winner-desc">${item.text}</p>` : ''}
      `;

      card.appendChild(bodyDiv);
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
    pane.innerHTML = `<div class="skeleton-loader"><span>正在同步日麥盃人氣王得獎名單...</span></div>`;

    try {
      const payload = await fetchRawHtmlFirst(kingInfo.url);
      const rawItems = parseGoogleSiteSections(payload, kingInfo.url);

      let runningEdition = '第二屆';
      let runningCategory = 'J-POP藝人';

      kingAwardItems = rawItems.map((it) => {
        const scanText = `${it.contextHeading} ${it.title} ${it.text}`;
        const detectedEd = classifyKingEdition(scanText);
        if (detectedEd) runningEdition = detectedEd;

        const detectedCat = classifyKingCategory(scanText);
        if (detectedCat) runningCategory = detectedCat;

        // 每日一首為第二屆限定分類
        const finalEdition = runningCategory === '每日一首' ? '第二屆' : runningEdition;

        return {
          ...it,
          edition: finalEdition,
          kingType: runningCategory
        };
      });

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

  // ==================== 10. 底部懸浮膠囊導覽列切換 ====================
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
    navigator.serviceWorker.register('./sw.js?v=6').catch(() => {});
  }
});