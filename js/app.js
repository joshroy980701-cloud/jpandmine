import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {
  getStorage,
  ref as storageRef,
  uploadString,
  getDownloadURL
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js';

const cfg = window.JPMINE_CONFIG;
const $ = (id) => document.getElementById(id);
const CACHE_DATA_KEY = 'jpmine_firebase_cache_v19';

const newsCache = new Map();
let kingItems = [];
let slides = [...cfg.defaultSlides];
let siteJson = null;
let isAdmin = false;
let currentAdminUser = null;
let draftData = null;
let dataBust = Date.now();

// 初始化 Firebase 服務
const hasValidFirebase =
  Boolean(cfg.firebaseConfig?.apiKey) &&
  !cfg.firebaseConfig.apiKey.includes('你的_API_KEY');

let fbApp = null;
let auth = null;
let db = null;
let storage = null;

if (hasValidFirebase) {
  try {
    fbApp = initializeApp(cfg.firebaseConfig);
    auth = getAuth(fbApp);
    db = getFirestore(fbApp);
    storage = getStorage(fbApp);
  } catch (err) {
    console.error('Firebase init error:', err);
  }
}

const escAttr = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const escHtml = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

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
    src = `${src}?v=19&t=${dataBust}`;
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
    if (!triedProxy && src.startsWith('http') && !src.includes('firebasestorage.googleapis.com')) {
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

// ==================== 新聞與人氣王渲染 ====================
const newsTabs = document.querySelectorAll('.sub-tab');
const monthBar = $('newsMonthBar');
let activeNews = 'anime';

const renderNews = (key, selMonth = 'ALL') => {
  const pane = $(`reader-news-${key}`);
  const items = newsCache.get(key) || [];
  const fallbackUrl = cfg.pages.news[key].url;
  monthBar.innerHTML = '';

  if (!items.length) {
    pane.innerHTML = `<div class="empty-state-card"><p>尚未建立此分類文章，可直接前往官方原網頁查看。</p><a class="fallback-cta-btn pill-btn" href="${fallbackUrl}" target="_blank" rel="noopener noreferrer">前往原網頁 ↗</a></div>`;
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
      sec.innerHTML = `<div class="month-section-header"><span class="month-section-title">📅 ${escHtml(m)}</span><span class="month-section-count">${list.length} 則情報</span></div>`;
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
      body.innerHTML = `<h3 class="news-media-title">${escHtml(it.title)}</h3>${it.text ? `<p class="news-media-text">${escHtml(it.text)}</p>` : ''}<a class="news-media-link pill-btn" href="${cleanUrl(it.link) || fallbackUrl}" target="_blank" rel="noopener noreferrer">查看文章來源 ↗</a>`;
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
    body.innerHTML = `<div class="king-badges-row"><span class="king-badge edition">🏆 ${escHtml(it.edition)}日麥盃</span><span class="king-badge type">${escHtml(it.kingType)}</span></div><h3 class="king-winner-title">${escHtml(it.title)}</h3>${it.text ? `<p class="king-winner-desc">${escHtml(it.text)}</p>` : ''}`;
    card.appendChild(body);
    grid.appendChild(card);
  });
  pane.innerHTML = '';
  pane.appendChild(grid);
};

// ==================== 套用網站資料（Firestore 即時同步 + 備援） ====================
const applySiteContent = (data) => {
  if (!data) return;
  siteJson = data;
  try {
    localStorage.setItem(CACHE_DATA_KEY, JSON.stringify(data));
  } catch (_) {}

  bindLinks(data.links);
  const nextSlides = data.slides?.length ? data.slides : cfg.defaultSlides;
  renderCarousel(nextSlides);

  newsCache.set('anime', data.news?.anime || []);
  newsCache.set('jpop', data.news?.jpop || []);
  newsCache.set('about', data.news?.about || []);
  renderNews(activeNews);

  kingItems = data.king || [];
  renderKing();
};

const fetchStaticFallbackJson = async () => {
  try {
    const res = await fetch(`./data/site-data.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000)
    });
    if (res.ok) return await res.json();
  } catch (_) {}
  return null;
};

// 先載入本地快取或初始資料避免畫面空白，再監聽 Firestore 即時更新
updateCaption(0);
(async () => {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_DATA_KEY) || 'null');
    if (cached) applySiteContent(cached);
    else renderCarousel(cfg.defaultSlides);
  } catch (_) {
    renderCarousel(cfg.defaultSlides);
  }

  if (!db) {
    const fallback = await fetchStaticFallbackJson();
    if (fallback) applySiteContent(fallback);
    return;
  }

  const mainDocRef = doc(db, 'siteContent', 'main');
  onSnapshot(
    mainDocRef,
    async (snap) => {
      if (snap.exists()) {
        applySiteContent(snap.data());
      } else {
        const fallback = await fetchStaticFallbackJson();
        if (fallback) applySiteContent(fallback);
      }
    },
    async () => {
      const fallback = await fetchStaticFallbackJson();
      if (fallback) applySiteContent(fallback);
    }
  );
})();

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

  if (force && db) {
    const snap = await getDoc(doc(db, 'siteContent', 'main'));
    if (snap.exists()) applySiteContent(snap.data());
  }
  renderNews(key);
};

newsTabs.forEach((b) => { b.onclick = () => loadNews(b.dataset.newsTab); });
$('newsRefreshBtn').onclick = () => loadNews(activeNews, true);

const loadKing = async (force = false) => {
  $('kingExternalOpen').href = cfg.pages.king.url;
  if (force && db) {
    const snap = await getDoc(doc(db, 'siteContent', 'main'));
    if (snap.exists()) applySiteContent(snap.data());
  }
  renderKing();
};

edSel.onchange = tpSel.onchange = renderKing;
$('kingRefreshBtn').onclick = () => loadKing(true);

// ==================== Firebase Authentication 管理員驗證 ====================
const applyAdminUiState = () => {
  const btn = $('adminTriggerBtn');
  const icon = $('adminTriggerIcon');
  const txt = $('adminTriggerText');
  const quickBtns = [$('adminQuickCarouselBtn'), $('adminQuickNewsBtn'), $('adminQuickKingBtn')];

  if (isAdmin && currentAdminUser) {
    btn.classList.add('is-admin');
    icon.textContent = '👑';
    txt.textContent = '管理員';
    $('adminAccountDisplay').textContent = `Firebase 管理員：${currentAdminUser.email}`;
    quickBtns.forEach((el) => el && (el.style.display = 'inline-flex'));
  } else {
    btn.classList.remove('is-admin');
    icon.textContent = '🔐';
    txt.textContent = '登入';
    quickBtns.forEach((el) => el && (el.style.display = 'none'));
  }
};

if (auth) {
  onAuthStateChanged(auth, async (user) => {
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
      if (user) {
        await signOut(auth).catch(() => {});
        const msgBox = $('loginStatusMsg');
        msgBox.style.display = 'block';
        msgBox.textContent = `❌ 帳號「${user.email}」非設定的管理員帳號，已自動登出。`;
      }
    }
  });
}

$('firebaseLoginForm').onsubmit = async (e) => {
  e.preventDefault();
  const msgBox = $('loginStatusMsg');
  const submitBtn = $('adminLoginSubmitBtn');

  if (!auth) {
    msgBox.style.display = 'block';
    msgBox.textContent = '尚未填入 Firebase 設定，請先更新 js/config.js 的 firebaseConfig。';
    return;
  }

  const email = $('adminLoginEmail').value.trim();
  const password = $('adminLoginPassword').value;
  const targetEmail = (cfg.adminEmail || '').trim().toLowerCase();

  if (targetEmail && email.toLowerCase() !== targetEmail) {
    msgBox.style.display = 'block';
    msgBox.textContent = '❌ 此信箱非指定的管理員帳號。';
    return;
  }

  try {
    submitBtn.disabled = true;
    submitBtn.textContent = '驗證中...';
    msgBox.style.display = 'none';
    const cred = await signInWithEmailAndPassword(auth, email, password);
    isAdmin = true;
    currentAdminUser = { email: cred.user.email, uid: cred.user.uid };
    applyAdminUiState();
    $('adminLoginModal').style.display = 'none';
    $('adminLoginPassword').value = '';
    openAdminEditor('slides');
  } catch (err) {
    msgBox.style.display = 'block';
    msgBox.textContent = `❌ 登入失敗：${err.message}`;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = '登入管理員模式';
  }
};

const logoutAdmin = async () => {
  if (auth) await signOut(auth).catch(() => {});
  isAdmin = false;
  currentAdminUser = null;
  applyAdminUiState();
  $('adminEditorModal').style.display = 'none';
  $('adminLoginModal').style.display = 'none';
};

// ==================== 管理員編輯器與 Firebase Storage 圖片上傳 ====================
const compressImageFile = (file, maxWidth = 1080, quality = 0.82) =>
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

const uploadDataUrlIfNeeded = async (imgVal, cloudPath) => {
  if (!imgVal || !imgVal.startsWith('data:image/')) return imgVal;
  if (!storage) return imgVal;
  try {
    const ref = storageRef(storage, cloudPath);
    await uploadString(ref, imgVal, 'data_url');
    return await getDownloadURL(ref);
  } catch (err) {
    console.warn('Firebase Storage 未啟用或上傳受限，改用壓縮內嵌圖存檔:', err.message);
    return imgVal;
  }
};

const renderAdminSlidesForm = () => {
  const wrap = $('admin-pane-slides');
  wrap.innerHTML = '';
  draftData.slides.forEach((s, idx) => {
    const card = document.createElement('div');
    card.className = 'admin-item-card';
    const previewSrc = s.image.startsWith('./data/') ? `${s.image}?v=19&t=${dataBust}` : s.image;

    card.innerHTML = `
      <div class="admin-item-head">
        <strong class="admin-card-heading">第 ${idx + 1} 則輪播（固定對應第 ${idx + 1} 張圖）</strong>
      </div>
      <div class="admin-img-row">
        <img class="admin-preview-img" src="${escAttr(previewSrc)}" alt="預覽 ${idx + 1}" onerror="this.src='./日麥商標.jpg'" />
        <label class="admin-upload-btn pill-btn">
          📷 選擇圖片上傳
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
    inp.oninput = (e) => {
      draftData.slides[Number(e.target.dataset.idx)][e.target.dataset.slideField] = e.target.value;
    };
  });

  wrap.querySelectorAll('[data-slide-file]').forEach((fileInp) => {
    fileInp.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const i = Number(e.target.dataset.slideFile);
      draftData.slides[i].image = await compressImageFile(file, 1080, 0.82);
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
        <strong class="admin-card-heading">#${idx + 1} ${escHtml(it.title || '新文章')}</strong>
        <button class="admin-del-btn pill-btn" type="button" data-news-del="${idx}">刪除</button>
      </div>
      <div class="admin-img-row">
        <img class="admin-preview-img" src="${escAttr(it.image || './日麥商標.jpg')}" alt="預覽" onerror="this.src='./日麥商標.jpg'" />
        <label class="admin-upload-btn pill-btn">
          📷 選擇圖片
          <input type="file" accept="image/*" hidden data-news-file="${idx}" />
        </label>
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
        <label class="admin-label">圖片網址
          <input class="admin-input" type="text" value="${escAttr(it.image || '')}" data-news-field="image" data-idx="${idx}" />
        </label>
        <label class="admin-label">原文章連結
          <input class="admin-input" type="url" value="${escAttr(it.link || '')}" data-news-field="link" data-idx="${idx}" />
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
      draftData.news[cat][i].image = await compressImageFile(file, 960, 0.8);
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
        <strong class="admin-card-heading">#${idx + 1} ${escHtml(it.title || '得獎名單')}</strong>
        <button class="admin-del-btn pill-btn" type="button" data-king-del="${idx}">刪除</button>
      </div>
      <div class="admin-img-row">
        <img class="admin-preview-img" src="${escAttr(it.image || './日麥商標.jpg')}" alt="預覽" onerror="this.src='./日麥商標.jpg'" />
        <label class="admin-upload-btn pill-btn">
          📷 選擇圖片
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
        <input class="admin-input" type="text" value="${escAttr(it.title || '')}" data-king-field="title" data-idx="${idx}" />
      </label>
      <label class="admin-label">得獎說明
        <textarea class="admin-textarea" data-king-field="text" data-idx="${idx}">${escHtml(it.text || '')}</textarea>
      </label>
      <label class="admin-label">圖片網址
        <input class="admin-input" type="text" value="${escAttr(it.image || '')}" data-king-field="image" data-idx="${idx}" />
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
      draftData.king[i].image = await compressImageFile(file, 960, 0.8);
      renderAdminKingForm();
    };
  });
};

const openAdminEditor = (defaultTab = 'slides') => {
  if (!isAdmin) return;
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

$('adminSavePublishBtn').onclick = async () => {
  if (!isAdmin || !db) return;
  const statusEl = $('adminSaveStatus');
  const saveBtn = $('adminSavePublishBtn');

  draftData.links.form = $('adminLinkForm').value.trim() || cfg.links.supplementForm;
  draftData.links.officialSite = $('adminLinkSite').value.trim() || cfg.links.officialSite;
  draftData.links.instagram = $('adminLinkIg').value.trim() || cfg.links.instagram;
  draftData.links.threads = $('adminLinkThreads').value.trim() || cfg.links.threads;
  draftData.updatedAt = new Date().toISOString();

  try {
    saveBtn.disabled = true;
    statusEl.textContent = '⏳ 正在上傳圖片並同步至 Firebase...';

    // 依序上傳第 1～4 則輪播圖片
    for (let i = 0; i < draftData.slides.length; i++) {
      draftData.slides[i].order = i + 1;
      draftData.slides[i].image = await uploadDataUrlIfNeeded(
        draftData.slides[i].image,
        `carousel/slide-${i + 1}-${Date.now()}.jpg`
      );
    }

    for (const cat of ['anime', 'jpop', 'about']) {
      for (let i = 0; i < draftData.news[cat].length; i++) {
        draftData.news[cat][i].image = await uploadDataUrlIfNeeded(
          draftData.news[cat][i].image,
          `news/${cat}-${Date.now()}-${i}.jpg`
        );
      }
    }

    for (let i = 0; i < draftData.king.length; i++) {
      draftData.king[i].image = await uploadDataUrlIfNeeded(
        draftData.king[i].image,
        `king/award-${Date.now()}-${i}.jpg`
      );
    }

    await setDoc(doc(db, 'siteContent', 'main'), draftData);
    dataBust = Date.now();
    applySiteContent(draftData);
    statusEl.textContent = '🎉 已成功發布至 Firebase！所有訪客已即時同步';
  } catch (err) {
    statusEl.textContent = `❌ 發布失敗：${err.message}`;
  } finally {
    saveBtn.disabled = false;
  }
};

// ==================== 管理員面板事件綁定 ====================
$('adminTriggerBtn').onclick = () => {
  if (isAdmin) return openAdminEditor('slides');
  $('loginStatusMsg').style.display = 'none';
  if (cfg.adminEmail && !cfg.adminEmail.includes('你的管理員信箱')) {
    $('adminLoginEmail').value = cfg.adminEmail;
  }
  $('adminLoginModal').style.display = 'flex';
};
$('closeLoginModalBtn').onclick = () => ($('adminLoginModal').style.display = 'none');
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

$('adminSeedFromLocalBtn').onclick = async () => {
  const fallback = await fetchStaticFallbackJson();
  if (!fallback) {
    $('firebaseStatusInfo').textContent = '找不到預設 JSON 檔，請直接在此編輯並按「儲存並發布全站」。';
    return;
  }
  draftData = {
    ...draftData,
    slides: fallback.slides?.length === 4 ? fallback.slides : draftData.slides,
    news: fallback.news || draftData.news,
    king: fallback.king || draftData.king
  };
  renderAdminSlidesForm();
  renderAdminNewsForm();
  renderAdminKingForm();
  $('firebaseStatusInfo').textContent = '✅ 已載入初始資料至編輯器，確認無誤後請按「儲存並發布全站」。';
};

$('adminExportJsonBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'site-data.json';
  a.click();
};

// ==================== Google 日曆懶載入 ====================
const calObs = new IntersectionObserver(
  (entries, obs) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const box = en.target;
      const iframe = Object.assign(document.createElement('iframe'), {
        src: cfg.calendars[box.dataset.calendarKey],
        title: box.dataset.title,
        loading: 'lazy'
      });
      iframe.onload = () => box.querySelector('.skeleton-loader')?.remove();
      box.appendChild(iframe);
      obs.unobserve(box);
    });
  },
  { rootMargin: '200px' }
);
document.querySelectorAll('.lazy-frame').forEach((el) => calObs.observe(el));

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
navigator.serviceWorker?.register('./sw.js?v=19').catch(() => {}); 