import * as vscode from 'vscode';

export function getElapsedLabel(seconds: number): string {
	const mins = Math.floor(seconds / 60);
	const secs = seconds % 60;
	return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export function throttle<T extends (...args: unknown[]) => void>(fn: T, delayMs: number): T {
	let last = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	return ((...args: unknown[]) => {
		const now = Date.now();
		const remaining = delayMs - (now - last);
		if (remaining <= 0) {
			if (timer) {
				clearTimeout(timer);
				timer = undefined;
			}
			last = now;
			fn(...args);
		} else if (!timer) {
			timer = setTimeout(() => {
				last = Date.now();
				timer = undefined;
				fn(...args);
			}, remaining);
		}
	}) as T;
}

export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}
