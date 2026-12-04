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

  // ==================== 2. 圖片網址清理與雙層防破圖引擎 ====================
  function cleanGoogleImageUrl(rawUrl) {
    if (!rawUrl) return '';
    let url = rawUrl
      .replace(/&amp;/g, '&')
      .replace(/\\u003d/gi, '=')
      .replace(/\\u0026/gi, '&')
      .replace(/^['"]|['"]$/g, '')
      .trim();
    if (url.startsWith('//')) url = 'https:' + url;
    return url;
  }

  function toProxyImageUrl(url) {
    return `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=1000&output=webp`;
  }

  function createResilientImg(rawUrl, altText, isEager = false, fallbackMode = 'hide') {
    const cleanUrl = cleanGoogleImageUrl(rawUrl);
    const img = document.createElement('img');
    img.alt = altText || '日麥共同娛樂';
    img.loading = isEager ? 'eager' : 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.src = cleanUrl;

    let step = 0;
    img.onerror = () => {
      step += 1;
      if (step === 1 && cleanUrl.startsWith('http')) {
        // 第一層備援：透過全球圖片 CDN 節點繞過網路/防盜鏈限制
        img.src = toProxyImageUrl(cleanUrl);
      } else if (fallbackMode === 'logo') {
        img.onerror = null;
        img.src = cfg.fallbackLogo;
      } else {
        // 新聞卡片若無有效圖片，平滑移除圖片框，絕不顯示破圖圖示
        img.onerror = null;
        const wrapper = img.parentElement;
        if (wrapper) wrapper.remove();
      }
    };
    return img;
  }

  // ==================== 3. 同步抓取 Google Sites 原始 HTML + Markdown ====================
  async function fetchSiteSources(targetUrl) {
    const fetchHtml = async () => {
      const proxies = [
        `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
        `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`,
        `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`
      ];
      for (const proxyUrl of proxies) {
        try {
          const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(9000) });
          if (res.ok) {
            const html = await res.text();
            if (html && html.includes('<body')) return html;
          }
        } catch (_) {}
      }
      return null;
    };

    const fetchMd = async () => {
      try {
        const res = await fetch(`https://r.jina.ai/${targetUrl}`, {
          headers: { 'Accept': 'text/plain' },
          signal: AbortSignal.timeout(9500)
        });
        if (res.ok) {
          const md = await res.text();
          if (md && md.length > 60) return md;
        }
      } catch (_) {}
      return null;
    };

    const [html, md] = await Promise.all([fetchHtml(), fetchMd()]);
    if (!html && !md) throw new Error('無法取得網站資料');
    return { html, md };
  }

  // 從元素中提取圖片（支援 <img> 與 Google Sites 的 CSS background-image）
  function extractImagesFromElement(rootEl) {
    const urls = [];
    const seenKeys = new Set();

    const pushUrl = (raw) => {
      const cleaned = cleanGoogleImageUrl(raw);
      if (!cleaned || !cleaned.startsWith('http')) return;
      // 排除 Google 系統小圖示與社群按鈕圖示
      if (/gstatic\.com\/atari\/images|instagram|threads/i.test(cleaned)) return;
      const baseKey = cleaned.split('=')[0];
      if (!seenKeys.has(baseKey)) {
        seenKeys.add(baseKey);
        urls.push(cleaned);
      }
    };

    rootEl.querySelectorAll('img').forEach((img) => {
      if (img.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
      pushUrl(img.getAttribute('src') || img.getAttribute('data-src'));
    });

    rootEl.querySelectorAll('[style*="background-image"]').forEach((el) => {
      if (el.closest('a[href*="instagram.com"], a[href*="threads.com"]')) return;
      const style = el.getAttribute('style') || '';
      const match = style.match(/url\(([^)]+)\)/);
      if (match) pushUrl(match[1]);
    });

    return urls;
  }

  // ==================== 4. 首頁輪播：擷取官方網站多張獨立輪播圖 ====================
  function extractHomepageCarousel(sources) {
    const imageList = [];
    const seenKeys = new Set();

    const addUnique = (raw) => {
      const cleaned = cleanGoogleImageUrl(raw);
      if (!cleaned || !cleaned.startsWith('http')) return;
      const key = cleaned.split('=')[0];
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        imageList.push(cleaned);
      }
    };

    // 1. 優先從原始 HTML 提取輪播區塊（可完整抓到 CSS background-image 與 <img>）
    if (sources.html) {
      const doc = new DOMParser().parseFromString(sources.html, 'text/html');
      const main = doc.querySelector('[role="main"]') || doc.body;
      main.querySelectorAll('nav, header, footer, [role="navigation"], [role="banner"]').forEach((el) => el.remove());

      const sections = Array.from(main.querySelectorAll('section'));
      for (const sec of sections) {
        const txt = sec.textContent || '';
        if (txt.includes('生日一覽') || txt.includes('社群媒體帳號連結')) break;
        extractImagesFromElement(sec).forEach(addUnique);
      }

      // 若 section 結構不同，直接從主內容前段提取所有 googleusercontent 圖片
      if (imageList.length === 0) {
        extractImagesFromElement(main).forEach(addUnique);
      }
    }

    // 2. 補充從 Markdown 提取圖片
    if (imageList.length === 0 && sources.md) {
      const lines = sources.md.split('\n');
      for (const raw of lines) {
        const line = raw.trim();
        if (line.includes('生日一覽') || line.includes('社群媒體帳號連結')) break;
        if (/^\[!\[/.test(line)) continue;
        const m = line.match(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/);
        if (m) addUnique(m[1]);
      }
    }

    if (imageList.length === 0) return null;

    // 將抓到的多張不同圖片一一對應到首頁公告文案
    return imageList.map((imgUrl, idx) => {
      const preset = cfg.defaultSlides[idx];
      return {
        tag: preset ? preset.tag : `官方公告 #${idx + 1}`,
        title: preset ? preset.title : '日麥共同娛樂最新情報',
        description: preset ? preset.description : '鎖定日麥共同娛樂最新動漫與 J-POP 活動資訊。',
        image: imgUrl
      };
    });
  }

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
      const img = createResilientImg(slide.image, slide.title, idx === 0, 'logo');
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
      const sources = await fetchSiteSources(cfg.baseUrl);
      const siteSlides = extractHomepageCarousel(sources);
      if (siteSlides && siteSlides.length > 0) {
        renderCarouselSlides(siteSlides);
        return;
      }
    } catch (_) {}
    renderCarouselSlides(cfg.defaultSlides);
  })();

  // ==================== 5. Google 日曆視口懶載入 ====================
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

  // ==================== 6. Google Sites DOM 列對列解析器（圖片精準配對文章） ====================
  function parseStructuredItems(sources) {
    const items = [];
    const skipWords = [
      'Title:', 'URL Source:', 'Markdown Content:', 'Search this site',
      'Embedded Files', 'Skip to main content', 'Skip to navigation',
      'Google Sites', 'Report abuse', 'Page details', 'Page updated', '日麥共同娛樂'
    ];

    // 優先使用原始 HTML DOM 進行列對列圖文配對（解決圖片與文章錯位）
    if (sources.html) {
      const doc = new DOMParser().parseFromString(sources.html, 'text/html');
      const main = doc.querySelector('[role="main"]') || doc.body;
      main.querySelectorAll('script, style, nav, header, footer, [role="navigation"], [role="banner"]').forEach((el) => el.remove());

      let currentMonth = '最新情報';
      let currentContextHeading = '';

      main.querySelectorAll('section').forEach((sec) => {
        const fullText = sec.textContent.replace(/\s+/g, ' ').trim();
        if (!fullText || skipWords.includes(fullText)) return;

        // 1. 偵測月份標題區塊（如：2026年12月、2025年10月、12月）
        const monthMatch = fullText.match(/^((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)(?:份|新聞|情報)?$/);
        if (monthMatch) {
          currentMonth = monthMatch[1].replace(/\s+/g, '');
          return;
        }

        // 2. 偵測純分類大標題區塊（用於人氣王的屆數/類型分區）
        const sectionImgs = extractImagesFromElement(sec);
        if (sectionImgs.length === 0 && fullText.length <= 28) {
          currentContextHeading = fullText;
          return;
        }

        // 3. 檢查此 section 內是否有多個並排或上下排列的圖文子區塊
        const subBlocks = Array.from(sec.querySelectorAll(':scope > div > div > div')).filter((el) => {
          const hasImg = extractImagesFromElement(el).length > 0;
          const hasTxt = el.textContent.replace(/\s+/g, ' ').trim().length > 0;
          return hasImg || hasTxt;
        });

        if (subBlocks.length > 1 && sectionImgs.length > 1) {
          subBlocks.forEach((blk) => {
            const blkImgs = extractImagesFromElement(blk);
            const h = blk.querySelector('h1, h2, h3, h4');
            const a = blk.querySelector('a[href^="http"]');
            const paragraphs = Array.from(blk.querySelectorAll('p, li'))
              .map((p) => p.textContent.trim())
              .filter((t) => t && !skipWords.includes(t));

            const title = h ? h.textContent.trim() : (paragraphs[0] || currentContextHeading || '日麥情報');
            const body = h ? paragraphs.join(' ') : paragraphs.slice(1).join(' ');

            if (blkImgs.length > 0 || title !== '日麥情報' || body) {
              items.push({
                month: currentMonth,
                context: currentContextHeading,
                title,
                text: body,
                image: blkImgs[0] || '',
                link: a ? a.href : ''
              });
            }
          });
        } else {
          // 單一橫列圖文區塊（左圖右文 或 上圖下文）
          const h = sec.querySelector('h1, h2, h3, h4');
          const a = sec.querySelector('a[href^="http"]');
          const paragraphs = Array.from(sec.querySelectorAll('p, li'))
            .map((p) => p.textContent.trim())
            .filter((t) => t && !skipWords.includes(t));

          const title = h ? h.textContent.trim() : (paragraphs[0] || currentContextHeading || '日麥情報');
          const body = h ? paragraphs.join(' ') : paragraphs.slice(1).join(' ');

          items.push({
            month: currentMonth,
            context: currentContextHeading,
            title,
            text: body,
            image: sectionImgs[0] || '',
            link: a ? a.href : ''
          });
        }
      });

      if (items.length > 0) return items;
    }

    // 備援：從 Markdown 解析
    if (sources.md) {
      const lines = sources.md.split('\n');
      let currentMonth = '最新情報';
      let currentContext = '';
      let pendingImage = '';
      let currentItem = null;

      const flush = () => {
        if (currentItem) {
          if (!currentItem.image && pendingImage) {
            currentItem.image = pendingImage;
            pendingImage = '';
          }
          items.push(currentItem);
          currentItem = null;
        }
      };

      lines.forEach((raw) => {
        const line = raw.trim();
        if (!line || line === '---' || line === '===') return;
        if (skipWords.some((w) => line === w || line.startsWith(w))) return;
        if (/^\*\s+\[(首頁|表單區|日麥盃人氣王|得獎名單|日麥歷年新聞|動漫|J-POP|關於日麥|More)\]/i.test(line)) return;

        const mMatch = line.match(/^(?:#{1,4}\s*)?((?:20\d{2}\s*[年/.-]\s*)?\d{1,2}\s*月)(?:份|新聞|情報)?$/);
        if (mMatch) {
          flush();
          currentMonth = mMatch[1].replace(/\s+/g, '');
          return;
        }

        const imgMatch = line.match(/!\[([^\]]*)\]\((https?:\/\/[^)]+)\)/);
        if (imgMatch) {
          const cleanImg = cleanGoogleImageUrl(imgMatch[2]);
          if (currentItem && !currentItem.image) {
            currentItem.image = cleanImg;
          } else {
            flush();
            pendingImage = cleanImg;
          }
          return;
        }

        const hMatch = line.match(/^#{1,4}\s+(.+)/);
        if (hMatch) {
          flush();
          const headingText = hMatch[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
          currentContext = headingText;
          currentItem = {
            month: currentMonth,
            context: currentContext,
            title: headingText,
            text: '',
            image: pendingImage,
            link: ''
          };
          pendingImage = '';
          return;
        }

        const linkMatch = line.match(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/);
        if (linkMatch) {
          if (!currentItem) {
            currentItem = { month: currentMonth, context: currentContext, title: linkMatch[1], text: '', image: pendingImage, link: linkMatch[2] };
            pendingImage = '';
          } else {
            currentItem.link = linkMatch[2];
            currentItem.text += (currentItem.text ? ' ' : '') + linkMatch[1];
          }
          return;
        }

        const cleanLine = line.replace(/^[-*]\s+/, '');
        if (!currentItem) {
          currentItem = { month: currentMonth, context: currentContext, title: cleanLine, text: '', image: pendingImage, link: '' };
          pendingImage = '';
        } else {
          currentItem.text += (currentItem.text ? ' ' : '') + cleanLine;
        }
      });
      flush();
    }

    return items;
  }

  // ==================== 7. 新聞頁面：按月份分類 + 網站同排版網格 ====================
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

        if (item.image) {
          const thumbDiv = document.createElement('div');
          thumbDiv.className = 'news-media-thumb';
          thumbDiv.appendChild(createResilientImg(item.image, item.title, false, 'hide'));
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

        if (item.link) {
          const a = document.createElement('a');
          a.className = 'news-media-link pill-btn';
          a.href = item.link;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = '查看原貼文 ↗';
          bodyDiv.appendChild(a);
        }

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
      const sources = await fetchSiteSources(info.url);
      const parsed = parseStructuredItems(sources);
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

  // ==================== 8. 人氣王頁面：完全對齊網站五大分類 + 第二屆限定每日一首 ====================
  const kingEditionSelect = document.getElementById('kingEditionSelect');
  const kingTypeSelect = document.getElementById('kingTypeSelect');

  function classifyKingCategory(text) {
    if (/每日一首|一首|歌曲|主題曲/i.test(text)) return '每日一首';
    if (/動漫情侶|情侶|CP|配對/i.test(text)) return '動漫情侶';
    if (/動漫作品|作品|動畫|漫畫/i.test(text) && !/角色|情侶/.test(text)) return '動漫作品';
    if (/動漫角色|角色|男主角|女主角/i.test(text)) return '動漫角色';
    if (/J-?POP|藝人|歌手|樂團|團體/i.test(text)) return 'J-POP藝人';
    return null;
  }

  function handleEditionLimitRule() {
    const optDailySong = document.getElementById('optDailySong');
    if (!optDailySong) return;

    if (kingEditionSelect.value === '第一屆') {
      optDailySong.disabled = true;
      optDailySong.textContent = '🎵 每日一首（僅限第二屆）';
      if (kingTypeSelect.value === '每日一首') {
        kingTypeSelect.value = 'ALL';
      }
    } else {
      optDailySong.disabled = false;
      optDailySong.textContent = '🎵 每日一首（第二屆限定）';
    }
  }

  function renderKingShowcase() {
    handleEditionLimitRule();
    const pane = document.getElementById('reader-king-list');
    const selectedEd = kingEditionSelect.value;
    const selectedTp = kingTypeSelect.value;

    const filtered = kingAwardItems.filter((item) => {
      // 每日一首僅屬於第二屆
      const effectiveEdition = item.kingType === '每日一首' ? '第二屆' : item.edition;
      const matchEd = selectedEd === 'ALL' || effectiveEdition === selectedEd;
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
        thumbDiv.appendChild(createResilientImg(item.image, item.title, false, 'hide'));
        card.appendChild(thumbDiv);
      }

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'king-award-body';

      const displayEd = item.kingType === '每日一首' ? '第二屆' : item.edition;
      const typeLabel = item.kingType === '每日一首' ? '每日一首（第二屆限定）' : item.kingType;

      bodyDiv.innerHTML = `
        <div class="king-badges-row">
          <span class="king-badge edition">🏆 ${displayEd}日麥盃</span>
          <span class="king-badge type">${typeLabel}</span>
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
    pane.innerHTML = `<div class="skeleton-loader"><span>正在載入歷屆日麥盃得獎名單...</span></div>`;

    try {
      const sources = await fetchSiteSources(kingInfo.url);
      const rawItems = parseStructuredItems(sources);
      let currentEd = '第二屆';
      let currentTp = 'J-POP藝人';

      kingAwardItems = rawItems.map((it) => {
        const combined = `${it.context || ''} ${it.month || ''} ${it.title} ${it.text}`;
        const edMatch = combined.match(/(第[一二三四五六七八九十\d]+屆)/);
        if (edMatch) currentEd = edMatch[1];

        const detectedType = classifyKingCategory(combined);
        if (detectedType) currentTp = detectedType;

        return {
          ...it,
          edition: currentTp === '每日一首' ? '第二屆' : currentEd,
          kingType: currentTp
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

  // ==================== 9. 底部懸浮膠囊導覽列切換 ====================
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