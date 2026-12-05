// 請將下方引號內的文字替換為您 Firebase 專案的真實設定值
export const firebaseConfig = {
  apiKey: "貼上您的_API_KEY",
  authDomain: "您的專案ID.firebaseapp.com",
  projectId: "您的專案ID",
  storageBucket: "您的專案ID.firebasestorage.app",
  messagingSenderId: "您的_SENDER_ID",
  appId: "您的_APP_ID"
};

export const isFirebaseConfigured =
  Boolean(firebaseConfig.apiKey) && !firebaseConfig.apiKey.includes("貼上您的");
