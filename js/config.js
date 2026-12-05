window.JPMINE_CONFIG = {
  baseUrl: 'https://sites.google.com/view/jpandmine/',
  fallbackLogo: './日麥商標.jpg',
  admin: {
    // 1. 請改成你的 Google 帳號信箱（只有此帳號登入才會開啟管理員模式）
    email: '你的Gmail帳號@gmail.com',
    // 2. 請貼上 Google Cloud Console 建立的 OAuth 2.0 用戶端 ID
    googleClientId: '你的GOOGLE_CLIENT_ID.apps.googleusercontent.com',
    // GitHub 倉庫資訊（用於將編輯後的圖片與內容直接寫回網站）
    githubOwner: 'joshroy980701-cloud',
    githubRepo: 'jpandmine',
    githubBranch: 'main'
  },
  links: {
    officialSite: 'https://sites.google.com/view/jpandmine/',
    supplementForm: 'https://sites.google.com/view/jpandmine/%E8%A1%A8%E5%96%AE%E5%8D%80',
    instagram: 'https://www.instagram.com/jpandmine?igsh=MXpudjd5azcxNmI1',
    threads: 'https://www.threads.com/@jpandmine'
  },
  calendars: {
    birthdayCalendarUrl:
      'https://calendar.google.com/calendar/embed?src=08876d5336381cf5cd414712ee303c6df1d31161e26293d3f83f62c7be8fa647%40group.calendar.google.com&ctz=Asia%2FTaipei&showTitle=0&showPrint=0&showCalendars=0&showTz=0',
    concertCalendarUrl:
      'https://calendar.google.com/calendar/embed?src=7b0586d6d268c652580e16d73c1735455d18e35001637e728b40f17b249e05f8%40group.calendar.google.com&ctz=Asia%2FTaipei&showTitle=0&showPrint=0&showCalendars=0&showTz=0'
  },
  defaultSlides: [
    {
      order: 1,
      tag: '聯名企劃',
      title: '日麥共同娛樂×動漫角推推 合作決定',
      description: '跨界連動企劃正式啟動！鎖定最新動漫角色推薦與專屬社群活動。',
      image: './data/slide-1.jpg'
    },
    {
      order: 2,
      tag: '角色登場',
      title: '日麥共同娛樂之象徵人物「日麥霸道總裁」誕生',
      description: '官方代表角色正式亮相，未來將於各項活動與社群企劃中與大家見面！',
      image: './data/slide-2.jpg'
    },
    {
      order: 3,
      tag: '人氣票選',
      title: '第二屆日麥盃人氣王進行中',
      description: '為你喜愛的角色與藝人應援！隨時前往「人氣王」分頁追蹤最新戰況與得獎名單。',
      image: './data/slide-3.jpg'
    },
    {
      order: 4,
      tag: '品牌升級',
      title: '商標已換新',
      description: '全新視覺識別系統上線，持續帶來更豐富的 J-POP 與動漫情報。',
      image: './data/slide-4.jpg'
    }
  ],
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
      label: '日麥盃人氣王 — 得獎名單',
      url: 'https://sites.google.com/view/jpandmine/%E6%97%A5%E9%BA%A5%E7%9B%83%E4%BA%BA%E6%B0%A3%E7%8E%8B/%E5%BE%97%E7%8D%8E%E5%90%8D%E5%96%AE'
    }
  }
};
