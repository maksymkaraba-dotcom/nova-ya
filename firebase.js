import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA7KoXVSTpQblq8KpkpBWmFKFoxqZ67nrI",
  authDomain: "nova-ya-family.firebaseapp.com",
  projectId: "nova-ya-family",
  storageBucket: "nova-ya-family.firebasestorage.app",
  messagingSenderId: "547771498009",
  appId: "1:547771498009:web:0d04651347be808bb8b488"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

setPersistence(auth, browserLocalPersistence);
