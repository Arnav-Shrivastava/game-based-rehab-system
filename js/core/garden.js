/**
 * The patient's garden: something grows each time they take part. Pure functions.
 * Design rules (choices made for this project, not tested with patients):
 *  - A session counts for showing up, not for how well it went. There is no score here.
 *  - A session stopped early still counts if it lasted a little while, so nobody is pushed to carry on through pain to earn a plant.
 *  - Nothing ever wilts or is taken away, and there is no streak to break.
 */

export const MIN_SECONDS = 20; // shorter than this and nothing really happened (design choice)

/** Each kind of game grows its own plants, so a mixed week gives a mixed garden. */
const KINDS = {
  arm: ['daisy', 'tulip', 'sunflower'], balance: ['fern', 'sapling'], mind: ['bluebell', 'lavender'],
  daily: ['mushroom', 'daisy'], assess: ['sapling', 'sunflower'],
};
export const UNLOCKS = [[5, 'pond', 'a pond'], [10, 'bench', 'a bench'], [18, 'birdhouse', 'a birdhouse'], [28, 'swing', 'a swing'], [40, 'bigtree', 'a great tree']];

export const takesPart = s => s.schemaVersion >= 2 && (s.completed !== false || (s.completionTime || 0) >= MIN_SECONDS);

const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * sessions: one patient's sessions. groupOf(gameType) gives the game's group.
 * Returns { plants: [{ type, date }], places: [names unlocked], next: { left, label } | null, week: [{ date, count }] (last 7 days, oldest first), daysThisWeek }.
 */
export function garden(sessions, groupOf, now = new Date()) {
  const counted = sessions.filter(takesPart);
  const seen = {};
  const plants = counted.map(s => {
    const group = KINDS[groupOf(s.gameType)] ? groupOf(s.gameType) : 'arm';
    const n = seen[group] = (seen[group] || 0) + 1;
    return { type: KINDS[group][(n - 1) % KINDS[group].length], date: s.date };
  });
  const places = UNLOCKS.filter(([at]) => plants.length >= at).map(([, id]) => id);
  const coming = UNLOCKS.find(([at]) => plants.length < at);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    return { date: d, count: counted.filter(s => dayKey(new Date(s.date)) === dayKey(d)).length };
  });
  return { plants, places, next: coming ? { left: coming[0] - plants.length, label: coming[2] } : null, week, daysThisWeek: week.filter(x => x.count).length };
}
