export function renderFamilySection(container) {
  container.innerHTML = `
    <div class="profile-card">
      <h3>Моя сім’я</h3>

      <p class="profile-muted">
        Тут будуть учасники твоєї сім’ї.
      </p>

      <div id="familyMembers">
        <p class="profile-muted">
          Список учасників буде підключено.
        </p>
      </div>

      <div class="profile-family-actions">
        <button
          type="button"
          id="createFamilyInviteButton"
        >
          Запросити учасника
        </button>
      </div>

      <p class="profile-muted">
        Запрошення працюватимуть через захищене посилання.
        Доступ до сімейних даних матимуть лише схвалені учасники.
      </p>
    </div>
  `;
}
