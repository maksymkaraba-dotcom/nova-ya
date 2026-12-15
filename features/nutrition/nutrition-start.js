
import { auth, db } from "../../firebase.js";

import { onAuthStateChanged } from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { mountProductsShopping } from "./products-shopping.js";
import { mountRecipes } from "./recipes/index.js";

const app = document.getElementById("app");

let stopNutrition = null;
let currentUser = null;
let currentSection = null;

function isFoodTabActive() {
  return document
    .querySelector('nav button[data-tab="food"]')
    ?.classList.contains("active") === true;
}

function stopCurrentSection() {
  if (stopNutrition) {
    stopNutrition();
    stopNutrition = null;
  }
}

function createFoodLayout() {
  app.innerHTML = `
    <div class="card">
      <h3>🍽️ Харчування</h3>

      <p class="notice">
        Обери потрібний розділ.
      </p>

      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button type="button"
          data-food-section="products">
          🛒 Продукти та покупки
        </button>

        <button type="button"
          class="secondary"
          data-food-section="recipes">
          📖 Книга рецептів
        </button>
      </div>
    </div>

    <div id="foodSectionContent"></div>
  `;

  app.querySelectorAll("[data-food-section]")
    .forEach(button => {
      button.addEventListener("click", () => {
        currentSection = button.dataset.foodSection;
        mountCurrentSection();
      });
    });
}

function mountCurrentSection() {
  stopCurrentSection();

  const content = app.querySelector("#foodSectionContent");
  if (!content || !currentUser || !currentSection) return;

  app.querySelectorAll("[data-food-section]")
    .forEach(button => {
      const active =
        button.dataset.foodSection === currentSection;

      button.classList.toggle("secondary", !active);
    });

  if (currentSection === "recipes") {
    stopNutrition = mountRecipes(
      content,
      db,
      currentUser
    );
  } else if (currentSection === "products") {
    stopNutrition = mountProductsShopping(
      content,
      db,
      currentUser
    );
  }
}

function openNutrition() {
  if (!currentUser || !isFoodTabActive() || !app) {
    stopCurrentSection();
    return;
  }

  if (!app.querySelector("#foodSectionContent")) {
    createFoodLayout();
  }

  if (currentSection) {
    mountCurrentSection();
  }
}

// Стежимо за входом користувача
onAuthStateChanged(auth, user => {
  currentUser = user;

  if (isFoodTabActive()) {
    openNutrition();
  } else {
    stopCurrentSection();
  }
});

// Відкриваємо харчування після натискання вкладки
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
      stopCurrentSection();
      currentSection = null;
    });
  });
}
