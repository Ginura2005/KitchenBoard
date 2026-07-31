/** Port of src/utils/search.ts */

function fuzzyIncludes(haystack, needle) {
  if (needle.length < 3) return false;
  let i = 0;
  for (const ch of haystack) {
    if (ch === needle[i]) i++;
    if (i === needle.length) return true;
  }
  return false;
}

/**
 * Token-based fuzzy search: every word in the query must loosely match
 * somewhere in the recipe's searchable text.
 */
export function searchRecipes(recipes, users, query) {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return recipes;

  return recipes.filter((recipe) => {
    const author = users[recipe.authorId];
    const haystack = [
      recipe.title,
      recipe.description,
      recipe.category,
      recipe.cuisine,
      ...recipe.tags,
      ...recipe.ingredients,
      author?.name ?? "",
      author?.handle ?? "",
    ]
      .join(" ")
      .toLowerCase();

    return tokens.every(
      (token) => haystack.includes(token) || fuzzyIncludes(haystack, token),
    );
  });
}
