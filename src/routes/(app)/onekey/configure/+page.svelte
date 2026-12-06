<script lang="ts">
	import { onMount } from 'svelte';
	import OnekeyPreview from '$lib/components/onekey/OnekeyPreview.svelte';
	import KeyPicker from '$lib/components/onekey/KeyPicker.svelte';
	import {
		CONTROL_KEY,
		CONTROL_KNOB_CCW,
		CONTROL_KNOB_CW,
		CONTROL_KNOB_PRESS,
		Onepad,
		WebHidTransport,
		getHid,
		type Action,
		type HIDDeviceLike,
		type Settings,
		type Transport
	} from '$lib/onepad/protocol';



	let { data } = $props();

	type Part = 'key' | 'knob';

	const KEY_ROWS = [{ id: CONTROL_KEY, label: 'press' }];
	const KNOB_ROWS = [
		{ id: CONTROL_KNOB_PRESS, label: 'press' },
		{ id: CONTROL_KNOB_CW, label: 'turn right' },
		{ id: CONTROL_KNOB_CCW, label: 'turn left' }
	];
	const LABELS = ['key press', 'knob press', 'knob turn right', 'knob turn left'];

	let supported = $state(true);
	let pad = $state.raw<Onepad | null>(null);
	let transport = $state.raw<Transport | null>(null);
	let actions = $state<Action[]>([]);
	let settings = $state<Settings>({ reverse: false, resolution: 2 });
	let dirty = $state(false);
	let busy = $state(false);
	let openPicker = $state<number | null>(null);
	let focusPart = $state<Part | null>(null);
	let message = $state<{ text: string; error: boolean } | null>(null);

	const connected = $derived(!!pad);

	let messageTimer: ReturnType<typeof setTimeout> | undefined;
	function say(text: string, error = false) {
		message = { text, error };
		clearTimeout(messageTimer);
		messageTimer = setTimeout(() => (message = null), error ? 7000 : 3000);
	}

	function fail(err: unknown) {
		console.error(err);
		say(err instanceof Error ? err.message : String(err), true);
	}



	async function attach(t: Transport) {
		busy = true;
		try {
			await t.open();
			const p = new Onepad(t);
			const { dirty: unsaved } = await p.hello();
			const all = await p.readAll();
			actions = all.actions;
			settings = all.settings;
			dirty = unsaved;
			transport = t;
			pad = p;
			say('connected to your onekey.');
		} catch (err) {
			await t.close().catch(() => {});
			fail(err);
		} finally {
			busy = false;
		}
	}

	async function detach() {
		const p = pad;
		pad = null;
		transport = null;
		dirty = false;
		openPicker = null;
		if (p) await p.close().catch(() => {});
	}

	async function connect() {
		try {
			const t = await WebHidTransport.request();
			if (t) await attach(t);
		} catch (err) {
			if ((err as Error)?.name !== 'NotFoundError') fail(err);
		}
	}

	onMount(() => {
		const hid = getHid();
		supported = !!hid;
		if (!hid) return;

		const onDisconnect = (e: Event) => {
			const device = (e as Event & { device: HIDDeviceLike }).device;
			if (transport instanceof WebHidTransport && transport.device === device) {
				detach();
				say('your onekey was unplugged.');
			}
		};
		const onConnect = (e: Event) => {
			const device = (e as Event & { device: HIDDeviceLike }).device;
			if (!pad && WebHidTransport.isOnekey(device)) attach(new WebHidTransport(device));
		};
		hid.addEventListener('disconnect', onDisconnect);
		hid.addEventListener('connect', onConnect);


		WebHidTransport.remembered()
			.then((t) => {
				if (t && !pad) attach(t);
			})
			.catch(() => {});

		return () => {
			hid.removeEventListener('disconnect', onDisconnect);
			hid.removeEventListener('connect', onConnect);
			pad?.close().catch(() => {});
		};
	});

	

	function setAction(id: number, action: Action) {
		actions[id] = action;
		dirty = true;
		pad?.setAction(id, action).catch(fail);
	}

	function setSettings(next: Settings) {
		settings = next;
		dirty = true;
		pad?.setSettings(next).catch(fail);
	}

	async function save() {
		if (!pad) return;
		busy = true;
		try {
			await pad.save();
			dirty = false;
			say('saved! your onekey will remember this.');
		} catch (err) {
			fail(err);
		} finally {
			busy = false;
		}
	}

	async function reread(text: string) {
		if (!pad) return;
		const all = await pad.readAll();
		actions = all.actions;
		settings = all.settings;
		dirty = (await pad.hello()).dirty;
		say(text);
	}

	async function revert() {
		try {
			await pad?.reload();
			await reread('back to what was saved.');
		} catch (err) {
			fail(err);
		}
	}

	async function resetDefaults() {
		if (
			!confirm(
				'reset everything to the defaults (space, mute, volume)? nothing changes for good until you save.'
			)
		)
			return;
		try {
			await pad?.resetDefaults();
			await reread('defaults loaded. save to keep them.');
		} catch (err) {
			fail(err);
		}
	}

	function openFor(part: Part) {
		if (!connected) return;
		focusPart = part;
		openPicker = part === 'key' ? CONTROL_KEY : CONTROL_KNOB_PRESS;
		document
			.getElementById(`part-${part}`)
			?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	}

	function onbeforeunload(e: BeforeUnloadEvent) {
		if (pad && dirty) e.preventDefault();
	}
</script>

<svelte:window {onbeforeunload} />

<div class="page-header">
	<div>
		<a href="/onekey" class="back-link">← onekey</a>
		<h1 class="heading">configure</h1>
	</div>
	<div class="conn">
		<span class="status-badge">
			<span class="status-dot" class:on={connected}></span>
			{connected ? 'connected' : 'not connected'}
		</span>
		{#if connected}
			<button type="button" class="btn-back" onclick={detach}>disconnect</button>
		{/if}
	</div>
</div>


<div class="stage">
	<OnekeyPreview
		bottomCase={data.build.bottomCase}
		topCase={data.build.topCase}
		keycap={data.build.keycap}
	>
		<button
			type="button"
			class="hotspot hotspot-key"
			class:focused={focusPart === 'key'}
			disabled={!connected}
			aria-label="choose what the key does"
			onclick={() => openFor('key')}
			onpointerenter={() => (focusPart = 'key')}
			onpointerleave={() => (focusPart = null)}
		>
			<span class="hotspot-tag">key</span>
		</button>
		<button
			type="button"
			class="hotspot hotspot-knob"
			class:focused={focusPart === 'knob'}
			disabled={!connected}
			aria-label="choose what the knob does"
			onclick={() => openFor('knob')}
			onpointerenter={() => (focusPart = 'knob')}
			onpointerleave={() => (focusPart = null)}
		>
			<span class="hotspot-tag">knob</span>
		</button>
	</OnekeyPreview>
</div>

{#if !connected}
	<div class="connect-card">
		{#if !supported}
			<h2 class="card-title">this browser can't talk to your onekey</h2>
			<p class="card-text">
				open this page in chrome, edge, opera or arc on a computer. safari and firefox don't support
				usb devices yet.
			</p>
		{:else}
			<h2 class="card-title">plug in your onekey</h2>
			<p class="card-text">then click connect and select your onepad to configure it.</p>
			<div class="nav-row">
				<button type="button" class="btn-next" onclick={connect} disabled={busy}>
					{busy ? 'connecting…' : 'connect'}
				</button>
			</div>
		{/if}
	</div>
{/if}

<div class="parts" class:disabled={!connected}>
	<section id="part-key" class="part" class:focused={focusPart === 'key'}>
		<h2 class="part-title">key</h2>
		{#each KEY_ROWS as row (row.id)}
			<div class="row">
				<div class="row-text">
					<span class="row-label">{row.label}</span>
				</div>
				<KeyPicker
					label={LABELS[row.id]}
					value={connected ? actions[row.id] : null}
					disabled={!connected}
					open={openPicker === row.id}
					ontoggle={(o) => (openPicker = o ? row.id : null)}
					onpick={(a) => setAction(row.id, a)}
				/>
			</div>
		{/each}
	</section>

	<section id="part-knob" class="part" class:focused={focusPart === 'knob'}>
		<h2 class="part-title">knob</h2>
		{#each KNOB_ROWS as row (row.id)}
			<div class="row">
				<div class="row-text">
					<span class="row-label">{row.label}</span>
				</div>
				<KeyPicker
					label={LABELS[row.id]}
					value={connected ? actions[row.id] : null}
					disabled={!connected}
					open={openPicker === row.id}
					ontoggle={(o) => (openPicker = o ? row.id : null)}
					onpick={(a) => setAction(row.id, a)}
				/>
			</div>
		{/each}

		<div class="knob-settings">
			<div class="row">
				<div class="row-text">
					<span class="row-label">direction</span>
				</div>
				<div class="segmented" role="radiogroup" aria-label="knob direction">
					{#each [false, true] as rev (rev)}
						<button
							type="button"
							role="radio"
							aria-checked={settings.reverse === rev}
							class:selected={settings.reverse === rev}
							disabled={!connected}
							onclick={() => setSettings({ ...settings, reverse: rev })}
						>
							{rev ? 'reversed' : 'normal'}
						</button>
					{/each}
				</div>
			</div>
			<div class="row">
				<div class="row-text">
					<span class="row-label">sensitivity</span>
				</div>
				<div class="segmented" role="radiogroup" aria-label="knob sensitivity">
					{#each [[4, 'low'], [2, 'normal'], [1, 'high']] as [res, name] (res)}
						<button
							type="button"
							role="radio"
							aria-checked={settings.resolution === res}
							class:selected={settings.resolution === res}
							disabled={!connected}
							onclick={() => setSettings({ ...settings, resolution: res as number })}
						>
							{name}
						</button>
					{/each}
				</div>
			</div>
		</div>
	</section>
</div>

{#if connected}
	<div class="savebar">
		<div class="save-status">
			{#if message}
				<span class:error={message.error}>{message.text}</span>
			{:else if dirty}
				<span class="unsaved"
					>changes are unsaved! make sure to save or you'll lose your changes when you unplug.</span
				>
			{:else}
				<span>everything is saved on your onekey.</span>
			{/if}
		</div>
		<div class="save-actions">
			<details class="more">
				<summary class="btn-back">more</summary>
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div
					class="menu"
					onclick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}
				>
					<button type="button" onclick={revert} disabled={!dirty}>undo unsaved changes</button>
					<button type="button" onclick={resetDefaults}>reset to defaults</button>
				</div>
			</details>
			<button type="button" class="btn-next" onclick={save} disabled={!dirty || busy}>
				save to onekey
			</button>
		</div>
	</div>
{:else if message}
	<p class="loose-message" class:error={message.error}>{message.text}</p>
{/if}

<style>
	.page-header {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
		margin-bottom: 1.5rem;
	}

	.back-link {
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--color-text-soft);
	}

	.heading {
		font-size: clamp(2.5rem, 3.5vw, 3.5rem);
		font-weight: bold;
		letter-spacing: -0.03em;
		line-height: 1;
		margin: 0.4rem 0 0;
	}

	.conn {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.status-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.85rem;
		font-weight: 600;
		padding: 0.25rem 0.7rem;
		border: solid calc(var(--border-width) / 2);
		border-radius: var(--radius-pill);
	}

	.status-dot {
		width: 8px;
		height: 8px;
		border-radius: var(--radius-pill);
		background: #6b7280;
	}

	.status-dot.on {
		background: #22c55e;
	}



	.stage {
		max-width: 56rem;
		margin: 0 auto 1.5rem;
	}


	.hotspot {
		position: absolute;
		padding: 0;
		background: transparent;
		border: dotted calc(var(--border-width) / 2) transparent;
		border-radius: var(--radius-card);
		transition:
			border-color 0.15s,
			background 0.1s;
	}

	.hotspot:disabled {
		cursor: default;
	}

	.hotspot-key {
		left: 46%;
		top: 28%;
		width: 20%;
		height: 32%;
	}

	.hotspot-knob {
		left: 71.5%;
		top: 2%;
		width: 17.5%;
		height: 40%;
	}

	.hotspot:not(:disabled):hover,
	.hotspot.focused:not(:disabled) {
		border-color: var(--color-text);
	}

	.hotspot-tag {
		position: absolute;
		left: 50%;
		bottom: calc(100% + 0.35rem);
		transform: translateX(-50%);
		font-size: clamp(0.7rem, 1.2vw, 0.95rem);
		font-weight: bold;
		padding: 0.15rem 0.7rem;
		border-radius: var(--radius-pill);
		background: var(--color-text);
		color: var(--color-bg);
		white-space: nowrap;
	}

	.hotspot-knob .hotspot-tag {
		bottom: auto;
		top: 50%;
		left: auto;
		right: calc(100% + 0.5rem);
		transform: translateY(-50%);
	}

	

	.connect-card {
		max-width: 40rem;
		margin: 0 auto 2rem;
		padding: 1.5rem;
		border: solid calc(var(--border-width) / 2);
		border-radius: var(--radius-card);
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.card-title {
		font-size: clamp(1.4rem, 2.2vw, 1.8rem);
		font-weight: bold;
		letter-spacing: -0.02em;
		margin: 0;
	}

	.card-text {
		margin: 0;
		font-size: 1rem;
		line-height: 1.5;
		color: var(--color-text-soft);
	}

	

	.parts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: clamp(1rem, 2.5vw, 2rem);
		align-items: start;
	}

	.parts.disabled {
		opacity: 0.55;
	}

	.part {
		padding: 1.25rem 1.5rem;
		border: solid calc(var(--border-width) / 2);
		border-radius: var(--radius-card);
		display: flex;
		flex-direction: column;
		transition: border-style 0.15s;
	}

	.part.focused {
		border-style: dotted;
	}

	.part-title {
		font-size: clamp(1.4rem, 2.2vw, 1.8rem);
		font-weight: bold;
		letter-spacing: -0.02em;
		margin: 0 0 0.5rem;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(6.5rem, 0.8fr) minmax(0, 1.5fr);
		align-items: center;
		gap: 1rem;
		padding: 0.75rem 0;
		border-bottom: solid calc(var(--border-width) / 4) var(--color-bg-soft);
	}

	.row:last-child {
		border-bottom: none;
	}

	.row-text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.row-label {
		font-weight: bold;
		font-size: 1.05rem;
	}

	.knob-settings {
		margin-top: 0.75rem;
		padding-top: 0.5rem;
		border-top: solid calc(var(--border-width) / 2) var(--color-bg-soft);
	}

	.segmented {
		display: flex;
		border: solid calc(var(--border-width) / 2);
		border-radius: var(--radius-pill);
		overflow: hidden;
	}

	.segmented button {
		flex: 1;
		padding: 0.5rem 0.75rem;
		font-size: 0.95rem;
		font-weight: bold;
		font-family: inherit;
		border: none;
		border-radius: 0;
		background: var(--color-bg);
		color: var(--color-text);
	}

	.segmented button + button {
		border-left: solid calc(var(--border-width) / 2);
	}

	.segmented button.selected {
		background: var(--color-text);
		color: var(--color-bg);
	}

	.segmented button:disabled {
		cursor: not-allowed;
	}

	

	.nav-row {
		display: flex;
		gap: 0.75rem;
		margin-top: 0.5rem;
	}

	.btn-back,
	.btn-next {
		font-size: 0.95rem;
		font-weight: bold;
		font-family: inherit;
		border-radius: var(--radius-pill);
		padding: 0.6rem 1.4rem;
		cursor: pointer;
		border: solid var(--border-width);
	}

	.btn-back {
		background: var(--color-bg);
		color: var(--color-text);
	}

	.btn-back:hover:not(:disabled) {
		border-style: dotted;
	}

	.btn-next {
		background: var(--color-text);
		color: var(--color-bg);
		border-color: var(--color-text);
		margin-left: auto;
		transition: opacity 0.1s;
	}

	.btn-next:hover:not(:disabled) {
		opacity: 0.85;
	}

	.btn-next:disabled,
	.btn-back:disabled {
		background: var(--color-bg-soft);
		color: var(--color-text-soft);
		border-color: var(--color-bg-soft);
		cursor: not-allowed;
	}



	.savebar {
		position: sticky;
		bottom: 0;
		z-index: 10;
		margin-top: 1.5rem;
		padding: 1rem 0;
		background: var(--color-bg);
		border-top: solid calc(var(--border-width) / 4) var(--color-bg-soft);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.save-status {
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--color-text-soft);
	}

	.unsaved {
		color: var(--color-text);
	}

	.error {
		color: #c96a6a;
	}

	.loose-message {
		text-align: center;
		font-size: 0.95rem;
		font-weight: 600;
		margin: 1.5rem 0 0;
	}

	.save-actions {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.more {
		position: relative;
	}

	.more summary {
		list-style: none;
		display: inline-block;
	}

	.more summary::-webkit-details-marker {
		display: none;
	}

	.menu {
		position: absolute;
		right: 0;
		bottom: calc(100% + 0.5rem);
		min-width: 14rem;
		background: var(--color-bg);
		border: solid calc(var(--border-width) / 2);
		border-radius: var(--radius-card);
		padding: 0.35rem;
		display: flex;
		flex-direction: column;
		box-shadow: 0 0.75rem 2rem rgba(0, 0, 0, 0.18);
	}

	.menu button {
		text-align: left;
		font-size: 0.95rem;
		font-weight: 600;
		font-family: inherit;
		padding: 0.55rem 0.8rem;
		border: none;
		border-radius: 0.6rem;
		background: transparent;
		color: var(--color-text);
	}

	.menu button:hover:not(:disabled) {
		background: var(--color-bg-soft);
	}

	.menu button:disabled {
		color: var(--color-text-soft);
		opacity: 0.6;
		cursor: not-allowed;
	}

	

	@media (max-width: 820px) {
		.parts {
			grid-template-columns: 1fr;
		}

		.row {
			grid-template-columns: 1fr;
			gap: 0.5rem;
		}
	}
</style>
