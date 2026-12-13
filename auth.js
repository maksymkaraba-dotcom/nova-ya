
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { auth, db } from "./firebase.js";

// Вхід лише для користувачів, яких власник додав до списку дозволених.
export async function login(email, password) {
  try {
    const result = await signInWithEmailAndPassword(
      auth,
      email.trim(),
      password
    );

    const permission = await getDoc(
      doc(db, "allowedUsers", result.user.uid)
    );

    if (!permission.exists() || permission.data().active !== true) {
      await signOut(auth);
      throw new Error("Доступ до Нової я ще не надано власником.");
    }

    return result.user;
  } catch (error) {
    throw new Error(error.message || "Не вдалося увійти.");
  }
}

export function logout() {
  return signOut(auth);
}

export function watchLogin(callback) {
  return onAuthStateChanged(auth, callback);
}
