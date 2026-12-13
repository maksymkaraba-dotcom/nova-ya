
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { auth, db } from "./firebase.js";

async function checkPermission(user) {
  if (!user) return false;

  const permission = await getDoc(
    doc(db, "allowedUsers", user.uid)
  );

  return permission.exists() &&
         permission.data().active === true;
}

export async function login(email, password) {
  try {
    const result = await signInWithEmailAndPassword(
      auth,
      email.trim(),
      password
    );

    if (!(await checkPermission(result.user))) {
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
  return onAuthStateChanged(auth, async user => {
    if (!user) {
      callback(null);
      return;
    }

    try {
      if (await checkPermission(user)) {
        callback(user);
      } else {
        await signOut(auth);
        callback(null);
      }
    } catch (error) {
      await signOut(auth);
      callback(null);
    }
  });
}
