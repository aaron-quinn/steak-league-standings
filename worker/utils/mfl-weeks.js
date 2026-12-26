// How to read a week of MFL's weeklyResults or liveScoring exports. Both hold
// that week's `matchup`s, plus a `franchise` for each team without one.
// worker/source-rules.test.js keeps other files from reading them by hand.

// MFL returns a single object rather than a one-item array
export const asList = (value) =>
  Array.isArray(value) ? value : value ? [value] : [];

// The week's head-to-head matchups, each with its teams as a list
export const matchupsOf = (week) =>
  asList(week.matchup).map((matchup) => ({
    ...matchup,
    franchise: asList(matchup.franchise),
  }));

// The teams without a matchup that week
export const byesOf = (week) => asList(week.franchise);

// Every team in the week, once each. MFL can put a team in two playoff games
// in one week (LA's 2024 week 15), listing the same score twice.
export function teamsOf(week) {
  const teams = new Map();
  [
    ...matchupsOf(week).flatMap((matchup) => matchup.franchise),
    ...byesOf(week),
  ].forEach((team) => {
    if (!teams.has(team.id)) teams.set(team.id, team);
  });
  return [...teams.values()];
}

// MFL lists the schedule before it is played, marking every game a tie. Only
// a team that has played carries a score.
export const hasScore = (team) =>
  team.score !== undefined && team.score !== '';

export const hasBeenPlayed = (week) => teamsOf(week).some(hasScore);

// The latest finished week, or 0 before the first. The last week listed won't
// do: from week 15 MFL lists every week to 18, played or not. Nor will teams'
// games played, which stop at the end of the regular season. MFL adds a week's
// scores to weeklyResults once it is over, so a week in progress doesn't count.
export const latestPlayedWeek = (weeklyResults) =>
  Math.max(
    0,
    ...weeklyResults.filter(hasBeenPlayed).map((week) => Number(week.week)),
  );
