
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
  { value: "ate", icon: "😊", label: "З'їв / з'їла" },
  { value: "skipped", icon: "😲", label: "Пропустив / пропустила" },
  { value: "not", icon: "😠", label: "Не їв / не їла" }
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

          return `
            <td>
              <button
                type="button"
                class="daily-food-mark"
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
            overflow-x: auto;
            width: 100%;
          }

          .daily-food table {
            border-collapse: collapse;
            min-width: 650px;
            width: 100%;
          }

          .daily-food th,
          .daily-food td {
            padding: 10px 7px;
            text-align: center;
            border-bottom: 1px solid #7775;
          }

          .daily-food th:first-child {
            text-align: left;
            position: sticky;
            left: 0;
            background: inherit;
          }

          .daily-food-mark {
            border: 0;
            background: transparent;
            font-size: 27px;
            min-width: 42px;
            min-height: 42px;
            cursor: pointer;
          }

          .daily-food-legend {
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            margin-top: 18px;
            font-size: 14px;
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
          <span>😊 З'їв / з'їла</span>
          <span>😲 Пропустив / пропустила</span>
          <span>😠 Не їв / не їла</span>
          <span>○ Не позначено</span>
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
