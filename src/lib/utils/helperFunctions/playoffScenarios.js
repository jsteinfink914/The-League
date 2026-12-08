import { getLeagueData } from './leagueData';
import { getLeagueRosters } from './leagueRosters';
import { getNflState } from './nflState';
import { fetchWithRetry } from './request';
import { get } from 'svelte/store';
import { playoffScenarios } from '$lib/stores';
import { managers as managerList, leagueID } from '$lib/utils/leagueInfo';
import { computeSeeds, enumerateScenarios } from './playoffScenariosMath';

// Managers are keyed by Sleeper user ID (leagueInfo), NOT display name —
// same convention as playoffHistory.js.
const nameByManagerID = new Map(managerList.map((m) => [m.managerID, m.name]));

// Playoff scenarios for the remaining regular season: enumerate every
// win/loss ending and work out who is in, who is out, and what each team
// needs. States: 'open' (endings enumerated), 'tooEarly' (more than 17
// games remain — the ending count explodes), 'final' (regular season
// over; the seeds are the seeds).
export const getPlayoffScenarios = async () => {
    const stored = get(playoffScenarios);
    if (stored && stored.state) {
        return stored;
    }
    const [leagueData, rostersData, nfl] = await Promise.all([
        getLeagueData(),
        getLeagueRosters(),
        getNflState(),
    ]);
    if (!leagueData || !rostersData) {
        throw new Error('Failed to fetch league data for playoff scenarios');
    }
    const playoffWeekStart = leagueData.settings.playoff_week_start;
    const playoffTeams = leagueData.settings.playoff_teams || 8;
    const teams = Object.values(rostersData.rosters).map((r) => ({
        rid: r.roster_id,
        name: nameByManagerID.get(r.owner_id) || `Team ${r.roster_id}`,
        div: r.settings.division,
        w: r.settings.wins,
        l: r.settings.losses,
        pf: r.settings.fpts + (r.settings.fpts_decimal || 0) / 100,
    }));

    let games = [];
    if (leagueData.status !== 'complete') {
        const weeks = [];
        for (let w = nfl.week; w < playoffWeekStart; w++) weeks.push(w);
        const perWeek = await Promise.all(weeks.map(async (week) => {
            const res = await fetchWithRetry(`https://api.sleeper.app/v1/league/${leagueID}/matchups/${week}`);
            const data = await res.json();
            const byMatch = new Map();
            for (const m of data) {
                if (m.matchup_id == null) continue;
                if (!byMatch.has(m.matchup_id)) byMatch.set(m.matchup_id, []);
                byMatch.get(m.matchup_id).push(m.roster_id);
            }
            return [...byMatch.values()]
                .filter((g) => g.length === 2)
                .map(([a, b]) => ({ week, a, b }));
        }));
        games = perWeek.flat();
    }

    let data;
    if (!games.length) {
        const seeds = computeSeeds(teams, playoffTeams);
        data = {
            state: 'final',
            playoffWeekStart,
            playoffTeams,
            games: [],
            totalCombos: 0,
            seeds,
            rows: teams
                .map((t) => ({ ...t, seed: seeds.indexOf(t.rid) + 1 || null }))
                .sort((a, b) => (a.seed || 99) - (b.seed || 99) || b.pf - a.pf),
        };
    } else if (games.length > 17) {
        data = { state: 'tooEarly', playoffWeekStart, playoffTeams, games, totalCombos: 2 ** games.length, rows: [] };
    } else {
        const result = enumerateScenarios(teams, games, { playoffTeams });
        data = { state: 'open', week: nfl.week, playoffWeekStart, playoffTeams, games, ...result };
    }
    playoffScenarios.update(() => data);
    return data;
};
