
/**
 * Нова я — Сімейна книга рецептів
 * Спільні рецепти, фото, порції, запаси та покупки.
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

const recipesRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionRecipes");

const productsRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionProducts");

const shoppingRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionShopping");

const esc = value =>
  String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);

const normalize = value =>
  String(value || "")
    .toLocaleLowerCase("uk")
    .trim()
    .replace(/ё/g, "е")
    .replace(/і/g, "і")
    .replace(/[.,]/g, "")
    .replace(/\s+/g, " ");

const numberOf = value => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(",", ".").trim());
  return Number.isFinite(n) ? n : null;
};

// Обережне зіставлення поширених форм назв продуктів.
const aliases = {
  "яйця": "яйце",
  "яєць": "яйце",
  "яйцем": "яйце",
  "яйця курячі": "яйце",
  "борошна": "борошно",
  "борошном": "борошно",
  "молока": "молоко",
  "молоком": "молоко",
  "картоплі": "картопля",
  "картоплю": "картопля",
  "цукру": "цукор",
  "цукром": "цукор"
};

const canonicalName = value => {
  const name = normalize(value);
  return aliases[name] || name;
};

const unitInfo = value => {
  const u = normalize(value).replace(/\s/g, "");

  const units = {
    "г": ["mass", 1, "г"],
    "гр": ["mass", 1, "г"],
    "грам": ["mass", 1, "г"],
    "грамів": ["mass", 1, "г"],
    "кг": ["mass", 1000, "г"],
    "кілограм": ["mass", 1000, "г"],
    "кілограмів": ["mass", 1000, "г"],

    "мл": ["volume", 1, "мл"],
    "мілілітр": ["volume", 1, "мл"],
    "мілілітрів": ["volume", 1, "мл"],
    "л": ["volume", 1000, "мл"],
    "літр": ["volume", 1000, "мл"],
    "літрів": ["volume", 1000, "мл"],

    "шт": ["count", 1, "шт."],
    "шт.": ["count", 1, "шт."],
    "штук": ["count", 1, "шт."],
    "штука": ["count", 1, "шт."],
    "pcs": ["count", 1, "шт."],
    "piece": ["count", 1, "шт."],
    "pieces": ["count", 1, "шт."]
  };

  return units[u] || null;
};

const formatNumber = value =>
  Number(value.toFixed(2)).toLocaleString("uk");

function getStock(item, products) {
  const required = numberOf(item.quantity);
  const recipeUnit = normalize(item.unit);

  if (required === null || required < 0 || !recipeUnit) {
    return { status: "review" };
  }

  const matching = products.filter(product =>
    canonicalName(product.name) === canonicalName(item.name)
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
    const productUnit = normalize(product.unit);

    if (amount === null || amount < 0 || !productUnit) {
      uncertain = true;
      continue;
    }

    const stockInfo = unitInfo(productUnit);

    if (recipeInfo && stockInfo) {
      if (recipeInfo[0] !== stockInfo[0]) {
        uncertain = true;
        continue;
      }

      total += amount * stockInfo[1] / recipeInfo[1];
      foundCompatible = true;
    } else if (recipeUnit === productUnit) {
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

  stopRecipes = onSnapshot(
    recipesRef(db),
    snapshot => {
      recipes = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));

      recipes.sort((a, b) =>
        (b.createdAt?.seconds || 0) -
        (a.createdAt?.seconds || 0)
      );

      if (!stopped) render();
    },
    error => showError("Не вдалося завантажити рецепти.", error)
  );

  stopProducts = onSnapshot(
    productsRef(db),
    snapshot => {
      products = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));

      if (!stopped) render();
    },
    error => console.error("Products sync:", error)
  );

  function showError(message, error) {
    console.error(message, error);
    if (!stopped) {
      app.innerHTML = `<p class="notice">${esc(message)}
        Перевір інтернет і правила Firebase.</p>`;
    }
  }

  function compressPhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) {
        reject(new Error("Вибери файл-зображення."));
        return;
      }

      const reader = new FileReader();

      reader.onerror = () =>
        reject(new Error("Не вдалося прочитати фото."));

      reader.onload = () => {
        const image = new Image();

        image.onerror = () =>
          reject(new Error("Не вдалося відкрити фото."));

        image.onload = () => {
          const maxSide = 800;
          const scale = Math.min(
            1,
            maxSide / Math.max(image.width, image.height)
          );

          const canvas = document.createElement("canvas");
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);

          const ctx = canvas.getContext("2d");
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

          let quality = 0.72;
          let result = canvas.toDataURL("image/jpeg", quality);

          while (result.length > 420000 && quality > 0.35) {
            quality -= 0.08;
            result = canvas.toDataURL("image/jpeg", quality);
          }

          if (result.length > 420000) {
            reject(new Error(
              "Фото завелике. Спробуй вибрати інше або зменшити його."
            ));
            return;
          }

          resolve(result);
        };

        image.src = reader.result;
      };

      reader.readAsDataURL(file);
    });
  }

  function parseIngredients(text) {
    return text.split("\n")
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const parts = line.split("|").map(x => x.trim());

        return {
          name: parts[0] || "",
          quantity: parts[1] || "",
          unit: parts[2] || ""
        };
      })
      .filter(item => item.name);
  }

  function ingredientText(items) {
    return (items || []).map(item =>
      [item.name, item.quantity, item.unit].join(" | ")
    ).join("\n");
  }

  function render() {
    if (stopped) return;

    const selected = recipes.find(r => r.id === selectedId);
    const editing = recipes.find(r => r.id === editingId);

    app.innerHTML = `
      <div class="card">
        <h3>${editing ? "✏️ Редагувати рецепт" : "📖 Додати рецепт"}</h3>

        <form id="recipeForm">
          <label>Назва страви</label>
          <input name="name" maxlength="100"
            placeholder="Наприклад, сирники"
            value="${esc(editing?.name || "")}" required>

          <label>Фото готової страви</label>
          <input name="photo" type="file" accept="image/*">

          <div id="photoPreview">
            ${
              editing?.photo
                ? `<img src="${editing.photo}" alt="Фото рецепта"
                    style="width:100%;max-height:180px;object-fit:cover;border-radius:12px">`
                : ""
            }
          </div>

          <label>Кількість порцій</label>
          <input name="servings" type="number"
            min="1" max="100"
            value="${esc(editing?.servings || 2)}" required>

          <label>Інгредієнти</label>
          <p class="notice">
            Кожен інгредієнт з нового рядка:
            назва | кількість | одиниця
          </p>

          <textarea name="ingredients" rows="6"
            placeholder="Борошно | 200 | г&#10;Молоко | 250 | мл&#10;Яйця | 2 | шт."
            required>${esc(editing ? ingredientText(editing.ingredients) : "")}</textarea>

          <label>Приготування</label>
          <textarea name="steps" rows="6"
            placeholder="Підготувати інгредієнти&#10;Змішати&#10;Приготувати"
            required>${esc(editing?.steps || "")}</textarea>

          <button type="submit" id="saveRecipe">
            ${editing ? "Зберегти зміни" : "Зберегти рецепт"}
          </button>

          ${
            editing
              ? `<button type="button" class="secondary" data-cancel-edit>
                   Скасувати редагування
                 </button>`
              : ""
          }
        </form>
      </div>

      <div class="card">
        <h3>🍲 Сімейна книга рецептів</h3>

        ${
          recipes.length
            ? recipes.map(recipe => `
              <div class="task">
                <div style="flex:1;min-width:0">
                  <b>${esc(recipe.name)}</b>
                  <p class="muted">
                    ${Number(recipe.servings) || 1} порц.
                    · ${recipe.ingredients?.length || 0} інгредієнтів
                  </p>
                </div>

                <button type="button" class="secondary"
                  data-open="${esc(recipe.id)}">
                  Відкрити
                </button>
              </div>
            `).join("")
            : '<p class="muted">Рецептів поки немає. Додай перший!</p>'
        }
      </div>

      ${selected ? recipeDetails(selected) : ""}
    `;

    wireForm();
    wireButtons();
  }

  function recipeDetails(recipe) {
    const original = Math.max(1, Number(recipe.servings) || 1);
    const current = Math.max(
      1, Number(servings[recipe.id]) || original
    );
    const ratio = current / original;

    const ingredients = recipe.ingredients || [];

    const stockResults = ingredients.map(item => {
      const amount = numberOf(item.quantity);
      const scaled = amount === null ? null : amount * ratio;
      const stock = getStock(
        { ...item, quantity: scaled === null ? "" : scaled },
        products
      );

      return { item, scaled, stock };
    });

    const shortages = stockResults.filter(x =>
      x.stock.status === "shortage"
    );

    const reviewCount = stockResults.filter(x =>
      x.stock.status === "review"
    ).length;

    return `
      <div class="card">
        <h3>${esc(recipe.name)}</h3>

        ${
          recipe.photo
            ? `<img src="${recipe.photo}"
                alt="${esc(recipe.name)}"
                style="width:100%;max-height:260px;object-fit:cover;border-radius:14px">`
            : ""
        }

        <h3>Кількість порцій</h3>

        <div class="row">
          <button type="button" class="secondary"
            data-servings="${esc(recipe.id)}"
            data-change="-1">−</button>

          <b>${current}</b>

          <button type="button" class="secondary"
            data-servings="${esc(recipe.id)}"
            data-change="1">+</button>
        </div>

        <h3>Інгредієнти та запаси</h3>

        ${
          stockResults.map(({ item, scaled, stock }) => {
            const amountText = scaled === null
              ? "кількість не вказана"
              : `${formatNumber(scaled)} ${esc(item.unit)}`;

            let status = "";

            if (stock.status === "enough") {
              status = ` <span class="muted">✓ Достатньо (є ${formatNumber(stock.available)} ${esc(item.unit)})</span>`;
            } else if (stock.status === "shortage") {
              status = ` <span class="muted">⚠ Є ${formatNumber(stock.available)} ${esc(item.unit)}, докупити ${formatNumber(stock.shortage)} ${esc(item.unit)}</span>`;
            } else if (stock.status === "missing") {
              status = ` <span class="muted">🛒 Немає вдома, потрібно ${formatNumber(stock.shortage)} ${esc(item.unit)}</span>`;
            } else {
              status = ` <span class="muted">Потрібно перевірити кількість або одиниці</span>`;
            }

            return `<p>• ${esc(item.name)} — ${amountText}${status}</p>`;
          }).join("")
        }

        <h3>🏠 Продукти вдома</h3>
        <p class="muted">
          Перевірка не змінює кількість продуктів у запасах.
        </p>

        ${
          reviewCount
            ? `<p class="notice">⚠ ${reviewCount} інгредієнтів потребують перевірки кількості або одиниць.</p>`
            : ""
        }

        ${
          shortages.length
            ? `
              <p>До покупок можна додати нестачу:</p>
              ${shortages.map(({ item, stock }) =>
                `<p>🛒 ${esc(item.name)} — ${formatNumber(stock.shortage)} ${esc(item.unit)}</p>`
              ).join("")}

              <button type="button"
                data-add-missing="${esc(recipe.id)}">
                Додати нестачу до покупок
              </button>
            `
            : '<p class="notice">Немає розрахованої нестачі продуктів.</p>'
        }

        <h3>Приготування</h3>

        ${
          (recipe.steps || "").split("\n")
            .filter(Boolean)
            .map((step, index) =>
              `<p>${index + 1}. ${esc(
                step.replace(/^\d+[.)]\s*/, "")
              )}</p>`
            ).join("")
        }

        ${
          recipe.ownerUid === user.uid
            ? `
              <button type="button" class="secondary"
                data-edit="${esc(recipe.id)}">
                ✏️ Редагувати рецепт
              </button>

              <button type="button" class="danger"
                data-delete="${esc(recipe.id)}">
                Видалити рецепт
              </button>
            `
            : ""
        }

        <button type="button" class="secondary"
          data-close>Закрити рецепт</button>
      </div>
    `;
  }

  function wireForm() {
    const form = app.querySelector("#recipeForm");
    if (!form) return;

    const photoInput = form.elements.photo;

    photoInput.onchange = async () => {
      const file = photoInput.files?.[0];
      const preview = app.querySelector("#photoPreview");

      if (!file || !preview) return;

      try {
        const photo = await compressPhoto(file);
        preview.innerHTML = `
          <img src="${photo}" alt="Попередній перегляд"
            style="width:100%;max-height:180px;object-fit:cover;border-radius:12px">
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
      const ingredients = parseIngredients(
        form.elements.ingredients.value
      );
      const steps = form.elements.steps.value.trim();
      const file = photoInput.files?.[0];

      if (!name || !ingredients.length || !steps) {
        alert("Заповни назву, інгредієнти та приготування.");
        return;
      }

      if (
        !Number.isInteger(recipeServings) ||
        recipeServings < 1 ||
        recipeServings > 100
      ) {
        alert("Кількість порцій має бути від 1 до 100.");
        return;
      }

      const saveButton = form.querySelector("#saveRecipe");
      saveButton.disabled = true;
      saveButton.textContent = "Зберігаю...";

      try {
        let photo = "";

        const oldRecipe = editingId
          ? recipes.find(r => r.id === editingId)
          : null;

        if (file) {
          photo = await compressPhoto(file);
        } else if (oldRecipe) {
          photo = oldRecipe.photo || "";
        }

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

        if (saveButton) {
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
        const recipe = recipes.find(r => r.id === button.dataset.edit);
        if (!recipe || recipe.ownerUid !== user.uid) return;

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
        const recipe = recipes.find(r => r.id === id);
        if (!recipe) return;

        const original = Math.max(1, Number(recipe.servings) || 1);
        const current = Number(servings[id]) || original;

        servings[id] = Math.max(
          1,
          Math.min(100, current + Number(button.dataset.change))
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
        const recipe = recipes.find(r => r.id === id);

        if (!recipe || recipe.ownerUid !== user.uid) return;

        if (!confirm(`Видалити рецепт «${recipe.name}»?`)) return;

        try {
          await deleteDoc(doc(recipesRef(db), id));
          selectedId = null;
          editingId = null;
        } catch (error) {
          alert("Не вдалося видалити: " + error.message);
        }
      };
    });

    app.querySelectorAll("[data-add-missing]").forEach(button => {
      button.onclick = async () => {
        const recipe = recipes.find(
          r => r.id === button.dataset.addMissing
        );

        if (!recipe) return;

        const original = Math.max(1, Number(recipe.servings) || 1);
        const current = Math.max(
          1, Number(servings[recipe.id]) || original
        );
        const ratio = current / original;

        const shortages = (recipe.ingredients || [])
          .map(item => {
            const amount = numberOf(item.quantity);
            if (amount === null || amount < 0) return null;

            const scaled = amount * ratio;
            const stock = getStock(
              { ...item, quantity: scaled },
              products
            );

            if (
              stock.status !== "shortage" &&
              stock.status !== "missing"
            ) return null;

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
          alert("Немає нестачі, яку можна точно розрахувати.");
          return;
        }

        if (!confirm(
          `Додати до покупок ${shortages.length} позицій із розрахованою нестачею?`
        )) return;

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
          alert("Помилка додавання: " + error.message);
        } finally {
          if (button.isConnected) button.disabled = false;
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
