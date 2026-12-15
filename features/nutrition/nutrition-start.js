
import { auth, db } from "../../firebase.js";

import { onAuthStateChanged } from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { mountProductsShopping } from "./products-shopping.js";
import { mountRecipes } from "./recipes/index.js";

const app = document.getElementById("app");

let currentUser = null;
let stopSection = null;
let currentSection = null;

const sections = [
  {
    id: "products",
    title: "Продукти вдома",
    icon: "🏠",
    available: true
  },
  {
    id: "add-product",
    title: "Додати продукт",
    icon: "➕",
    available: true
  },
  {
    id: "shopping",
    title: "Список покупок",
    icon: "🛒",
    available: true
  },
  {
    id: "recipes",
    title: "Книга рецептів",
    icon: "📖",
    available: true
  },
  {
    id: "daily",
    title: "Щоденне харчування",
    icon: "🍽️",
    available: false
  },
  {
    id: "leftovers",
    title: "Залишки готової їжі",
    icon: "🥡",
    available: false
  },
  {
    id: "expiring",
    title: "Продукти, які скоро закінчаться",
    icon: "⏳",
    available: false
  }
];

function isFoodTabActive() {
  return document
    .querySelector('nav button[data-tab="food"]')
    ?.classList.contains("active") === true;
}

function stopCurrentSection() {
  if (typeof stopSection === "function") {
    stopSection();
  }

  stopSection = null;
}

function showMenu() {
  stopCurrentSection();
  currentSection = null;

  app.innerHTML = `
    <div class="card">
      <h2>🍽️ Харчування</h2>
      <p>Оберіть потрібний розділ</p>

      <div class="grid" style="
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(140px,1fr));
        gap:10px;
      ">
        ${sections.map(section => `
          <button
            type="button"
            data-section="${section.id}"
            ${section.available ? "" : "disabled"}
            class="${section.available ? "" : "secondary"}"
            style="
              min-height:90px;
              white-space:normal;
              line-height:1.4;
              opacity:${section.available ? "1" : "0.55"};
            "
          >
            <span style="font-size:24px">
              ${section.icon}
            </span>
            <br>
            ${section.title}
            ${section.available ? "" : "<br><small>Скоро</small>"}
          </button>
        `).join("")}
      </div>
    </div>
  `;

  app.querySelectorAll("[data-section]").forEach(button => {
    button.addEventListener("click", () => {
      openSection(button.dataset.section);
    });
  });
}

function openSection(sectionId) {
  const section = sections.find(item => item.id === sectionId);

  if (!section || !section.available || !currentUser) {
    return;
  }

  stopCurrentSection();
  currentSection = sectionId;

  app.innerHTML = `
    <div class="card">
      <button type="button" class="secondary" id="backToFoodMenu">
        ← Назад до меню
      </button>
      <h3>${section.icon} ${section.title}</h3>
    </div>

    <div id="nutritionSectionContent"></div>
  `;

  app.querySelector("#backToFoodMenu")
    .addEventListener("click", showMenu);

  const content = app.querySelector("#nutritionSectionContent");

  if (sectionId === "products" ||
      sectionId === "add-product" ||
      sectionId === "shopping") {
    stopSection = mountProductsShopping(content, db, currentUser);
    return;
  }

  if (sectionId === "recipes") {
    stopSection = mountRecipes(content, db, currentUser);
  }
}

function openNutrition() {
  if (!app || !currentUser || !isFoodTabActive()) {
    stopCurrentSection();
    return;
  }

  if (!app.querySelector("#backToFoodMenu") &&
      !app.querySelector("[data-section]")) {
    showMenu();
  }
}

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (isFoodTabActive()) {
    openNutrition();
  } else {
    stopCurrentSection();
  }
});

document
  .querySelector('nav button[data-tab="food"]')
  ?.addEventListener("click", () => {
    queueMicrotask(openNutrition);
  });

document
  .querySelectorAll('nav button:not([data-tab="food"])')
  .forEach(button => {
    button.addEventListener("click", () => {
      stopCurrentSection();
    });
  });
