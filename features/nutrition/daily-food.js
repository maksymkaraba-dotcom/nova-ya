
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const FAMILY_ID = "main";

const PEOPLE = ["Юра", "Оксана", "Яцек"];

const MEALS = [
  "Сніданок",
  "Перекус 1",
  "Обід",
  "Перекус 2",
  "Вечеря",
  "Перекус 3"
];

const STATUSES = [
  { value: "ate", icon: "✓", label: "З'їв / з'їла" },
  { value: "skipped", icon: "!", label: "Пропустив / пропустила" },
  { value: "not", icon: "✕", label: "Не їв / не їла" }
];

export function mountDailyFood(app, db, user) {
  if (!user?.uid) {
    app.innerHTML = "<p>Спочатку увійди в акаунт.</p>";
    return () => {};
  }

  const recordsRef = collection(
    db,
    "families",
    FAMILY_ID,
    "nutritionDailyFood"
  );

  let records = [];
  let selectedDate = new Date().toLocaleDateString("en-CA");
  let stopped = false;

  function getStatus(person, meal) {
    const record = records.find(item =>
      item.date === selectedDate &&
      item.person === person &&
      item.meal === meal
    );

    return record?.status || "";
  }

  function render() {
    if (stopped) return;

        const rows = MEALS.map(meal => `
      <tr>
        <th>${meal}</th>
        ${PEOPLE.map(person => {
          const status = getStatus(person, meal);
          const item = STATUSES.find(s => s.value === status);
          const iconColor = status === "ate"
  ? "#22c55e"
  : status === "not"
    ? "#ef4444"
    : status === "skipped"
      ? "#f59e0b"
      : "#9ca3af";

          return `
            <td>
              <button
                type="button"
                class="daily-food-mark"
                style="color:${iconColor}"
                data-person="${person}"
                data-meal="${meal}"
                title="${item?.label || "Не позначено"}"
                aria-label="${person}: ${meal}, ${item?.label || "Не позначено"}"
              >${item?.icon || "○"}</button>
            </td>
          `;
        }).join("")}
      </tr>
    `).join("");

    app.innerHTML = `
      <section class="daily-food">
        <style>
          .daily-food {
            color: inherit;
            width: 100%;
          }

          .daily-food-date {
            width: 100%;
            padding: 10px;
            margin: 10px 0 16px;
            border-radius: 10px;
            border: 1px solid #777;
            background: transparent;
            color: inherit;
            font-size: 16px;
          }

      
.daily-food-scroll {
    width: 100%;
    overflow-x: hidden;
}

.daily-food table {
    width: 100%;
    min-width: 0;
    table-layout: fixed;
    border-collapse: collapse;
}

.daily-food th,
.daily-food td {
    padding: 5px 2px;
    text-align: center;
    border-bottom: 1px solid #555;
    font-size: 12px;
}

.daily-food th:first-child,
.daily-food td:first-child {
    width: 30%;
    text-align: left;
    font-size: 12px;
    white-space: nowrap;
}

.daily-food th:not(:first-child) {
    font-size: 11px;
    white-space: nowrap;
}

.daily-food-mark {
    border: 0;
    background: transparent;
    font-size: 21px;
    font-weight: bold;
    width: 30px;
    height: 32px;
    min-width: 30px;
    min-height: 32px;
    padding: 0;
    cursor: pointer;
}

.daily-food-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
    font-size: 12px;
}

.daily-food-legend span {
    white-space: nowrap;
}

        </style>

        <h3>Щоденне харчування</h3>

        <label for="dailyFoodDate">Дата:</label>
        <input
          class="daily-food-date"
          id="dailyFoodDate"
          type="date"
          value="${selectedDate}"
        >

        <div class="daily-food-scroll">
          <table>
            <thead>
              <tr>
                          <th>Прийом їжі</th>
          ${PEOPLE.map(person => `<th>${person}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <div class="daily-food-legend">
    <span style="color:#22c55e">✓ З'їв / з'їла</span>
    <span style="color:#f59e0b">! Пропустив / пропустила</span>
    <span style="color:#ef4444">✕ Не їв / не їла</span>
    <span style="color:#9ca3af">○ Не позначено</span>
</div>
      </section>
    `;

    app.querySelector("#dailyFoodDate").addEventListener("change", event => {
      selectedDate = event.target.value;
      render();
    });

    app.querySelectorAll(".daily-food-mark").forEach(button => {
      button.addEventListener("click", async () => {
        const person = button.dataset.person;
        const meal = button.dataset.meal;
        const current = getStatus(person, meal);

        const currentIndex = STATUSES.findIndex(
          item => item.value === current
        );

        const nextIndex = (currentIndex + 1) % (STATUSES.length + 1);
        const nextStatus = nextIndex === STATUSES.length
          ? ""
          : STATUSES[nextIndex].value;

        const recordId = [
          selectedDate,
          encodeURIComponent(person),
          encodeURIComponent(meal)
        ].join("_");

        button.disabled = true;

        try {
          await setDoc(doc(recordsRef, recordId), {
            date: selectedDate,
            person,
            meal,
            status: nextStatus,
            updatedAt: serverTimestamp(),
            updatedBy: user.uid
          });

        } catch (error) {
          console.error("Daily food save error:", error);
          alert("Не вдалося зберегти позначку. Перевір інтернет.");
        } finally {
          if (button.isConnected) button.disabled = false;
        }
      });
    });
  }

  const stopSync = onSnapshot(
    recordsRef,
    snapshot => {
      records = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      render();
    },
    error => {
  console.error("Daily food sync error:", error);
  if (!stopped) {
    app.innerHTML = `
      <p>Помилка завантаження:</p>
      <p>${error.code || error.message || "Невідома помилка"}</p>
    `;
  }
    }
  );

  render();

  return () => {
    stopped = true;
    stopSync();
    app.innerHTML = "";
  };
          }
