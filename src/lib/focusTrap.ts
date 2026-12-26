const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

function isVisible(el: HTMLElement): boolean {
	if (el.closest('[inert]')) return false;
	if (el.getAttribute('aria-hidden') === 'true') return false;
	if (el.tabIndex < 0) return false;
	const style = getComputedStyle(el);
	if (style.visibility === 'hidden' || style.display === 'none') return false;
	return el.getClientRects().length > 0;
}

export function getFocusable(root: HTMLElement): HTMLElement[] {
	return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isVisible);
}

export function activeDialog(root: ParentNode = document): HTMLElement | null {
	const dialogs = root.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
	return dialogs.item(dialogs.length - 1);
}

/** Keep Tab / Shift+Tab inside `dialog`. Call from a keydown handler. */
export function trapTab(dialog: HTMLElement, event: KeyboardEvent): void {
	if (event.key !== 'Tab') return;
	const items = getFocusable(dialog);
	const active = document.activeElement;
	if (items.length === 0) {
		event.preventDefault();
		dialog.focus();
		return;
	}
	const first = items[0];
	const last = items[items.length - 1];
	const inside = active instanceof Node && dialog.contains(active);
	if (event.shiftKey) {
		if (!inside || active === first || active === dialog) {
			event.preventDefault();
			last.focus();
		}
		return;
	}
	if (!inside || active === last) {
		event.preventDefault();
		first.focus();
	}
}

/** Local Tab trap for a dialog root. Initial focus stays with the dialog itself. */
export function dialogFocus(node: HTMLElement) {
	function onKeydown(event: KeyboardEvent) {
		trapTab(node, event);
	}
	node.addEventListener('keydown', onKeydown);
	return {
		destroy() {
			node.removeEventListener('keydown', onKeydown);
		}
	};
}
