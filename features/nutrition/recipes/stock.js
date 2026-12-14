/**
 * Нова я — запаси продуктів для рецептів.
 * Перевірка наявності, сумісності одиниць і нестачі.
 */

const normalize = value =>
  String(value || "")
    .toLocaleLowerCase("uk")
    .trim()
    .replace(/[.,]/g, "")
    .replace(/\s+/g, " ");

const aliases = {
  "яйця": "яйце",
  "яєць": "яйце",
  "яйцем": "яйце",
  "борошна": "борошно",
  "борошном": "борошно",
  "молока": "молоко",
  "молоком": "молоко",
  "цукру": "цукор",
  "цукром": "цукор",
  "картоплі": "картопля",
  "картоплю": "картопля"
};

export function canonicalProductName(value) {
  const name = normalize(value);
  return aliases[name] || name;
}

export function parseQuantity(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(
    String(value).replace(",", ".").trim()
  );

  return Number.isFinite(number) ? number : null;
}

/**
 * Переведення одиниць до базової одиниці.
 * Маса — грами.
 * Об'єм — мілілітри.
 * Кількість — штуки.
 */
export function getUnitInfo(value) {
  const unit = normalize(value).replace(/\s/g, "");

  const units = {
    "г": ["mass", 1, "г"],
    "гр": ["mass", 1, "г"],
    "грам": ["mass", 1, "г"],
    "грамів": ["mass", 1, "г"],

    "кг": ["mass", 1000, "г"],
    "кілограм": ["mass", 1000, "г"],
    "кілограмів": ["mass", 1000, "г"],

    "мг": ["mass", 0.001, "г"],

    "мл": ["volume", 1, "мл"],
    "мілілітр": ["volume", 1, "мл"],
    "мілілітрів": ["volume", 1, "мл"],

    "л": ["volume", 1000, "мл"],
    "літр": ["volume", 1000, "мл"],
    "літрів": ["volume", 1000, "мл"],

    "чл": ["volume", 5, "мл"],
    "чайналожка": ["volume", 5, "мл"],
    "чайнложка": ["volume", 5, "мл"],

    "стл": ["volume", 15, "мл"],
    "столова ложка": ["volume", 15, "мл"],

    "шт": ["count", 1, "шт."],
    "штук": ["count", 1, "шт."],
    "штука": ["count", 1, "шт."],
    "pcs": ["count", 1, "шт."]
  };

  return units[unit] || null;
}

export function formatQuantity(value) {
  return Number(value.toFixed(2)).toLocaleString("uk");
}

/**
 * Знаходить сумарну кількість продукту вдома.
 * Не переводить масу в об'єм автоматично.
 */
export function getProductStock(ingredient, products = []) {
  const required = parseQuantity(ingredient.quantity);

  if (
    required === null ||
    required < 0 ||
    !ingredient.name ||
    !ingredient.unit
  ) {
    return {
      status: "review",
      message: "Перевір назву, кількість та одиницю."
    };
  }

  const recipeUnit = getUnitInfo(ingredient.unit);

  if (!recipeUnit) {
    return {
      status: "review",
      message: "Невідома одиниця виміру."
    };
  }

  const matchingProducts = products.filter(product =>
    canonicalProductName(product.name) ===
    canonicalProductName(ingredient.name)
  );

  if (!matchingProducts.length) {
    return {
      status: "missing",
      required,
      available: 0,
      shortage: required,
      unit: ingredient.unit
    };
  }

  let total = 0;
  let foundCompatible = false;

  for (const product of matchingProducts) {
    const quantity = parseQuantity(product.quantity);
    const stockUnit = getUnitInfo(product.unit);

    if (quantity === null || quantity < 0 || !stockUnit) {
      continue;
    }

    if (recipeUnit[0] !== stockUnit[0]) {
      continue;
    }

    total += quantity * stockUnit[1] / recipeUnit[1];
    foundCompatible = true;
  }

  if (!foundCompatible) {
    return {
      status: "review",
      message: "Одиниці продукту та рецепта не збігаються."
    };
  }

  const shortage = Math.max(0, required - total);

  return {
    status: shortage > 0 ? "shortage" : "enough",
    required,
    available: total,
    shortage,
    unit: ingredient.unit
  };
}

/**
 * Перевірка всіх інгредієнтів рецепта.
 */
export function checkRecipeStock(ingredients = [], products = []) {
  return ingredients.map(ingredient => ({
    ingredient,
    result: getProductStock(ingredient, products)
  }));
}

/**
 * Повертає лише ті продукти, яких не вистачає.
 */
export function getRecipeShortages(ingredients = [], products = []) {
  return checkRecipeStock(ingredients, products)
    .filter(item =>
      item.result.status === "missing" ||
      item.result.status === "shortage"
    )
    .map(item => ({
      name: item.ingredient.name,
      quantity: item.result.shortage,
      unit: item.ingredient.unit
    }));
}
