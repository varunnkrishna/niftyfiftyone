import type { Day } from '../../content/schema';

type Nifty = NonNullable<Day['nifty']>;

export interface ChartGeometry {
	width: number;
	height: number;
	linePath: string;
	areaPath: string;
	prevCloseY: number;
	openPoint: { x: number; y: number };
	highPoint: { x: number; y: number };
	closePoint: { x: number; y: number };
	padding: { top: number; right: number; bottom: number; left: number };
}

function timeToMinutes(t: string): number {
	const [h, m] = t.split(':').map(Number);
	return h * 60 + m;
}

export function buildChartGeometry(
	nifty: Nifty,
	viewBox: { width: number; height: number } = { width: 600, height: 260 },
): ChartGeometry {
	const { intraday, prevClose, dayHigh, dayLow, open, dayHighTime } = nifty;
	const padding = { top: 20, right: 8, bottom: 12, left: 8 };
	const innerWidth = viewBox.width - padding.left - padding.right;
	const innerHeight = viewBox.height - padding.top - padding.bottom;

	const startMin = timeToMinutes(intraday[0].t);
	const endMin = timeToMinutes(intraday[intraday.length - 1].t);
	const timeSpan = endMin - startMin || 1;

	const minP = Math.min(dayLow, prevClose);
	const maxP = Math.max(dayHigh, prevClose);
	const priceRange = maxP - minP || 1;

	const xFor = (t: string) => padding.left + ((timeToMinutes(t) - startMin) / timeSpan) * innerWidth;
	const yFor = (p: number) => padding.top + (1 - (p - minP) / priceRange) * innerHeight;

	const points = intraday.map((pt) => ({ x: xFor(pt.t), y: yFor(pt.p) }));
	const linePath = points.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' ');

	const floorY = padding.top + innerHeight;
	const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(2)},${floorY.toFixed(2)} L${points[0].x.toFixed(2)},${floorY.toFixed(2)} Z`;

	return {
		width: viewBox.width,
		height: viewBox.height,
		linePath,
		areaPath,
		prevCloseY: yFor(prevClose),
		openPoint: { x: xFor(intraday[0].t), y: yFor(open) },
		highPoint: { x: xFor(dayHighTime), y: yFor(dayHigh) },
		closePoint: points[points.length - 1],
		padding,
	};
}
