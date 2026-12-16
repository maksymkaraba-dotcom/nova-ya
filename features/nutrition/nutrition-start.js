
import { auth, db } from "../../firebase.js";

import { onAuthStateChanged } from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { mountProductsShopping } from "./products-shopping.js?v=2";
import { mountRecipes } from "./recipes/index.js";
import { mountDailyFood } from "./daily-food.js?v=1";
import { mountLeftovers } from "./leftovers.js?v=2";
import { mountHousehold } from "./household.js?v=1";

const app = document.getElementById("app");

let currentUser = null;
let stopSection = null;
let currentSection = null;

const sections = [
  {
    id: "products",
    title: "Продукти вдома",
    available: true
  },
  {
    id: "add-product",
    title: "Додати продукт",
    available: true
  },
  {
    id: "shopping",
    title: "Список покупок",
    available: true
  },
  {
    id: "recipes",
    title: "Книга рецептів",
    available: true
  },
  {
  id: "add-recipe",
  title: "Додати рецепт",
  available: true
},
  {
    id: "daily",
    title: "Щоденне харчування",
    available: true
  },
  {
    id: "leftovers",
    title: "Залишки готової їжі",
    available: true
  },
  {
    id: "household",
    title: "Товари для дому",
    available: true
  }
];

const cardContent = {
  products: {
    image: "🧺",
    description: "Усі продукти, які є у твоєму домі"
  },
  "add-product": {
    image: "🥕",
    description: "Додай нові продукти до запасів"
  },
  shopping: {
    image: "🛒",
    description: "Усе, що потрібно придбати"
  },
  recipes: {
    image: "📖",
    description: "Твої улюблені страви та ідеї",
    },
    "add-recipe": {
  image: "➕",
  description: "Створи власний рецепт і збережи його"
},
  daily: {
    image: "🍲",
    description: "Сніданки, обіди та вечері"
  },
  leftovers: {
    image: "🥡",
    description: "Збережи готову їжу"
  },
  household: {
    image: "🏠",
    description: "Облік побутових товарів і запасів"
  }
};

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
    <style>
      .nutrition-home {
        padding: 4px 0 24px;
      }

      .nutrition-home-heading {
        padding: 8px 4px 18px;
      }

      .nutrition-home-heading h2 {
        font-size: 25px;
        margin: 0 0 7px;
        letter-spacing: -.5px;
      }

      .nutrition-home-heading p {
        margin: 0;
        opacity: .7;
        font-size: 14px;
        line-height: 1.5;
      }

      .nutrition-card-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 13px;
      }

      .nutrition-menu-card {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        text-align: left;
        padding: 10px;
        min-width: 0;
        min-height: 184px;
        border: 1px solid rgba(201, 177, 255, .17);
        border-radius: 20px;
        background: linear-gradient(
          145deg,
          #302a40,
          #211e2d
        );
        color: #f7f2ff;
        overflow: hidden;
        cursor: pointer;
        transition: transform .15s ease;
      }

      .nutrition-menu-card:active {
        transform: scale(.97);
      }

      .nutrition-card-art {
        height: 112px;
        width: 100%;
        border-radius: 15px;
        display: flex;
        justify-content: center;
        align-items: center;
        position: relative;
        overflow: hidden;
        background: linear-gradient(
          135deg,
          #514466,
          #393047
        );
        margin-bottom: 11px;
      }

      .nutrition-card-art::before,
      .nutrition-card-art::after {
        content: "";
        position: absolute;
        border-radius: 50%;
        background: rgba(255,255,255,.07);
      }

      .nutrition-card-art::before {
        width: 100px;
        height: 100px;
        top: -38px;
        right: -20px;
      }

      .nutrition-card-art::after {
        width: 70px;
        height: 70px;
        bottom: -30px;
        left: -12px;
      }

      .nutrition-card-emoji {
        position: relative;
        z-index: 1;
        font-size: 58px;
        line-height: 1;
        filter: drop-shadow(0 5px 5px rgba(0,0,0,.2));
      }

      .nutrition-card-title {
        font-size: 15px;
        line-height: 1.3;
        font-weight: 700;
        margin: 0 2px 5px;
      }

      .nutrition-card-description {
        font-size: 11px;
        line-height: 1.4;
        opacity: .7;
        margin: 0 2px;
      }

      .nutrition-menu-card:disabled {
        opacity: .48;
        filter: saturate(.65);
        cursor: default;
      }

      .nutrition-card-soon {
        position: absolute;
        top: 17px;
        right: 17px;
        z-index: 2;
        font-size: 10px;
        padding: 4px 8px;
        border-radius: 20px;
        background: rgba(20,18,28,.72);
        color: #e5d8ff;
      }

      @media (max-width: 350px) {
        .nutrition-card-grid {
          gap: 9px;
        }

        .nutrition-menu-card {
          padding: 8px;
          min-height: 166px;
        }

        .nutrition-card-art {
          height: 96px;
        }

        .nutrition-card-emoji {
          font-size: 50px;
        }

        .nutrition-card-title {
          font-size: 13px;
        }
      }
    </style>

    <div class="nutrition-home">
      <div class="nutrition-home-heading">
        <h2>🍽️ Харчування</h2>
        <p>Усе для смачних сімейних днів</p>
      </div>

      <div class="nutrition-card-grid">
        ${sections.map(section => {
          const content = cardContent[section.id];

          return `
            <button
              type="button"
              class="nutrition-menu-card"
              data-section="${section.id}"
              ${section.available ? "" : "disabled"}
            >
              ${section.available ? "" : `
                <span class="nutrition-card-soon">
                  Скоро
                </span>
              `}

              <div class="nutrition-card-art">
                <span class="nutrition-card-emoji">
                  ${content.image}
                </span>
              </div>

              <span class="nutrition-card-title">
                ${section.title}
              </span>

              <span class="nutrition-card-description">
                ${content.description}
              </span>
            </button>
          `;
        }).join("")}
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
      <button
        type="button"
        class="secondary"
        id="backToFoodMenu"
      >
        ← Назад до меню
      </button>

      <h3>${section.title}</h3>
    </div>

    <div id="nutritionSectionContent"></div>
  `;

  app.querySelector("#backToFoodMenu")
    .addEventListener("click", showMenu);

  const content = app.querySelector("#nutritionSectionContent");

  if (
    sectionId === "products" ||
    sectionId === "add-product" ||
    sectionId === "shopping"
  ) {
    stopSection = mountProductsShopping(
  content,
  db,
  currentUser,
  sectionId
);
    return;
  }

  if (sectionId === "recipes" || sectionId === "add-recipe") {
    stopSection = mountRecipes(
      content,
      db,
      currentUser,
      sectionId
    );
  }
    if (sectionId === "daily") {
    stopSection = mountDailyFood(
      content,
      db,
      currentUser
    );
    return;
    }
if (sectionId === "leftovers") {
  stopSection = mountLeftovers(
    content,
    db,
    currentUser
  );
  return;
}
  if (sectionId === "household") {
  stopSection = mountHousehold(
    content,
    db,
    currentUser
  );
  return;
  }
}
  
let foodIsOpen = false;

function openNutrition() {
  if (!app || !foodIsOpen) {
    stopCurrentSection();
    return;
  }

  showMenu();
}

function handleFoodOpen() {
  foodIsOpen = true;
  openNutrition();
}

function handleOtherTab() {
  foodIsOpen = false;
  currentSection = null;
  stopCurrentSection();
}

window.addEventListener("nova:food-open", handleFoodOpen);

document
  .querySelectorAll('nav button:not([data-tab="food"])')
  .forEach(button => {
    button.addEventListener("click", handleOtherTab);
  });

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (foodIsOpen) {
    openNutrition();
  } else {
    stopCurrentSection();
  }
});
