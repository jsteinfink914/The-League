import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSeeds, enumerateScenarios } from '../src/lib/utils/helperFunctions/playoffScenariosMath.js';

// Fixtures are hand-computed. Teams carry the loader's shape:
// { rid, name, div, w, l, pf }.

test('computeSeeds: division winners take the top seeds, PF breaks record ties', () => {
    const teams = [
        { rid: 1, name: 'A1', div: 1, w: 8, l: 5, pf: 100 },
        { rid: 2, name: 'A2', div: 1, w: 8, l: 5, pf: 120 }, // wins Div 1 on PF
        { rid: 3, name: 'B1', div: 2, w: 9, l: 4, pf: 90 },  // Div 2 winner, best record
        { rid: 4, name: 'B2', div: 2, w: 7, l: 6, pf: 200 }, // best PF, worst record of the four
    ];
    // Winners sorted by record: B1 (9-4), A2 (8-5). Then the rest by
    // record: A1 (8-5) before B2 (7-6) despite B2's PF.
    assert.deepEqual(computeSeeds(teams, 4), [3, 2, 1, 4]);
    assert.deepEqual(computeSeeds(teams, 2), [3, 2]);
});

const tinyLeague = (t2pf) => ({
    teams: [
        { rid: 1, name: 'T1', div: 1, w: 5, l: 0, pf: 500 },
        { rid: 2, name: 'T2', div: 1, w: 4, l: 1, pf: t2pf },
        { rid: 3, name: 'T3', div: 2, w: 5, l: 0, pf: 300 },
        { rid: 4, name: 'T4', div: 2, w: 0, l: 5, pf: 100 },
    ],
    games: [
        { week: 14, a: 1, b: 2 },
        { week: 14, a: 3, b: 4 },
    ],
});

test('enumerate: two division winners only, branches counted per team', () => {
    const { teams, games } = tinyLeague(400);
    const { totalCombos, rows } = enumerateScenarios(teams, games, { playoffTeams: 2 });
    assert.equal(totalCombos, 4);
    const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
    // T1 wins its division in every ending (even losing to T2, its PF
    // holds), T3 wins Div 2 in every ending.
    assert.equal(byName.T1.inCount, 4);
    assert.equal(byName.T1.status, 'clinched');
    assert.equal(byName.T1.winIn, 2);
    assert.equal(byName.T1.winN, 2);
    assert.equal(byName.T1.lossIn, 2);
    assert.equal(byName.T1.lossN, 2);
    assert.equal(byName.T3.inCount, 4);
    assert.equal(byName.T2.inCount, 0);
    assert.equal(byName.T2.status, 'eliminated');
    assert.equal(byName.T2.pfPath, null); // 100 PF behind T1 — no swing saves him
    assert.equal(byName.T4.inCount, 0);
});

test('enumerate: a record tie inside the PF swing flags the points path', () => {
    const { teams, games } = tinyLeague(450); // T2 now 50 PF behind T1
    const { rows } = enumerateScenarios(teams, games, { playoffTeams: 2 });
    const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
    assert.equal(byName.T2.inCount, 0);
    assert.equal(byName.T2.status, 'out-pf');
    assert.equal(byName.T2.pfPath.rival, 'T1');
    assert.equal(byName.T2.pfPath.gap, 50);
    // The mirror image: T1 is in, but only 50 PF clear of T2 in the tie.
    assert.equal(byName.T1.pfRisk.rival, 'T2');
    assert.equal(byName.T1.pfRisk.gap, 50);
});

// The Jake-shaped case: A (6-7) loses its finale and needs exactly one
// other game to go its way; a second game is pure noise.
const bubbleLeague = () => ({
    teams: [
        { rid: 1, name: 'A', div: 1, w: 6, l: 7, pf: 1500 },
        { rid: 2, name: 'B', div: 1, w: 6, l: 7, pf: 1300 },
        { rid: 3, name: 'C', div: 1, w: 3, l: 10, pf: 900 },
        { rid: 4, name: 'D', div: 2, w: 10, l: 3, pf: 1600 },
        { rid: 5, name: 'E', div: 2, w: 9, l: 4, pf: 1400 },
        { rid: 6, name: 'F', div: 2, w: 5, l: 8, pf: 1000 },
    ],
    games: [
        { week: 14, a: 1, b: 4 }, // A vs D
        { week: 14, a: 2, b: 5 }, // B vs E
        { week: 14, a: 3, b: 6 }, // C vs F
    ],
});

test('enumerate: rooting guide isolates the one game that matters', () => {
    const { teams, games } = bubbleLeague();
    const { totalCombos, rows } = enumerateScenarios(teams, games, { playoffTeams: 3 });
    assert.equal(totalCombos, 8);
    const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
    const a = byName.A;
    // A wins -> division winner on PF in all 4. A loses -> in only when
    // E beats B (B would otherwise take the division at 7-7).
    assert.equal(a.winIn, 4);
    assert.equal(a.lossIn, 2);
    assert.equal(a.lossN, 4);
    assert.equal(a.inCount, 6);
    assert.equal(a.branchN, 4);
    const be = a.rooting.find((g) => g.gameIdx === 1);
    assert.equal(be.rootForName, 'E');
    assert.equal(be.rootIn, 2);
    assert.equal(be.rootN, 2);
    assert.equal(be.otherIn, 0);
    assert.equal(be.swing, 1);
    const cf = a.rooting.find((g) => g.gameIdx === 2);
    assert.equal(cf.swing, 0);
    // D is the 1 seed in every ending.
    assert.deepEqual(byName.D.seeds, [1]);
    assert.equal(byName.D.status, 'clinched');
});

test('enumerate: points-path conditions are the results common to every flagged ending', () => {
    const { teams, games } = tinyLeague(450);
    const { rows } = enumerateScenarios(teams, games, { playoffTeams: 2 });
    const t2 = rows.find((r) => r.name === 'T2');
    // T2's flagged path lives in exactly one ending (T2 beats T1, T3
    // beats T4), so both results are requirements.
    assert.deepEqual(
        t2.pfPath.conditions.map((c) => `${c.winnerName} over ${c.loserName}`),
        ['T2 over T1', 'T3 over T4']
    );
});

test('enumerate: a points path that exists in several shapes requires no single result', () => {
    // X (6-7, 1400) chases Y (6-7, 1450) for the last wildcard. X is
    // first-out record-tied with Y both when both win and when both
    // lose, so the points path exists in two shapes and no one game is
    // a requirement.
    const teams = [
        { rid: 1, name: 'A1', div: 1, w: 9, l: 4, pf: 1600 },
        { rid: 2, name: 'X', div: 1, w: 6, l: 7, pf: 1400 },
        { rid: 3, name: 'A3', div: 1, w: 2, l: 11, pf: 900 },
        { rid: 4, name: 'B1', div: 2, w: 9, l: 4, pf: 1650 },
        { rid: 5, name: 'Y', div: 2, w: 6, l: 7, pf: 1450 },
        { rid: 6, name: 'B3', div: 2, w: 2, l: 11, pf: 850 },
    ];
    const games = [
        { week: 14, a: 2, b: 3 }, // X vs A3
        { week: 14, a: 5, b: 6 }, // Y vs B3
        { week: 14, a: 1, b: 4 }, // A1 vs B1 — irrelevant
    ];
    const { rows } = enumerateScenarios(teams, games, { playoffTeams: 3 });
    const x = rows.find((r) => r.name === 'X');
    // X still gets in outright in the both-win/lose-split endings (2/8),
    // so it is alive — but in the endings where it misses, it misses by
    // the points tie with Y, in two different shapes.
    assert.equal(x.status, 'alive');
    assert.equal(x.inCount, 2);
    assert.equal(x.pfPath.rival, 'Y');
    assert.equal(x.pfPath.gap, 50);
    assert.deepEqual(x.pfPath.conditions, []);
});

test('enumerate: fixed picks (explorer) constrain the endings', () => {
    const { teams, games } = bubbleLeague();
    // A loses to D, E beats B: only C vs F remains open.
    const narrowed = enumerateScenarios(teams, games, { playoffTeams: 3, fixed: { 0: 4, 1: 5 } });
    assert.equal(narrowed.totalCombos, 2);
    const aN = narrowed.rows.find((r) => r.name === 'A');
    assert.equal(aN.inCount, 2);
    // Every game picked: exactly one ending, exact seeds.
    const exact = enumerateScenarios(teams, games, { playoffTeams: 3, fixed: { 0: 4, 1: 5, 2: 6 } });
    assert.equal(exact.totalCombos, 1);
    const byName = Object.fromEntries(exact.rows.map((r) => [r.name, r]));
    assert.deepEqual(byName.D.seedCounts, { 1: 1 });
    assert.deepEqual(byName.A.seedCounts, { 2: 1 }); // division winner on PF over B
    assert.deepEqual(byName.E.seedCounts, { 3: 1 }); // wildcard at 10-4
});

const rowText = (rows, name) => rows.find((r) => r.name === name).clinchRows
    .map((row) => row.terms.map((t) => (t.self ? (t.self === 'win' ? 'Win' : 'Loss') : `${t.loserName} loss`)).join(' + '));

test('clinch rows: bubble team needs its win, or a loss plus one result', () => {
    const { teams, games } = bubbleLeague();
    const { rows } = enumerateScenarios(teams, games, { playoffTeams: 3 });
    assert.deepEqual(rowText(rows, 'A'), ['Win', 'Loss + B loss']);
});

// C (7-6) loses its finale and is chased by P and Q, both of whom pass
// C on PF with a win. How many wildcard slots remain decides whether C
// needs one of them to lose (OR) or both (AND).
const chaseLeague = () => ({
    teams: [
        { rid: 1, name: 'D1', div: 1, w: 10, l: 3, pf: 1600 },
        { rid: 2, name: 'C', div: 1, w: 7, l: 6, pf: 1300 },
        { rid: 3, name: 'P', div: 1, w: 6, l: 7, pf: 1590 },
        { rid: 4, name: 'U', div: 1, w: 3, l: 10, pf: 900 },
        { rid: 5, name: 'D2', div: 2, w: 10, l: 3, pf: 1650 },
        { rid: 6, name: 'R', div: 2, w: 9, l: 4, pf: 1500 },
        { rid: 7, name: 'Q', div: 2, w: 6, l: 7, pf: 1450 },
        { rid: 8, name: 'V', div: 2, w: 3, l: 10, pf: 850 },
    ],
    games: [
        { week: 14, a: 2, b: 5 }, // C vs D2
        { week: 14, a: 3, b: 4 }, // P vs U
        { week: 14, a: 7, b: 8 }, // Q vs V
        { week: 14, a: 1, b: 6 }, // D1 vs R — no bearing on C
    ],
});

test('clinch rows: two open slots make it either/or', () => {
    const { teams, games } = chaseLeague();
    const { rows } = enumerateScenarios(teams, games, { playoffTeams: 5 });
    assert.deepEqual(rowText(rows, 'C'), ['Win', 'Loss + P loss', 'Loss + Q loss']);
});

test('clinch rows: one open slot makes it both/and', () => {
    const { teams, games } = chaseLeague();
    const { rows } = enumerateScenarios(teams, games, { playoffTeams: 4 });
    assert.deepEqual(rowText(rows, 'C'), ['Win', 'Loss + P loss + Q loss']);
});

test('enumerate: too many remaining games is reported, not computed', () => {
    const teams = [
        { rid: 1, name: 'A', div: 1, w: 0, l: 0, pf: 0 },
        { rid: 2, name: 'B', div: 1, w: 0, l: 0, pf: 0 },
    ];
    const games = Array.from({ length: 18 }, () => ({ week: 13, a: 1, b: 2 }));
    const result = enumerateScenarios(teams, games, { playoffTeams: 2 });
    assert.equal(result.tooEarly, true);
});
