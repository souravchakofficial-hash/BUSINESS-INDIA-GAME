import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyDnzDXWJBgJoQuyPTPrdkY8DtTO3XxNp5Q",
  authDomain: "business-india-game.firebaseapp.com",
  databaseURL: "https://business-india-game-default-rtdb.firebaseio.com/",
  projectId: "business-india-game",
  storageBucket: "business-india-game.firebasestorage.app",
  messagingSenderId: "664581685353",
  appId: "1:664581685353:web:dacae6657036a6a91522f8",
  measurementId: "G-6969YWFFLW"
};

const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
export const db = getDatabase(app); 
