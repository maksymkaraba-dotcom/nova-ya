/**
 * Нова я — Сімейна книга рецептів
 * Спільні рецепти, фото, порції, запаси та покупки.
 * Усі учасники сім'ї можуть переглядати, додавати, редагувати й видаляти рецепти.
 */

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const FAMILY_ID = "main";
const recipesRef = db => collection(db, "families", FAMILY_ID, "nutritionRecipes");
const productsRef = db => collection(db, "families", FAMILY_ID, "nutritionProducts");
const shoppingRef = db => collection(db, "families", FAMILY_ID, "nutritionShopping");

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

const normalize = value => String(value || "")
  .toLocaleLowerCase("uk")
  .trim()
  .replace(/ё/g, "е")
  .replace(/[.,]/g, "")
  .replace(/\s+/g, " ");

const numberOf = value => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(String(value).replace(",", ".").trim());
  return Number.isFinite(number) ? number : null;
};

const aliases = {
  "яйця": "яйце", "яєць": "яйце", "яйцем": "яйце", "яйця курячі": "яйце",
  "борошна": "борошно", "борошном": "борошно", "молока": "молоко",
  "молоком": "молоко", "картоплі": "картопля", "картоплю": "картопля",
  "цукру": "цукор", "цукром": "цукор"
};

const canonicalName = value => {
  const name = normalize(value);
  return aliases[name] || name;
};

// Базові одиниці: грами, мілілітри та штуки.
// Для ложок: 1 ч. л. = 5 мл, 1 ст. л. = 15 мл.
const unitInfo = value => {
  const unit = normalize(value).replace(/\s/g, "");
  const units = {
    "г": ["mass", 1, "г"],
    "гр": ["mass", 1, "г"],
    "грам": ["mass", 1, "г"],
    "грамів": ["mass", 1, "г"],
    "кг": ["mass", 1000, "г"],
    "кілограм": ["mass", 1000, "г"],
    "кілограмів": ["mass", 1000, "г"],
    "мг": ["mass", 0.001, "г"],
    "мл": ["volume", 1, "мл"],
    "мілілітр": ["volume", 1, "мл"],
    "мілілітрів": ["volume", 1, "мл"],
    "л": ["volume", 1000, "мл"],
    "літр": ["volume", 1000, "мл"],
    "літрів": ["volume", 1000, "мл"],
    "чл": ["volume", 5, "мл"],
    "чайналожка": ["volume", 5, "мл"],
    "чайнложка": ["volume", 5, "мл"],
    "стл": ["volume", 15, "мл"],
    "столова ложка": ["volume", 15, "мл"],
    "шт": ["count", 1, "шт."],
    "штук": ["count", 1, "шт."],
    "штука": ["count", 1, "шт."],
    "pcs": ["count", 1, "шт."],
    "piece": ["count", 1, "шт."],
    "pieces": ["count", 1, "шт."]
  };
  return units[unit] || null;
};

const formatNumber = value =>
  Number(value.toFixed(2)).toLocaleString("uk");

function getStock(item, products) {
  const required = numberOf(item.quantity);
  const recipeUnit = normalize(item.unit);

  if (required === null || required < 0 || !recipeUnit) {
    return { status: "review" };
  }

  const matching = products.filter(
    product => canonicalName(product.name) === canonicalName(item.name)
  );

  if (!matching.length) {
    return {
      status: "missing",
      shortage: required,
      unit: item.unit
    };
  }

  let total = 0;
  let foundCompatible = false;
  let uncertain = false;
  const recipeInfo = unitInfo(recipeUnit);

  for (const product of matching) {
    const amount = numberOf(product.quantity);
    const stockUnit = normalize(product.unit);

    if (amount === null || amount < 0 || !stockUnit) {
      uncertain = true;
      continue;
    }

    const stockInfo = unitInfo(stockUnit);

    if (recipeInfo && stockInfo) {
      if (recipeInfo[0] !== stockInfo[0]) {
        uncertain = true;
        continue;
      }

      total += amount * stockInfo[1] / recipeInfo[1];
      foundCompatible = true;
    } else if (recipeUnit === stockUnit) {
      total += amount;
      foundCompatible = true;
    } else {
      uncertain = true;
    }
  }

  if (!foundCompatible || uncertain) {
    return {
      status: "review",
      available: foundCompatible ? total : null
    };
  }

  const shortage = Math.max(0, required - total);

  return {
    status: shortage > 0 ? "shortage" : "enough",
    available: total,
    shortage,
    unit: item.unit
  };
}

export function mountRecipes(app, db, user) {
  if (!user?.uid) {
    app.innerHTML = "<p>Спочатку увійди в акаунт.</p>";
    return () => {};
  }

  let recipes = [];
  let products = [];
  let selectedId = null;
  let editingId = null;
  let servings = {};
  let stopped = false;
  let stopRecipes;
  let stopProducts;

  function showError(message, error) {
    console.error(message, error);

    if (!stopped) {
      app.innerHTML =
        `<p class="notice">${esc(message)} Перевір інтернет і правила Firebase.</p>`;
    }
  }

  stopRecipes = onSnapshot(
    recipesRef(db),
    snapshot => {
      recipes = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      recipes.sort(
        (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
      );

      if (!stopped) render();
    },
    error => showError("Не вдалося завантажити рецепти.", error)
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
    error => console.error("Products sync:", error)
  );

  function compressPhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) {
        return reject(new Error("Вибери файл-зображення."));
      }

      const reader = new FileReader();

      reader.onerror = () =>
        reject(new Error("Не вдалося прочитати фото."));

      reader.onload = () => {
        const image = new Image();

        image.onerror = () =>
          reject(new Error("Не вдалося відкрити фото."));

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
            return reject(new Error("Не вдалося обробити фото."));
          }

          context.drawImage(
            image,
            0,
            0,
            canvas.width,
            canvas.height
          );

          let quality = 0.72;
          let result = canvas.toDataURL("image/jpeg", quality);

          while (result.length > 420000 && quality > 0.35) {
            quality -= 0.08;
            result = canvas.toDataURL("image/jpeg", quality);
          }

          if (result.length > 420000) {
            return reject(
              new Error("Фото завелике. Спробуй зменшити його.")
            );
          }

          resolve(result);
        };

        image.src = reader.result;
      };

      reader.readAsDataURL(file);
    });
  }
    const ingredientUnits = [
    "г", "кг", "мг", "мл", "л", "шт.", "ч. л.", "ст. л."
  ];

  function parseIngredientsFromForm() {
    return [...app.querySelectorAll(".ingredient-row")]
      .map(row => ({
        name: row.querySelector("[data-ingredient-name]")?.value.trim() || "",
        quantity: row.querySelector("[data-ingredient-quantity]")?.value.trim() || "",
        unit: row.querySelector("[data-ingredient-unit]")?.value || ""
      }))
      .filter(item => item.name || item.quantity);
  }

  function ingredientRows(items) {
    const rows = items?.length
      ? items
      : [{ name: "", quantity: "", unit: "г" }];

    return rows.map((item, index) => `
      <div class="ingredient-row card"
           style="padding:12px;margin:10px 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(75px,.55fr);gap:8px;">

        <div style="grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <b>Інгредієнт ${index + 1}</b>
          <button type="button"
                  class="secondary"
                  data-remove-ingredient="${index}"
                  aria-label="Видалити інгредієнт">
            Видалити
          </button>
        </div>

        <div style="grid-column:1/-1;min-width:0;">
          <label>Назва</label>
          <input
            data-ingredient-name
            maxlength="80"
            placeholder="Наприклад, борошно"
            value="${esc(item.name || "")}"
            required
          >
        </div>

        <div>
          <label>Кількість</label>
          <input
            data-ingredient-quantity
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            placeholder="200"
            value="${esc(item.quantity ?? "")}"
            required
          >
        </div>

        <div>
          <label>Одиниця</label>
          <select data-ingredient-unit>
            ${ingredientUnits.map(unit => `
              <option
                value="${esc(unit)}"
                ${
                  normalize(item.unit) === normalize(unit) ||
                  (unit === "шт." && normalize(item.unit) === "шт")
                    ? "selected"
                    : ""
                }
              >${esc(unit)}</option>
            `).join("")}
          </select>
        </div>
      </div>
    `).join("");
  }

  function render() {
    if (stopped) return;

    const selected = recipes.find(recipe => recipe.id === selectedId);
    const editing = recipes.find(recipe => recipe.id === editingId);

    app.innerHTML = `
      <div class="card">
        <h3>${editing ? "✏️ Редагувати рецепт" : "📖 Додати рецепт"}</h3>

        <form id="recipeForm">
          <label>Назва страви</label>
          <input
            name="name"
            maxlength="100"
            placeholder="Наприклад, сирники"
            value="${esc(editing?.name || "")}"
            required
          >

          <label>Фото готової страви</label>
          <input name="photo" type="file" accept="image/*">

          <div id="photoPreview">
            ${editing?.photo ? `
              <img
                src="${editing.photo}"
                alt="Фото рецепта"
                style="width:100%;max-height:180px;object-fit:cover;border-radius:12px"
              >
            ` : ""}
          </div>

          <label>Кількість порцій</label>
          <input
            name="servings"
            type="number"
            min="1"
            max="100"
            value="${esc(editing?.servings || 2)}"
            required
          >

          <label>Інгредієнти</label>

          <div id="ingredientRows">
            ${ingredientRows(editing?.ingredients || [])}
          </div>

          <button
            type="button"
            class="secondary"
            id="addIngredient"
          >
            ＋ Додати інгредієнт
          </button>

          <label>Приготування</label>
          <textarea
            name="steps"
            rows="6"
            placeholder="Підготувати інгредієнти&#10;Змішати&#10;Приготувати"
            required
          >${esc(editing?.steps || "")}</textarea>

          <button type="submit" id="saveRecipe">
            ${editing ? "Зберегти зміни" : "Зберегти рецепт"}
          </button>

          ${editing ? `
            <button type="button" class="secondary" data-cancel-edit>
              Скасувати редагування
            </button>
          ` : ""}
        </form>
      </div>

      <div class="card">
        <h3>🍲 Сімейна книга рецептів</h3>

        ${recipes.length ? recipes.map(recipe => `
          <div class="task">
            <div style="flex:1;min-width:0">
              <b>${esc(recipe.name)}</b>
              <p class="muted">
                ${Number(recipe.servings) || 1} порц. ·
                ${recipe.ingredients?.length || 0} інгредієнтів
              </p>
            </div>

            <button
              type="button"
              class="secondary"
              data-open="${esc(recipe.id)}"
            >
              Відкрити
            </button>
          </div>
        `).join("") : `
          <p class="muted">Рецептів поки немає. Додай перший!</p>
        `}
      </div>

      ${selected ? recipeDetails(selected) : ""}
    `;

    wireForm();
    wireButtons();
  }

  function recipeDetails(recipe) {
    const original = Math.max(1, Number(recipe.servings) || 1);
    const current = Math.max(1, Number(servings[recipe.id]) || original);
    const ratio = current / original;

    const stockResults = (recipe.ingredients || []).map(item => {
      const amount = numberOf(item.quantity);
      const scaled = amount === null ? null : amount * ratio;

      const stock = getStock({
        ...item,
        quantity: scaled === null ? "" : scaled
      }, products);

      return { item, scaled, stock };
    });

    const shortages = stockResults.filter(
      result => result.stock.status === "shortage"
    );

    const reviewCount = stockResults.filter(
      result => result.stock.status === "review"
    ).length;

    return `
      <div class="card">
        <h3>${esc(recipe.name)}</h3>

        ${recipe.photo ? `
          <img
            src="${recipe.photo}"
            alt="${esc(recipe.name)}"
            style="width:100%;max-height:260px;object-fit:cover;border-radius:14px"
          >
        ` : ""}

        <h3>Кількість порцій</h3>

        <div class="row">
          <button
            type="button"
            class="secondary"
            data-servings="${esc(recipe.id)}"
            data-change="-1"
          >−</button>

          <b>${current}</b>

          <button
            type="button"
            class="secondary"
            data-servings="${esc(recipe.id)}"
            data-change="1"
          >+</button>
        </div>

        <h3>Інгредієнти та запаси</h3>

        ${stockResults.map(({ item, scaled, stock }) => {
          const amountText = scaled === null
            ? "кількість не вказана"
            : `${formatNumber(scaled)} ${esc(item.unit)}`;

          let status = "";

          if (stock.status === "enough") {
            status = `
              <span class="muted">
                ✓ Достатньо (є ${formatNumber(stock.available)} ${esc(item.unit)})
              </span>
            `;
          } else if (stock.status === "shortage") {
            status = `
              <span class="muted">
                ⚠ Є ${formatNumber(stock.available)} ${esc(item.unit)},
                докупити ${formatNumber(stock.shortage)} ${esc(item.unit)}
              </span>
            `;
          } else if (stock.status === "missing") {
            status = `
              <span class="muted">
                🛒 Немає вдома, потрібно ${formatNumber(stock.shortage)} ${esc(item.unit)}
              </span>
            `;
          } else {
            status = `
              <span class="muted">
                Потрібно перевірити кількість або одиниці
              </span>
            `;
          }

          return `<p>• ${esc(item.name)} — ${amountText}${status}</p>`;
        }).join("")}

        <h3>🏠 Продукти вдома</h3>

        <p class="muted">
          Перевірка не змінює кількість продуктів у запасах.
        </p>

        ${reviewCount ? `
          <p class="notice">
            ⚠ ${reviewCount} інгредієнтів потребують перевірки кількості або одиниць.
          </p>
        ` : ""}

        ${shortages.length ? `
          <p>До покупок можна додати нестачу:</p>

          ${shortages.map(({ item, stock }) => `
            <p>
              🛒 ${esc(item.name)} —
              ${formatNumber(stock.shortage)} ${esc(item.unit)}
            </p>
          `).join("")}

          <button type="button" data-add-missing="${esc(recipe.id)}">
            Додати нестачу до покупок
          </button>
        ` : `
          <p class="notice">Немає розрахованої нестачі продуктів.</p>
        `}

        <h3>Приготування</h3>

        ${(recipe.steps || "")
          .split("\n")
          .filter(Boolean)
          .map((step, index) => `
            <p>${index + 1}. ${esc(step.replace(/^\d+[.)]\s*/, ""))}</p>
          `).join("")}

        <button
          type="button"
          class="secondary"
          data-edit="${esc(recipe.id)}"
        >✏️ Редагувати рецепт</button>

        <button
          type="button"
          class="danger"
          data-delete="${esc(recipe.id)}"
        >Видалити рецепт</button>

        <button type="button" class="secondary" data-close>
          Закрити рецепт
        </button>
      </div>
    `;
  }
    function wireForm() {
    const form = app.querySelector("#recipeForm");
    if (!form) return;

    const photoInput = form.elements.photo;
    const ingredientContainer = form.querySelector("#ingredientRows");

    form.querySelector("#addIngredient")?.addEventListener("click", () => {
      const currentItems = parseIngredientsFromForm();

      currentItems.push({
        name: "",
        quantity: "",
        unit: "г"
      });

      ingredientContainer.innerHTML = ingredientRows(currentItems);
      wireIngredientRemoveButtons();
    });

    function wireIngredientRemoveButtons() {
      ingredientContainer?.querySelectorAll("[data-remove-ingredient]")
        .forEach(button => {
          button.onclick = () => {
            const currentItems = parseIngredientsFromForm();

            currentItems.splice(
              Number(button.dataset.removeIngredient),
              1
            );

            ingredientContainer.innerHTML = ingredientRows(
              currentItems.length
                ? currentItems
                : [{ name: "", quantity: "", unit: "г" }]
            );

            wireIngredientRemoveButtons();
          };
        });
    }

    wireIngredientRemoveButtons();

    photoInput.onchange = async () => {
      const file = photoInput.files?.[0];
      const preview = app.querySelector("#photoPreview");

      if (!file || !preview) return;

      try {
        const photo = await compressPhoto(file);

        preview.innerHTML = `
          <img
            src="${photo}"
            alt="Попередній перегляд"
            style="width:100%;max-height:180px;object-fit:cover;border-radius:12px"
          >
        `;
      } catch (error) {
        preview.textContent = error.message;
        photoInput.value = "";
      }
    };

    form.onsubmit = async event => {
      event.preventDefault();

      const name = form.elements.name.value.trim();
      const recipeServings = Number(form.elements.servings.value);
      const ingredients = parseIngredientsFromForm();
      const steps = form.elements.steps.value.trim();
      const file = photoInput.files?.[0];

      if (!name || !ingredients.length || !steps) {
        return alert(
          "Заповни назву, інгредієнти та приготування."
        );
      }

      if (
        !Number.isInteger(recipeServings) ||
        recipeServings < 1 ||
        recipeServings > 100
      ) {
        return alert(
          "Кількість порцій має бути від 1 до 100."
        );
      }

      if (ingredients.some(item =>
        !item.name ||
        !item.quantity ||
        !item.unit ||
        numberOf(item.quantity) === null ||
        numberOf(item.quantity) < 0
      )) {
        return alert(
          "Перевір інгредієнти: для кожного вкажи назву, числову кількість і одиницю виміру."
        );
      }

      const saveButton = form.querySelector("#saveRecipe");

      saveButton.disabled = true;
      saveButton.textContent = "Зберігаю...";

      try {
        const oldRecipe = editingId
          ? recipes.find(recipe => recipe.id === editingId)
          : null;

        const photo = file
          ? await compressPhoto(file)
          : (oldRecipe?.photo || "");

        const data = {
          name,
          photo,
          servings: recipeServings,
          ingredients,
          steps,
          updatedAt: serverTimestamp()
        };

        if (editingId) {
          await updateDoc(
            doc(recipesRef(db), editingId),
            data
          );

          editingId = null;
          alert("Зміни рецепта збережено!");
        } else {
          await addDoc(recipesRef(db), {
            ...data,
            ownerUid: user.uid,
            createdAt: serverTimestamp()
          });

          alert("Рецепт збережено для всієї сім'ї!");
        }

        render();

      } catch (error) {
        console.error("Save recipe:", error);

        alert(
          "Не вдалося зберегти рецепт: " +
          (error.message || error)
        );

        if (saveButton?.isConnected) {
          saveButton.disabled = false;
          saveButton.textContent = editingId
            ? "Зберегти зміни"
            : "Зберегти рецепт";
        }
      }
    };
  }

  function wireButtons() {
    app.querySelectorAll("[data-open]").forEach(button => {
      button.onclick = () => {
        selectedId = button.dataset.open;
        editingId = null;
        render();
      };
    });

    app.querySelectorAll("[data-edit]").forEach(button => {
      button.onclick = () => {
        const recipe = recipes.find(
          item => item.id === button.dataset.edit
        );

        if (!recipe) return;

        editingId = recipe.id;
        selectedId = recipe.id;

        render();

        app.querySelector("#recipeForm")?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      };
    });

    app.querySelectorAll("[data-cancel-edit]").forEach(button => {
      button.onclick = () => {
        editingId = null;
        render();
      };
    });

    app.querySelectorAll("[data-servings]").forEach(button => {
      button.onclick = () => {
        const id = button.dataset.servings;
        const recipe = recipes.find(item => item.id === id);

        if (!recipe) return;

        const original = Math.max(
          1,
          Number(recipe.servings) || 1
        );

        const current = Number(servings[id]) || original;

        servings[id] = Math.max(
          1,
          Math.min(
            100,
            current + Number(button.dataset.change)
          )
        );

        render();
      };
    });

    app.querySelectorAll("[data-close]").forEach(button => {
      button.onclick = () => {
        selectedId = null;
        editingId = null;
        render();
      };
    });

    app.querySelectorAll("[data-delete]").forEach(button => {
      button.onclick = async () => {
        const id = button.dataset.delete;
        const recipe = recipes.find(item => item.id === id);

        if (
          !recipe ||
          !confirm(`Видалити рецепт «${recipe.name}»?`)
        ) {
          return;
        }

        button.disabled = true;

        try {
          await deleteDoc(doc(recipesRef(db), id));

          selectedId = null;
          editingId = null;

        } catch (error) {
          console.error("Delete recipe:", error);

          alert(
            "Не вдалося видалити рецепт: " + error.message
          );

          if (button.isConnected) {
            button.disabled = false;
          }
        }
      };
    });

    app.querySelectorAll("[data-add-missing]").forEach(button => {
      button.onclick = async () => {
        const recipe = recipes.find(
          item => item.id === button.dataset.addMissing
        );

        if (!recipe) return;

        const original = Math.max(
          1,
          Number(recipe.servings) || 1
        );

        const current = Math.max(
          1,
          Number(servings[recipe.id]) || original
        );

        const ratio = current / original;

        const shortages = (recipe.ingredients || [])
          .map(item => {
            const amount = numberOf(item.quantity);

            if (amount === null || amount < 0) return null;

            const stock = getStock({
              ...item,
              quantity: amount * ratio
            }, products);

            if (
              stock.status !== "shortage" &&
              stock.status !== "missing"
            ) {
              return null;
            }

            return {
              name: item.name,
              quantity: stock.shortage,
              unit: item.unit
            };
          })
          .filter(item =>
            item &&
            item.quantity > 0 &&
            item.unit
          );

        if (!shortages.length) {
          return alert(
            "Немає нестачі, яку можна точно розрахувати."
          );
        }

        if (!confirm(
          `Додати до покупок ${shortages.length} позицій із розрахованою нестачею?`
        )) {
          return;
        }

        button.disabled = true;

        try {
          for (const item of shortages) {
            await addDoc(shoppingRef(db), {
              name: item.name,
              quantity: Number(item.quantity.toFixed(2)),
              unit: item.unit,
              category: "Інше",
              ownerUid: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          }

          alert("Нестачу продуктів додано до покупок!");

        } catch (error) {
          console.error("Add shopping items:", error);

          alert(
            "Помилка додавання: " + error.message
          );

        } finally {
          if (button.isConnected) {
            button.disabled = false;
          }
        }
      };
    });
  }

  render();

  return () => {
    stopped = true;

    if (stopRecipes) stopRecipes();
    if (stopProducts) stopProducts();

    app.innerHTML = "";
  };
}
