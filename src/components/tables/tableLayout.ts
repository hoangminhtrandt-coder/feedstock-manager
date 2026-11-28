export interface ResponsiveTableLayout {
  ingredientWidth: number;
  proposedWidth: number;
  dateWidth: number;
  noteWidth: number;
  needsHorizontalScroll: boolean;
  stickyTotalWidth: number;
  scrollableTotalWidth: number;
  fontScale: 'compact' | 'normal' | 'comfortable';
}

const MIN_INGREDIENT_W = 86;
const MIN_PROPOSED_W = 54;
const MIN_DATE_W = 54;
const MIN_NOTE_W = 104;
const STICKY_DIVIDER_PX = 2;

export function computeResponsiveTableLayout(
  containerWidth: number,
  dateCount: number
): ResponsiveTableLayout {
  const safeContainer = Math.max(280, Math.floor(containerWidth));
  const availableWidth = safeContainer - STICKY_DIVIDER_PX;

  // Slightly wider minimum date column when horizontal scrolling is required so numbers stay airy
  const minDateForMany = dateCount > 4 ? 62 : MIN_DATE_W;
  const minTotal =
    MIN_INGREDIENT_W + MIN_PROPOSED_W + dateCount * minDateForMany + MIN_NOTE_W;

  if (minTotal <= availableWidth) {
    const extra = availableWidth - minTotal;
    const wIng = 1.6;
    const wProp = 1.0;
    const wDate = 1.05;
    const wNote = 1.85;
    const totalWeight = wIng + wProp + dateCount * wDate + wNote;

    const ingredientWidth = Math.floor(MIN_INGREDIENT_W + (extra * wIng) / totalWeight);
    const proposedWidth = Math.floor(MIN_PROPOSED_W + (extra * wProp) / totalWeight);
    const dateWidth =
      dateCount > 0
        ? Math.floor(minDateForMany + (extra * wDate) / totalWeight)
        : 0;
    // Assign any rounding remainder to noteWidth so columns sum exactly to availableWidth
    const usedSoFar = ingredientWidth + proposedWidth + dateCount * dateWidth;
    const noteWidth = Math.max(MIN_NOTE_W, availableWidth - usedSoFar);

    const stickyTotalWidth = ingredientWidth + proposedWidth;
    const scrollableTotalWidth = dateCount * dateWidth + noteWidth;

    return {
      ingredientWidth,
      proposedWidth,
      dateWidth,
      noteWidth,
      needsHorizontalScroll: false,
      stickyTotalWidth,
      scrollableTotalWidth,
      fontScale: safeContainer >= 560 ? 'comfortable' : 'normal',
    };
  }

  // Many columns: keep readable minimum widths and enable horizontal scrolling
  const ingredientWidth = 92;
  const proposedWidth = 60;
  const dateWidth = 64;
  const noteWidth = 114;

  return {
    ingredientWidth,
    proposedWidth,
    dateWidth,
    noteWidth,
    needsHorizontalScroll: true,
    stickyTotalWidth: ingredientWidth + proposedWidth,
    scrollableTotalWidth: dateCount * dateWidth + noteWidth,
    fontScale: 'compact',
  };
}
