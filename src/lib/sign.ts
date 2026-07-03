export type Sign = 'positive' | 'negative' | 'neutral';

export function signOf(n: number): Sign {
	if (n > 0) return 'positive';
	if (n < 0) return 'negative';
	return 'neutral';
}

export function signTextClass(sign: Sign): string {
	if (sign === 'positive') return 'text-positive';
	if (sign === 'negative') return 'text-negative';
	return 'text-muted';
}

export function signCardClass(sign: Sign): string {
	if (sign === 'positive') return 'bg-card-positive';
	if (sign === 'negative') return 'bg-card-negative';
	return 'bg-background';
}
