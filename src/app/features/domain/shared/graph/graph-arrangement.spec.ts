import { mergeArrangement } from './graph-arrangement';

describe('mergeArrangement', () => {
  it('saves moved and new nodes without overwriting or dropping the others', () => {
    const merged = mergeArrangement(
      { dragged: [0.1, 0.1], still: [0.2, 0.2], filteredOut: [0.3, 0.3] },
      { dragged: [0.1, 0.1], still: [0.5, 0.5], added: [0.6, 0.6] },
      { dragged: [0.9, 0.9], still: [0.5, 0.5], added: [0.6, 0.6] },
    );

    expect(merged).toEqual({
      dragged: [0.9, 0.9],
      still: [0.2, 0.2],
      filteredOut: [0.3, 0.3],
      added: [0.6, 0.6],
    });
  });
});
