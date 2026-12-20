import { auth } from "../../firebase.js";
import { onAuthStateChanged, signOut } from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { saveProfileName } from "./profile-account.js";
import { renderFamilySection } from "./profile-family.js";

const profileStyles = document.createElement("link");
profileStyles.rel = "stylesheet";
profileStyles.href = "./features/profile/profile.css";
document.head.appendChild(profileStyles);

const app = document.getElementById("app");

let currentUser = auth.currentUser;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function renderProfile() {
  if (!app || !currentUser) return;

  app.innerHTML = `
    <section class="profile-page">

      <h2>Профіль</h2>

      <div class="profile-card">
        <h3>Мій профіль</h3>

        <p class="profile-muted">
          Твої особисті дані та налаштування акаунта.
        </p>

        <form id="profileNameForm">
          <label for="profileName">Моє ім’я</label>

          <input
            id="profileName"
            maxlength="60"
            value="${escapeHtml(currentUser.displayName || "")}"
            placeholder="Введи своє ім’я"
          >

          <button type="submit" id="saveProfileNameButton">
            Зберегти ім’я
          </button>

          <p
            class="profile-message"
            id="profileNameMessage"
            role="status"
          ></p>
        </form>

        <p class="profile-muted">Електронна пошта</p>

        <p class="profile-email">
          ${escapeHtml(currentUser.email || "")}
        </p>

        <button type="button" class="secondary" id="changeEmailButton">
          Змінити електронну пошту
        </button>

        <button type="button" class="secondary" id="changePasswordButton">
          Змінити пароль
        </button>
      </div>

      <div id="profileFamilySection"></div>

      ${
        currentUser.uid === window.NOVA_OWNER_UID
          ? `
            <div class="profile-card">
              <h3>Заявки на доступ</h3>
              <div id="requestsBox">Завантаження…</div>
            </div>
          `
          : ""
      }

      <button
        type="button"
        class="secondary"
        id="profileLogoutButton"
      >
        Вийти з акаунта
      </button>

    </section>
  `;

  renderFamilySection(
    document.getElementById("profileFamilySection")
  );

  document
    .getElementById("profileNameForm")
    .addEventListener("submit", async event => {
      event.preventDefault();

      const button = document.getElementById("saveProfileNameButton");
      const message = document.getElementById("profileNameMessage");
      const input = document.getElementById("profileName");

      button.disabled = true;
      button.textContent = "Зберігаємо…";

      try {
        const name = await saveProfileName(input.value);

        currentUser = auth.currentUser;
        input.value = name;

        message.textContent = "Ім’я успішно збережено ❤️";

      } catch (error) {
        message.textContent =
          error.message || "Не вдалося зберегти ім’я.";

      } finally {
        button.disabled = false;
        button.textContent = "Зберегти ім’я";
      }
    });

  document
    .getElementById("profileLogoutButton")
    .addEventListener("click", () => signOut(auth));

  document
    .getElementById("changeEmailButton")
    .addEventListener("click", () => {
      alert("Зміну електронної пошти підключимо наступним етапом.");
    });

  document
    .getElementById("changePasswordButton")
    .addEventListener("click", () => {
      alert("Зміну пароля підключимо наступним етапом.");
    });

  if (
    currentUser.uid === window.NOVA_OWNER_UID &&
    window.novaLoadRequests
  ) {
    window.novaLoadRequests();
  }
}

function handleProfileOpen() {
  currentUser = auth.currentUser;
  renderProfile();
}

window.addEventListener("nova:profile-open", handleProfileOpen);

onAuthStateChanged(auth, user => {
  currentUser = user;
});
