document.addEventListener('DOMContentLoaded', () => {
  const cfg = window.JPMINE_CONFIG;
  const $ = (id) => document.getElementById(id);
  const OVERRIDE_KEY = 'jpmine_admin_override_v18';
  const SESSION_KEY = 'jpmine_admin_session_v18';
  const GH_CFG_KEY = 'jpmine_admin_gh_cfg_v18';

  const newsCache = new Map();
  let kingItems = [];
  let slides = [...cfg.defaultSlides];
  let siteJson = null;
  let isAdmin = false;
  let currentAdminUser = null;
  let draftData = null;
  let dataBust = Date.now();

  const cleanUrl = (raw = '') => {
    let url = raw.replace(/&amp;/g, '&').trim();
    if (url.startsWith('/')) url = `https://sites.google.com${url}`;
    if (url.includes('google.com/url?')) {
      try {
        url = new URL(url).searchParams.get('q') || url;
      } catch (_) {}
    }
    return url;
  };

  const normImg = (raw = '', w = 1200) => {
    if (!raw) return '';
    if (raw.startsWith('data:image/')) return raw;
    let url = cleanUrl(raw).replace(/[,;]+$/, '');
    if (url.startsWith('//')) url = `https:${url}`;
    if (!url.startsWith('http') && !url.startsWith('./')) return '';
    return url.includes('googleusercontent.com') ? url.replace(/=w\d+[^&"']*/, `=w${w}`) : url;
  };

  const bindLinks = (links = {}) => {
    $('btnFormLink').href = links.form || cfg.links.supplementForm;
    $('btnSiteLink').href = links.officialSite || cfg.links.officialSite;
    $('btnInstagram').href = links.instagram || cfg.links.instagram;
    $('btnThreads').href = links.threads || cfg.links.threads;
    if (links.anime) cfg.pages.news.anime.url = links.anime;
    if (links.jpop) cfg.pages.news.jpop.url = links.jpop;
    if (links.about) cfg.pages.news.about.url = links.about;
    if (links.king) cfg.pages.king.url = links.king;
  };
  bindLinks();

  const makeImg = (raw, alt, eager = false) => {
    let src = normImg(raw) || cfg.fallbackLogo;
    if (src.startsWith('./data/')) {
      src = `${src}?v=18&t=${dataBust}`;
    }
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
      if (box) box.style.display = 'none';
      else {
        img.src = cfg.fallbackLogo;
        img.classList.add('is-fallback-logo');
      }
    };
    return img;
  };

  const getLocalOverride = () => {
    try {
      const raw = localStorage.getItem(OVERRIDE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  };

  const getSiteData = async (bust = false) => {
    const localOv = getLocalOverride();
    if (localOv && !bust) {
      siteJson = localOv;
      bindLinks(siteJson.links);
      return siteJson;
    }
    if (siteJson && !bust) return siteJson;
    try {
      const res = await fetch(`./data/site-data.json?t=${Date.now()}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(6000)
      });
      if (res.ok) {
        const remote = await res.json();
        siteJson = localOv ? { ...remote, ...localOv } : remote;
        bindLinks(siteJson.links);
        return siteJson;
      }
    } catch (_) {}
    if (localOv) {
      siteJson = localOv;
      bindLinks(siteJson.links);
    }
    return siteJson;
  };

  // ==================== Google 帳號驗證與管理員模式狀態 ====================
  const decodeJwtPayload = (token) => {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonStr);
  };

  const applyAdminUiState = () => {
    const btn = $('adminTriggerBtn');
    const icon = $('adminTriggerIcon');
    const txt = $('adminTriggerText');
    const quickBtns = [$('adminQuickCarouselBtn'), $('adminQuickNewsBtn'), $('adminQuickKingBtn')];

    if (isAdmin && currentAdminUser) {
      btn.classList.add('is-admin');
      icon.textContent = '👑';
      txt.textContent = '管理員';
      $('adminAccountDisplay').textContent = `已驗證管理員：${currentAdminUser.email}`;
      quickBtns.forEach((el) => el && (el.style.display = 'inline-flex'));
    } else {
      btn.classList.remove('is-admin');
      icon.textContent = '🔐';
      txt.textContent = '登入';
      quickBtns.forEach((el) => el && (el.style.display = 'none'));
    }
  };

  const verifyGoogleUser = (profile) => {
    const targetEmail = (cfg.admin?.email || '').trim().toLowerCase();
    const userEmail = (profile?.email || '').trim().toLowerCase();

    if (profile?.email_verified && targetEmail && userEmail === targetEmail) {
      isAdmin = true;
      currentAdminUser = { email: profile.email, name: profile.name || '管理員' };
      localStorage.setItem(SESSION_KEY, JSON.stringify(currentAdminUser));
      applyAdminUiState();
      $('adminLoginModal').style.display = 'none';
      return true;
    }

    isAdmin = false;
    currentAdminUser = null;
    localStorage.removeItem(SESSION_KEY);
    applyAdminUiState();

    const msgBox = $('loginStatusMsg');
    msgBox.style.display = 'block';
    msgBox.textContent = `❌ 帳號「${profile?.email || '未知'}」非指定管理員帳號，無法開啟管理員模式。`;
    $('adminSignOutBtn').style.display = 'inline-flex';
    return false;
  };

  const logoutAdmin = () => {
    isAdmin = false;
    currentAdminUser = null;
    localStorage.removeItem(SESSION_KEY);
    if (window.google?.accounts?.id) {
      window.google.accounts.id.disableAutoSelect();
    }
    applyAdminUiState();
    $('adminEditorModal').style.display = 'none';
    $('adminLoginModal').style.display = 'none';
  };

  // 還原既有管理員登入狀態
  try {
    const savedSession = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (savedSession?.email && savedSession.email.toLowerCase() === (cfg.admin?.email || '').trim().toLowerCase()) {
      isAdmin = true;
      currentAdminUser = savedSession;
    }
  } catch (_) {}
  applyAdminUiState();

  const initGoogleSignInButton = () => {
    const clientId = (cfg.admin?.googleClientId || '').trim();
    const msgBox = $('loginStatusMsg');
    const container = $('googleSignInBtnContainer');

    if (!clientId || clientId.includes('你的GOOGLE_CLIENT_ID')) {
      msgBox.style.display = 'block';
      msgBox.innerHTML =
        '尚未設定 Google Client ID。請先至 Google Cloud Console 建立 OAuth 用戶端 ID，並填入 <code>js/config.js</code> 的 <code>admin.googleClientId</code> 與 <code>admin.email</code>。';
      return;
    }

    if (!window.google?.accounts?.id) {
      msgBox.style.display = 'block';
      msgBox.textContent = '正在載入 Google 登入元件，請稍候 2 秒再試...';
      setTimeout(initGoogleSignInButton, 1200);
      return;
    }

    msgBox.style.display = 'none';
    container.innerHTML = '';
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => {
        if (!response?.credential) return;
        const payload = decodeJwtPayload(response.credential);
        if (verifyGoogleUser(payload)) {
          openAdminEditor('slides');
        }
      }
    });
    window.google.accounts.id.renderButton(container, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'signin_with',
      width: 260
    });
  };

  // ==================== 首頁輪播控制 ====================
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

  updateCaption(0);
  (async () => {
    const data = await getSiteData();
    if (data?.slides?.length) return renderCarousel(data.slides);
    renderCarousel(cfg.defaultSlides);
  })();

  // ==================== Google 日曆懶載入 ====================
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

  // ==================== 新聞頁面 ====================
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

  // ==================== 人氣王頁面 ====================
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

  // ==================== 管理員編輯器邏輯 ====================
  const compressImageFile = (file, maxWidth = 1280, quality = 0.86) =>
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

  const renderAdminSlidesForm = () => {
    const wrap = $('admin-pane-slides');
    wrap.innerHTML = '';
    draftData.slides.forEach((s, idx) => {
      const card = document.createElement('div');
      card.className = 'admin-item-card';
      const previewSrc = s.image.startsWith('./data/') ? `${s.image}?v=18&t=${dataBust}` : s.image;

      card.innerHTML = `
        <div class="admin-item-head">
          <strong class="admin-card-heading">第 ${idx + 1} 則輪播（固定對應第 ${idx + 1} 張圖）</strong>
        </div>
        <div class="admin-img-row">
          <img class="admin-preview-img" src="${previewSrc}" alt="預覽 ${idx + 1}" onerror="this.src='./日麥商標.jpg'" />
          <label class="admin-upload-btn pill-btn">
            📷 上傳新圖片
            <input type="file" accept="image/*" hidden data-slide-file="${idx}" />
          </label>
        </div>
        <label class="admin-label">圖片網址或路徑
          <input class="admin-input" type="text" value="${s.image}" data-slide-field="image" data-idx="${idx}" />
        </label>
        <div class="admin-grid-2">
          <label class="admin-label">分類標籤
            <input class="admin-input" type="text" value="${s.tag}" data-slide-field="tag" data-idx="${idx}" />
          </label>
          <label class="admin-label">輪播標題
            <input class="admin-input" type="text" value="${s.title}" data-slide-field="title" data-idx="${idx}" />
          </label>
        </div>
        <label class="admin-label">內容說明
          <textarea class="admin-textarea" data-slide-field="description" data-idx="${idx}">${s.description || ''}</textarea>
        </label>
      `;
      wrap.appendChild(card);
    });

    wrap.querySelectorAll('[data-slide-field]').forEach((inp) => {
      inp.oninput = (e) => {
        const i = Number(e.target.dataset.idx);
        const f = e.target.dataset.slideField;
        draftData.slides[i][f] = e.target.value;
      };
    });

    wrap.querySelectorAll('[data-slide-file]').forEach((fileInp) => {
      fileInp.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const i = Number(e.target.dataset.slideFile);
        const dataUrl = await compressImageFile(file, 1280, 0.88);
        draftData.slides[i].image = dataUrl;
        renderAdminSlidesForm();
      };
    });
  };

  const renderAdminNewsForm = () => {
    const cat = $('adminNewsCatSelect').value;
    const list = draftData.news[cat] || [];
    const wrap = $('adminNewsList');
    wrap.innerHTML = '';

    list.forEach((it, idx) => {
      const card = document.createElement('div');
      card.className = 'admin-item-card';
      card.innerHTML = `
        <div class="admin-item-head">
          <strong class="admin-card-heading">#${idx + 1} ${it.title || '新文章'}</strong>
          <button class="admin-del-btn pill-btn" type="button" data-news-del="${idx}">刪除</button>
        </div>
        <div class="admin-img-row">
          <img class="admin-preview-img" src="${it.image || './日麥商標.jpg'}" alt="預覽" onerror="this.src='./日麥商標.jpg'" />
          <label class="admin-upload-btn pill-btn">
            📷 上傳圖片
            <input type="file" accept="image/*" hidden data-news-file="${idx}" />
          </label>
        </div>
        <div class="admin-grid-2">
          <label class="admin-label">月份標記
            <input class="admin-input" type="text" value="${it.month || ''}" data-news-field="month" data-idx="${idx}" />
          </label>
          <label class="admin-label">文章標題
            <input class="admin-input" type="text" value="${it.title || ''}" data-news-field="title" data-idx="${idx}" />
          </label>
        </div>
        <label class="admin-label">內文摘要
          <textarea class="admin-textarea" data-news-field="text" data-idx="${idx}">${it.text || ''}</textarea>
        </label>
        <div class="admin-grid-2">
          <label class="admin-label">圖片網址
            <input class="admin-input" type="text" value="${it.image || ''}" data-news-field="image" data-idx="${idx}" />
          </label>
          <label class="admin-label">原文章連結
            <input class="admin-input" type="url" value="${it.link || ''}" data-news-field="link" data-idx="${idx}" />
          </label>
        </div>
      `;
      wrap.appendChild(card);
    });

    wrap.querySelectorAll('[data-news-field]').forEach((inp) => {
      inp.oninput = (e) => {
        draftData.news[cat][Number(e.target.dataset.idx)][e.target.dataset.newsField] = e.target.value;
      };
    });
    wrap.querySelectorAll('[data-news-del]').forEach((btn) => {
      btn.onclick = (e) => {
        draftData.news[cat].splice(Number(e.target.dataset.newsDel), 1);
        renderAdminNewsForm();
      };
    });
    wrap.querySelectorAll('[data-news-file]').forEach((fileInp) => {
      fileInp.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const i = Number(e.target.dataset.newsFile);
        draftData.news[cat][i].image = await compressImageFile(file, 1000, 0.85);
        renderAdminNewsForm();
      };
    });
  };

  const renderAdminKingForm = () => {
    const wrap = $('adminKingList');
    wrap.innerHTML = '';

    draftData.king.forEach((it, idx) => {
      const card = document.createElement('div');
      card.className = 'admin-item-card';
      card.innerHTML = `
        <div class="admin-item-head">
          <strong class="admin-card-heading">#${idx + 1} ${it.title || '得獎名單'}</strong>
          <button class="admin-del-btn pill-btn" type="button" data-king-del="${idx}">刪除</button>
        </div>
        <div class="admin-img-row">
          <img class="admin-preview-img" src="${it.image || './日麥商標.jpg'}" alt="預覽" onerror="this.src='./日麥商標.jpg'" />
          <label class="admin-upload-btn pill-btn">
            📷 上傳圖片
            <input type="file" accept="image/*" hidden data-king-file="${idx}" />
          </label>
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
          <input class="admin-input" type="text" value="${it.title || ''}" data-king-field="title" data-idx="${idx}" />
        </label>
        <label class="admin-label">得獎說明
          <textarea class="admin-textarea" data-king-field="text" data-idx="${idx}">${it.text || ''}</textarea>
        </label>
        <label class="admin-label">圖片網址
          <input class="admin-input" type="text" value="${it.image || ''}" data-king-field="image" data-idx="${idx}" />
        </label>
      `;
      wrap.appendChild(card);
    });

    wrap.querySelectorAll('[data-king-field]').forEach((inp) => {
      inp.oninput = inp.onchange = (e) => {
        const i = Number(e.target.dataset.idx);
        const f = e.target.dataset.kingField;
        draftData.king[i][f] = e.target.value;
        if (draftData.king[i].kingType === '每日一首') draftData.king[i].edition = '第二屆';
      };
    });
    wrap.querySelectorAll('[data-king-del]').forEach((btn) => {
      btn.onclick = (e) => {
        draftData.king.splice(Number(e.target.dataset.kingDel), 1);
        renderAdminKingForm();
      };
    });
    wrap.querySelectorAll('[data-king-file]').forEach((fileInp) => {
      fileInp.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const i = Number(e.target.dataset.kingFile);
        draftData.king[i].image = await compressImageFile(file, 1000, 0.85);
        renderAdminKingForm();
      };
    });
  };

  const openAdminEditor = async (defaultTab = 'slides') => {
    if (!isAdmin) return;
    const base = (await getSiteData()) || {};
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
        news: {
          anime: base.news?.anime || [],
          jpop: base.news?.jpop || [],
          about: base.news?.about || []
        },
        king: base.king || []
      })
    );

    $('adminLinkForm').value = draftData.links.form;
    $('adminLinkSite').value = draftData.links.officialSite;
    $('adminLinkIg').value = draftData.links.instagram;
    $('adminLinkThreads').value = draftData.links.threads;

    const savedGh = JSON.parse(localStorage.getItem(GH_CFG_KEY) || 'null') || {};
    $('adminGhTokenInput').value = savedGh.token || '';
    $('adminGhOwnerInput').value = savedGh.owner || cfg.admin?.githubOwner || 'joshroy980701-cloud';
    $('adminGhRepoInput').value = savedGh.repo || cfg.admin?.githubRepo || 'jpandmine';
    $('adminGhBranchInput').value = savedGh.branch || cfg.admin?.githubBranch || 'main';

    renderAdminSlidesForm();
    renderAdminNewsForm();
    renderAdminKingForm();

    document.querySelectorAll('.admin-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.adminTab === defaultTab);
    });
    document.querySelectorAll('.admin-pane').forEach((p) => {
      p.classList.toggle('active', p.id === `admin-pane-${defaultTab}`);
    });

    $('adminSaveStatus').textContent = '';
    $('adminEditorModal').style.display = 'flex';
  };

  // GitHub API 寫入單檔函式
  const githubPutFile = async ({ token, owner, repo, branch, filePath, base64Content, message }) => {
    const apiBase = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };

    let sha;
    const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const body = { message, content: base64Content, branch };
    if (sha) body.sha = sha;

    const putRes = await fetch(apiBase, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body)
    });
    if (!putRes.ok) {
      const errText = await putRes.text();
      throw new Error(`GitHub 寫入失敗 (${putRes.status}): ${errText}`);
    }
  };

  const toUtf8Base64 = (str) =>
    btoa(
      encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) =>
        String.fromCharCode(parseInt(p1, 16))
      )
    );

  $('adminSavePublishBtn').onclick = async () => {
    const statusEl = $('adminSaveStatus');
    draftData.links.form = $('adminLinkForm').value.trim() || cfg.links.supplementForm;
    draftData.links.officialSite = $('adminLinkSite').value.trim() || cfg.links.officialSite;
    draftData.links.instagram = $('adminLinkIg').value.trim() || cfg.links.instagram;
    draftData.links.threads = $('adminLinkThreads').value.trim() || cfg.links.threads;
    draftData.updatedAt = new Date().toISOString();

    const ghCfg = {
      token: $('adminGhTokenInput').value.trim(),
      owner: $('adminGhOwnerInput').value.trim(),
      repo: $('adminGhRepoInput').value.trim(),
      branch: $('adminGhBranchInput').value.trim() || 'main'
    };
    localStorage.setItem(GH_CFG_KEY, JSON.stringify(ghCfg));

    // 先更新本地畫面
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify(draftData));
    siteJson = draftData;
    dataBust = Date.now();
    bindLinks(draftData.links);
    renderCarousel(draftData.slides);
    newsCache.set('anime', draftData.news.anime);
    newsCache.set('jpop', draftData.news.jpop);
    newsCache.set('about', draftData.news.about);
    renderNews(activeNews);
    kingItems = draftData.king;
    renderKing();

    if (!ghCfg.token) {
      statusEl.textContent = '✅ 已儲存預覽（填入 GitHub Token 可同步全站訪客）';
      return;
    }

    try {
      statusEl.textContent = '⏳ 正在上傳圖片並發布到全站...';
      const cloneForRepo = JSON.parse(JSON.stringify(draftData));

      // 上傳輪播新圖片至 data/slide-1.jpg ~ slide-4.jpg
      for (let i = 0; i < cloneForRepo.slides.length; i++) {
        const imgVal = cloneForRepo.slides[i].image;
        if (imgVal.startsWith('data:image/')) {
          const b64 = imgVal.split(',')[1];
          const targetPath = `data/slide-${i + 1}.jpg`;
          await githubPutFile({
            ...ghCfg,
            filePath: targetPath,
            base64Content: b64,
            message: `admin: update carousel slide #${i + 1}`
          });
          cloneForRepo.slides[i].image = `./${targetPath}`;
        }
      }

      // 上傳新聞與人氣王新圖片
      let uploadIdx = 0;
      for (const cat of ['anime', 'jpop', 'about']) {
        for (const item of cloneForRepo.news[cat]) {
          if (item.image?.startsWith('data:image/')) {
            uploadIdx++;
            const targetPath = `data/uploads/news-${Date.now()}-${uploadIdx}.jpg`;
            await githubPutFile({
              ...ghCfg,
              filePath: targetPath,
              base64Content: item.image.split(',')[1],
              message: `admin: upload news image`
            });
            item.image = `./${targetPath}`;
          }
        }
      }

      for (const item of cloneForRepo.king) {
        if (item.image?.startsWith('data:image/')) {
          uploadIdx++;
          const targetPath = `data/uploads/king-${Date.now()}-${uploadIdx}.jpg`;
          await githubPutFile({
            ...ghCfg,
            filePath: targetPath,
            base64Content: item.image.split(',')[1],
            message: `admin: upload king award image`
          });
          item.image = `./${targetPath}`;
        }
      }

      await githubPutFile({
        ...ghCfg,
        filePath: 'data/site-data.json',
        base64Content: toUtf8Base64(JSON.stringify(cloneForRepo, null, 2)),
        message: 'admin: publish updated site content'
      });

      localStorage.setItem(OVERRIDE_KEY, JSON.stringify(cloneForRepo));
      statusEl.textContent = '🎉 已成功發布至全站（約 30 秒後所有訪客同步）';
    } catch (err) {
      statusEl.textContent = `⚠️ 本地已儲存，全站發布失敗：${err.message}`;
    }
  };

  // 管理員面板事件綁定
  $('adminTriggerBtn').onclick = () => {
    if (isAdmin) return openAdminEditor('slides');
    $('adminLoginModal').style.display = 'flex';
    initGoogleSignInButton();
  };
  $('closeLoginModalBtn').onclick = () => ($('adminLoginModal').style.display = 'none');
  $('adminSignOutBtn').onclick = logoutAdmin;
  $('adminLogoutFromEditorBtn').onclick = logoutAdmin;
  $('closeEditorModalBtn').onclick = () => ($('adminEditorModal').style.display = 'none');

  $('adminQuickCarouselBtn').onclick = () => openAdminEditor('slides');
  $('adminQuickNewsBtn').onclick = () => openAdminEditor('news');
  $('adminQuickKingBtn').onclick = () => openAdminEditor('king');

  document.querySelectorAll('.admin-tab').forEach((tab) => {
    tab.onclick = () => {
      const target = tab.dataset.adminTab;
      document.querySelectorAll('.admin-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.admin-pane').forEach((p) => p.classList.toggle('active', p.id === `admin-pane-${target}`));
    };
  });

  $('adminNewsCatSelect').onchange = renderAdminNewsForm;
  $('adminAddNewsBtn').onclick = () => {
    const cat = $('adminNewsCatSelect').value;
    draftData.news[cat].unshift({
      month: '最新情報',
      title: '',
      text: '',
      image: '',
      link: cfg.pages.news[cat].url
    });
    renderAdminNewsForm();
  };

  $('adminAddKingBtn').onclick = () => {
    draftData.king.unshift({
      edition: '第二屆',
      kingType: 'J-POP藝人',
      title: '',
      text: '',
      image: '',
      link: cfg.pages.king.url
    });
    renderAdminKingForm();
  };

  $('adminExportJsonBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'site-data.json';
    a.click();
  };

  $('adminResetDraftBtn').onclick = async () => {
    localStorage.removeItem(OVERRIDE_KEY);
    siteJson = null;
    dataBust = Date.now();
    const fresh = await getSiteData(true);
    renderCarousel(fresh?.slides || cfg.defaultSlides);
    $('adminEditorModal').style.display = 'none';
  };

  // ==================== 底部導覽列 ====================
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
  navigator.serviceWorker?.register('./sw.js?v=18').catch(() => {});
});