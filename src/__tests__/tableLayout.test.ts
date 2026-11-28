import { computeResponsiveTableLayout } from '@/components/tables/tableLayout';

describe('computeResponsiveTableLayout', () => {
  it('stretches columns to fill 100% of portrait width when there are few columns', () => {
    const portrait0 = computeResponsiveTableLayout(360, 0);
    expect(portrait0.needsHorizontalScroll).toBe(false);
    expect(portrait0.stickyTotalWidth + portrait0.scrollableTotalWidth).toBe(358);
    expect(portrait0.ingredientWidth).toBeGreaterThan(100);
    expect(portrait0.noteWidth).toBeGreaterThan(120);

    const portrait2 = computeResponsiveTableLayout(360, 2);
    expect(portrait2.needsHorizontalScroll).toBe(false);
    expect(portrait2.stickyTotalWidth + portrait2.scrollableTotalWidth).toBe(358);
    expect(portrait2.dateWidth).toBeGreaterThanOrEqual(54);
  });

  it('stretches columns to fill 100% of landscape width without empty void on the right', () => {
    const landscape2 = computeResponsiveTableLayout(780, 2);
    expect(landscape2.needsHorizontalScroll).toBe(false);
    expect(landscape2.fontScale).toBe('comfortable');
    expect(landscape2.stickyTotalWidth + landscape2.scrollableTotalWidth).toBe(778);
    expect(landscape2.dateWidth).toBeGreaterThan(95);
    expect(landscape2.noteWidth).toBeGreaterThan(170);

    const landscape6 = computeResponsiveTableLayout(780, 6);
    expect(landscape6.needsHorizontalScroll).toBe(false);
    expect(landscape6.stickyTotalWidth + landscape6.scrollableTotalWidth).toBe(778);
    expect(landscape6.dateWidth).toBeGreaterThanOrEqual(62);
  });

  it('keeps readable minimum column widths and enables horizontal scroll when many columns exist', () => {
    const portrait8 = computeResponsiveTableLayout(360, 8);
    expect(portrait8.needsHorizontalScroll).toBe(true);
    expect(portrait8.fontScale).toBe('compact');
    expect(portrait8.ingredientWidth).toBeGreaterThanOrEqual(90);
    expect(portrait8.dateWidth).toBeGreaterThanOrEqual(62);
    expect(portrait8.noteWidth).toBeGreaterThanOrEqual(110);

    const landscape12 = computeResponsiveTableLayout(780, 12);
    expect(landscape12.needsHorizontalScroll).toBe(true);
    expect(landscape12.dateWidth).toBeGreaterThanOrEqual(62);
  });
});
