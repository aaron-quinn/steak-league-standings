import getLiveScores from '../api/live-scores.js';
import { getResultWeeks } from '../api/weekly-results.js';
import getDefaults from '../utils/get-defaults.js';
import { latestPlayedWeek } from '../utils/mfl-weeks.js';
import { lastWeekOf } from '../utils/season-cache.js';

// The week being played or up next (the season's last week once it is over),
// and the latest finished one, which the official standings count through
export default async function getWeek(c) {
  const { season: defaultSeason, leagues } = getDefaults();
  const season = c.req.param('year') || defaultSeason;
  // Just use the first league to get the week
  const league = leagues[0];

  const unavailable = (error) => {
    console.error(`Unable to determine the week for ${season}`, error);
    return c.json(
      {
        statusCode: 503,
        error: 'Service Unavailable',
        message: `Unable to determine the current week for the ${season} season.`,
      },
      503,
    );
  };

  let latestPlayed;
  try {
    latestPlayed = latestPlayedWeek(
      await getResultWeeks({ season, leagueID: league.id }),
    );
  } catch (error) {
    // A failed request must not look like a season that has not started yet,
    // or a rate limited call would report week 1 mid-season.
    return unavailable(error);
  }

  if (latestPlayed > 0) {
    return c.json({
      week: Math.min(latestPlayed + 1, lastWeekOf(season)),
      latestPlayed,
    });
  }

  // Otherwise fall back to MFL's week
  const {
    week: liveWeek,
    error: liveError,
    unavailable: liveUnavailable,
  } = await getLiveScores({
    season,
    leagueID: league.id,
    prefix: `${league.name}`,
  });

  if (liveError) {
    return unavailable(liveError);
  }

  // No results and no live scoring means the season has not started yet,
  // so the upcoming week is week 1.
  return c.json({
    week: liveUnavailable ? 1 : Number(liveWeek) || 1,
    latestPlayed,
  });
}
