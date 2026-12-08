<script>
	import LinearProgress from '@smui/linear-progress';
	import { page } from '$app/stores';
	import { createSetParams } from '$lib/utils/urlParams';
	import { computeOrder, enumerateScenarios } from '$lib/utils/helperFunctions/playoffScenariosMath';

	export let data;
	const { scenariosData } = data;
	const setParams = createSetParams(page);

	let selectedTeam = $page.url.searchParams.get('team');
	let picksParam = $page.url.searchParams.get('picks') || '';

	const STATUS = {
		clinched: { label: 'Clinched', cls: 'st-clinched' },
		alive: { label: 'Alive', cls: 'st-alive' },
		'out-pf': { label: 'Out — points only', cls: 'st-outpf' },
		eliminated: { label: 'Eliminated', cls: 'st-elim' },
	};
	const fmtPF = (pf) => pf.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	const branchText = (inn, n) => (n === 0 ? '—' : inn === n ? 'In' : inn === 0 ? 'Out' : `${inn}/${n}`);
	const seedRange = (row) => (row.seeds && row.seeds.length ? (row.seeds.length === 1 ? `${row.seeds[0]}` : `${row.seeds[0]}–${row.seeds[row.seeds.length - 1]}`) : '—');

	function selectTeam(name) {
		selectedTeam = selectedTeam === name ? null : name;
		setParams({ team: selectedTeam });
	}

	// Scenario explorer: picks[i] is the winner picked for game i
	// (null = unpicked), carried in the URL so a scenario is shareable.
	$: picks = (picksParam || '').split(',').map((s) => (s ? Number(s) : null));

	function togglePick(scen, gi, rid) {
		const next = scen.games.map((g, i) => (i < picks.length ? picks[i] : null));
		next[gi] = next[gi] === rid ? null : rid;
		picksParam = next.map((p) => p ?? '').join(',');
		setParams({ picks: next.some((p) => p) ? picksParam : null });
	}
	function clearPicks() {
		picksParam = '';
		setParams({ picks: null });
	}

	// Recompute the endings under the current picks. Referenced from the
	// template with `picks` passed in so it re-runs when a pick changes.
	const explore = (scen, picksArr) => {
		const fixed = {};
		let picked = 0;
		scen.games.forEach((g, i) => {
			if (picksArr[i]) { fixed[i] = picksArr[i]; picked++; }
		});
		if (!picked) return null;
		const teams = scen.rows.map((r) => ({ rid: r.rid, name: r.name, div: r.div, w: r.w, l: r.l, pf: r.pf }));
		if (picked === scen.games.length) {
			const after = teams.map((t) => ({ ...t }));
			scen.games.forEach((g, i) => {
				const winner = fixed[i];
				const loser = g.a === winner ? g.b : g.a;
				after.find((t) => t.rid === winner).w++;
				after.find((t) => t.rid === loser).l++;
			});
			return { exact: true, order: computeOrder(after) };
		}
		const res = enumerateScenarios(teams, scen.games, { playoffTeams: scen.playoffTeams, fixed });
		return { exact: false, rows: res.rows, total: res.totalCombos };
	};
</script>

<style>
	.wrap { max-width: 1000px; margin: 0 auto; padding: 1rem; }
	.note { opacity: 0.75; font-size: 0.9rem; margin: 0.25rem 0 1rem; }
	.loading { max-width: 500px; margin: 80px auto; width: 85%; }
	.table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
	.summary-table th:not(:first-child), .summary-table td:not(:first-child) { text-align: center; }
	.status-chip { display: inline-block; padding: 0.1rem 0.55rem; border-radius: 999px; background: var(--eee, #eee); font-size: 0.8rem; font-weight: 600; white-space: nowrap; }
	.st-clinched { background: var(--green, #27ae60); color: #fff; }
	.st-alive { background: var(--blueOne, #3498db); color: #fff; }
	.st-outpf { background: var(--statusOrange, #e67e22); color: #fff; }
	.st-elim { opacity: 0.55; }
	.scen-card { border: 1px solid var(--ddd, #ddd); border-radius: 10px; padding: 0.8rem 1rem; margin: 0 0 0.9rem; cursor: pointer; }
	.scen-card.selected { border-color: var(--blueOne, #3498db); border-width: 2px; }
	.scen-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
	.scen-name { font-size: 1.05rem; }
	.scen-sub { margin: 0.2rem 0 0.5rem; opacity: 0.75; font-size: 0.9rem; }
	.clinch-label { margin: 0.4rem 0; font-size: 0.92rem; opacity: 0.85; }
	.clinch-row { background: var(--eee, #eee); border-radius: 8px; padding: 0.45rem 0.7rem; font-size: 0.95rem; }
	.plus { margin: 0 0.4rem; opacity: 0.6; }
	.or-line { font-size: 0.72rem; letter-spacing: 0.08em; opacity: 0.55; margin: 0.25rem 0 0.25rem 0.7rem; font-weight: 700; }
	.points-line { margin: 0.5rem 0 0; font-size: 0.92rem; }
	.out-line { margin: 0.25rem 0 0.5rem; }
	.detail { margin-top: 1.25rem; }
	.detail h2, .explorer h2 { margin-bottom: 0.25rem; }
	.seed-chip { display: inline-block; padding: 0.1rem 0.55rem; border-radius: 999px; background: var(--eee, #eee); font-size: 0.82rem; font-weight: 600; white-space: nowrap; margin: 0.15rem 0.15rem 0.15rem 0; }
	.rooting-table th:not(:first-child), .rooting-table td:not(:first-child) { text-align: center; }
	.flat { opacity: 0.6; font-size: 0.9rem; }
	.explorer { margin-top: 1.75rem; }
	.game-row { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin: 0.4rem 0; }
	.game-row .wk { font-size: 0.8rem; opacity: 0.6; min-width: 3.2rem; }
	.pick-btn { padding: 0.35rem 0.8rem; border: 1px solid var(--ddd, #ddd); border-radius: 999px; background: var(--fff, #fff); color: inherit; font: inherit; font-size: 0.9rem; cursor: pointer; }
	.pick-btn.picked { background: var(--blueOne, #3498db); color: #fff; border-color: transparent; font-weight: 700; }
	.vs { opacity: 0.5; font-size: 0.85rem; }
	.clear-btn { margin-left: 0.5rem; font-size: 0.85rem; }
	.seed-list { list-style: none; padding: 0; margin: 0.5rem 0; }
	.seed-list li { padding: 0.3rem 0.6rem; border-top: 1px solid var(--eee, #eee); display: flex; gap: 0.75rem; }
	.seed-list li .seed-no { font-weight: 700; min-width: 1.6rem; text-align: right; }
	.seed-list li.cut { border-bottom: 3px solid var(--green, #27ae60); }
	.seed-list li.out { opacity: 0.55; }
</style>

<div class="wrap">
	<h1>Playoff Scenarios</h1>

	{#await scenariosData}
		<div class="loading">
			<p>Working out every ending…</p>
			<LinearProgress indeterminate />
		</div>
	{:then scen}
		{#if scen.state === 'tooEarly'}
			<p class="note">Too many endings to enumerate: {scen.games.length} games remain ({scen.totalCombos.toLocaleString()} possible endings). Scenarios open up over the final two weeks of the regular season.</p>
		{:else if scen.state === 'final'}
			<p class="note">The regular season is over — these are the final seeds.</p>
			<div class="league-card">
				<div class="table-wrap">
					<table class="league-table summary-table">
						<thead><tr><th>Seed</th><th>Team</th><th>Record</th><th>PF</th></tr></thead>
						<tbody>
							{#each scen.rows as row}
								<tr>
									<td>{row.seed || '—'}</td>
									<td>{row.name}</td>
									<td>{row.w}-{row.l}</td>
									<td>{fmtPF(row.pf)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>
		{:else}
			{#each scen.rows as row}
				{#if row.status !== 'eliminated'}
					<div class="scen-card" class:selected={selectedTeam === row.name} on:click={() => selectTeam(row.name)}>
						<div class="scen-head">
							<strong class="scen-name">{row.name}</strong>
							<span class="status-chip {STATUS[row.status].cls}">{STATUS[row.status].label}</span>
						</div>
						<p class="scen-sub">{row.w}-{row.l} · {fmtPF(row.pf)} PF · {#if row.status === 'clinched'}berth locked in every ending · Seed{row.seeds.length > 1 ? 's' : ''} {seedRange(row)}{:else if row.status === 'out-pf'}out in every ending on frozen points{:else}in {row.inCount} of {scen.totalCombos} endings · Seeds {seedRange(row)}{/if}</p>
						{#if row.status === 'alive'}
							{#if row.clinchRows}
								<p class="clinch-label">✅ Clinches a playoff berth with</p>
								{#each row.clinchRows as crow, ci}
									<div class="clinch-row">
										{#each crow.terms as term, ti}
											{#if ti > 0}<span class="plus">+</span>{/if}
											{#if term.self}<strong>{term.self === 'win' ? 'Win' : 'Loss'}</strong>{:else}<span><strong>{term.loserName}</strong> loss</span>{/if}
										{/each}
										{#if crow.partial}<span> + help (in {crow.partial.inCount} of {crow.partial.n} endings — tap for the rooting guide)</span>{/if}
									</div>
									{#if ci < row.clinchRows.length - 1}<div class="or-line">OR</div>{/if}
								{/each}
								{#if row.clinchRowsMore}<p class="flat">…and more combinations — tap for the full picture.</p>{/if}
							{:else}
								<p class="clinch-label">Scenarios</p>
								<p>Win → {branchText(row.winIn, row.winN)} · Lose → {branchText(row.lossIn, row.lossN)} — tap for the rooting guide.</p>
							{/if}
							{#if row.pfPath}
								<p class="points-line">⚠ If {row.name} misses, it's by points: record-tied with {row.pfPath.rival} across the line, trailing by {row.pfPath.gap} PF.</p>
							{/if}
							{#if row.pfRisk}
								<p class="points-line">⚠ Points: stay ahead of {row.pfRisk.rival} in total points (lead: {row.pfRisk.gap}).</p>
							{/if}
						{:else if row.status === 'out-pf'}
							<p class="clinch-label">The only path is points</p>
							<div class="clinch-row">
								{#each row.pfPath.conditions as c, ci}
									{#if ci > 0}<span class="plus">+</span>{/if}
									{#if c.winnerName === row.name}<strong>Win</strong>{:else if c.loserName === row.name}<strong>Loss</strong>{:else}<span><strong>{c.loserName}</strong> loss</span>{/if}
								{/each}
								{#if row.pfPath.conditions.length}<span class="plus">+</span>{/if}
								<span>Outscore <strong>{row.pfPath.rival}</strong> by {row.pfPath.gap}+</span>
							</div>
						{/if}
					</div>
				{/if}
			{/each}
			{#if scen.rows.some((r) => r.status === 'eliminated')}
				<p class="flat out-line">Out: {scen.rows.filter((r) => r.status === 'eliminated').map((r) => r.name).join(' · ')}</p>
			{/if}

			{#if selectedTeam}
				{@const sel = scen.rows.find((r) => r.name === selectedTeam)}
				{#if sel}
					{@const myGame = scen.games.find((g) => g.a === sel.rid || g.b === sel.rid)}
					{@const oppName = myGame ? scen.rows.find((r) => r.rid === (myGame.a === sel.rid ? myGame.b : myGame.a))?.name : null}
					{@const swingGames = sel.rooting.filter((g) => g.swing > 0)}
					{@const flatGames = sel.rooting.filter((g) => g.swing === 0)}
					<div class="detail league-card">
						<h2>{sel.name} <span class="status-chip {STATUS[sel.status].cls}">{STATUS[sel.status].label}</span></h2>
						<p class="note">
							{sel.w}-{sel.l}, {fmtPF(sel.pf)} PF · In {sel.inCount} of {scen.totalCombos} endings{#if myGame} · vs {oppName} in Week {myGame.week}: win → {branchText(sel.winIn, sel.winN)}, lose → {branchText(sel.lossIn, sel.lossN)}{/if}
						</p>
						<p>
							{#each Object.entries(sel.seedCounts) as [seed, n]}
								<span class="seed-chip">Seed {seed}: {n}</span>
							{/each}
							{#if scen.totalCombos - sel.inCount > 0}
								<span class="seed-chip">Out: {scen.totalCombos - sel.inCount}</span>
							{/if}
						</p>
						{#if sel.pfPath}
							<p>Points path:{#if sel.pfPath.conditions.length} needs {sel.pfPath.conditions.map((c) => `${c.winnerName} over ${c.loserName}`).join(' · ')} — then outscore {sel.pfPath.rival} by more than {sel.pfPath.gap} PF to flip the record tie.{:else} outscore {sel.pfPath.rival} by more than {sel.pfPath.gap} PF in a record tie.{/if}</p>
						{/if}
						{#if sel.pfRisk}
							<p>Points risk: only {sel.pfRisk.gap} PF ahead of {sel.pfRisk.rival} in a record tie — the spot isn't safe until the scoring is done.</p>
						{/if}
						{#if sel.lossN > 0 && swingGames.length}
							<h3>Rooting guide — if {sel.name} loses{oppName ? ` to ${oppName}` : ''} ({sel.branchN} endings)</h3>
							<div class="table-wrap">
								<table class="league-table rooting-table">
									<thead><tr><th>Game</th><th>Root for</th><th>{sel.name} is in</th></tr></thead>
									<tbody>
										{#each swingGames as g}
											<tr>
												<td>{g.aName} vs {g.bName}</td>
												<td><strong>{g.rootForName}</strong></td>
												<td>{g.rootIn}/{g.rootN} if they win · {g.otherIn}/{g.otherN} if not</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						{/if}
						{#if sel.lossN > 0 && !swingGames.length && sel.rooting.length}
							<p class="flat">If {sel.name} loses, no other game changes the outcome — it's {sel.lossIn}/{sel.lossN} regardless.</p>
						{/if}
						{#if flatGames.length && swingGames.length}
							<p class="flat">No effect: {flatGames.map((g) => `${g.aName} vs ${g.bName}`).join(' · ')}</p>
						{/if}
					</div>
				{/if}
			{/if}

			<div class="explorer">
				<h2>Scenario explorer</h2>
				<p class="note">Pick winners and watch the field narrow. The picks live in the URL — share a scenario by copying the link.{#if picks.some((p) => p)}<button class="pick-btn clear-btn" on:click={clearPicks}>Clear picks</button>{/if}</p>
				{#each scen.games as g, gi}
					{@const aTeam = scen.rows.find((r) => r.rid === g.a)}
					{@const bTeam = scen.rows.find((r) => r.rid === g.b)}
					<div class="game-row">
						<span class="wk">Wk {g.week}</span>
						<button class="pick-btn" class:picked={picks[gi] === g.a} on:click={() => togglePick(scen, gi, g.a)}>{aTeam.name}</button>
						<span class="vs">vs</span>
						<button class="pick-btn" class:picked={picks[gi] === g.b} on:click={() => togglePick(scen, gi, g.b)}>{bTeam.name}</button>
					</div>
				{/each}

				{#if explore(scen, picks)}
					{@const ex = explore(scen, picks)}
					{#if ex.exact}
						<ol class="seed-list">
							{#each ex.order as t, i}
								<li class:cut={i === scen.playoffTeams - 1} class:out={i >= scen.playoffTeams}>
									<span class="seed-no">{i + 1}</span><span>{t.name} ({t.w}-{t.l}{#if i < scen.playoffTeams} · in{/if})</span>
								</li>
							{/each}
						</ol>
					{:else}
						<p class="note">{ex.total.toLocaleString()} endings still open under those picks:</p>
						<div class="league-card">
							<div class="table-wrap">
								<table class="league-table summary-table">
									<thead><tr><th>Team</th><th>Status</th><th>Seeds</th><th>In</th></tr></thead>
									<tbody>
										{#each ex.rows as row}
											<tr>
												<td>{row.name}</td>
												<td><span class="status-chip {STATUS[row.status].cls}">{STATUS[row.status].label}</span></td>
												<td>{seedRange(row)}</td>
												<td>{row.inCount}/{ex.total}</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						</div>
					{/if}
				{/if}
			</div>
		{/if}
	{:catch error}
		<p>Something went wrong loading the scenarios: {error.message}</p>
	{/await}
</div>
