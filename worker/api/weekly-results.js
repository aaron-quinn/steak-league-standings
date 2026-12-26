import getData from './get-data.js';
import {
  asList,
  hasBeenPlayed,
  latestPlayedWeek,
  teamsOf,
} from '../utils/mfl-weeks.js';
import { seasonDataSeconds } from '../utils/season-cache.js';

// Everything that reads the season's results shares one cached copy, so none
// may modify it
const fetchResults = ({ season, leagueID }) =>
  getData(
    `/${season}/export?TYPE=weeklyResults&L=${leagueID}&W=YTD&JSON=1`,
    { cacheSeconds: seasonDataSeconds(season, 60) },
  );

// MFL's results for each week of a league's season, played or not. Throws
// when MFL answers without any.
export async function getResultWeeks(league) {
  const response = await fetchResults(league);
  return asList(response.allWeeklyResults.weeklyResults);
}

// Whether the results already count the week MFL's live scoring is serving.
// MFL keeps serving a finished week until it moves on to the next one, by
// kickoff at the latest. If the results can't be read, show what MFL has.
export async function isWeekOver({ season, leagueID, week }) {
  try {
    const weeks = await getResultWeeks({ season, leagueID });
    return Number(week) <= latestPlayedWeek(weeks);
  } catch (error) {
    console.error('Unable to tell whether the live week is over', error);
    return false;
  }
}

// Every played week of a league's season, with each team's score and roster
export default async function getWeeklyResults({ season, leagueID, prefix }) {
  try {
    const response = await fetchResults({ season, leagueID });
    const results = asList(response.allWeeklyResults?.weeklyResults);

    // MFL lists the whole schedule up front
    const weeks = results.filter(hasBeenPlayed).map((result) => ({
      week: Number(result.week),
      teams: Object.fromEntries(
        teamsOf(result).map((team) => [
          `${prefix}${team.id}`,
          {
            score: Number(team.score || 0),
            players: asList(team.player).map((player) => ({
              id: player.id,
              score: Number(player.score || 0),
              starter: player.status === 'starter',
            })),
          },
        ]),
      ),
    }));

    return { weeks };
  } catch (error) {
    return { error };
  }
}
