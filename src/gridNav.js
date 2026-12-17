// Pure keyboard navigation for a card grid laid out row-major in `columns`.
// Left/Right step by one and wrap; Up/Down step a whole row and never wrap.
// Down into a ragged last row with no card in this column selects the last card.
export function gridMove(index, count, columns, dir) {
  if (count <= 0) return 0;
  if (dir === 'left') return (index - 1 + count) % count;
  if (dir === 'right') return (index + 1) % count;
  if (dir === 'up') return index - columns >= 0 ? index - columns : index;
  if (dir === 'down') {
    if (index + columns < count) return index + columns;
    const lastRowStart = Math.floor((count - 1) / columns) * columns;
    return index < lastRowStart ? count - 1 : index;
  }
  return index;
}
