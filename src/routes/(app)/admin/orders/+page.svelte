<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatHours } from '$lib/format';

	let { data, form } = $props();

	let search = $state('');
	let refundingId = $state<number | null>(null);

	const filteredOrders = $derived(
		search.trim() === ''
			? data.orders
			: data.orders.filter(o => String(o.id).includes(search.trim()))
	);

	// what it costs to buy out everything still owed to users
	const USD_PER_HOUR = 8.5;

	const sumSeconds = (orders: typeof data.orders) =>
		orders.reduce((total, o) => total + o.priceSeconds, 0);

	const money = (usd: number) =>
		usd.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

	const usdFor = (seconds: number) => (seconds / 3600) * USD_PER_HOUR;

	// the load already excludes fulfilled/refunded, but filter anyway so the
	// totals stay honest if that query ever widens
	const queue = $derived(
		data.orders.filter(o => o.status !== 'fulfilled' && o.status !== 'refunded')
	);

	// onekeys are built in one batch for a flat cost, so they're priced
	// separately instead of by the hour
	const ONEKEY_FLAT_USD = 60;
	const isOnekey = (o: typeof data.orders[number]) => o.categorySlug === 'onekey';
	const onekeyUsd = (orders: typeof data.orders) =>
		orders.some(isOnekey) ? ONEKEY_FLAT_USD : 0;

	const hourly = $derived(queue.filter(o => !isOnekey(o)));
	const unshipped = $derived(queue.filter(o => o.status !== 'shipped'));
	const onekeyCount = $derived(queue.length - hourly.length);

	const queueSeconds = $derived(sumSeconds(hourly));
	const unshippedSeconds = $derived(sumSeconds(unshipped.filter(o => !isOnekey(o))));
	const queueUsd = $derived(usdFor(queueSeconds) + onekeyUsd(queue));
	const unshippedUsd = $derived(usdFor(unshippedSeconds) + onekeyUsd(unshipped));

	const STATUSES = ['ordered', 'shipped', 'fulfilled'];

	const statusDot: Record<string, string> = {
		ordered: '#6b7280',
		shipped: '#3b82f6',
		fulfilled: '#22c55e',
		refunded: '#ef4444'
	};

	function formatAddress(order: typeof data.orders[number]) {
		const parts = [order.userStreet, order.userAddressLine2, order.userLocality, order.userRegion, order.userPostal, order.userCountry];
		return parts.filter(Boolean).join(', ') || null;
	}

	function parseOptions(json: string): Record<string, string> {
		try { return JSON.parse(json); } catch { return {}; }
	}
</script>


<div class="admin-orders">
	<div class="page-header">
		<a href="/admin" class="back-link">← admin</a>
		<h1>orders</h1>
		<div class="view-tabs">
			<a href="/admin/orders" class="view-tab" class:active={data.view === 'queue'}>queue</a>
			<a href="/admin/orders?view=fulfilled" class="view-tab" class:active={data.view === 'fulfilled'}>fulfilled</a>
		</div>
		<p class="sub">
			{#if data.view === 'fulfilled'}
				most recently fulfilled first - change a status to move it back into the queue.
			{:else}
				oldest first - fulfill in order shown.
			{/if}
		</p>
		<div class="header-tools">
			<input
				type="text"
				class="search-input"
				placeholder="search by order id…"
				bind:value={search}
			/>
			<a href="/admin/orders/export" class="btn-export" download>export queue CSV</a>
			<a href="/admin/orders/export?all=1" class="btn-export" download>export all CSV</a>
		</div>
	</div>

	{#if data.view === 'queue' && queue.length > 0}
		<div class="queue-summary">
			<div class="stat">
				<span class="stat-value">{money(queueUsd)}</span>
				<span class="stat-label">
					needed to fulfill the queue <em>@ ${USD_PER_HOUR.toFixed(2)}/hr{#if onekeyCount > 0} + {money(ONEKEY_FLAT_USD)} for {onekeyCount} {onekeyCount === 1 ? 'onekey' : 'onekeys'}{/if}</em>
				</span>
			</div>
			<div class="stat">
				<span class="stat-value">{formatHours(queueSeconds)}</span>
				<span class="stat-label">
					unfulfilled hours across {hourly.length} {hourly.length === 1 ? 'order' : 'orders'}{#if onekeyCount > 0} <em>(excl. onekeys)</em>{/if}
				</span>
			</div>
			<div class="stat">
				<span class="stat-value">{money(unshippedUsd)}</span>
				<span class="stat-label">
					not yet shipped <em>({formatHours(unshippedSeconds)})</em>
				</span>
			</div>
		</div>
	{/if}

	{#if form?.error}
		<p class="form-error">{form.error}</p>
	{/if}

	{#if filteredOrders.length === 0}
		<p class="empty">{data.orders.length === 0 ? (data.view === 'fulfilled' ? 'no fulfilled orders.' : 'no orders yet.') :'no orders match that id.'}</p>
	{:else}
		<div class="order-list">
			{#each filteredOrders as order (order.id)}
				{@const opts = parseOptions(order.selectedOptions)}
				{@const optEntries = Object.entries(opts)}
				{@const address = formatAddress(order)}
				{@const isRefunded = order.status === 'refunded'}
				<div class="order-row" class:refunded={isRefunded}>
					<div class="user-info">
						{#if order.userAvatar}
							<img src={order.userAvatar} alt="avatar" class="avatar" />
						{:else}
							<div class="avatar avatar-placeholder"></div>
						{/if}
						<div class="user-details">
							<span class="username">@{order.userName ?? order.userNickname ?? 'unknown'}</span>
							{#if address}
								<span class="address">{address}</span>
							{:else}
								<span class="address no-address">no address on file</span>
							{/if}
						</div>
					</div>

					<div class="item-info">
						<span class="item-name">{order.itemName}</span>
						<span class="item-cat">{order.categoryName}</span>
						{#if optEntries.length > 0}
							<div class="opt-tags">
								{#each optEntries as [label, value]}
									<span class="opt-tag"><span class="opt-label">{label}:</span> {value}</span>
								{/each}
							</div>
						{/if}
					</div>

					<div class="order-meta">
						<span class="price">{formatHours(order.priceSeconds)}</span>
						<span class="date">{new Date(order.createdAt).toLocaleDateString()}</span>
						{#if order.status === 'fulfilled'}
							<span class="date">fulfilled {new Date(order.updatedAt).toLocaleDateString()}</span>
						{/if}
						<span class="order-id">#{order.id}</span>
					</div>

					<div class="order-actions">
						{#if !isRefunded}
							<form method="POST" action="?/updateStatus" use:enhance class="status-form">
								<input type="hidden" name="order_id" value={order.id} />
								<span class="status-dot-inline" style="background: {statusDot[order.status] ?? '#6b7280'}"></span>
								<select name="status" class="status-select">
									{#each STATUSES as s}
										<option value={s} selected={s === order.status}>{s}</option>
									{/each}
								</select>
								<button type="submit" class="btn-update">update</button>
							</form>
							{#if refundingId === order.id}
								<form method="POST" action="?/refund" use:enhance={() => ({ update }) => { refundingId = null; update(); }} class="refund-expand">
									<input type="hidden" name="order_id" value={order.id} />
									<textarea name="message" class="refund-msg" placeholder="message to user (optional)" rows="2"></textarea>
									<div class="refund-expand-actions">
										<button type="submit" class="btn-refund">confirm refund</button>
										<button type="button" class="btn-refund-cancel" onclick={() => refundingId = null}>cancel</button>
									</div>
								</form>
							{:else}
								<button type="button" class="btn-refund" onclick={() => refundingId = order.id}>refund</button>
							{/if}
						{:else}
							<span class="refunded-badge">
								<span class="status-dot-inline" style="background: {statusDot.refunded}"></span>
								refunded
							</span>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.admin-orders {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.page-header {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.back-link {
		font-size: 0.85rem;
		color: var(--color-text-soft);
		text-decoration: none;
	}
	.back-link:hover { color: var(--color-text); }

	h1 {
		font-size: clamp(1.4rem, 2.5vw, 2rem);
		font-weight: 700;
		margin: 0;
		letter-spacing: -0.01em;
	}

	.sub {
		font-size: 0.85rem;
		color: var(--color-text-soft);
		margin: 0;
	}

	.view-tabs {
		display: flex;
		gap: 0.35rem;
		margin: 0.25rem 0;
	}

	.view-tab {
		font-size: 0.8rem;
		padding: 0.3rem 0.7rem;
		border-radius: 6px;
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		color: var(--color-text-soft);
		text-decoration: none;
	}

	.view-tab:hover {
		color: var(--color-text);
	}

	.view-tab.active {
		background: var(--color-bg-soft);
		color: var(--color-text);
		border-color: color-mix(in srgb, var(--color-text) 40%, transparent);
	}

	.header-tools {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.5rem;
		flex-wrap: wrap;
	}

	.btn-export {
		font-size: 0.78rem;
		padding: 0.35rem 0.65rem;
		border-radius: 6px;
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		background: var(--color-bg-soft);
		color: var(--color-text);
		text-decoration: none;
		white-space: nowrap;
	}

	.btn-export:hover {
		border-color: color-mix(in srgb, var(--color-text) 40%, transparent);
	}

	.search-input {
		background: var(--color-bg-soft);
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		border-radius: 6px;
		padding: 0.35rem 0.65rem;
		color: var(--color-text);
		font-size: 0.82rem;
		font-family: inherit;
		width: 180px;
	}

	.search-input:focus {
		outline: none;
		border-color: color-mix(in srgb, var(--color-text) 40%, transparent);
	}

	.search-input::placeholder {
		color: var(--color-text-soft);
		opacity: 0.5;
	}

	.queue-summary {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 0.5rem;
	}

	.stat {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		padding: 0.9rem 1rem;
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		border-radius: 8px;
		background: var(--color-bg-soft);
	}

	.stat-value {
		font-size: 1.5rem;
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.02em;
		color: var(--color-text);
	}

	.stat-label {
		font-size: 0.78rem;
		color: var(--color-text-soft);
	}

	.stat-label em {
		font-style: normal;
		opacity: 0.6;
	}

	.form-error {
		color: #ff6b6b;
		font-size: 0.9rem;
		margin: 0;
	}

	.empty {
		color: var(--color-text-soft);
		font-size: 0.9rem;
	}

	.order-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.order-row {
		display: flex;
		align-items: flex-start;
		gap: 1rem;
		padding: 0.85rem 1rem;
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		border-radius: 8px;
		flex-wrap: wrap;
	}

	.order-row.refunded {
		opacity: 0.5;
		border-style: dashed;
	}

	.user-info {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		min-width: 160px;
	}

	.avatar {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		object-fit: cover;
		flex-shrink: 0;
		margin-top: 2px;
	}

	.avatar-placeholder {
		background: color-mix(in srgb, var(--color-text) 20%, transparent);
	}

	.user-details {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	.username {
		font-size: 0.85rem;
		color: var(--color-text);
		font-weight: 500;
	}

	.address {
		font-size: 0.73rem;
		color: var(--color-text-soft);
		line-height: 1.3;
		max-width: 180px;
	}

	.no-address {
		color: var(--color-text-soft);
		opacity: 0.4;
		font-style: italic;
	}

	.item-info {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		flex: 1;
		min-width: 120px;
	}

	.item-name {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-text);
	}

	.item-cat {
		font-size: 0.75rem;
		color: var(--color-text-soft);
		opacity: 0.7;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.opt-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
		margin-top: 0.25rem;
	}

	.opt-tag {
		font-size: 0.73rem;
		padding: 0.1rem 0.4rem;
		background: var(--color-bg-soft);
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		border-radius: 4px;
		color: var(--color-text-soft);
	}

	.opt-label {
		opacity: 0.6;
	}

	.order-meta {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-shrink: 0;
	}

	.price {
		font-size: 0.82rem;
		font-weight: 600;
		padding: 0.15rem 0.4rem;
		background: var(--color-bg-soft);
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		border-radius: 4px;
		color: var(--color-text);
	}

	.date {
		font-size: 0.8rem;
		color: var(--color-text-soft);
		white-space: nowrap;
	}

	.order-id {
		font-size: 0.75rem;
		color: var(--color-text-soft);
		opacity: 0.4;
		font-family: monospace;
	}

	.order-actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-shrink: 0;
		flex-wrap: wrap;
	}

	.status-form {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}

	.status-dot-inline {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.status-select {
		background: var(--color-bg-soft);
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		border-radius: 5px;
		padding: 0.3rem 0.5rem;
		color: var(--color-text);
		font-size: 0.8rem;
		font-family: inherit;
		cursor: pointer;
	}

	.status-select:focus {
		outline: none;
		border-color: color-mix(in srgb, var(--color-text) 40%, transparent);
	}

	.btn-update {
		font-size: 0.78rem;
		padding: 0.3rem 0.6rem;
		border-radius: 5px;
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		background: var(--color-bg-soft);
		color: var(--color-text);
		cursor: pointer;
		font-family: inherit;
		white-space: nowrap;
	}

	.btn-update:hover {
		border-color: color-mix(in srgb, var(--color-text) 40%, transparent);
	}

	.btn-refund {
		font-size: 0.78rem;
		padding: 0.3rem 0.6rem;
		border-radius: 5px;
		border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
		background: color-mix(in srgb, #ef4444 15%, var(--color-bg));
		color: #ef4444;
		cursor: pointer;
		font-family: inherit;
		white-space: nowrap;
	}

	.btn-refund:hover {
		background: color-mix(in srgb, #ef4444 25%, var(--color-bg));
	}

	.refund-expand {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		width: 100%;
	}

	.refund-msg {
		background: var(--color-bg-soft);
		border: 1px solid color-mix(in srgb, #ef4444 35%, transparent);
		border-radius: 5px;
		padding: 0.35rem 0.5rem;
		color: var(--color-text);
		font-size: 0.8rem;
		font-family: inherit;
		resize: vertical;
		width: 100%;
		box-sizing: border-box;
	}

	.refund-msg:focus {
		outline: none;
		border-color: color-mix(in srgb, #ef4444 55%, transparent);
	}

	.refund-expand-actions {
		display: flex;
		gap: 0.35rem;
	}

	.btn-refund-cancel {
		font-size: 0.78rem;
		padding: 0.3rem 0.6rem;
		border-radius: 5px;
		border: 1px solid color-mix(in srgb, var(--color-text) 20%, transparent);
		background: var(--color-bg-soft);
		color: var(--color-text-soft);
		cursor: pointer;
		font-family: inherit;
		white-space: nowrap;
	}

	.btn-refund-cancel:hover {
		color: var(--color-text);
	}

	.refunded-badge {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.78rem;
		color: var(--color-text-soft);
	}
</style>
