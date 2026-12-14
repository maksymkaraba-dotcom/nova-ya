
import { auth, db } from "../../firebase.js";
import { onAuthStateChanged } from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { mountProductsShopping } from "./products-shopping.js";

const app = document.getElementById("app");

let stopNutrition = null;
let currentUser = null;

function isFoodTabActive() {
  return document
    .querySelector('nav button[data-tab="food"]')
    ?.classList.contains("active") === true;
}

function openNutrition() {
  if (!currentUser || !isFoodTabActive() || !app) {
    if (stopNutrition) {
      stopNutrition();
      stopNutrition = null;
    }
    return;
  }

  if (stopNutrition) {
    stopNutrition();
    stopNutrition = null;
  }

  stopNutrition = mountProductsShopping(
    app,
    db,
    currentUser
  );
}

// Стежимо за входом користувача
onAuthStateChanged(auth, user => {
  currentUser = user;
  openNutrition();
});

// Запускаємо харчування після натискання вкладки
document
  .querySelector('nav button[data-tab="food"]')
  ?.addEventListener("click", () => {
    queueMicrotask(openNutrition);
  });

// Зупиняємо слухачі, коли користувач залишає вкладку
document
  .querySelectorAll('nav button:not([data-tab="food"])')
  .forEach(button => {
    button.addEventListener("click", () => {
      if (stopNutrition) {
        stopNutrition();
        stopNutrition = null;
      }
    });
  });
