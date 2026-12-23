import { countPlanned, LunchTile, weeksQuery, type LunchAnswer } from '../../lunch/LunchTile.tsx';
import { latestMorning, type Morning } from '../../morning/daily.ts';
import { DaybreakTile } from '../../morning/DaybreakTile.tsx';
import { NextAnime } from '../../sync/AnimePage.tsx';
import { animeWindow, upcomingAnimeQuery, type UpcomingAnime } from '../../sync/anime.ts';
import { uploadsQuery, UploadRows, type Uploads } from '../../sync/UploadsPage.tsx';
import { OpeningRows, ReleaseNotice } from '../../sync/ReleasesPage.tsx';
import { country, releasesQuery, releaseWindow, type Releases } from '../../sync/releases.ts';
import { MovieRows } from '../../sync/MovieRows.tsx';
import { movies, moviesQuery, recentMovies, upcoming, type Discoveries } from '../../sync/movies.ts';
import { defineWidget } from '../widget.ts';

const filters = (option: string | null) => option === 'unknown' ? 'movies=1&unknown=1' : 'movies=1';

export const syncWidgets = [
  defineWidget<Morning>({
    id: 'sync.daybreak',
    service: 'sync',
    title: 'Daybreak',
    description: 'Stories left to flip in the morning edition',
    shape: 'tile',
    // Only tells whether Sync answers what Daybreak needs: the second step gathers the edition.
    query: 'query Daybreak { syncSources(first: 1) { nodes { id } } syncItems(first: 1) { nodes { id } } }',
    more: (_data, ask) => latestMorning(ask),
    draw: (morning) => <DaybreakTile {...morning} />,
    link: () => '/morning',
  }),
  defineWidget<LunchAnswer>({
    id: 'sync.lunch',
    service: 'sync',
    title: 'Tálválogató',
    description: 'Days planned from the next weekly lunch menu',
    shape: 'tile',
    query: weeksQuery,
    more: (data, ask) => countPlanned(data, ask),
    draw: (answer) => <LunchTile {...answer} />,
    link: () => '/lunch',
  }),
  defineWidget<Uploads>({
    id: 'sync.youtube',
    service: 'sync',
    title: 'YouTube',
    description: 'Five latest videos and Shorts from your subscriptions',
    shape: 'list',
    persist: false,
    query: uploadsQuery,
    draw: (data, _option, now) => <UploadRows data={data} now={now} />,
    link: () => '/sources?youtube=1',
  }),
  defineWidget<Discoveries>({
    id: 'sync.movies',
    service: 'sync',
    title: 'Movie discoveries',
    description: 'Five latest IMDb discoveries from this year onward',
    shape: 'list',
    options: [{ key: 'dated', label: 'This year onward' }, { key: 'unknown', label: 'Include unknown years' }],
    query: moviesQuery,
    more: recentMovies,
    draw: ({ syncItems }, option, now) => {
      const list = movies(syncItems.nodes).filter(m => upcoming(m, now.getFullYear(), option === 'unknown'));
      return <MovieRows list={list.slice(0, 5)} now={now} query={filters(option)} />;
    },
    link: option => '/sources?' + filters(option),
  }),
  defineWidget<Releases>({
    id: 'sync.upcomingReleases',
    service: 'sync',
    title: 'Upcoming releases',
    description: 'Five cinema openings through next Sunday',
    shape: 'list',
    options: [{ key: 'HU', label: 'HU cinema' }, { key: 'US', label: 'US cinema' }],
    query: releasesQuery,
    persist: false,
    variables: (option, now) => {
      const { today, through } = releaseWindow(now);
      return { region: country(option), from: today, through, first: 5 };
    },
    draw: (data, _option, now) => {
      const { today, through } = releaseWindow(now);
      const films = data.syncReleases.nodes.filter(f => f.day >= today && f.day <= through).slice(0, 5);
      return <>
        <ReleaseNotice data={data} />
        {films.length ? <OpeningRows films={films} dated /> : data.syncReleases.refreshedAt &&
          <p className="muted empty">No cinema openings through next Sunday.</p>}
      </>;
    },
    link: option => '/sources?releases=' + country(option),
  }),
  defineWidget<UpcomingAnime>({
    id: 'sync.plannedAnime',
    service: 'sync',
    title: 'Planned anime',
    description: 'The next five of your planned anime to start within 30 days',
    shape: 'list',
    query: upcomingAnimeQuery,
    persist: false,
    variables: (_option, now) => ({ ...animeWindow(now, 30), list: 'PLANNED' }),
    draw: data => <NextAnime data={data} none="None of your planned anime start in the next 30 days." />,
    link: () => '/sources?anime=planned',
  }),
  defineWidget<UpcomingAnime>({
    id: 'sync.newAnime',
    service: 'sync',
    title: 'New anime',
    description: 'Five anime that start within a week, to find new ones',
    shape: 'list',
    query: upcomingAnimeQuery,
    persist: false,
    variables: (_option, now) => animeWindow(now, 7),
    draw: data => <NextAnime data={data} marked none="No anime start in the next 7 days." />,
    link: () => '/sources?anime=all',
  }),
];
