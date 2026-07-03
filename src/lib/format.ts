import type { Sign } from './sign';

export function formatIndexValue(n: number): string {
	return n.toLocaleString('en-IN');
}

export function formatPct(n: number): string {
	return `${Math.abs(n).toFixed(1)}%`;
}

export function formatSignedPts(n: number): string {
	const abs = Math.abs(n).toLocaleString('en-IN');
	return n < 0 ? `−${abs}` : `+${abs}`;
}

export function arrowFor(sign: Sign): string {
	if (sign === 'positive') return '▲';
	if (sign === 'negative') return '▼';
	return '';
}

export function formatTime12h(t: string): string {
	const [hStr, mStr] = t.split(':');
	let h = parseInt(hStr, 10);
	const period = h >= 12 ? 'pm' : 'am';
	h = h % 12;
	if (h === 0) h = 12;
	return `${h}:${mStr}${period}`;
}

export function formatWeekday(date: string): string {
	return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });
}

export function formatCrores(n: number): string {
	const abs = Math.abs(n).toLocaleString('en-IN');
	return `₹${abs} cr`;
}

export function trendArrow(trend: 'rising' | 'falling' | 'flat'): string {
	if (trend === 'rising') return '↗';
	if (trend === 'falling') return '↘';
	return '→';
}

export function actionWord(sign: Sign): string {
	if (sign === 'negative') return 'sold';
	if (sign === 'positive') return 'bought';
	return '';
}

export function actionGerund(sign: Sign): string {
	if (sign === 'negative') return 'selling';
	if (sign === 'positive') return 'buying';
	return 'flat activity';
}

