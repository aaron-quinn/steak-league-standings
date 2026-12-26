interface PlayerInfo {
  mflPlayerID: number;
  name: string;
  firstName: string;
  lastName: string;
  position: string;
  team: string;
  score: string;
  isStarter: boolean;
  isCompleted?: boolean;
  inProgress?: boolean;
  gameStatus: 'yet-to-play' | 'in-progress' | 'completed' | 'unknown';
  gameInfo: {
    kickoff: number;
    isHome: boolean;
    gameSecondsRemaining: number;
    hasPossession: boolean;
    inRedZone: boolean;
    score: string;
    shortDownText?: string;
    quarter?: string;
    quarterTime?: string;
    opponentTeam: string;
    opponentDisplay: string;
  };
}

type TeamMatchup = {
  franchiseID: string;
  // The week in progress, which these scores are for
  week?: number;
  score: string;
  yetToPlay: number;
  inProgress: number;
  completed: number;
  players: PlayerInfo[];
};

export type { PlayerInfo };
export default TeamMatchup;
