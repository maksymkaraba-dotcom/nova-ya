import { auth } from "../../firebase.js";

import {
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

export async function saveProfileName(name) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Потрібно увійти в акаунт.");
  }

  const cleanName = String(name || "").trim();

  if (!cleanName) {
    throw new Error("Введи своє ім’я.");
  }

  if (cleanName.length > 60) {
    throw new Error("Ім’я не може бути довшим за 60 символів.");
  }

  await updateProfile(user, {
    displayName: cleanName
  });

  return cleanName;
}
