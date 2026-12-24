// What the tests of Base share (base.test.mjs, base-rooms.test.mjs).

/**
 * Opens every part of the tower and starts everything that can be replayed in it. Clicked in the page: the rooms are under each
 * other, and some of what is on them moves.
 */
export const openAndReplayAll = (page) =>
  page.evaluate(async () => {
    const dialog = document.querySelector('#dialog');
    const open = (part) => part.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const parts = [...document.querySelectorAll('#svg .room, #svg .tank')];
    const silent = [];
    let replays = 0;
    for (const part of parts) {
      open(part);
      if (!dialog.open || !dialog.querySelector('h2')?.textContent) silent.push(part.id);
      const buttons = dialog.querySelectorAll('[data-play]').length;
      for (let i = 0; i < buttons; i++) {
        if (!dialog.open) open(part);
        dialog.querySelectorAll('[data-play]')[i].click();
        replays++;
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      dialog.close();
    }
    return { opened: parts.length, silent, replays };
  });
