import {
  createIngredientLocal,
  deleteIngredientLocal,
  isIngredientUsedInTransactions,
  listIngredientsLocal,
  seedDefaultIngredientsLocal,
  updateIngredientLocal,
} from '@/database/sqlite/repositories';
import { ingredientFormSchema } from '@/schemas';
import { syncCoordinator } from '@/services/sync/syncEngine';
import type { Ingredient } from '@/types';

export async function getIngredients(
  uid: string,
  options?: { activeOnly?: boolean; search?: string }
): Promise<Ingredient[]> {
  await seedDefaultIngredientsLocal(uid);
  return listIngredientsLocal(uid, options);
}

export async function addIngredient(
  uid: string,
  input: { name: string; unit?: string }
): Promise<Ingredient> {
  const validated = ingredientFormSchema.parse(input);
  const created = await createIngredientLocal(uid, validated);
  syncCoordinator.scheduleFlush(250);
  return created;
}

export async function editIngredient(
  uid: string,
  ingredientId: string,
  updates: { name?: string; unit?: string; isActive?: boolean }
): Promise<Ingredient> {
  if (updates.name !== undefined) {
    ingredientFormSchema.shape.name.parse(updates.name);
  }
  const updated = await updateIngredientLocal(uid, ingredientId, updates);
  syncCoordinator.scheduleFlush(250);
  return updated;
}

export async function removeIngredient(uid: string, ingredientId: string): Promise<void> {
  await deleteIngredientLocal(uid, ingredientId);
  syncCoordinator.scheduleFlush(250);
}

export async function checkIngredientUsage(uid: string, ingredientId: string): Promise<boolean> {
  return isIngredientUsedInTransactions(uid, ingredientId);
}
