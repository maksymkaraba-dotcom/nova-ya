/**
 * Нова я — перегляд рецепта.
 * Порції та автоматичний перерахунок інгредієнтів.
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

function numberOf(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(String(value).replace(",", ".").trim());

  return Number.isFinite(number) ? number : null;
}

function formatAmount(value) {
  return Number(value.toFixed(2)).toLocaleString("uk");
}

/**
 * Розрахунок інгредієнтів для нової кількості порцій.
 */
export function scaleIngredients(ingredients, originalServings, currentServings) {
  const original = Math.max(1, Number(originalServings) || 1);
  const current = Math.max(1, Number(currentServings) || 1);
  const ratio = current / original;

  return (ingredients || []).map(item => {
    const quantity = numberOf(item.quantity);

    return {
      ...item,
      quantity: quantity === null
        ? null
        : quantity * ratio
    };
  });
}

/**
 * Формування картки рецепта.
 */
export function renderRecipeDetails(recipe, currentServings = null) {
  if (!recipe) {
    return `<p class="muted">Рецепт не знайдено.</p>`;
  }

  const originalServings = Math.max(
    1,
    Number(recipe.servings) || 1
  );

  const servings = Math.max(
    1,
    Number(currentServings) || originalServings
  );

  const ingredients = scaleIngredients(
    recipe.ingredients,
    originalServings,
    servings
  );

  return `
    <section class="card" data-recipe-details="${escapeHtml(recipe.id)}">

      <h2>${escapeHtml(recipe.name)}</h2>

      ${recipe.photo ? `
        <img
          src="${escapeHtml(recipe.photo)}"
          alt="${escapeHtml(recipe.name)}"
          style="
            width:100%;
            max-height:260px;
            object-fit:cover;
            border-radius:14px;
          "
        >
      ` : ""}

      <h3>Кількість порцій</h3>

      <div
        style="
          display:grid;
          grid-template-columns:1fr auto 1fr;
          gap:10px;
          align-items:center;
        "
      >

        <button
          type="button"
          class="secondary"
          data-servings-change="-1"
        >
          −
        </button>

        <strong
          id="recipe-servings-value"
          style="font-size:22px;text-align:center"
        >
          ${servings}
        </strong>

        <button
          type="button"
          class="secondary"
          data-servings-change="1"
        >
          +
        </button>

      </div>

      <h3>🥕 Інгредієнти</h3>

      <div id="scaled-ingredients">
        ${ingredients.map(item => `
          <p>
            • <strong>${escapeHtml(item.name)}</strong>
            —
            ${
              item.quantity === null
                ? "кількість не вказана"
                : `${formatAmount(item.quantity)} ${escapeHtml(item.unit)}`
            }
          </p>
        `).join("")}
      </div>

      <h3>👩‍🍳 Спосіб приготування</h3>

      <div>
        ${(recipe.steps || "")
          .split("\n")
          .filter(Boolean)
          .map((step, index) => `
            <p>
              ${index + 1}. ${escapeHtml(
                step.replace(/^\d+[.)]\s*/, "")
              )}
            </p>
          `).join("")}
      </div>

    </section>
  `;
}

/**
 * Підключення кнопок зміни порцій.
 */
export function bindRecipeDetails(container, recipe, options = {}) {
  const card = container.querySelector(
    `[data-recipe-details="${CSS.escape(String(recipe.id))}"]`
  );

  if (!card) return () => {};

  const originalServings = Math.max(
    1,
    Number(recipe.servings) || 1
  );

  let currentServings = Math.max(
    1,
    Number(options.initialServings) || originalServings
  );

  function update() {
    const ingredients = scaleIngredients(
      recipe.ingredients,
      originalServings,
      currentServings
    );

    const value = card.querySelector("#recipe-servings-value");
    const list = card.querySelector("#scaled-ingredients");

    if (value) {
      value.textContent = currentServings;
    }

    if (list) {
      list.innerHTML = ingredients.map(item => `
        <p>
          • <strong>${escapeHtml(item.name)}</strong>
          —
          ${
            item.quantity === null
              ? "кількість не вказана"
              : `${formatAmount(item.quantity)} ${escapeHtml(item.unit)}`
          }
        </p>
      `).join("");
    }

    if (typeof options.onChange === "function") {
      options.onChange(currentServings, ingredients);
    }
  }

  function handleClick(event) {
    const button = event.target.closest("[data-servings-change]");

    if (!button || !card.contains(button)) return;

    const change = Number(button.dataset.servingsChange);

    currentServings = Math.max(
      1,
      Math.min(100, currentServings + change)
    );

    update();
  }

  card.addEventListener("click", handleClick);

  return () => {
    card.removeEventListener("click", handleClick);
  };
  }
