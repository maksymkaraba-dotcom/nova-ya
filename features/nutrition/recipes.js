
/**
 * Нова я — Сімейна книга рецептів
 * Спільні рецепти, фото, порції та перевірка продуктів.
 */

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp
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
    .replace(/\s+/g, " ");

export function mountRecipes(app, db, user) {
  if (!user?.uid) {
    app.innerHTML = "<p>Спочатку увійди в акаунт.</p>";
    return () => {};
  }

  let recipes = [];
  let products = [];
  let selectedId = null;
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

  // Стискаємо фото на телефоні перед збереженням.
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

    app.innerHTML = `
      <div class="card">
        <h3>📖 Додати рецепт</h3>

        <form id="recipeForm">
          <label>Назва страви</label>
          <input name="name" maxlength="100"
            placeholder="Наприклад, сирники" required>

          <label>Фото готової страви</label>
          <input name="photo" type="file"
            accept="image/*">

          <div id="photoPreview"></div>

          <label>Кількість порцій</label>
          <input name="servings" type="number"
            min="1" max="100" value="2" required>

          <label>Інгредієнти</label>
          <p class="notice">
            Кожен інгредієнт з нового рядка:
            назва | кількість | одиниця
          </p>

          <textarea name="ingredients" rows="6"
            placeholder="Борошно | 200 | г&#10;Молоко | 250 | мл&#10;Яйця | 2 | шт."
            required></textarea>

          <label>Приготування</label>
          <textarea name="steps" rows="6"
            placeholder="Підготувати інгредієнти&#10;Змішати&#10;Приготувати"
            required></textarea>

          <button type="submit" id="saveRecipe">
            Зберегти рецепт
          </button>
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

    const available = ingredients.filter(item =>
      products.some(product =>
        normalize(product.name) === normalize(item.name)
      )
    );

    const missing = ingredients.filter(item =>
      !products.some(product =>
        normalize(product.name) === normalize(item.name)
      )
    );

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

        <h3>Інгредієнти</h3>

        ${
          ingredients.map(item => {
            const amount = Number(
              String(item.quantity).replace(",", ".")
            );

            const quantity = item.quantity !== "" &&
              Number.isFinite(amount)
                ? Number((amount * ratio).toFixed(2))
                : item.quantity;

            return `<p>• ${esc(item.name)} —
              ${esc(quantity)} ${esc(item.unit)}</p>`;
          }).join("")
        }

        <h3>🏠 Продукти вдома</h3>
        <p class="muted">
          Є вдома: ${available.length}.
          Потрібно докупити: ${missing.length}.
        </p>

        ${
          missing.length
            ? `
              ${missing.map(item =>
                `<p>🛒 ${esc(item.name)}</p>`
              ).join("")}

              <button type="button"
                data-add-missing="${esc(recipe.id)}">
                Додати відсутні до покупок
              </button>
            `
            : '<p class="notice">Усі інгредієнти є у списку продуктів!</p>'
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
            ? `<button type="button" class="danger"
                data-delete="${esc(recipe.id)}">
                Видалити рецепт
              </button>`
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

      if (!file || !preview) {
        if (preview) preview.innerHTML = "";
        return;
      }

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

        if (file) {
          photo = await compressPhoto(file);
        }

        await addDoc(recipesRef(db), {
          name,
          photo,
          servings: recipeServings,
          ingredients,
          steps,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        form.reset();
        alert("Рецепт збережено для всієї сім'ї!");
      } catch (error) {
        console.error("Save recipe:", error);
        alert(
          "Не вдалося зберегти рецепт: " +
          (error.message || error)
        );
      } finally {
        if (saveButton) {
          saveButton.disabled = false;
          saveButton.textContent = "Зберегти рецепт";
        }
      }
    };
  }

  function wireButtons() {
    app.querySelectorAll("[data-open]").forEach(button => {
      button.onclick = () => {
        selectedId = button.dataset.open;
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

        const missing = (recipe.ingredients || []).filter(item =>
          !products.some(product =>
            normalize(product.name) === normalize(item.name)
          )
        );

        if (!missing.length) {
          alert("Усі інгредієнти вже є вдома!");
          return;
        }

        if (!confirm(
          `Додати до покупок ${missing.length} інгредієнтів?`
        )) return;

        button.disabled = true;

        try {
          for (const item of missing) {
            await addDoc(shoppingRef(db), {
              name: item.name,
              quantity: Number(item.quantity) > 0
                ? Number(item.quantity)
                : 1,
              unit: item.unit || "шт.",
              category: "Інше",
              ownerUid: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          }

          alert("Відсутні інгредієнти додано до покупок!");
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
                     
