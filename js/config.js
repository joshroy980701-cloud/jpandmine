/**
 * 產生離線秒開的高畫質 SVG 向量海報（零網路延遲、永不破圖）
 * 若有實體海報圖片，可將 image 欄位替換為 './assets/banner1.jpg' 等路徑
 */
function createBannerSvg(bg1, bg2, accent, badge, mainText, subText) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#g)"/>
    <circle cx="1120" cy="140" r="240" fill="${accent}" fill-opacity="0.12"/>
    <circle cx="180" cy="620" r="280" fill="${accent}" fill-opacity="0.08"/>
    <rect x="80" y="170" width="160" height="44" rx="22" fill="${accent}"/>
    <text x="160" y="199" font-family="sans-serif" font-size="22" font-weight="bold" fill="#0b1120" text-anchor="middle">${badge}</text>
    <text x="80" y="310" font-family="sans-serif" font-size="54" font-weight="bold" fill="#f8fafc">${mainText}</text>
    <text x="80" y="385" font-family="sans-serif" font-size="30" fill="#cbd5e1">${subText}</text>
    <text x="80" y="640" font-family="sans-serif" font-size="22" font-weight="bold" fill="${accent}" letter-spacing="3">JP &amp; MINE ENTERTAINMENT</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

window.JPMINE_CONFIG = {
  baseUrl: 'https://sites.google.com/view/jpandmine/',

  // 1. 首頁圖片輪播（每張圖片切換時，下方說明文字同步更新）
  slides: [
    {
      tag: '聯名企劃',
      title: '日麥共同娛樂 × 動漫角推推 合作決定',
      description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。',
      image: createBannerSvg('#0f172a', '#1e3a8a', '#38bdf8', 'COLLABORATION', '日麥共同娛樂 × 動漫角推推', '跨界合作企劃正式決定・最新情報公開')
    },
    {
      tag: '角色登場',
      title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
      description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！',
      image: createBannerSvg('#18181b', '#451a03', '#fbbf24', 'NEW CHARACTER', '象徵人物「日麥霸道總裁」誕生', '日麥共同娛樂官方代表角色正式登場')
    },
    {
      tag: '人氣票選',
      title: '第二屆日麥盃人氣王進行中',
      description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。',
      image: createBannerSvg('#1e1b4b', '#4c1d95', '#c084fc', 'POPULARITY VOTE', '第二屆日麥盃人氣王進行中', '應援投票熱烈展開・立即查看得獎名單')
    },
    {
      tag: '品牌升級',
      title: '日麥共同娛樂 商標已換新',
      description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。',
      image: createBannerSvg('#042f2e', '#115e59', '#2dd4bf', 'BRAND RENEWAL', '日麥共同娛樂 全新商標上線', '全新視覺識別・整合 J-POP 與動漫資訊')
    }
  ],

  // 2. 雙 Google 日曆嵌入網址
  calendars: {
    birthdayCalendarUrl: 'https://calendar.google.com/calendar/embed?color=%239fe1e7&src=kashin0701@gmail.com&ctz=Asia/Taipei&showTitle=0&showPrint=0&showCalendars=0',
    concertCalendarUrl: 'https://calendar.google.com/calendar/embed?color=%239fe1e7&src=jpandmine@gmail.com&ctz=Asia/Taipei&showTitle=0&showPrint=0&showCalendars=0'
  },

  // 3. 按鈕與社群連結
  links: {
    supplementForm: 'https://sites.google.com/view/jpandmine/%E8%A1%A8%E5%96%AE%E5%8D%80',
    officialSite: 'https://sites.google.com/view/jpandmine/',
    instagram: 'https://www.instagram.com/jpandmine',
    threads: 'https://www.threads.com/@jpandmine'
  },

  // 4. 新聞 3 頁 + 人氣王 1 頁來源網址
  pages: {
    news: {
      anime: {
        label: '日麥歷年新聞 — 動漫',
        url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E6%AD%B7%E5%B9%B4%E6%96%B0%E8%81%9E/%E5%8B%95%E6%BC%AB'
      },
      jpop: {
        label: '日麥歷年新聞 — J-POP',
        url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E6%AD%B7%E5%B9%B4%E6%96%B0%E8%81%9E/j-pop'
      },
      about: {
        label: '日麥歷年新聞 — 關於日麥',
        url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E6%AD%B7%E5%B9%B4%E6%96%B0%E8%81%9E/%E9%97%9C%E6%96%BC%E6%97%A5%E9%BA%A5'
      }
    },
    king: {
      label: '🏆 日麥盃人氣王 — 得獎名單',
      url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E7%9B%83%E4%BA%BA%E6%B0%A3%E7%8E%8B/%E5%BE%97%E7%8D%8E%E5%90%8D%E5%96%AE'
    }
  }
};
