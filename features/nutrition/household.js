
/**
 * Нова я — Товари для дому
 * Окремий сімейний каталог побутових запасів.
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

const householdRef = db =>
  collection(db, "families", FAMILY_ID, "householdProducts");

const shoppingRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionShopping");

const UNITS = [
  "шт.",
  "уп.",
  "пак.",
  "л",
  "мл",
  "кг",
  "г",
  "рул."
];

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
})[char]);

export function mountHousehold(app, db, user) {
  if (!user?.uid) {
    app.innerHTML = "<p>Спочатку увійди в акаунт.</p>";
    return () => {};
  }

  let items = [];
  let editingId = null;
  let stopped = false;

  const stop = onSnapshot(
    householdRef(db),
    snap => {
      items = snap.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));
      if (!stopped) render();
    },
    error => {
      console.error("Household sync:", error);
      if (!stopped) {
        app.innerHTML =
          '<p class="notice">Не вдалося завантажити товари для дому. Перевір інтернет і правила Firebase.</p>';
      }
    }
  );

  function render() {
    if (stopped) return;

    const editing = items.find(item => item.id === editingId);

    app.innerHTML = `
      <div class="card">
        <h3>${editing ? "✏️ Редагувати товар" : "➕ Додати товар для дому"}</h3>

        <form id="householdForm">
          <label>Назва товару</label>
          <input
            name="name"
            maxlength="100"
            placeholder="Наприклад, пральний порошок"
            value="${esc(editing?.name || "")}"
            required
          >

          <div class="row">
            <div>
              <label>Кількість</label>
              <input
                name="quantity"
                type="number"
                min="0.01"
                step="0.01"
                value="${esc(editing?.quantity ?? 1)}"
                required
              >
            </div>

            <div>
              <label>Одиниця</label>
              <select name="unit">
                ${UNITS.map(unit => `
                  <option
                    value="${unit}"
                    ${editing?.unit === unit ? "selected" : ""}
                  >${unit}</option>
                `).join("")}
              </select>
            </div>
          </div>

          <button type="submit">
            ${editing ? "Зберегти зміни" : "Додати товар"}
          </button>

          ${editing ? `
            <button type="button" class="secondary" id="cancelHousehold">
              Скасувати
            </button>
          ` : ""}
        </form>
      </div>

      <h3>🏠 Мої товари для дому</h3>

      <div class="card">
        ${items.length ? items.map(item => `
          <div class="task" style="align-items:flex-start">
            <div style="flex:1;min-width:0">
              <b>${esc(item.name)}</b>
              <div class="muted">
                ${esc(item.quantity)} ${esc(item.unit)}
              </div>
            </div>

            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button
                type="button"
                data-buy="${esc(item.id)}"
              >Купити</button>

              <button
                type="button"
                class="secondary"
                data-edit-household="${esc(item.id)}"
              >✏️</button>

              <button
                type="button"
                class="danger"
                data-delete-household="${esc(item.id)}"
              >×</button>
            </div>
          </div>
        `).join("") : `
          <p class="muted">
            Тут поки немає товарів. Додай перший!
          </p>
        `}
      </div>
    `;

    const form = app.querySelector("#householdForm");

    form.onsubmit = async event => {
      event.preventDefault();

      const name = form.elements.name.value.trim();
      const quantity = Number(form.elements.quantity.value);
      const unit = form.elements.unit.value;

      if (!name || !Number.isFinite(quantity) || quantity <= 0) return;

      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;

      try {
        const data = {
          name,
          quantity,
          unit,
          updatedAt: serverTimestamp(),
          updatedBy: user.uid
        };

        if (editingId) {
          await updateDoc(
            doc(householdRef(db), editingId),
            data
          );
          editingId = null;
        } else {
          await addDoc(householdRef(db), {
            ...data,
            ownerUid: user.uid,
            createdAt: serverTimestamp()
          });
        }

        render();
      } catch (error) {
        alert("Не вдалося зберегти товар: " + error.message);
        button.disabled = false;
      }
    };

    app.querySelector("#cancelHousehold")?.addEventListener("click", () => {
      editingId = null;
      render();
    });

    app.querySelectorAll("[data-edit-household]").forEach(button => {
      button.onclick = () => {
        editingId = button.dataset.editHousehold;
        render();
      };
    });

    app.querySelectorAll("[data-delete-household]").forEach(button => {
      button.onclick = async () => {
        const item = items.find(
          product => product.id === button.dataset.deleteHousehold
        );

        if (!item || !confirm(`Видалити «${item.name}»?`)) return;

        try {
          await deleteDoc(doc(householdRef(db), item.id));
          if (editingId === item.id) editingId = null;
        } catch (error) {
          alert("Не вдалося видалити товар: " + error.message);
        }
      };
    });

    app.querySelectorAll("[data-buy]").forEach(button => {
      button.onclick = async () => {
        const item = items.find(
          product => product.id === button.dataset.buy
        );

        if (!item) return;

        button.disabled = true;

        try {
          await addDoc(shoppingRef(db), {
            name: item.name,
            quantity: 1,
            unit: item.unit,
            category: "Для дому",
            sourceType: "household",
            sourceId: item.id,
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });

          alert("Товар додано до спільного списку покупок!");
        } catch (error) {
          alert("Не вдалося додати товар: " + error.message);
          button.disabled = false;
        }
      };
    });
  }

  render();

  return () => {
    stopped = true;
    stop();
    app.innerHTML = "";
  };
}
