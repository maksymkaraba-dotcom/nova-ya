
/**
 * Нова я — Залишки готової їжі
 * Спільний сімейний список готових страв.
 * Усі учасники сім'ї можуть додавати, переглядати,
 * редагувати та видаляти записи.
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

const leftoversRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionLeftovers");

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
})[char]);

const units = ["порцій", "г", "кг", "контейнерів"];

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
};

const formatDate = value => {
  if (!value) return "Не вказано";
  const [year, month, day] = value.split("-");
  return `${day}.${month}.${year}`;
};

export function mountLeftovers(app, db, user) {
  if (!user?.uid) {
    app.innerHTML = "<p>Спочатку увійди в акаунт.</p>";
    return () => {};
  }

  let leftovers = [];
  let editingId = null;
  let stopped = false;
  let formOpen = false;

  function render() {
    if (stopped) return;

    const editing = leftovers.find(item => item.id === editingId);

    const sorted = [...leftovers].sort((a, b) => {
      return (a.useBy || "9999-12-31")
        .localeCompare(b.useBy || "9999-12-31");
    });

    app.innerHTML = `
      <h2>🍲 Залишки готової їжі</h2>

${!editingId ? `
      <button type="button" id="toggleLeftoverForm">
  ＋ Додати залишки
</button>
` : ""}

<div class="card" id="leftoverFormCard"
  style="${formOpen ? "" : "display:none;"}">
  <h3>${editing ? "✏️ Редагувати запис" : "＋ Додати залишки"}</h3>
  <form id="leftoverForm">

          <label>Назва страви</label>
          <input
            name="name"
            maxlength="100"
            placeholder="Наприклад, борщ"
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
                step="any"
                inputmode="decimal"
                placeholder="2"
                value="${editing ? esc(editing.quantity) : ""}"
                required
              >
            </div>

            <div>
              <label>Одиниця</label>
              <select name="unit">
                ${units.map(unit => `
                  <option value="${esc(unit)}"
                    ${editing?.unit === unit ? "selected" : ""}>
                    ${esc(unit)}
                  </option>
                `).join("")}
              </select>
            </div>
          </div>

          <label>Дата приготування</label>
          <input
            name="cookedAt"
            type="date"
            max="${today()}"
            value="${esc(editing?.cookedAt || today())}"
            required
          >

          <label>Використати до</label>
          <input
            name="useBy"
            type="date"
            value="${esc(editing?.useBy || "")}"
            required
          >

          <button type="submit" id="saveLeftover">
            ${editing ? "Зберегти зміни" : "Додати до списку"}
          </button>

          ${editing ? `
            <button type="button" class="secondary" id="cancelEdit">
              Скасувати
            </button>
          ` : ""}
        </form>
      </div>

      <h3>Збережені залишки (${leftovers.length})</h3>

      ${sorted.length ? sorted.map(item => {
        const expired = item.useBy && item.useBy < today();
        const todayUse = item.useBy === today();

        return `
          <div class="card">
            <h3>${esc(item.name)}</h3>

            <p>
              <b>Залишилося:</b>
              ${esc(item.quantity)} ${esc(item.unit)}
            </p>

            <p class="muted">
              Приготовано: ${formatDate(item.cookedAt)}
            </p>

            <p class="${expired ? "notice" : "muted"}">
              ${expired ? "⚠ Термін використання минув" :
                todayUse ? "⚠ Використати сьогодні" :
                "Використати до: " + formatDate(item.useBy)}
            </p>

            <div class="row">
              <button
                type="button"
                class="secondary"
                data-edit="${esc(item.id)}"
              >Редагувати</button>

              <button
                type="button"
                class="danger"
                data-delete="${esc(item.id)}"
              >Видалити</button>
            </div>
          </div>
        `;
      }).join("") : `
        <div class="card">
          <p class="muted">
            Поки немає залишків. Додай першу страву!
          </p>
        </div>
      `}
    `;

    wireButtons();
  }

  function wireButtons() {
    const form = app.querySelector("#leftoverForm");
const toggleButton = app.querySelector("#toggleLeftoverForm");

toggleButton.addEventListener("click", () => {
  formOpen = !formOpen;
  if (!formOpen) editingId = null;
  render();
});
    form.onsubmit = async event => {
      event.preventDefault();

      const data = new FormData(form);

      const name = String(data.get("name") || "").trim();
      const quantity = Number(data.get("quantity"));
      const unit = String(data.get("unit"));
      const cookedAt = String(data.get("cookedAt"));
      const useBy = String(data.get("useBy"));

      if (!name || !Number.isFinite(quantity) || quantity <= 0) {
        return alert("Перевір назву та кількість.");
      }

      if (!cookedAt || !useBy || useBy < cookedAt) {
        return alert("Дата використання не може бути раніше дати приготування.");
      }

      const button = form.querySelector("#saveLeftover");
      button.disabled = true;
      button.textContent = "Зберігаю...";

      try {
        const payload = {
          name,
          quantity,
          unit,
          cookedAt,
          useBy,
          updatedAt: serverTimestamp()
        };

        if (editingId) {
          alert("Починаю зберігати зміни");
          await updateDoc(
            doc(leftoversRef(db), editingId),
            payload
          );
          editingId = null;
        } else {
          await addDoc(leftoversRef(db), {
            ...payload,
            ownerUid: user.uid,
            createdAt: serverTimestamp()
          });
        }
        formOpen = false;
editingId = null;
render();
      } catch (error) {
        console.error("Save leftovers:", error);
        alert("Не вдалося зберегти: " + error.message);
        if (button.isConnected) {
          button.disabled = false;
          button.textContent = editingId
            ? "Зберегти зміни"
            : "Додати до списку";
        }
      }
    };

    app.querySelectorAll("[data-edit]").forEach(button => {
      button.onclick = () => {
        editingId = button.dataset.edit;
        formOpen = true;
        render();
        app.querySelector("#leftoverForm")
          ?.scrollIntoView({ behavior: "smooth" });
      };
    });

    app.querySelector("#cancelEdit")?.addEventListener("click", () => {
      editingId = null;
      formOpen = false;
      render();
    });

    app.querySelectorAll("[data-delete]").forEach(button => {
      button.onclick = async () => {
        const item = leftovers.find(
          entry => entry.id === button.dataset.delete
        );

        if (!item || !confirm(
          `Видалити залишки «${item.name}»?`
        )) return;

        button.disabled = true;

        try {
          await deleteDoc(
            doc(leftoversRef(db), item.id)
          );

          if (editingId === item.id) editingId = null;
        } catch (error) {
          console.error("Delete leftovers:", error);
          alert("Не вдалося видалити: " + error.message);
          if (button.isConnected) button.disabled = false;
        }
      };
    });
  }

  const stop = onSnapshot(
    leftoversRef(db),
    snapshot => {
      leftovers = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      render();
    },
    error => {
      console.error("Leftovers sync:", error);

      if (!stopped) {
        app.innerHTML = `
          <p class="notice">
            Не вдалося завантажити залишки.
            Перевір інтернет і правила Firebase.
          </p>
        `;
      }
    }
  );

  render();

  return () => {
    stopped = true;
    stop();
    app.innerHTML = "";
  };
}
