/**
 * Нова я — інгредієнти рецептів.
 * Додавання, редагування та видалення рядків інгредієнтів.
 */

export const INGREDIENT_UNITS = [
  "г",
  "кг",
  "мг",
  "мл",
  "л",
  "шт.",
  "ч. л.",
  "ст. л."
];

export function createEmptyIngredient() {
  return {
    name: "",
    quantity: "",
    unit: "г"
  };
}

export function normalizeIngredientNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(String(value).replace(",", ".").trim());

  return Number.isFinite(number) ? number : null;
}

export function validateIngredients(ingredients) {
  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    return "Додай хоча б один інгредієнт.";
  }

  for (let i = 0; i < ingredients.length; i++) {
    const item = ingredients[i];

    if (!item.name?.trim()) {
      return `Вкажи назву інгредієнта №${i + 1}.`;
    }

    const quantity = normalizeIngredientNumber(item.quantity);

    if (quantity === null || quantity < 0) {
      return `Перевір кількість інгредієнта «${item.name}».`;
    }

    if (!INGREDIENT_UNITS.includes(item.unit)) {
      return `Перевір одиницю виміру «${item.name}».`;
    }
  }

  return null;
}

export function normalizeIngredients(ingredients) {
  return (ingredients || []).map(item => ({
    name: String(item.name || "").trim(),
    quantity: normalizeIngredientNumber(item.quantity),
    unit: INGREDIENT_UNITS.includes(item.unit) ? item.unit : "г"
  }));
}

export function renderIngredientRows(ingredients = []) {
  const rows = ingredients.length
    ? ingredients
    : [createEmptyIngredient()];

  return rows.map((item, index) => `
    <div class="ingredient-row"
         style="padding:12px;margin:10px 0;border:1px solid #444;border-radius:12px;">

      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong>Інгредієнт ${index + 1}</strong>

        <button
          type="button"
          class="secondary"
          data-remove-ingredient="${index}">
          Видалити
        </button>
      </div>

      <label>Назва</label>
      <input
        data-ingredient-name
        type="text"
        maxlength="80"
        placeholder="Наприклад, борошно"
        value="${escapeIngredient(item.name)}"
      >

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div>
          <label>Кількість</label>
          <input
            data-ingredient-quantity
            type="text"
            inputmode="decimal"
            placeholder="200"
            value="${escapeIngredient(item.quantity ?? "")}"
          >
        </div>

        <div>
          <label>Одиниця</label>
          <select data-ingredient-unit>
            ${INGREDIENT_UNITS.map(unit => `
              <option
                value="${unit}"
                ${item.unit === unit ? "selected" : ""}>
                ${unit}
              </option>
            `).join("")}
          </select>
        </div>
      </div>
    </div>
  `).join("");
}

function escapeIngredient(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

export function readIngredientRows(container) {
  return [...container.querySelectorAll(".ingredient-row")].map(row => ({
    name: row.querySelector("[data-ingredient-name]")?.value.trim() || "",
    quantity: row.querySelector("[data-ingredient-quantity]")?.value.trim() || "",
    unit: row.querySelector("[data-ingredient-unit]")?.value || "г"
  }));
}

export function addIngredientRow(container) {
  const ingredients = readIngredientRows(container);
  ingredients.push(createEmptyIngredient());
  container.innerHTML = renderIngredientRows(ingredients);
}

export function removeIngredientRow(container, index) {
  const ingredients = readIngredientRows(container);
  ingredients.splice(index, 1);

  container.innerHTML = renderIngredientRows(
    ingredients.length ? ingredients : [createEmptyIngredient()]
  );
}

export function bindIngredientEvents(container) {
  container.addEventListener("click", event => {
    const button = event.target.closest("[data-remove-ingredient]");

    if (!button) return;

    removeIngredientRow(
      container,
      Number(button.dataset.removeIngredient)
    );
  });
    }
