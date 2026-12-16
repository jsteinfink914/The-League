// Pure matchup-record math: no store/$lib imports, so node --test can
// import this module directly (same pattern as playoffScenariosMath).

/**
 * Highest points in a loss and lowest points in a win, from matchup
 * differentials as built by processMatchups: home is the winner, away
 * is the loser. Ties (differential 0) count as neither a win nor a
 * loss, so they are excluded from both lists.
 * @param {Object[]} differentials entries {year, week, home: {rosterID, fpts}, away: {rosterID, fpts}, differential}
 * @returns {[Object[], Object[]]} [highestInLoss (top 10, descending loser score),
 *   lowestInWin (bottom 10, ascending winner score)] — entries carry the
 *   original differential fields plus loserFpts / winnerFpts.
 */
export const highestInLossAndLowestInWin = (differentials) => {
	const decisive = differentials.filter((d) => d.differential > 0);
	const highestInLoss = decisive
		.map((d) => ({ ...d, loserFpts: d.away.fpts }))
		.sort((a, b) => b.loserFpts - a.loserFpts)
		.slice(0, 10);
	const lowestInWin = decisive
		.map((d) => ({ ...d, winnerFpts: d.home.fpts }))
		.sort((a, b) => a.winnerFpts - b.winnerFpts)
		.slice(0, 10);
	return [highestInLoss, lowestInWin];
};
