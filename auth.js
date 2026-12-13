
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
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

export async function register(name, email, password) {
  const result = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );

  const user = result.user;

  try {
    await setDoc(doc(db, "joinRequests", user.uid), {
      uid: user.uid,
      name: name.trim(),
      email: email.trim(),
      status: "pending",
      createdAt: serverTimestamp()
    });

    await signOut(auth);

    return true;
  } catch (error) {
    await signOut(auth);
    throw new Error(
      "Акаунт створено, але заявку не вдалося надіслати. Звернися до власниці."
    );
  }
}

export async function login(email, password) {
  const result = await signInWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );

  if (await checkPermission(result.user)) {
    return result.user;
  }

  await signOut(auth);

  throw new Error(
    "Твоя заявка ще очікує підтвердження власницею."
  );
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
