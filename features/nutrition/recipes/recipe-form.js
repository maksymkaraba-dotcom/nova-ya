/**
 * Нова я — форма рецептів.
 * Створення та редагування рецептів.
 */

import {
  createEmptyIngredient,
  renderIngredientRows,
  readIngredientRows,
  validateIngredients,
  normalizeIngredients,
  bindIngredientEvents
} from "./ingredients.js";

/**
 * Екран форми рецепта.
 */
export function renderRecipeForm(recipe = null) {
  const editing = Boolean(recipe);

  const ingredients = recipe?.ingredients?.length
    ? recipe.ingredients
    : [createEmptyIngredient()];

  return `
    <section class="card" id="recipe-form-card">

      <h3>
        ${editing ? "✏️ Редагувати рецепт" : "📖 Додати рецепт"}
      </h3>

      <form id="recipeForm">

        <label for="recipe-name">Назва страви</label>
        <input
          id="recipe-name"
          name="name"
          type="text"
          maxlength="100"
          placeholder="Наприклад, налисники"
          value="${escapeHtml(recipe?.name || "")}"
          required
        >

        <label for="recipe-photo">Фото готової страви</label>
        <input
          id="recipe-photo"
          name="photo"
          type="file"
          accept="image/*"
        >

        <div id="recipe-photo-preview">
          ${recipe?.photo ? `
            <img
              src="${escapeHtml(recipe.photo)}"
              alt="Фото рецепта"
              style="width:100%;max-height:200px;object-fit:cover;border-radius:12px"
            >
          ` : ""}
        </div>

        <label for="recipe-servings">Кількість порцій</label>
        <input
          id="recipe-servings"
          name="servings"
          type="number"
          min="1"
          max="100"
          step="1"
          value="${Number(recipe?.servings) || 2}"
          required
        >

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:20px">
          <h3>🥕 Інгредієнти</h3>
          <span id="ingredient-count">
            ${ingredients.length}
          </span>
        </div>

        <div id="ingredientRows">
          ${renderIngredientRows(ingredients)}
        </div>

        <button
          type="button"
          class="secondary"
          id="addIngredient"
          style="width:100%;margin-top:8px"
        >
          ＋ Додати інгредієнт
        </button>

        <label for="recipe-steps">Спосіб приготування</label>
        <textarea
          id="recipe-steps"
          name="steps"
          rows="6"
          placeholder="Опиши послідовність приготування..."
          required
        >${escapeHtml(recipe?.steps || "")}</textarea>

        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px">

          <button type="submit" id="saveRecipe">
            ${editing ? "Зберегти зміни" : "Зберегти рецепт"}
          </button>

          <button
            type="button"
            class="secondary"
            id="cancelRecipe"
          >
            Скасувати
          </button>

        </div>

      </form>
    </section>
  `;
}

/**
 * Підключення кнопок і подій форми.
 */
export function bindRecipeForm(container, options = {}) {
  const form = container.querySelector("#recipeForm");

  if (!form) {
    throw new Error("Форму рецепта не знайдено.");
  }

  const ingredientContainer =
    form.querySelector("#ingredientRows");

  const addButton =
    form.querySelector("#addIngredient");

  const cancelButton =
    form.querySelector("#cancelRecipe");

  const countLabel =
    form.querySelector("#ingredient-count");

  bindIngredientEvents(ingredientContainer);

  function updateIngredientCount() {
    const count =
      ingredientContainer.querySelectorAll(".ingredient-row").length;

    if (countLabel) {
      countLabel.textContent = count;
    }
  }

  addButton?.addEventListener("click", () => {
    const current = readIngredientRows(ingredientContainer);

    current.push(createEmptyIngredient());

    ingredientContainer.innerHTML =
      renderIngredientRows(current);

    updateIngredientCount();
  });

  ingredientContainer.addEventListener("click", () => {
    setTimeout(updateIngredientCount, 0);
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const name =
      form.elements.name.value.trim();

    const servings =
      Number(form.elements.servings.value);

    const steps =
      form.elements.steps.value.trim();

    const ingredients =
      readIngredientRows(ingredientContainer);

    if (!name) {
      alert("Вкажи назву страви.");
      return;
    }

    if (
      !Number.isInteger(servings) ||
      servings < 1 ||
      servings > 100
    ) {
      alert("Кількість порцій має бути від 1 до 100.");
      return;
    }

    const validationError =
      validateIngredients(ingredients);

    if (validationError) {
      alert(validationError);
      return;
    }

    if (!steps) {
      alert("Опиши спосіб приготування.");
      return;
    }

    const data = {
      name,
      servings,
      ingredients: normalizeIngredients(ingredients),
      steps,
      photoFile: form.elements.photo.files?.[0] || null
    };

    const saveButton =
      form.querySelector("#saveRecipe");

    if (saveButton) {
      saveButton.disabled = true;
      saveButton.textContent = "Зберігаю...";
    }

    try {
      if (typeof options.onSave !== "function") {
        throw new Error("Не підключено збереження рецепта.");
      }

      await options.onSave(data);

    } catch (error) {
      console.error("Recipe form:", error);

      alert(
        error.message || "Не вдалося зберегти рецепт."
      );

    } finally {
      if (saveButton?.isConnected) {
        saveButton.disabled = false;
        saveButton.textContent = "Зберегти рецепт";
      }
    }
  });

  cancelButton?.addEventListener("click", () => {
    if (typeof options.onCancel === "function") {
      options.onCancel();
    }
  });

  return {
    getData() {
      return {
        name: form.elements.name.value.trim(),
        servings: Number(form.elements.servings.value),
        ingredients: normalizeIngredients(
          readIngredientRows(ingredientContainer)
        ),
        steps: form.elements.steps.value.trim()
      };
    }
  };
}

/**
 * Безпечне відображення тексту.
 */
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
  }
