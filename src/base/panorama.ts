import { at, cls, dot, fromStart, grad, oval, path, rand, rect, repeat } from './svg.ts';

// The skyline stays at the horizon as the tower scrolls. Coordinates are local
// to the landscape so even a short screen keeps the river in view.
export const panorama = () =>
  fromStart(() => {
    const far = 'var(--far)',
      near = 'var(--near)',
      ink = 'var(--ink)',
      light = 'var(--windows)';
    const houses = (color: string, count: number, step: number) =>
      repeat(count, (i) => {
        const h = 12 + rand(26),
          w = step - 1;
        return at(
          i * step,
          -h,
          rect(0, 0, w, h, color) +
            rect(3, -9, 3, 10, color) +
            path(`M-1 0L4 -6H${w - 4}L${w + 1} 0Z`, color) +
            repeat(Math.floor(h / 7) * 3, (j) => (rand(4) ? '' : rect(3 + ((j % 3) * step) / 4, 3 + 7 * Math.floor(j / 3), 2, 3, light))),
        );
      });
    const palace =
      path('M-126 0V-26H126V0ZM-26 -24V-48H26V-24M-20 -48Q-20 -70 0 -81Q20 -70 20 -48Z', near) +
      path('M0 -79V-96M-25 -48H25M-126 -26H126', 'none', near, 3) +
      repeat(9, (i) =>
        at(
          (i - 4) * 28,
          i === 4 ? -42 : -22,
          path('M-9 0L0 -12L9 0ZM-12 0L-10 -23L-8 0M8 0L10 -23L12 0', near) + repeat(3, (j) => rect(j * 6 - 7, 3, 3, 8, light, 1.5)),
        ),
      ) +
      repeat(41, (i) => rect(i * 6 - 121, -9, 2, 5, light, 1));
    const bridge =
      path('M-300 0H300M-18 15V-53H18V15', 'none', ink, 7) +
      path('M-300 -54Q-150 38 0 -54Q150 38 300 -54', 'none', ink, 3) +
      repeat(51, (i) => {
        const x = i * 12 - 300,
          t = Math.abs(x) / 300;
        return rect(x, -54 + 184 * t * (1 - t), 1, 54 - 184 * t * (1 - t), ink) + dot(x, -4, 1.3, light);
      }) +
      rect(-25, -60, 50, 9, ink) +
      rect(-28, 10, 56, 12, ink) +
      rect(-4, -2, 8, 15, ink);
    const clouds = repeat(14, (i) =>
      at(
        rand(1400),
        30 + rand(260),
        `<g transform="scale(${0.4 + rand(10) / 10})">` +
          path('M-95 0Q-88 -4 -52 -5Q-40 -20 -24 -15C-10 -55 35 -46 41 -17Q64 -22 76 -6L116 -2Q34 5 -95 0', '#fff4db') +
          oval(32, 10, 42, 1.4, '#fff4db') +
          '</g>',
      ),
    );
    const scene = `<svg viewBox="0 0 1400 400" preserveAspectRatio="none" class="atmosphere">
    ${cls(
      'stars',
      repeat(190, () => dot(rand(1400), rand(400), rand(12) / 10 + 0.3, '#fff4dc')),
    )}
    ${cls('clouds', clouds)}
    </svg>
    <svg viewBox="0 0 1400 320" preserveAspectRatio="none" class="river">
    <defs>${grad('water', 'var(--river)', ink)}</defs>
    ${path('M0 40Q130 -4 246 62T540 68T875 58T1200 70L1400 32V208H0Z', far)}
    ${path('M0 80Q130 44 260 107T570 95T1010 100T1400 80V210H0Z', near, 'none', 0, 'opacity=".45"')}
    ${at(0, 188, houses(near, 70, 20))}
    ${rect(0, 188, 1400, 132, 'url(#water)')}
    ${repeat(480, () => rect(rand(1400), 190 + rand(130), 3 + rand(31), 1 + rand(2), rand(5) ? '#ffffff17' : light, 1, 'opacity=".45"'))}
    ${at(0, 320, houses(ink, 50, 28))}
    </svg>
    <svg class="landmark west" viewBox="-150 -110 300 110">${palace}</svg>
    <svg class="landmark east" viewBox="-150 -110 300 110">${bridge}</svg>
    <div class="orb"></div>`;
    return scene;
  });
