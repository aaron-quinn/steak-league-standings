import { getResultWeeks } from './weekly-results.js';
import { hasScore, matchupsOf, teamsOf } from '../utils/mfl-weeks.js';
import sortTeamList from '../utils/sort-team-list.js';

export default async function getStandings({ season, leagueID, prefix = '' }) {
  try {
    const weeks = await getResultWeeks({ season, leagueID });

    const standings = {};
    weeks.forEach((week) => {
      // Add to running tally of points for
      teamsOf(week).forEach((team) => {
        const id = `${prefix}${team.id}`;
        standings[id] ??= { points: 0, wins: 0, losses: 0, ties: 0 };
        standings[id].points += Number(team.score || 0);
      });

      // Only count wins/losses/ties for regular season games once played: MFL
      // marks every unplayed game as a tie
      matchupsOf(week)
        .filter(
          (matchup) =>
            matchup.regularSeason === '1' && matchup.franchise.some(hasScore),
        )
        .flatMap((matchup) => matchup.franchise)
        .forEach((team) => {
          const record = standings[`${prefix}${team.id}`];
          record.wins += team.result == 'W' ? 1 : 0;
          record.losses += team.result == 'L' ? 1 : 0;
          record.ties += team.result == 'T' ? 1 : 0;
        });
    });

    return { standings: sortTeamList(standings, 'points') };
  } catch (error) {
    return { error };
  }
}
