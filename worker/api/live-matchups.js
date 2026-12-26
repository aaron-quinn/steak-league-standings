import getSchedule from './get-schedule.js';
import getData from './get-data.js';
import { getLiveScoringPlayers } from './players.js';
import { isWeekOver } from './weekly-results.js';
import convertTeamCode from '../utils/convert-team-code.js';
import { byesOf, matchupsOf, teamsOf } from '../utils/mfl-weeks.js';

const LIVE_SCORES_CACHE_SECONDS = 30;

// The week in progress. A finished week MFL is still serving comes back with
// no matchups, so the last week's scores never show as this week's.
export default async function getLiveMatchups({
  season,
  leagueID,
  prefix = '',
}) {
  try {
    // Get the live scores from the MFL API
    const liveScoresURL = `/${season}/export?TYPE=liveScoring&L=${leagueID}&DETAILS=1&JSON=1`;

    const liveScoresResponse = await getData(liveScoresURL, {
      cacheSeconds: LIVE_SCORES_CACHE_SECONDS,
    });

    // MFL returns an error object instead of liveScoring in the offseason
    // ("Live scoring not available until the season starts").
    if (!liveScoresResponse.liveScoring) {
      return {
        week: null,
        matchups: [],
        unavailable:
          liveScoresResponse.error?.$t || 'Live scoring is not available yet',
      };
    }

    const { liveScoring } = liveScoresResponse;
    const { week } = liveScoring;

    if (await isWeekOver({ season, leagueID, week })) {
      return { week, matchups: [] };
    }

    const scheduleURL = `/apis/site/v2/sports/football/nfl/scoreboard?week=${week}`;
    const [scheduleResponse, playerMap] = await Promise.all([
      getSchedule(scheduleURL, { cacheSeconds: LIVE_SCORES_CACHE_SECONDS }),
      getLiveScoringPlayers({ season, liveScoring }),
    ]);

    const teamSchedule = {};
    if (scheduleResponse.events) {
      scheduleResponse.events.forEach((matchup) => {
        const kickoff = Math.floor(Date.parse(matchup.date) / 1000);
        const quarterNumber = parseInt(matchup.status.period, 10);
        const quarterSecondsRemaining = parseInt(matchup.status.clock, 10);
        const gameSecondsRemaining =
          (4 - quarterNumber) * 900 + quarterSecondsRemaining;

        const gameSituation = matchup.competitions[0].situation;
        const inRedZone = gameSituation?.isRedZone;
        const possessionTeamID = gameSituation?.possession;
        const shortDownText = gameSituation?.downDistanceText;

        matchup.competitions[0].competitors.forEach((t, idx) => {
          const opponent = matchup.competitions[0].competitors[1 - idx];

          teamSchedule[convertTeamCode(t.team.abbreviation)] = {
            kickoff,
            gameSecondsRemaining,
            isHome: t.homeAway == 'home',
            score: t.score + '-' + opponent.score,
            hasPossession: t.id == possessionTeamID,
            inRedZone: t.id == possessionTeamID ? inRedZone : false,
            shortDownText: t.id == possessionTeamID ? shortDownText : null,
            opponentTeam: convertTeamCode(opponent.team.abbreviation),
          };
        });
      });
    }

    const liveScores = {};

    const processFranchise = (team) => {
      const { id, score, players: teamPlayersData } = team;
      const teamPlayers = teamPlayersData?.player;

      let yetToPlay = 0;
      let inProgress = 0;
      let completed = 0;
      let benched = 0;
      const players = [];

      const playersList = Array.isArray(teamPlayers)
        ? teamPlayers
        : teamPlayers
        ? [teamPlayers]
        : [];

      playersList.forEach((player) => {
        const remaining = parseInt(player.gameSecondsRemaining, 10);
        const mflPlayer = playerMap.get(player.id);
        const playerInfo = mflPlayer
          ? {
              name: mflPlayer.name,
              firstName: mflPlayer.firstName,
              lastName: mflPlayer.lastName,
              position: mflPlayer.position,
              team: mflPlayer.team,
            }
          : {
              name: player.id,
              position: '',
            };

        let gameInfo = null;
        if (playerInfo.team && teamSchedule[playerInfo.team]) {
          gameInfo = teamSchedule[playerInfo.team];
          gameInfo = {
            ...gameInfo,
            opponentDisplay: gameInfo.isHome
              ? `vs ${gameInfo.opponentTeam}`
              : `@ ${gameInfo.opponentTeam}`,
          };
        }

        let gameStatus = 'unknown';
        if (player.status === 'starter') {
          if (remaining === 3600) {
            yetToPlay++;
            gameStatus = 'yet-to-play';
          } else if (remaining > 0) {
            inProgress++;
            gameStatus = 'in-progress';
          } else {
            completed++;
            gameStatus = 'completed';
          }
        } else if (player.status === 'nonstarter') {
          if (remaining === 3600) {
            gameStatus = 'yet-to-play';
          } else if (remaining > 0) {
            gameStatus = 'in-progress';
          } else {
            gameStatus = 'completed';
          }
          benched++;
        }

        const playerResult = {
          mflPlayerID: player.id,
          ...playerInfo,
          score: player.score,
          isStarter: player.status === 'starter',
          gameStatus,
          gameInfo,
        };

        players.push(playerResult);
      });

      liveScores[`${prefix}${id}`] = {
        week: parseInt(week, 10),
        score,
        yetToPlay,
        inProgress,
        completed,
        players,
      };
    };

    teamsOf(liveScoring).forEach(processFranchise);

    // Each matchup's teams, then each team without one on its own
    const matchups = [
      ...matchupsOf(liveScoring).map((matchup) => matchup.franchise),
      ...byesOf(liveScoring).map((team) => [team]),
    ].map((teams) =>
      teams.map(({ id }) => ({
        franchiseID: `${prefix}${id}`,
        ...liveScores[`${prefix}${id}`],
      })),
    );

    return { week, matchups };
  } catch (error) {
    return { error };
  }
}
