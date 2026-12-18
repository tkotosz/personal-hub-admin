import { useId } from 'react';
import type { Story } from './edition.ts';

// Local print-style covers. A feed never gets a tracking request when its card appears.
export function Artwork({ story }: { story: Story }) {
  const id = useId();
  const video = story.section === 'YouTube';
  const cinema = story.section === 'Cinema';
  const hills = video || (story.section === 'News' && story.id.charCodeAt(story.id.length - 1) % 2 === 0);
  const [sky, gold, sun, far, mid, front] = cinema
    ? ['#463369', '#ee7480', '#ffc08b', '#bc526b', '#673557', '#261935']
    : video
      ? ['#145668', '#91d8c6', '#ffe2a6', '#55a49f', '#236775', '#0c3546']
      : hills
        ? ['#6675a0', '#ffc996', '#ffefc2', '#c98174', '#705372', '#303249']
        : ['#ee7655', '#ffc672', '#fff1bb', '#da6441', '#9d4040', '#382733'];
  const times = (n: number) => Array.from({ length: n }, (_, i) => i);
  return (
    <svg className="db-art" viewBox="0 0 640 290" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={sky} />
          <stop offset=".65" stopColor={gold} />
          <stop offset="1" stopColor={far} />
        </linearGradient>
        <filter id={id + 'grain'}>
          <feTurbulence baseFrequency=".7" numOctaves="3" stitchTiles="stitch" />
        </filter>
      </defs>
      <path fill={`url(#${id})`} d="M0 0H640V290H0Z" />
      <circle cx={cinema ? 330 : 421} cy="126" r={cinema ? 92 : 75} fill={sun} />
      {times(12).map((i) => (
        <rect key={i} x={((i * 173) % 675) - 48} y={38 + i * 11} width={34 + i * 6} height={(i % 3) + 1} rx="2" fill={gold} opacity=".68" />
      ))}
      {cinema ? (
        <>
          <path d="M0 0L260 197H0M640 0L394 197H640" fill={sun} opacity=".24" />
          <path d="M0 200L320 163L640 200V290H0" fill={front} />
          {times(3).map((i) => (
            <g key={i} transform={`translate(${-i * 22} ${190 + i * 41})`} fill={[far, mid, front][i]}>
              {times(12).map((j) => (
                <rect key={j} x={j * 62 - 26} y={Math.sin(j * 0.6) * 9} width="60" height="85" rx="18" />
              ))}
            </g>
          ))}
          <path d="M299 78L378 122L299 166Z" fill={front} />
        </>
      ) : (
        <>
          <path fill={far} d="M0 135L63 97L151 151L225 119L293 155L353 129L447 162L551 95L640 146V210H0" />
          <path fill={mid} d="M0 124L125 141L198 172L319 150L425 190L557 138L640 107V215H0" />
          {hills ? (
            <>
              <path fill={front} d="M0 112Q150 185 360 207Q540 183 640 144V220H0" />
              {times(60).map((i) => {
                const x = (i * 127) % 650;
                const y = 206 - Math.pow(Math.abs(x - 345) / 345, 2) * 78;
                const h = 12 + ((i * 19) % 58);
                return (
                  <path
                    key={i}
                    fill={front}
                    transform={`translate(${x} ${y}) scale(${h / 50})`}
                    d="M0 -50L-9 -21H-5L-14 3H-3V35H3V3H14L5 -21H9Z"
                  />
                );
              })}
            </>
          ) : (
            <g fill={front}>
              {times(50).map((i) => (
                <rect key={i} x={i * 13} y={171 + ((i * 37) % 24)} width="15" height="44" />
              ))}
              <g transform="translate(200 0)">
                <path d="M-145 204V168L-111 153L-90 165V144L-62 137L-47 158H-36V125H36V158H47L62 137L90 144V165L111 153L145 168V204Z" />
                <path d="M-31 125Q-31 101 0 84Q31 101 31 125M-5 90L0 55L5 90" />
                {[-118, -87, -57, -36, 36, 57, 87, 118].map((x) => (
                  <path key={x} transform={`translate(${x} ${Math.abs(x) * 0.39})`} d="M-6 146V101L0 67L6 101V146Z" />
                ))}
                {times(34).map((i) => (
                  <path key={i} fill={gold} opacity=".78" d={`M${i * 8 - 134} 192v-13l2-4 2 4v13z`} />
                ))}
              </g>
              <path d="M333 186H640V198H333ZM500 191V134H532V191H524V152H508V191Z" />
              <path fill="none" stroke={front} strokeWidth="4" d="M320 190Q433 188 504 134H528Q576 177 660 182" />
              {times(19).map((i) => (
                <path key={i} stroke={front} strokeWidth="1.8" d={`M${350 + i * 16} 186v-${Math.max(0, 49 - Math.abs(10 - i) * 6)}`} />
              ))}
            </g>
          )}
          <path fill={mid} d="M0 205H640V290H0Z" />
          {times(100).map((i) => (
            <rect
              key={i}
              x={((i * 149) % 720) - 75}
              y={206 + ((i * 31) % 84)}
              width={14 + (i % 74)}
              height={(i % 4) + 1}
              rx="2"
              fill={i % 2 ? far : front}
              opacity=".65"
            />
          ))}
          {times(18).map((i) => (
            <rect
              key={i}
              x={385 + Math.sin(i * 28) * 27}
              y={205 + i * 5}
              width={62 + Math.sin(i) * 28}
              height="3"
              rx="2"
              fill={i % 3 ? gold : sun}
            />
          ))}
          <path fill={front} d="M0 229L60 249L122 248L246 290H0M640 236L525 274L461 290H640" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              transform={`translate(${275 + i * 22} ${63 + Math.sin(i * 4) * 16}) scale(${0.92 - i * 0.08})`}
              fill={front}
              d="M-14 -7Q-5 -7 0 0Q5 -7 14 -6Q4 -4 0 5Q-4 -4 -14 -7"
            />
          ))}
          {video && (
            <g transform="translate(320 145)">
              <circle r="46" fill={front} opacity=".88" />
              <path d="M-11 -18L19 0L-11 18Z" fill={sun} />
            </g>
          )}
        </>
      )}
      <path d="M0 0H640V290H0Z" filter={`url(#${id}grain)`} opacity=".135" />
    </svg>
  );
}
