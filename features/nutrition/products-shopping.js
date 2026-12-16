
/*
 * Нова я — Продукти та Список покупок
 * Сімейні дані зберігаються у Firebase.
 * Особисті показники тут не зберігаються.
 */
import {
  addDoc, collection, deleteDoc, doc, onSnapshot,
  serverTimestamp, updateDoc, writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const FAMILY_ID = "main";

const CATEGORIES = [
  "Овочі та фрукти", "Молочні продукти", "М'ясо та риба",
  "Крупи й макарони", "Хліб і випічка", "Бакалія",
  "Заморожені продукти", "Консервація", "Напої",
  "Спеції та соуси", "Солодощі", "Інше"
];

const UNITS = ["шт.", "г", "кг", "мл", "л", "уп.", "пач.", "бан."];

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const daysUntil = date => Math.round(
  (new Date(`${date}T12:00:00`) - new Date(`${today()}T12:00:00`)) / 86400000
);

const productRef = db => collection(db, "families", FAMILY_ID, "nutritionProducts");
const shoppingRef = db => collection(db, "families", FAMILY_ID, "nutritionShopping");
const productDoc = (db, id) => doc(db, "families", FAMILY_ID, "nutritionProducts", id);
const shoppingDoc = (db, id) => doc(db, "families", FAMILY_ID, "nutritionShopping", id);

export function mountProductsShopping(app, db, user, startScreen = "menu") {
  if (!user?.uid) {
    app.innerHTML = "<h2>Продукти</h2><p>Спочатку увійди в акаунт.</p>";
    return () => {};
  }

  let products = [];
  let shopping = [];

  // menu — головне меню цього модуля
  // products — список продуктів
  // productForm — форма додавання або редагування
  // shopping — список покупок
  // shoppingForm — форма додавання покупки
  let screen = ({
  products: "products",
  "add-product": "productForm",
  shopping: "shopping"
}[startScreen] || "menu");

  let categoryFilter = "Усі категорії";
  let editingProductId = null;
  let stopped = false;

  const onError = error => {
    console.error("Nutrition sync:", error);
    const status = app.querySelector("#nsStatus");
    if (status) {
      status.textContent =
        "Помилка синхронізації. Перевір інтернет і правила Firebase.";
    }
  };

  const stopProducts = onSnapshot(productRef(db), snap => {
    products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!stopped) paint();
  }, onError);

  const stopShopping = onSnapshot(shoppingRef(db), snap => {
    shopping = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!stopped) paint();
  }, onError);

  function paint() {
    if (stopped) return;

    app.innerHTML = `
      <div class="kicker">СІМЕЙНИЙ ПРОСТІР</div>
      <h2>Харчування 🥗</h2>

      <p class="notice" id="nsStatus">Сімейні списки підключено.</p>

      ${screen !== "menu" ? `
        <button type="button" class="secondary" id="nsBack">
          ← Назад до розділів
        </button>
      ` : ""}

      ${screen === "menu" ? menuView() : ""}
      ${screen === "products" ? productsView() : ""}
      ${screen === "productForm" ? productFormView() : ""}
      ${screen === "shopping" ? shoppingView() : ""}
      ${screen === "shoppingForm" ? shoppingFormView() : ""}
    `;

    app.querySelector("#nsBack")?.addEventListener("click", () => {
      screen = "menu";
      editingProductId = null;
      paint();
    });

    app.querySelectorAll("[data-screen]").forEach(button => {
      button.addEventListener("click", () => {
        screen = button.dataset.screen;
        editingProductId = null;
        paint();
      });
    });

    if (screen === "products") wireProducts();
    if (screen === "productForm") wireProductForm();
    if (screen === "shopping") wireShopping();
    if (screen === "shoppingForm") wireShoppingForm();
  }

  function menuView() {
    return `
      <div class="card">
        <h3>Оберіть розділ</h3>

        <button type="button" data-screen="products">
          🧊 Продукти вдома (${products.length})
        </button>

        <button type="button" data-screen="productForm">
          ➕ Додати продукт
        </button>

        <button type="button" data-screen="shopping">
          🛒 Список покупок (${shopping.length})
        </button>
      </div>
    `;
  }

  function productsView() {
    const soon = products.filter(p =>
      p.expiryDate &&
      daysUntil(p.expiryDate) >= 0 &&
      daysUntil(p.expiryDate) <= 3
    );

    const expired = products.filter(p =>
      p.expiryDate && daysUntil(p.expiryDate) < 0
    );

    const visible = categoryFilter === "Усі категорії"
      ? products
      : products.filter(p =>
          (p.category || "Інше") === categoryFilter
        );

    return `
      <h3>Продукти вдома</h3>

      ${soon.length || expired.length ? `
        <div class="card">
          <b>⏰ Перевір терміни</b>

          ${soon.map(p => `
            <p class="notice">
              «${esc(p.name)}» — термін через
              ${daysUntil(p.expiryDate)} дн.
            </p>
          `).join("")}

          ${expired.map(p => `
            <div class="task">
              <div style="flex:1;min-width:0">
                <b>⚠️ ${esc(p.name)}</b>
                <p class="notice">Дата минула. Перевір продукт.</p>
              </div>
              <button type="button" class="danger"
                data-discard-expired="${esc(p.id)}">
                Викинути
              </button>
            </div>
          `).join("")}
        </div>
      ` : ""}

      <label>Фільтр за категорією</label>
      <select id="nsCategoryFilter">
        <option>Усі категорії</option>
        ${CATEGORIES.map(x => `
          <option ${categoryFilter === x ? "selected" : ""}>
            ${esc(x)}
          </option>
        `).join("")}
      </select>

      <div class="card">
        ${visible.length ? visible.map(p => `
          <div class="task" style="align-items:flex-start;flex-wrap:wrap">
            <div style="flex:1;min-width:0">
              <b>${esc(p.name)}</b>
              <div class="muted">
                ${esc(p.quantity)} ${esc(p.unit)} ·
                ${esc(p.category || "Інше")}
              </div>
              ${p.expiryDate ? `
                <div class="muted">
                  Термін: ${esc(p.expiryDate)}
                </div>
              ` : ""}
            </div>

            <button type="button" class="secondary"
              data-edit-product="${esc(p.id)}">
              ✏️ Змінити
            </button>

            <button type="button" class="secondary"
              data-finish="${esc(p.id)}">
              Закінчився
            </button>

            <button type="button" class="danger"
              data-remove-product="${esc(p.id)}">
              ×
            </button>
          </div>
        `).join("") : `
          <p class="muted">Поки немає продуктів.</p>
        `}
      </div>

      <button type="button" data-screen="productForm">
        ➕ Додати продукт
      </button>

      <p class="notice">
        Якщо дата придатності минула, спочатку перевір продукт.
        Він не вважається зіпсованим автоматично.
      </p>
    `;
  }

  function productFormView() {
    const editing = editingProductId
      ? products.find(p => p.id === editingProductId)
      : null;

    return `
      <div class="card">
        <h3>${editing ? "✏️ Редагувати продукт" : "Додати продукт"}</h3>

        <form id="nsProductForm">
          <label>Назва</label>
          <input name="name" maxlength="100"
            placeholder="Наприклад, молоко"
            value="${esc(editing?.name || "")}" required>

          <div class="row">
            <div>
              <label>Кількість</label>
              <input name="quantity" type="number"
                min="0.01" step="0.01"
                value="${esc(editing?.quantity ?? 1)}" required>
            </div>
            <div>
              <label>Одиниця</label>
              <select name="unit">
                ${UNITS.map(x => `
                  <option ${editing?.unit === x ? "selected" : ""}>
                    ${x}
                  </option>
                `).join("")}
              </select>
            </div>
          </div>

          <label>Категорія</label>
          <select name="category">
            ${CATEGORIES.map(x => `
              <option ${((editing?.category || "Овочі та фрукти") === x) ? "selected" : ""}>
                ${esc(x)}
              </option>
            `).join("")}
          </select>

          <label>Термін придатності (необов'язково)</label>
          <input name="expiryDate" type="date"
            min="${today()}"
            value="${esc(editing?.expiryDate || "")}">

          <button type="submit">
            ${editing ? "Зберегти зміни" : "Додати продукт"}
          </button>

          <button type="button" class="secondary" id="nsCancelForm">
            Скасувати
          </button>
        </form>
      </div>
    `;
  }

  function shoppingView() {
    return `
      <h3>Список покупок</h3>

      <button type="button" data-screen="shoppingForm">
        ➕ Додати до покупок
      </button>

      <div class="card">
        ${shopping.length ? shopping.map(p => `
          <div class="task" style="align-items:flex-start">
            <div style="flex:1;min-width:0">
              <b>${esc(p.name)}</b>
              <div class="muted">
                ${esc(p.quantity)} ${esc(p.unit)} ·
                ${esc(p.category || "Інше")}
              </div>
            </div>

            <button type="button" data-bought="${esc(p.id)}">
              Куплено
            </button>

            <button type="button" class="danger"
              data-remove-shopping="${esc(p.id)}">
              ×
            </button>
          </div>
        `).join("") : `
          <p class="muted">Список покупок поки порожній.</p>
        `}
      </div>
    `;
  }

  function shoppingFormView() {
    return `
      <div class="card">
        <h3>Додати до покупок</h3>

        <form id="nsShoppingForm">
          <label>Що купити?</label>
          <input name="name" maxlength="100"
            placeholder="Наприклад, яйця" required>

          <div class="row">
            <div>
              <label>Кількість</label>
              <input name="quantity" type="number"
                min="0.01" step="0.01" value="1" required>
            </div>
            <div>
              <label>Одиниця</label>
              <select name="unit">
                ${UNITS.map(x => `<option>${x}</option>`).join("")}
              </select>
            </div>
          </div>

          <label>Категорія</label>
          <select name="category">
            ${CATEGORIES.map(x => `
              <option>${esc(x)}</option>
            `).join("")}
          </select>

          <button type="submit">Додати до списку</button>
          <button type="button" class="secondary" id="nsCancelShopping">
            Скасувати
          </button>
        </form>
      </div>
    `;
  }

  function wireProducts() {
    app.querySelector("#nsCategoryFilter").onchange = e => {
      categoryFilter = e.target.value;
      paint();
    };

    app.querySelectorAll("[data-edit-product]").forEach(button => {
      button.onclick = () => {
        editingProductId = button.dataset.editProduct;
        screen = "productForm";
        paint();
      };
    });

    app.querySelectorAll("[data-finish]").forEach(button => {
      button.onclick = async () => {
        const p = products.find(x => x.id === button.dataset.finish);
        if (!p) return;

        try {
          const batch = writeBatch(db);

          batch.set(doc(shoppingRef(db)), {
            name: p.name,
            quantity: p.quantity,
            unit: p.unit,
            category: p.category || "Інше",
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });

          batch.delete(productDoc(db, p.id));
          await batch.commit();
        } catch (err) {
          alert("Не вдалося перенести продукт: " + (err.message || err));
        }
      };
    });

    app.querySelectorAll("[data-remove-product]").forEach(button => {
      button.onclick = async () => {
        if (!confirm("Видалити цей продукт?")) return;

        try {
          await deleteDoc(productDoc(db, button.dataset.removeProduct));
        } catch (err) {
          alert("Не вдалося видалити: " + (err.message || err));
        }
      };
    });

    app.querySelectorAll("[data-discard-expired]").forEach(button => {
      button.onclick = async () => {
        const p = products.find(x => x.id === button.dataset.discardExpired);
        if (!p) return;

        if (!confirm(`Перевірено. Викинути продукт «${p.name}»?`)) return;

        try {
          await deleteDoc(productDoc(db, p.id));
        } catch (err) {
          alert("Не вдалося видалити: " + (err.message || err));
        }
      };
    });
  }

  function wireProductForm() {
    app.querySelector("#nsCancelForm").onclick = () => {
      editingProductId = null;
      screen = "menu";
      paint();
    };

    app.querySelector("#nsProductForm").onsubmit = async e => {
      e.preventDefault();

      const f = e.currentTarget;
      const name = f.elements.name.value.trim();
      const quantity = Number(f.elements.quantity.value);

      if (!name || !Number.isFinite(quantity) || quantity <= 0) return;

      const data = {
        name,
        quantity,
        unit: f.elements.unit.value,
        category: f.elements.category.value,
        expiryDate: f.elements.expiryDate.value || "",
        updatedAt: serverTimestamp(),
        updatedBy: user.uid
      };

      try {
        if (editingProductId) {
          await updateDoc(productDoc(db, editingProductId), data);
          editingProductId = null;
        } else {
          const match = products.find(p =>
            p.name.toLocaleLowerCase("uk") === name.toLocaleLowerCase("uk") &&
            p.unit === data.unit &&
            p.category === data.category
          );

          if (match) {
            await updateDoc(productDoc(db, match.id), {
              quantity: Number((Number(match.quantity) + quantity).toFixed(2)),
              expiryDate: data.expiryDate || match.expiryDate || "",
              updatedAt: serverTimestamp(),
              updatedBy: user.uid
            });
          } else {
            await addDoc(productRef(db), {
              ...data,
              ownerUid: user.uid,
              createdAt: serverTimestamp()
            });
          }
        }

        screen = "products";
        paint();
      } catch (err) {
        alert("Не вдалося зберегти продукт: " + (err.message || err));
      }
    };
  }

  function wireShopping() {
    app.querySelectorAll("[data-bought]").forEach(button => {
      button.onclick = async () => {
        const p = shopping.find(x => x.id === button.dataset.bought);
        if (!p) return;

        try {
        if (p.sourceType === "household") {
          await deleteDoc(shoppingDoc(db, p.id));
        } else {
          const batch = writeBatch(db);

          batch.set(doc(productRef(db)), {
            name: p.name,
            quantity: p.quantity,
            unit: p.unit,
            category: p.category || "Інше",
            expiryDate: "",
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });

          batch.delete(shoppingDoc(db, p.id));
          await batch.commit();
        }

        paint();
      } catch (err) {
        alert("Не вдалося повернути продукт: " + (err.message || err));
      }
        } catch (err) {
          alert("Не вдалося повернути продукт: " + (err.message || err));
        }
      };
    });

    app.querySelectorAll("[data-remove-shopping]").forEach(button => {
      button.onclick = async () => {
        if (!confirm("Видалити зі списку покупок?")) return;

        try {
          await deleteDoc(shoppingDoc(db, button.dataset.removeShopping));
        } catch (err) {
          alert("Не вдалося видалити: " + (err.message || err));
        }
      };
    });
  }

  function wireShoppingForm() {
    app.querySelector("#nsCancelShopping").onclick = () => {
      screen = "shopping";
      paint();
    };

    app.querySelector("#nsShoppingForm").onsubmit = async e => {
      e.preventDefault();

      const f = e.currentTarget;
      const name = f.elements.name.value.trim();
      const quantity = Number(f.elements.quantity.value);

      if (!name || !Number.isFinite(quantity) || quantity <= 0) return;

      try {
        await addDoc(shoppingRef(db), {
          name,
          quantity,
          unit: f.elements.unit.value,
          category: f.elements.category.value,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        screen = "shopping";
        paint();
      } catch (err) {
        alert("Не вдалося додати покупку: " + (err.message || err));
      }
    };
  }

  paint();

  return () => {
    stopped = true;
    stopProducts();
    stopShopping();
  };
}
