import { computeResponsiveTableLayout } from '@/components/tables/tableLayout';

describe('computeResponsiveTableLayout', () => {
  it('stretches columns to fill 100% width in portrait with 0 date columns', () => {
    const layout = computeResponsiveTableLayout(360, 0);
    expect(layout.needsHorizontalScroll).toBe(false);
    expect(layout.dateWidth).toBe(0);
    expect(layout.stickyTotalWidth + layout.scrollableTotalWidth + 2).toBe(360);
    expect(layout.noteWidth).toBeGreaterThanOrEqual(130);
    expect(layout.ingredientWidth).toBeGreaterThanOrEqual(95);
  });

  it('fits 3 date columns completely without horizontal scroll on portrait iPhone and Android widths', () => {
    for (const width of [326, 356, 396]) {
      const layout = computeResponsiveTableLayout(width, 3);
      expect(layout.needsHorizontalScroll).toBe(false);
      expect(layout.stickyTotalWidth + layout.scrollableTotalWidth + 2).toBe(width);
      expect(layout.noteWidth).toBeGreaterThanOrEqual(86);
      expect(layout.dateWidth).toBeGreaterThanOrEqual(42);
    }
  });

  it('stretches columns evenly across landscape screen with 2 date columns', () => {
    const layout = computeResponsiveTableLayout(760, 2);
    expect(layout.needsHorizontalScroll).toBe(false);
    expect(layout.fontScale).toBe('comfortable');
    expect(layout.stickyTotalWidth + layout.scrollableTotalWidth + 2).toBe(760);
    expect(layout.dateWidth).toBeGreaterThan(95);
    expect(layout.noteWidth).toBeGreaterThan(200);
  });

  it('fits 6 date columns cleanly across landscape mode without horizontal scroll', () => {
    const layout = computeResponsiveTableLayout(760, 6);
    expect(layout.needsHorizontalScroll).toBe(false);
    expect(layout.stickyTotalWidth + layout.scrollableTotalWidth + 2).toBe(760);
    expect(layout.dateWidth).toBeGreaterThanOrEqual(56);
    expect(layout.noteWidth).toBeGreaterThanOrEqual(96);
  });

  it('enables horizontal scroll with comfortable minimum widths when too many date columns exist', () => {
    const portraitMany = computeResponsiveTableLayout(360, 8);
    expect(portraitMany.needsHorizontalScroll).toBe(true);
    expect(portraitMany.dateWidth).toBe(64);
    expect(portraitMany.noteWidth).toBe(114);
    expect(portraitMany.fontScale).toBe('compact');

    const landscapeMany = computeResponsiveTableLayout(760, 12);
    expect(landscapeMany.needsHorizontalScroll).toBe(true);
    expect(landscapeMany.scrollableTotalWidth).toBe(12 * 64 + 114);
  });

  it('uses wider readable desktop minimums on Windows without clipping status pills', () => {
    const desktopFit = computeResponsiveTableLayout(1160, 5, { desktop: true });
    expect(desktopFit.needsHorizontalScroll).toBe(false);
    expect(desktopFit.fontScale).toBe('comfortable');
    expect(desktopFit.stickyTotalWidth + desktopFit.scrollableTotalWidth + 2).toBe(1160);
    expect(desktopFit.noteWidth).toBeGreaterThanOrEqual(148);
    expect(desktopFit.ingredientWidth).toBeGreaterThanOrEqual(128);

    const desktopScroll = computeResponsiveTableLayout(1160, 14, { desktop: true });
    expect(desktopScroll.needsHorizontalScroll).toBe(true);
    expect(desktopScroll.fontScale).toBe('comfortable');
    expect(desktopScroll.ingredientWidth).toBe(148);
    expect(desktopScroll.noteWidth).toBe(156);
    expect(desktopScroll.dateWidth).toBe(82);
  });
});
