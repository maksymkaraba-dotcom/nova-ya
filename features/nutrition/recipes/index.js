/**
 * Нова я — головний модуль сімейної книги рецептів.
 * Об'єднує форму, інгредієнти, перегляд, запаси та дії.
 */

import {
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
  renderRecipeForm,
  bindRecipeForm
} from "./recipe-form.js";

import {
  renderRecipeDetails,
  bindRecipeDetails
} from "./recipe-details.js";

import {
  checkRecipeStock,
  getRecipeShortages
} from "./stock.js";

import {
  createRecipe,
  updateRecipe,
  removeRecipe,
  addRecipeShortagesToShopping
} from "./recipe-actions.js";

const FAMILY_ID = "main";

const recipesRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionRecipes");

const productsRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionProducts");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

/**
 * Стиснення фотографії перед збереженням.
 */
function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve("");
      return;
    }

    if (!file.type.startsWith("image/")) {
      reject(new Error("Вибери файл-зображення."));
      return;
    }

    const reader = new FileReader();

    reader.onerror = () =>
      reject(new Error("Не вдалося прочитати фотографію."));

    reader.onload = () => {
      const image = new Image();

      image.onerror = () =>
        reject(new Error("Не вдалося відкрити фотографію."));

      image.onload = () => {
        const scale = Math.min(
          1,
          800 / Math.max(image.width, image.height)
        );

        const canvas = document.createElement("canvas");

        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);

        const context = canvas.getContext("2d");

        if (!context) {
          reject(new Error("Не вдалося обробити фотографію."));
          return;
        }

        context.drawImage(
          image,
          0,
          0,
          canvas.width,
          canvas.height
        );

        let quality = 0.75;
        let result = canvas.toDataURL("image/jpeg", quality);

        while (result.length > 420000 && quality > 0.35) {
          quality -= 0.08;
          result = canvas.toDataURL("image/jpeg", quality);
        }

        if (result.length > 420000) {
          reject(new Error("Фотографія завелика."));
          return;
        }

        resolve(result);
      };

      image.src = reader.result;
    };

    reader.readAsDataURL(file);
  });
}

/**
 * Головна функція підключення книги рецептів.
 */
export function mountRecipes(app, db, user) {
  if (!app || !db || !user?.uid) {
    if (app) {
      app.innerHTML = "<p>Спочатку увійди в сімейний акаунт.</p>";
    }

    return () => {};
  }

  let recipes = [];
  let products = [];

  let selectedId = null;
  let editingId = null;

  let currentServings = {};

  let stopRecipes = null;
  let stopProducts = null;
  let stopDetails = null;

  let stopped = false;
  let isFormOpen = false;

  /**
   * Відображення всієї сторінки.
   */
  function render() {
    if (stopped) return;

    const selected = recipes.find(
      recipe => recipe.id === selectedId
    );

    const editing = recipes.find(
      recipe => recipe.id === editingId
    );

    app.innerHTML = `
      <div class="recipes-module">
${!isFormOpen && !editing ? `
  <section class="card">
    <button type="button" id="addRecipeButton">
      ＋ Додати рецепт
    </button>
  </section>
` : ""}

        ${(editing || isFormOpen) ? renderRecipeForm(editing || null) : ""}

        <section class="card">
          <h3>🍲 Сімейна книга рецептів</h3>

          ${
            recipes.length
              ? recipes.map(recipe => `
                <div
                  class="task"
                  style="display:flex;align-items:center;gap:12px"
                >
                  <div style="flex:1;min-width:0">
                    <strong>${escapeHtml(recipe.name)}</strong>

                    <p class="muted">
                      ${Number(recipe.servings) || 1} порц. ·
                      ${recipe.ingredients?.length || 0} інгредієнтів
                    </p>
                  </div>

                  <button
                    type="button"
                    class="secondary"
                    data-open-recipe="${escapeHtml(recipe.id)}"
                  >
                    Відкрити
                  </button>
                </div>
              `).join("")
              : `<p class="muted">Рецептів поки немає.</p>`
          }
        </section>

        ${
          selected
            ? renderSelectedRecipe(selected)
            : ""
        }

      </div>
    `;

    bindForm();
    bindRecipeList();

    if (selected) {
      bindSelectedRecipe(selected);
    }
  }

  /**
   * Форма створення та редагування.
   */
  function bindForm() {
    const formContainer = app.querySelector("#recipe-form-card");

    if (!formContainer) return;

    bindRecipeForm(formContainer, {
      onSave: async data => {
        const file = data.photoFile;

        const oldRecipe = editingId
          ? recipes.find(recipe => recipe.id === editingId)
          : null;

        const photo = file
          ? await compressPhoto(file)
          : oldRecipe?.photo || "";

        const saveData = {
          ...data,
          photo
        };

        delete saveData.photoFile;

        if (editingId) {
          await updateRecipe(db, editingId, saveData);

          editingId = null;
          selectedId = null;

          alert("Рецепт успішно оновлено!");
        } else {
          await createRecipe(db, user, saveData);

          alert("Рецепт додано до сімейної книги!");
        }

        isFormOpen = false;
        render();
      },

      onCancel: () => {
        editingId = null;
        isFormOpen = false;
        render();
      }
    });
  }

  /**
   * Кнопки відкриття рецептів.
   */
  function bindRecipeList() {
      app.querySelector("#addRecipeButton")?.addEventListener("click", () => {
    isFormOpen = true;
    selectedId = null;
    editingId = null;
    render();
  });
    app.querySelectorAll("[data-open-recipe]").forEach(button => {
      button.addEventListener("click", () => {
        selectedId = button.dataset.openRecipe;
        editingId = null;

        render();
      });
    });
  }

  /**
   * Картка вибраного рецепта.
   */
  function renderSelectedRecipe(recipe) {
    const original = Math.max(
      1,
      Number(recipe.servings) || 1
    );

    const servings = Math.max(
      1,
      Number(currentServings[recipe.id]) || original
    );

    const ingredients = (recipe.ingredients || []).map(item => ({
      ...item,
      quantity:
        item.quantity === null || item.quantity === undefined
          ? null
          : Number(item.quantity) * servings / original
    }));

    const stockResults = checkRecipeStock(
      ingredients,
      products
    );

    return `
      <div id="selected-recipe">

        ${renderRecipeDetails(recipe, servings)}

        <section class="card">
          <h3>🏠 Продукти вдома</h3>

          ${
            stockResults.map(({ ingredient, result }) => `
              <p>
                <strong>${escapeHtml(ingredient.name)}</strong>
                —

                ${
                  result.status === "enough"
                    ? "✓ Достатньо"
                    : result.status === "shortage"
                      ? `⚠ Не вистачає ${result.shortage} ${escapeHtml(ingredient.unit)}`
                      : result.status === "missing"
                        ? "🛒 Немає вдома"
                        : "Потрібно перевірити кількість або одиниці"
                }
              </p>
            `).join("")
          }

          <button
            type="button"
            data-add-shortages="${escapeHtml(recipe.id)}"
          >
            Додати нестачу до покупок
          </button>
        </section>

        <section class="card">
          <button
            type="button"
            class="secondary"
            data-edit-recipe="${escapeHtml(recipe.id)}"
          >
            ✏️ Редагувати рецепт
          </button>

          <button
            type="button"
            class="danger"
            data-delete-recipe="${escapeHtml(recipe.id)}"
          >
            Видалити рецепт
          </button>

          <button
            type="button"
            class="secondary"
            data-close-recipe
          >
            Закрити рецепт
          </button>
        </section>

      </div>
    `;
  }

  /**
   * Кнопки всередині відкритого рецепта.
   */
  function bindSelectedRecipe(recipe) {
    const detailsContainer =
      app.querySelector("#selected-recipe");

    if (!detailsContainer) return;

    stopDetails = bindRecipeDetails(
      detailsContainer,
      recipe,
      {
        initialServings: currentServings[recipe.id],

        onChange: servings => {
          currentServings[recipe.id] = servings;
          render();
        }
      }
    );

    detailsContainer
      .querySelector("[data-edit-recipe]")
      ?.addEventListener("click", () => {
        editingId = recipe.id;
        selectedId = recipe.id;

        render();

        app.querySelector("#recipe-form-card")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
      });

    detailsContainer
      .querySelector("[data-delete-recipe]")
      ?.addEventListener("click", async event => {
        if (!confirm(`Видалити рецепт «${recipe.name}»?`)) {
          return;
        }

        const button = event.currentTarget;
        button.disabled = true;

        try {
          await removeRecipe(db, recipe.id);

          selectedId = null;
          editingId = null;

          alert("Рецепт видалено.");

        } catch (error) {
          console.error(error);

          alert(
            "Не вдалося видалити рецепт: " + error.message
          );

          button.disabled = false;
        }
      });

    detailsContainer
      .querySelector("[data-close-recipe]")
      ?.addEventListener("click", () => {
        selectedId = null;
        editingId = null;

        render();
      });

    detailsContainer
      .querySelector("[data-add-shortages]")
      ?.addEventListener("click", async event => {
        const button = event.currentTarget;

        const servings = Math.max(
          1,
          Number(currentServings[recipe.id]) ||
          Number(recipe.servings) ||
          1
        );

        const original = Math.max(
          1,
          Number(recipe.servings) || 1
        );

        const scaledIngredients =
          (recipe.ingredients || []).map(item => ({
            ...item,
            quantity:
              Number(item.quantity) * servings / original
          }));

        const shortages = getRecipeShortages(
          scaledIngredients,
          products
        );

        if (!shortages.length) {
          alert("Немає нестачі, яку можна додати до покупок.");
          return;
        }

        if (!confirm(
          `Додати ${shortages.length} позицій до списку покупок?`
        )) {
          return;
        }

        button.disabled = true;

        try {
          await addRecipeShortagesToShopping(
            db,
            user,
            shortages
          );

          alert("Нестачу додано до покупок!");

        } catch (error) {
          console.error(error);

          alert(
            "Не вдалося додати покупки: " + error.message
          );

        } finally {
          if (button.isConnected) {
            button.disabled = false;
          }
        }
      });
  }

  /**
   * Слухачі Firebase.
   */
  stopRecipes = onSnapshot(
    recipesRef(db),

    snapshot => {
      recipes = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      recipes.sort(
        (a, b) =>
          (b.createdAt?.seconds || 0) -
          (a.createdAt?.seconds || 0)
      );

      if (!stopped) render();
    },

    error => {
      console.error("Recipes:", error);

      app.innerHTML =
        "<p>Не вдалося завантажити сімейні рецепти.</p>";
    }
  );

  stopProducts = onSnapshot(
    productsRef(db),

    snapshot => {
      products = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      if (!stopped) render();
    },

    error => {
      console.error("Products:", error);
    }
  );

  render();

  /**
   * Очищення слухачів при закритті вкладки.
   */
  return () => {
    stopped = true;

    if (stopRecipes) stopRecipes();
    if (stopProducts) stopProducts();
    if (stopDetails) stopDetails();

    app.innerHTML = "";
  };
          }
