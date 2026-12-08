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

test('enumerate: too many remaining games is reported, not computed', () => {
    const teams = [
        { rid: 1, name: 'A', div: 1, w: 0, l: 0, pf: 0 },
        { rid: 2, name: 'B', div: 1, w: 0, l: 0, pf: 0 },
    ];
    const games = Array.from({ length: 18 }, () => ({ week: 13, a: 1, b: 2 }));
    const result = enumerateScenarios(teams, games, { playoffTeams: 2 });
    assert.equal(result.tooEarly, true);
});
