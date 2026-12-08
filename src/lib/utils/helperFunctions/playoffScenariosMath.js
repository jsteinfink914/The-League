// Pure playoff-scenario math — no fetches, no stores — so it can be unit
// tested directly (same split as recordAnatomyMath.js).
//
// Model: enumerate every win/loss combination of the remaining
// regular-season games (2^games, capped). Points-for is FROZEN at current
// totals — the remaining games haven't been scored yet — except that a
// record tie decided by a PF gap of pfSwing or less is flagged as
// points-dependent: pfPath for a team kept out by such a tie (a normal
// week's scoring can swing a gap that small), pfRisk for a team let in
// by one. Statuses are computed on the frozen model; the flags carry the
// points caveat.

// Seed order: division winners first (each division's best by record,
// then PF), the winners sorted by record/PF into the top seeds, then the
// best remaining teams by record/PF until the field is full.
export const computeOrder = (teams) => {
    const byRecord = (a, b) => (b.w - a.w) || (b.pf - a.pf);
    const divisions = [...new Set(teams.map((t) => t.div))].sort((a, b) => a - b);
    const divWinners = divisions.map((d) => teams.filter((t) => t.div === d).sort(byRecord)[0]);
    const rest = teams.filter((t) => !divWinners.includes(t)).sort(byRecord);
    return [...divWinners.sort(byRecord), ...rest];
};

export const computeSeeds = (teams, playoffTeams) => computeOrder(teams).slice(0, playoffTeams).map((t) => t.rid);

// teams: [{ rid, name, div, w, l, pf }] — current standings.
// games: [{ week, a, b }] — remaining games (rids), in chronological order.
// fixed: { gameIndex: winnerRid } — constrain games (scenario explorer).
export const enumerateScenarios = (teams, games, { playoffTeams = 8, pfSwing = 60, fixed = {} } = {}) => {
    const teamIdx = new Map(teams.map((t, i) => [t.rid, i]));
    const freeIdx = games.map((g, i) => i).filter((i) => !(i in fixed));
    if (freeIdx.length > 17) return { tooEarly: true, totalCombos: 2 ** freeIdx.length };
    const totalCombos = 2 ** freeIdx.length;

    // Per-combo records, post-processed below: winner bitmask over games,
    // final wins per team, seed per team (0 = out), division-winner flags.
    const comboWinners = new Int32Array(totalCombos);
    const comboWins = new Uint8Array(totalCombos * teams.length);
    const comboSeed = new Uint8Array(totalCombos * teams.length);
    const comboPos = new Uint8Array(totalCombos * teams.length);
    const comboDivWin = new Uint8Array(totalCombos * teams.length);
    const divisions = [...new Set(teams.map((t) => t.div))].sort((a, b) => a - b);
    const baseWins = teams.map((t) => t.w);
    const winnerOf = (mask, gi) => {
        if (gi in fixed) return fixed[gi];
        const bit = freeIdx.indexOf(gi);
        return (mask >> bit) & 1 ? games[gi].b : games[gi].a;
    };

    for (let mask = 0; mask < totalCombos; mask++) {
        const wins = baseWins.slice();
        let wMask = 0;
        games.forEach((g, gi) => {
            const w = winnerOf(mask, gi);
            if (w === g.b) wMask |= 1 << gi;
            wins[teamIdx.get(w)]++;
        });
        comboWinners[mask] = wMask;
        const after = teams.map((t, i) => ({ ...t, w: wins[i] }));
        const order = computeOrder(after);
        order.forEach((t, pos) => {
            comboPos[mask * teams.length + teamIdx.get(t.rid)] = pos;
            if (pos < playoffTeams) comboSeed[mask * teams.length + teamIdx.get(t.rid)] = pos + 1;
        });
        wins.forEach((w, i) => { comboWins[mask * teams.length + i] = w; });
        for (const d of divisions) {
            const top = after.filter((t) => t.div === d).sort((a, b) => (b.w - a.w) || (b.pf - a.pf))[0];
            comboDivWin[mask * teams.length + teamIdx.get(top.rid)] = 1;
        }
    }

    const nameOf = (rid) => teams[teamIdx.get(rid)].name;
    const rows = teams.map((t, ti) => {
        const row = {
            ...t,
            inCount: 0,
            seedCounts: {},
            winIn: 0, winN: 0, lossIn: 0, lossN: 0,
            pfPath: null, pfRisk: null,
            rooting: [],
            branchN: 0,
        };
        // This team's first remaining game decides its win/loss branch.
        const myGame = games.findIndex((g) => g.a === t.rid || g.b === t.rid);
        const iWonGame = (mask) => {
            if (myGame < 0) return null;
            const w = (comboWinners[mask] >> myGame) & 1 ? games[myGame].b : games[myGame].a;
            return w === t.rid;
        };
        for (let mask = 0; mask < totalCombos; mask++) {
            const seed = comboSeed[mask * teams.length + ti];
            if (seed > 0) { row.inCount++; row.seedCounts[seed] = (row.seedCounts[seed] || 0) + 1; }
            const won = iWonGame(mask);
            if (won === true) { row.winN++; if (seed > 0) row.winIn++; }
            if (won === false) { row.lossN++; if (seed > 0) row.lossIn++; }
        }
        // Points-dependence: only the two teams directly across the
        // cut line can be separated by points — the last team in and the
        // first team out. If they finish record-tied and PF (within the
        // same pool: same division, or neither a division winner — a
        // division winner from another division holds its slot
        // regardless of points) is what separates them, and the gap is
        // within a normal week's swing, flag it: pfPath for the team
        // kept out, pfRisk for the team let in.
        for (let mask = 0; mask < totalCombos; mask++) {
            const myPos = comboPos[mask * teams.length + ti];
            if (myPos !== playoffTeams - 1 && myPos !== playoffTeams) continue;
            const rivalPos = myPos === playoffTeams - 1 ? playoffTeams : playoffTeams - 1;
            let oi = -1;
            for (let k = 0; k < teams.length; k++) {
                if (comboPos[mask * teams.length + k] === rivalPos) { oi = k; break; }
            }
            if (oi < 0) continue;
            if (comboWins[mask * teams.length + oi] !== comboWins[mask * teams.length + ti]) continue;
            const myDivWin = comboDivWin[mask * teams.length + ti] === 1;
            const oDivWin = comboDivWin[mask * teams.length + oi] === 1;
            if (teams[oi].div !== t.div && myDivWin !== oDivWin) continue;
            const other = teams[oi];
            if (myPos === playoffTeams && t.pf < other.pf) {
                const gap = other.pf - t.pf;
                if (gap <= pfSwing) {
                    // Record the ending: the win/loss conditions of the
                    // points path are whatever is common to all of them.
                    (row._fires ||= []).push({ rivalRid: other.rid, gap, winners: comboWinners[mask] });
                    if (!row.pfPath || gap < row.pfPath.gap) {
                        row.pfPath = { rival: other.name, rivalRid: other.rid, gap: Math.round(gap * 100) / 100 };
                    }
                }
            }
            if (myPos === playoffTeams - 1 && t.pf > other.pf) {
                const gap = t.pf - other.pf;
                if (gap <= pfSwing && (!row.pfRisk || gap < row.pfRisk.gap)) {
                    row.pfRisk = { rival: other.name, rivalRid: other.rid, gap: Math.round(gap * 100) / 100 };
                }
            }
        }
        // The points path's win/loss conditions: across every ending
        // where this team sits first-out, record-tied with the flagged
        // rival across the line, a game whose winner never changes is a
        // requirement ("Z must beat Mctombs"); games that go both ways
        // are not.
        if (row.pfPath) {
            const fires = (row._fires || []).filter((f) => f.rivalRid === row.pfPath.rivalRid);
            row.pfPath.conditions = games.map((g, gi) => {
                const winners = new Set(fires.map((f) => ((f.winners >> gi) & 1 ? g.b : g.a)));
                if (winners.size !== 1) return null;
                const winnerRid = [...winners][0];
                return {
                    week: g.week,
                    winnerRid,
                    winnerName: nameOf(winnerRid),
                    loserName: nameOf(g.a === winnerRid ? g.b : g.a),
                };
            }).filter(Boolean);
            // Own game first (stable sort) — reads as "Win + …" like
            // Sleeper's rows, with the help listed after.
            row.pfPath.conditions.sort((a, b) =>
                (a.winnerName === t.name || a.loserName === t.name ? 0 : 1) -
                (b.winnerName === t.name || b.loserName === t.name ? 0 : 1));
        }
        delete row._fires;
        // Rooting guide: within the branch where this team LOSES its next
        // game (where help matters), how does each other game swing its
        // fate? Teams with no loss branch fall back to all endings.
        const inBranch = (mask) => (row.lossN > 0 ? iWonGame(mask) === false : true);
        row.branchN = 0;
        const counters = games.map(() => ({ aIn: 0, aN: 0, bIn: 0, bN: 0 }));
        for (let mask = 0; mask < totalCombos; mask++) {
            if (!inBranch(mask)) continue;
            row.branchN++;
            const isIn = comboSeed[mask * teams.length + ti] > 0;
            games.forEach((g, gi) => {
                if (g.a === t.rid || g.b === t.rid) return;
                const c = counters[gi];
                if ((comboWinners[mask] >> gi) & 1) { c.bN++; if (isIn) c.bIn++; }
                else { c.aN++; if (isIn) c.aIn++; }
            });
        }
        row.rooting = games.map((g, gi) => {
            const c = counters[gi];
            if (g.a === t.rid || g.b === t.rid || (c.aN === 0 && c.bN === 0)) return null;
            const aRate = c.aN ? c.aIn / c.aN : 0;
            const bRate = c.bN ? c.bIn / c.bN : 0;
            const rootForA = aRate >= bRate;
            return {
                gameIdx: gi,
                week: g.week,
                aRid: g.a, bRid: g.b, aName: nameOf(g.a), bName: nameOf(g.b),
                rootForRid: rootForA ? g.a : g.b,
                rootForName: rootForA ? nameOf(g.a) : nameOf(g.b),
                rootIn: rootForA ? c.aIn : c.bIn,
                rootN: rootForA ? c.aN : c.bN,
                otherIn: rootForA ? c.bIn : c.aIn,
                otherN: rootForA ? c.bN : c.aN,
                swing: Math.abs(aRate - bRate),
            };
        }).filter(Boolean).sort((x, y) => y.swing - x.swing);
        // Sleeper-style clinch rows: the simplest sufficient combinations
        // of results that put this team in, as OR rows ("Win",
        // "Loss + Coyne loss"). Per branch (own next game won/lost),
        // search conjunctions over the branch's decisive games — games
        // whose winner changes this team's fate — smallest first,
        // keeping only minimal sufficient sets. Only generated when the
        // ending count keeps the search cheap; otherwise the page falls
        // back to branch counts and the rooting guide.
        row.clinchRows = null;
        if (totalCombos <= 4096 && myGame >= 0) {
            row.clinchRows = [];
            let capped = false;
            for (const wantWin of [true, false]) {
                const branch = [];
                for (let mask = 0; mask < totalCombos; mask++) if (iWonGame(mask) === wantWin) branch.push(mask);
                if (!branch.length) continue;
                const inFlags = branch.map((mask) => comboSeed[mask * teams.length + ti] > 0);
                const inCount = inFlags.reduce((s, f) => s + (f ? 1 : 0), 0);
                const selfTerm = { self: wantWin ? 'win' : 'loss' };
                if (inCount === 0) continue;
                if (inCount === branch.length) { row.clinchRows.push({ terms: [selfTerm] }); continue; }
                const decisive = [];
                games.forEach((g, gi) => {
                    if (gi === myGame) return;
                    let aIn = 0, aN = 0, bIn = 0, bN = 0;
                    branch.forEach((mask, k) => {
                        if ((comboWinners[mask] >> gi) & 1) { bN++; if (inFlags[k]) bIn++; }
                        else { aN++; if (inFlags[k]) aIn++; }
                    });
                    const aRate = aN ? aIn / aN : 0;
                    const bRate = bN ? bIn / bN : 0;
                    if (aRate !== bRate) decisive.push(gi);
                });
                const found = [];
                if (decisive.length && decisive.length <= 6) {
                    const winnerIn = (mask, gi) => ((comboWinners[mask] >> gi) & 1 ? games[gi].b : games[gi].a);
                    const sufficient = (lits) => branch.every((mask, k) =>
                        !lits.every(([gi, rid]) => winnerIn(mask, gi) === rid) || inFlags[k]);
                    const isSuperset = (lits) => found.some((f) =>
                        f.lits.every(([gi, rid]) => lits.some(([g2, r2]) => g2 === gi && r2 === rid)));
                    const combosOf = function* (arr, size, start = 0, acc = []) {
                        if (acc.length === size) { yield acc; return; }
                        for (let i = start; i < arr.length; i++) yield* combosOf(arr, size, i + 1, [...acc, arr[i]]);
                    };
                    for (let size = 1; size <= 3 && found.length < 4; size++) {
                        for (const gameSet of combosOf(decisive, size)) {
                            if (found.length >= 4) break;
                            for (let bits = 0; bits < 2 ** size; bits++) {
                                const lits = gameSet.map((gi, k) => [gi, (bits >> k) & 1 ? games[gi].b : games[gi].a]);
                                if (isSuperset(lits) || !sufficient(lits)) continue;
                                found.push({ lits });
                            }
                        }
                    }
                }
                if (!found.length) {
                    row.clinchRows.push({ terms: [selfTerm], partial: { inCount, n: branch.length } });
                } else {
                    for (const f of found) {
                        row.clinchRows.push({
                            terms: [selfTerm, ...f.lits.map(([gi, rid]) => ({
                                gameIdx: gi,
                                winnerName: nameOf(rid),
                                loserName: nameOf(games[gi].a === rid ? games[gi].b : games[gi].a),
                            }))],
                        });
                    }
                }
                if (row.clinchRows.length >= 6) { capped = true; row.clinchRows = row.clinchRows.slice(0, 6); break; }
            }
            if (capped) row.clinchRowsMore = true;
        }
        row.status = row.inCount === totalCombos ? 'clinched'
            : row.inCount === 0 ? (row.pfPath ? 'out-pf' : 'eliminated')
            : 'alive';
        row.seeds = Object.keys(row.seedCounts).map(Number).sort((a, b) => a - b);
        return row;
    });

    const bestSeed = (r) => (r.seeds.length ? r.seeds[0] : 99);
    rows.sort((a, b) => (b.inCount - a.inCount) || (bestSeed(a) - bestSeed(b)) || (b.pf - a.pf));
    return { tooEarly: false, totalCombos, rows };
};
