import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highestInLossAndLowestInWin } from '../src/lib/utils/helperFunctions/matchupRecordsMath.js';

// home is the winner, away is the loser (processMatchups convention)
const game = (winnerID, winnerFpts, loserID, loserFpts, week = 1) => ({
	year: 2026,
	week,
	home: { rosterID: winnerID, fpts: winnerFpts },
	away: { rosterID: loserID, fpts: loserFpts },
	differential: winnerFpts - loserFpts,
});

test('highest in a loss ranks losing scores descending, lowest in a win ascending', () => {
	const differentials = [
		game(1, 180.5, 2, 166.83), // highest losing score
		game(3, 120.0, 4, 119.5),
		game(5, 95.25, 6, 90.0), // lowest winning score
		game(7, 150.0, 8, 149.0),
	];
	const [highestInLoss, lowestInWin] = highestInLossAndLowestInWin(differentials);
	assert.deepEqual(highestInLoss.map((d) => d.loserFpts), [166.83, 149.0, 119.5, 90.0]);
	assert.equal(highestInLoss[0].away.rosterID, 2);
	assert.deepEqual(lowestInWin.map((d) => d.winnerFpts), [95.25, 120.0, 150.0, 180.5]);
	assert.equal(lowestInWin[0].home.rosterID, 5);
});

test('ties count as neither a win nor a loss', () => {
	const differentials = [
		game(1, 88.0, 2, 88.0), // tie at a low score — must not top lowest-in-win
		game(3, 170.0, 4, 170.0), // tie at a high score — must not top highest-in-loss
		game(5, 130.0, 6, 125.0),
	];
	const [highestInLoss, lowestInWin] = highestInLossAndLowestInWin(differentials);
	assert.deepEqual(highestInLoss.map((d) => d.loserFpts), [125.0]);
	assert.deepEqual(lowestInWin.map((d) => d.winnerFpts), [130.0]);
});

test('both lists cap at ten', () => {
	const differentials = Array.from({ length: 15 }, (_, i) =>
		game(1, 200 - i, 2, 100 + i));
	const [highestInLoss, lowestInWin] = highestInLossAndLowestInWin(differentials);
	assert.equal(highestInLoss.length, 10);
	assert.equal(highestInLoss[0].loserFpts, 114);
	assert.equal(lowestInWin.length, 10);
	assert.equal(lowestInWin[0].winnerFpts, 186);
});
