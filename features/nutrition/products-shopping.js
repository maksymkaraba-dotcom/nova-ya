/**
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
  "Овочі та фрукти",
  "Молочні продукти",
  "М'ясо та риба",
  "Крупи й макарони",
  "Хліб і випічка",
  "Бакалія",
  "Заморожені продукти",
  "Консервація",
  "Напої",
  "Спеції та соуси",
  "Солодощі",
  "Інше"
];

const UNITS = ["шт.", "г", "кг", "мл", "л", "уп.", "пач.", "бан."];

const esc = value => String(value ?? "").replace(/[&<>"']/g, c =>
  ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c])
);

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

const daysUntil = date =>
  Math.round(
    (new Date(`${date}T12:00:00`) -
     new Date(`${today()}T12:00:00`)) / 86400000
  );

const productRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionProducts");

const shoppingRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionShopping");

export function mountProductsShopping(app, db, user) {
  if (!user?.uid) {
    app.innerHTML = "<h2>Продукти</h2><p>Спочатку увійди в акаунт.</p>";
    return () => {};
  }

  let products = [];
  let shopping = [];
  let active = "products";
  let categoryFilter = "Усі категорії";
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

    const soon = products.filter(p =>
      p.expiryDate &&
      daysUntil(p.expiryDate) >= 0 &&
      daysUntil(p.expiryDate) <= 3
    );

    const expired = products.filter(p =>
      p.expiryDate && daysUntil(p.expiryDate) < 0
    );

    app.innerHTML = `
      <div class="kicker">СІМЕЙНИЙ ПРОСТІР</div>
      <h2>Харчування 🥗</h2>

      <div class="row" style="gap:8px;margin:12px 0">
        <button type="button" id="nsProducts"
          class="${active==="products"?"":"secondary"}">
          Продукти (${products.length})
        </button>
        <button type="button" id="nsShopping"
          class="${active==="shopping"?"":"secondary"}">
          Покупки (${shopping.length})
        </button>
      </div>

      <p class="notice" id="nsStatus">
        Підключення сімейних списків.
      </p>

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

      ${active==="products" ? productsView() : shoppingView()}
    `;

    app.querySelector("#nsProducts").onclick = () => {
      active = "products";
      paint();
    };

    app.querySelector("#nsShopping").onclick = () => {
      active = "shopping";
      paint();
    };

    if (active === "products") wireProducts();
    else wireShopping();
  }

  function productsView() {
    const visible = categoryFilter === "Усі категорії"
      ? products
      : products.filter(p =>
          (p.category || "Інше") === categoryFilter
        );

    return `
      <div class="card">
        <h3>Додати продукт</h3>

        <form id="nsProductForm">
          <label>Назва</label>
          <input name="name" maxlength="100"
            placeholder="Наприклад, молоко" required>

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
            ${CATEGORIES.map(x => `<option>${esc(x)}</option>`).join("")}
          </select>

          <label>Термін придатності (необов'язково)</label>
          <input name="expiryDate" type="date" min="${today()}">

          <button type="submit">Додати продукт</button>
        </form>
      </div>

      <label>Фільтр за категорією</label>
      <select id="nsCategoryFilter">
        <option>Усі категорії</option>
        ${CATEGORIES.map(x => `
          <option ${categoryFilter===x?"selected":""}>
            ${esc(x)}
          </option>
        `).join("")}
      </select>

      <div class="card">
        <h3>Продукти вдома</h3>

        ${visible.length ? visible.map(p => `
          <div class="task" style="align-items:flex-start">
            <div style="flex:1;min-width:0">
              <b>${esc(p.name)}</b>
              <div class="muted">
                ${esc(p.quantity)} ${esc(p.unit)}
                · ${esc(p.category || "Інше")}
              </div>
              ${p.expiryDate ? `
                <div class="muted">
                  Термін: ${esc(p.expiryDate)}
                </div>
              ` : ""}
            </div>

            <button type="button" class="secondary"
              data-finish="${p.id}">
              Закінчився
            </button>

            <button type="button" class="danger"
              data-remove-product="${p.id}">
              ×
            </button>
          </div>
        `).join("") : `
          <p class="muted">Поки немає продуктів.</p>
        `}
      </div>

      <p class="notice">
        Якщо дата придатності минула, спочатку перевір продукт.
        Він не вважається зіпсованим автоматично.
      </p>
    `;
  }

  function shoppingView() {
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
            ${CATEGORIES.map(x => `<option>${esc(x)}</option>`).join("")}
          </select>

          <button type="submit">Додати до списку</button>
        </form>
      </div>

      <div class="card">
        <h3>Список покупок</h3>

        ${shopping.length ? shopping.map(p => `
          <div class="task" style="align-items:flex-start">
            <div style="flex:1;min-width:0">
              <b>${esc(p.name)}</b>
              <div class="muted">
                ${esc(p.quantity)} ${esc(p.unit)}
                · ${esc(p.category || "Інше")}
              </div>
            </div>

            <button type="button" data-bought="${p.id}">
              Куплено
            </button>

            <button type="button" class="danger"
              data-remove-shopping="${p.id}">
              ×
            </button>
          </div>
        `).join("") : `
          <p class="muted">Список покупок поки порожній.</p>
        `}
      </div>
    `;
  }

  function wireProducts() {
    app.querySelector("#nsCategoryFilter").onchange = e => {
      categoryFilter = e.target.value;
      paint();
    };

    app.querySelector("#nsProductForm").onsubmit = async e => {
      e.preventDefault();

      const f = e.currentTarget;
      const name = f.elements.name.value.trim();
      const quantity = Number(f.elements.quantity.value);

      if (!name || !Number.isFinite(quantity) || quantity <= 0) return;

      try {
        const match = products.find(p =>
          p.name.toLocaleLowerCase("uk") === name.toLocaleLowerCase("uk") &&
          p.unit === f.elements.unit.value &&
          p.category === f.elements.category.value
        );

        if (match) {
          await updateDoc(
            doc(db, "families", FAMILY_ID, "nutritionProducts", match.id),
            {
              quantity: Number((Number(match.quantity) + quantity).toFixed(2)),
              expiryDate: f.elements.expiryDate.value || match.expiryDate || "",
              updatedAt: serverTimestamp(),
              updatedBy: user.uid
            }
          );
        } else {
          await addDoc(productRef(db), {
            name,
            quantity,
            unit: f.elements.unit.value,
            category: f.elements.category.value,
            expiryDate: f.elements.expiryDate.value || "",
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        }

        f.reset();
        f.elements.quantity.value = "1";
      } catch (err) {
        alert("Не вдалося зберегти продукт: " + (err.message || err));
      }
    };

    app.querySelectorAll("[data-finish]").forEach(b => {
      b.onclick = async () => {
        const p = products.find(x => x.id === b.dataset.finish);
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

          batch.delete(
            doc(db, "families", FAMILY_ID, "nutritionProducts", p.id)
          );

          await batch.commit();
        } catch (err) {
          alert("Не вдалося перенести продукт: " + (err.message || err));
        }
      };
    });

    app.querySelectorAll("[data-remove-product]").forEach(b => {
      b.onclick = async () => {
        if (!confirm("Видалити цей продукт?")) return;

        try {
          await deleteDoc(
            doc(db, "families", FAMILY_ID,
              "nutritionProducts", b.dataset.removeProduct)
          );
        } catch (err) {
          alert("Не вдалося видалити: " + (err.message || err));
        }
      };
    });
    app.querySelectorAll("[data-discard-expired]").forEach(b => {
  b.onclick = async () => {
    const p = products.find(x => x.id === b.dataset.discardExpired);
    if (!p) return;

    if (!confirm(`Перевірено. Викинути продукт «${p.name}»?`)) return;

    try {
      await deleteDoc(
        doc(db, "families", FAMILY_ID, "nutritionProducts", p.id)
      );
    } catch (err) {
      alert("Не вдалося видалити: " + (err.message || err));
    }
  };
});
  }

  function wireShopping() {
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

        f.reset();
        f.elements.quantity.value = "1";
      } catch (err) {
        alert("Не вдалося додати покупку: " + (err.message || err));
      }
    };

    app.querySelectorAll("[data-bought]").forEach(b => {
      b.onclick = async () => {
        const p = shopping.find(x => x.id === b.dataset.bought);
        if (!p) return;

        try {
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

          batch.delete(
            doc(db, "families", FAMILY_ID, "nutritionShopping", p.id)
          );

          await batch.commit();
        } catch (err) {
          alert("Не вдалося повернути продукт: " + (err.message || err));
        }
      };
    });

    app.querySelectorAll("[data-remove-shopping]").forEach(b => {
      b.onclick = async () => {
        if (!confirm("Видалити зі списку покупок?")) return;

        try {
          await deleteDoc(
            doc(db, "families", FAMILY_ID,
              "nutritionShopping", b.dataset.removeShopping)
          );
        } catch (err) {
          alert("Не вдалося видалити: " + (err.message || err));
        }
      };
    });
  }

  paint();

  return () => {
    stopped = true;
    stopProducts();
    stopShopping();
  };
}
