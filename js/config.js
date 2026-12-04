/**
 * 日麥共同娛樂 App 設定檔
 */
window.JPMINE_CONFIG = {
  baseUrl: 'https://sites.google.com/view/jpandmine/',
  fallbackLogo: './日麥商標.jpg',

  // 首頁輪播預設說明文字（會與從官方網站抓到的 4 張輪播圖片一一對應）
  defaultSlides: [
    {
      tag: '聯名企劃',
      title: '日麥共同娛樂 × 動漫角推推 合作決定',
      description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。',
      image: './日麥商標.jpg'
    },
    {
      tag: '角色登場',
      title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
      description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！',
      image: './日麥商標.jpg'
    },
    {
      tag: '人氣票選',
      title: '第二屆日麥盃人氣王進行中',
      description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。',
      image: './日麥商標.jpg'
    },
    {
      tag: '品牌升級',
      title: '日麥共同娛樂 商標已換新',
      description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。',
      image: './日麥商標.jpg'
    }
  ],

  // 人氣王官方五大分類定義
  kingCategories: [
    { value: 'J-POP藝人', label: '🎤 J-POP藝人', secondEditionOnly: false },
    { value: '動漫角色', label: '🌟 動漫角色', secondEditionOnly: false },
    { value: '動漫情侶', label: '💕 動漫情侶', secondEditionOnly: false },
    { value: '動漫作品', label: '🎬 動漫作品', secondEditionOnly: false },
    { value: '每日一首', label: '🎵 每日一首（第二屆限定）', secondEditionOnly: true }
  ],

  // 雙 Google 日曆嵌入網址
  calendars: {
    birthdayCalendarUrl: 'https://calendar.google.com/calendar/embed?color=%239fe1e7&src=kashin0701@gmail.com&ctz=Asia/Taipei&showTitle=0&showPrint=0&showCalendars=0',
    concertCalendarUrl: 'https://calendar.google.com/calendar/embed?color=%239fe1e7&src=jpandmine@gmail.com&ctz=Asia/Taipei&showTitle=0&showPrint=0&showCalendars=0'
  },

  // 按鈕與社群連結
  links: {
    supplementForm: 'https://sites.google.com/view/jpandmine/%E8%A1%A8%E5%96%AE%E5%8D%80',
    officialSite: 'https://sites.google.com/view/jpandmine/',
    instagram: 'https://www.instagram.com/jpandmine',
    threads: 'https://www.threads.com/@jpandmine'
  },

  // 新聞 3 頁 + 人氣王 1 頁來源網址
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
