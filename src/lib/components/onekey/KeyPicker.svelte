<script lang="ts">
	import { tick } from 'svelte';
	import type { Action } from '$lib/onepad/protocol';
	import { describeAction, optionFor, searchOptions } from '$lib/onepad/keys';


	let {
		value,
		label,
		disabled = false,
		open = false,
		ontoggle,
		onpick
	}: {
		value: Action | null;
		label: string;
		disabled?: boolean;
		open?: boolean;
		ontoggle: (open: boolean) => void;
		onpick: (action: Action) => void;
	} = $props();

	const uid = $props.id();

	let query = $state('');
	let active = $state(0);
	let root: HTMLDivElement | undefined = $state();
	let input: HTMLInputElement | undefined = $state();
	let button: HTMLButtonElement | undefined = $state();
	let list: HTMLUListElement | undefined = $state();

	const results = $derived(searchOptions(query));
	const grouped = $derived(!query.trim());
	const current = $derived(value ? optionFor(value) : null);
	const shown = $derived(
		current ? current.label : value ? `custom: ${describeAction(value)}` : '—'
	);

	// Opening: start from the current choice, focus the search box.
	$effect(() => {
		if (!open) return;
		query = '';
		const i = current ? searchOptions('').indexOf(current) : 0;
		active = i >= 0 ? i : 0;
		tick().then(() => {
			input?.focus();
			scrollActive('center');
		});
	});

	function scrollActive(block: ScrollLogicalPosition = 'nearest') {
		list?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block });
	}

	function move(to: number) {
		if (!results.length) return;
		active = Math.max(0, Math.min(results.length - 1, to));
		tick().then(() => scrollActive());
	}

	function pick(i: number) {
		const opt = results[i];
		if (!opt) return;
		onpick(structuredClone(opt.action));
		ontoggle(false);
		button?.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') move(active + 1);
		else if (e.key === 'ArrowUp') move(active - 1);
		else if (e.key === 'PageDown') move(active + 10);
		else if (e.key === 'PageUp') move(active - 10);
		else if (e.key === 'Enter') pick(active);
		else if (e.key === 'Escape') {
			ontoggle(false);
			button?.focus();
		} else if (e.key === 'Tab') return ontoggle(false);
		else return;
		e.preventDefault();
	}

	function onWindowPointer(e: PointerEvent) {
		if (open && root && !root.contains(e.target as Node)) ontoggle(false);
	}
</script>

<svelte:window onpointerdown={onWindowPointer} />

<div class="picker" class:open bind:this={root}>
	<button
		type="button"
		class="picker-btn"
		bind:this={button}
		{disabled}
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-label="{label}: {shown}"
		onclick={() => ontoggle(!open)}
	>
		<span class="picker-value">{shown}</span>
		<span class="picker-caret" aria-hidden="true">▾</span>
	</button>

	{#if open}
		<div class="picker-pop">
			<input
				bind:this={input}
				bind:value={query}
				oninput={() => (active = 0)}
				{onkeydown}
				class="picker-search"
				type="text"
				role="combobox"
				aria-expanded="true"
				aria-controls="{uid}-list"
				aria-activedescendant="{uid}-opt-{active}"
				aria-autocomplete="list"
				aria-label="search for what {label} does"
				placeholder="search keys, media, mouse…"
				autocomplete="off"
				spellcheck="false"
			/>
			<ul class="picker-list" id="{uid}-list" role="listbox" aria-label={label} bind:this={list}>
				{#each results as o, i (o.id)}
					{#if grouped && o.group && (i === 0 || results[i - 1].group !== o.group)}
						<li class="picker-header" role="presentation">{o.group}</li>
					{/if}
					<li
						id="{uid}-opt-{i}"
						class="picker-option"
						class:active={i === active}
						role="option"
						aria-selected={o === current}
						data-index={i}
						onpointerdown={(e) => {
							e.preventDefault();
							pick(i);
						}}
						onpointermove={() => (active = i)}
					>
						<span>{o.label}</span>
						{#if !grouped && o.group}
							<span class="picker-group">{o.group}</span>
						{/if}
					</li>
				{:else}
					<li class="picker-empty">nothing matches “{query}”</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		min-width: 0;
	}

	.picker-btn {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.6rem 1rem;
		font-size: 1rem;
		font-family: inherit;
		text-align: left;
		color: var(--color-text);
		background: var(--color-bg);
		border: solid calc(var(--border-width) / 2) var(--color-text);
		border-radius: var(--radius-pill);
		transition:
			border-color 0.15s,
			background 0.15s;
	}

	.picker-btn:hover:not(:disabled) {
		border-style: dotted;
	}

	.picker.open .picker-btn {
		background: var(--color-text);
		color: var(--color-bg);
	}

	.picker-btn:disabled {
		cursor: not-allowed;
		color: var(--color-text-soft);
		border-color: var(--color-bg-soft);
		background: var(--color-bg-soft);
	}

	.picker-value {
		flex: 1;
		font-weight: bold;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.picker-group {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--color-text-soft);
		white-space: nowrap;
	}

	.picker.open .picker-caret {
		color: var(--color-bg);
		opacity: 0.7;
	}

	.picker-caret {
		color: var(--color-text-soft);
	}

	.picker-pop {
		position: absolute;
		z-index: 20;
		top: calc(100% + 0.5rem);
		left: 0;
		width: max(100%, 20rem);
		background: var(--color-bg);
		border: solid calc(var(--border-width) / 2) var(--color-text);
		border-radius: var(--radius-card);
		box-shadow: 0 0.75rem 2rem rgba(0, 0, 0, 0.18);
		overflow: hidden;
	}

	.picker-search {
		width: 100%;
		box-sizing: border-box;
		border: none;
		border-bottom: solid calc(var(--border-width) / 4) var(--color-bg-soft);
		background: var(--color-bg);
		color: var(--color-text);
		font-family: inherit;
		font-size: 1rem;
		padding: 0.85rem 1rem;
		outline: none;
	}

	.picker-list {
		list-style: none;
		margin: 0;
		padding: 0.35rem;
		max-height: 18rem;
		overflow-y: auto;
	}

	.picker-header {
		font-size: 0.75rem;
		font-weight: bold;
		color: var(--color-text-soft);
		padding: 0.75rem 0.75rem 0.25rem;
	}

	.picker-option {
		display: flex;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.5rem 0.75rem;
		border-radius: 0.6rem;
		font-size: 1rem;
		cursor: pointer;
		white-space: pre;
	}

	.picker-option.active {
		background: var(--color-bg-soft);
	}

	.picker-option[aria-selected='true'] {
		font-weight: bold;
	}

	.picker-option[aria-selected='true']::after {
		content: '✓';
		margin-left: auto;
	}

	.picker-empty {
		padding: 0.75rem;
		color: var(--color-text-soft);
		font-size: 0.95rem;
	}
</style>
