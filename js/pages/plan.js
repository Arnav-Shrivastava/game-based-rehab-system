/** Games chosen for this visit. Kept only until the browser tab closes. */
const KEY = 'cognicare_plan';
export const setPlan = ids => sessionStorage.setItem(KEY, JSON.stringify(ids));
export const clearPlan = () => sessionStorage.removeItem(KEY);
export function nextInPlan(id) {
  let ids;
  try { ids = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { ids = []; }
  const i = ids.indexOf(id);
  return i >= 0 ? ids[i + 1] ?? null : null;
}
