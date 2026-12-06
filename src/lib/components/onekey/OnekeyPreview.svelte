<script lang="ts">
	import type { Snippet } from 'svelte';
	import { darkMode } from '$lib/stores/theme';


	let {
		bottomCase = null,
		topCase = null,
		keycap = null,
		placeholder = 'pick your colors to preview your onekey',
		children
	}: {
		bottomCase?: string | null;
		topCase?: string | null;
		keycap?: string | null;
		placeholder?: string;
		children?: Snippet;
	} = $props();

	const hasAny = $derived(!!(bottomCase || topCase || keycap));
</script>

<div class="preview-stage" class:dark={$darkMode}>
	{#if hasAny}
		<div class="onekey-stack">
			{#if bottomCase}
				<img class="layer" src="/img/bottom-{bottomCase}.png" alt="" />
			{/if}
			{#if topCase}
				<img class="layer" src="/img/top-{topCase}.png" alt="" />
			{/if}
			{#if keycap}
				<img class="layer" src="/img/key-{keycap}.png" alt="" />
			{/if}
			{#if $darkMode}
				<img class="layer" src="/img/dark-mode.png" alt="" />
			{/if}
			{@render children?.()}
		</div>
	{:else}
		<span class="preview-note">{placeholder}</span>
	{/if}
</div>

<style>

	.preview-stage {
		width: 100%;
		min-height: 8rem;
		border-radius: var(--radius-card);
		
		background: repeating-linear-gradient(45deg, #dedede, #dedede 10px, #e8e8e8 10px, #e8e8e8 20px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: clamp(0.75rem, 2vw, 1.75rem);
		box-sizing: border-box;
		overflow: hidden;
	}

	.preview-stage.dark {
		background: repeating-linear-gradient(45deg, #333333, #333333 10px, #3d3d3d 10px, #3d3d3d 20px);
	}

	.onekey-stack {
		position: relative;
		width: 100%;
		aspect-ratio: 1285 / 622;
	}

	.layer {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		display: block;
		pointer-events: none;
	}

	.preview-note {
		font-size: 0.95rem;
		font-weight: 600;
		color: #999;
		text-align: center;
		padding: 1rem;
	}
</style>
