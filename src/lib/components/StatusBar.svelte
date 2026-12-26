<div
	class="status-bar relative z-20 flex h-[47px] shrink-0 items-center justify-between bg-[#000000] px-6 text-[15px] text-[#F3F3F3]"
	aria-hidden="true"
>
	<span class="num">9:41</span>
	<span class="flex items-center gap-1.5">
		<svg width="16" height="11" viewBox="0 0 17 12" fill="currentColor">
			<rect x="0" y="7" width="3" height="5" rx="0.6" />
			<rect x="4.5" y="5" width="3" height="7" rx="0.6" />
			<rect x="9" y="2.5" width="3" height="9.5" rx="0.6" />
			<rect x="13.5" y="0" width="3" height="12" rx="0.6" />
		</svg>
		<svg width="14" height="11" viewBox="0 0 15 12" fill="none">
			<path
				d="M1.2 4.6c3.4-3.2 9.2-3.2 12.6 0"
				stroke="currentColor"
				stroke-width="1.4"
				stroke-linecap="round"
			/>
			<path
				d="M3.4 7c2.2-2 5.9-2 8.2 0"
				stroke="currentColor"
				stroke-width="1.4"
				stroke-linecap="round"
			/>
			<circle cx="7.5" cy="10" r="1.15" fill="currentColor" />
		</svg>
		<svg width="24" height="11" viewBox="0 0 25 12">
			<rect
				x="0.6"
				y="0.6"
				width="21"
				height="10.8"
				rx="2.4"
				stroke="currentColor"
				stroke-width="1.2"
				fill="none"
			/>
			<rect x="2" y="2" width="16.2" height="8" rx="1.2" fill="currentColor" />
			<path d="M23 4.2v3.6c.8-.3 1.3-1 1.3-1.8s-.5-1.5-1.3-1.8z" fill="currentColor" />
		</svg>
	</span>
</div>

<style>
	/*
	 * Soft depth shadow under the status bar, lighter than the filter bar's. Out of flow, so the
	 * 47px height is untouched, and click-through. While the filter bar is pinned it sits exactly
	 * under this shadow and paints over it (same z-index, later in the DOM), so the two never add
	 * up into a dark band; the shadow only shows over the content scrolling beneath the status bar.
	 */
	.status-bar::after {
		content: '';
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		height: 8px;
		background: linear-gradient(
			to bottom,
			rgba(0, 0, 0, 0.2) 0%,
			rgba(0, 0, 0, 0.1) 45%,
			rgba(0, 0, 0, 0) 100%
		);
		pointer-events: none;
	}
</style>
