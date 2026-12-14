/**
 * Нова я — дії з рецептами.
 * Створення, редагування, видалення та покупки.
 */

import {
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  collection,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const FAMILY_ID = "main";

const recipesRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionRecipes");

const shoppingRef = db =>
  collection(db, "families", FAMILY_ID, "nutritionShopping");

// Створення рецепта.
export async function createRecipe(db, user, data) {
  if (!user?.uid) {
    throw new Error("Потрібно увійти в акаунт.");
  }

  const recipe = {
    name: data.name,
    servings: Number(data.servings),
    ingredients: data.ingredients,
    steps: data.steps,
    photo: data.photo || "",
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  return addDoc(recipesRef(db), recipe);
}

// Редагування будь-якого сімейного рецепта.
// Доступ контролюється правилами Firebase.
export async function updateRecipe(db, recipeId, data) {
  if (!recipeId) {
    throw new Error("Не вказано рецепт.");
  }

  return updateDoc(doc(recipesRef(db), recipeId), {
    name: data.name,
    servings: Number(data.servings),
    ingredients: data.ingredients,
    steps: data.steps,
    photo: data.photo || "",
    updatedAt: serverTimestamp()
  });
}

// Видалення рецепта.
// Доступ контролюється правилами Firebase.
export async function removeRecipe(db, recipeId) {
  if (!recipeId) {
    throw new Error("Не вказано рецепт.");
  }

  return deleteDoc(doc(recipesRef(db), recipeId));
}

// Додавання нестачі до сімейного списку покупок.
export async function addRecipeShortagesToShopping(
  db,
  user,
  shortages
) {
  if (!user?.uid) {
    throw new Error("Потрібно увійти в акаунт.");
  }

  if (!Array.isArray(shortages) || shortages.length === 0) {
    return [];
  }

  const added = [];

  for (const item of shortages) {
    const quantity = Number(item.quantity);

    if (
      !item.name?.trim() ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !item.unit
    ) {
      continue;
    }

    const result = await addDoc(shoppingRef(db), {
      name: item.name.trim(),
      quantity: Number(quantity.toFixed(2)),
      unit: item.unit,
      category: "Інше",
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    added.push(result.id);
  }

  return added;
}
