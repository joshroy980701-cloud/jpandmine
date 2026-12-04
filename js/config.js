/**
 * 日麥共同娛樂 App 設定檔
 * 日後更新輪播活動、Google 日曆嵌入網址或表單連結，僅需修改此檔案即可。
 */
window.JPMINE_CONFIG = {
  baseUrl: 'https://sites.google.com/view/jpandmine/',

  // 1. 首頁圖片輪播（每張具備專屬標籤、標題與說明文字）
  slides: [
    {
      tag: '聯名企劃',
      title: '日麥共同娛樂 × 動漫角推推 合作決定',
      description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。',
      // 建議替換為 GitHub repo 中的 ./assets/banner-1.webp 高畫質圖片
      image: 'https://placehold.co/1280x720/1e293b/38bdf8?text=JP%26Mine+%C3%97+%E5%8B%95%E6%BC%AB%E8%A7%92%E6%8E%A8%E6%8E%A8'
    },
    {
      tag: '角色登場',
      title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
      description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！',
      image: 'https://placehold.co/1280x720/0f172a/fbbf24?text=%E6%97%A5%E9%BA%A5%E9%9C%B8%E9%81%93%E7%B8%BD%E8%A3%81+%E8%AA%95%E7%94%9F'
    },
    {
      tag: '人氣票選',
      title: '第二屆日麥盃人氣王進行中',
      description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。',
      image: 'https://placehold.co/1280x720/1e1b4b/a78bfa?text=%E7%AC%AC%E4%BA%8C%E5%B1%86%E6%97%A5%E9%BA%A5%E7%9B%83%E4%BA%BA%E6%B0%A3%E7%8E%8B'
    },
    {
      tag: '品牌升級',
      title: '日麥共同娛樂 商標已換新',
      description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。',
      image: 'https://placehold.co/1280x720/042f2e/2dd4bf?text=%E6%97%A5%E9%BA%A5%E5%85%B1%E5%90%8C%E5%A8%9B%E6%A8%82+%E5%85%A8%E6%96%B0%E5%95%86%E6%A8%99'
    }
  ],

  // 2. 雙 Google 日曆嵌入網址（請填入 Google 日曆「整合日曆 > 嵌入程式碼」中的 src 網址）
  calendars: {
    birthdayCalendarUrl: 'https://calendar.google.com/calendar/embed?showTitle=0&showPrint=0&showCalendars=0&mode=MONTH&wkst=1&bgcolor=%23ffffff&ctz=Asia%2FTaipei',
    concertCalendarUrl: 'https://calendar.google.com/calendar/embed?showTitle=0&showPrint=0&showCalendars=0&mode=AGENDA&wkst=1&bgcolor=%23ffffff&ctz=Asia%2FTaipei'
  },

  // 3. 按鈕與社群連結
  links: {
    supplementForm: 'https://sites.google.com/view/jpandmine/%E8%A1%A8%E5%96%AE%E5%8D%80',
    officialSite: 'https://sites.google.com/view/jpandmine/',
    instagram: 'https://www.instagram.com/jpandmine',
    threads: 'https://www.threads.com/@jpandmine'
  },

  // 4. WebView 對應網頁來源（新聞 3 頁 + 人氣王 1 頁）
  webviews: {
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
