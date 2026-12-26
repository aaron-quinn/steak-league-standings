import axios from 'axios';
import type { StandingsData } from '../types/StandingsData';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-type': 'application/json',
  },
});

export async function getStandings(url: string): Promise<StandingsData> {
  const { data } = await api.get<StandingsData>(url);
  return data;
}

interface Week {
  // The week being played or up next; the season's last once it is over
  week: number;
  // The latest finished week, 0 before the first
  latestPlayed: number;
}

export async function getWeek(year: number): Promise<Week> {
  const { data } = await api.get<Week>(`/week/${year}`);
  return data;
}

export default {
  getData: getStandings,
};
