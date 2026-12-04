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

export interface ResponsiveTableLayoutOptions {
  desktop?: boolean;
}

const MIN_INGREDIENT_W = 64;
const MIN_PROPOSED_W = 44;
const MIN_DATE_W_COMPACT = 42;
const MIN_DATE_W_WIDE = 56;
const MIN_NOTE_W_COMPACT = 86;
const MIN_NOTE_W_WIDE = 96;
const STICKY_DIVIDER_PX = 2;

export function computeResponsiveTableLayout(
  containerWidth: number,
  dateCount: number,
  options?: ResponsiveTableLayoutOptions
): ResponsiveTableLayout {
  const isDesktop = Boolean(options?.desktop);
  const safeContainer = Math.max(280, Math.floor(containerWidth));
  const availableWidth = safeContainer - STICKY_DIVIDER_PX;

  const minIngredient = isDesktop ? 128 : MIN_INGREDIENT_W;
  const minProposed = isDesktop ? 76 : MIN_PROPOSED_W;
  const minDate = isDesktop
    ? 74
    : dateCount > 4
      ? MIN_DATE_W_WIDE
      : MIN_DATE_W_COMPACT;
  const minNote = isDesktop
    ? 148
    : dateCount > 4
      ? MIN_NOTE_W_WIDE
      : MIN_NOTE_W_COMPACT;
  const minTotal = minIngredient + minProposed + dateCount * minDate + minNote;

  if (minTotal <= availableWidth) {
    const extra = availableWidth - minTotal;
    const wIng = 1.45;
    const wProp = 0.95;
    const wDate = 1.0;
    const wNote = 1.95;
    const totalWeight = wIng + wProp + dateCount * wDate + wNote;

    const ingredientWidth = Math.floor(minIngredient + (extra * wIng) / totalWeight);
    const proposedWidth = Math.floor(minProposed + (extra * wProp) / totalWeight);
    const dateWidth =
      dateCount > 0
        ? Math.floor(minDate + (extra * wDate) / totalWeight)
        : 0;
    // Assign any rounding remainder to noteWidth so columns sum exactly to availableWidth
    const usedSoFar = ingredientWidth + proposedWidth + dateCount * dateWidth;
    const noteWidth = Math.max(minNote, availableWidth - usedSoFar);

    const stickyTotalWidth = ingredientWidth + proposedWidth;
    const scrollableTotalWidth = dateCount * dateWidth + noteWidth;

    let fontScale: ResponsiveTableLayout['fontScale'] = 'normal';
    if (isDesktop || safeContainer >= 560) {
      fontScale = 'comfortable';
    } else if (dateCount >= 3 && safeContainer < 410) {
      fontScale = 'compact';
    }

    return {
      ingredientWidth,
      proposedWidth,
      dateWidth,
      noteWidth,
      needsHorizontalScroll: false,
      stickyTotalWidth,
      scrollableTotalWidth,
      fontScale,
    };
  }

  // Many columns beyond screen width: keep readable fixed minimums and scroll horizontally
  const ingredientWidth = isDesktop ? 148 : 92;
  const proposedWidth = isDesktop ? 84 : 60;
  const dateWidth = isDesktop ? 82 : 64;
  const noteWidth = isDesktop ? 156 : 114;

  return {
    ingredientWidth,
    proposedWidth,
    dateWidth,
    noteWidth,
    needsHorizontalScroll: true,
    stickyTotalWidth: ingredientWidth + proposedWidth,
    scrollableTotalWidth: dateCount * dateWidth + noteWidth,
    fontScale: isDesktop ? 'comfortable' : 'compact',
  };
}
