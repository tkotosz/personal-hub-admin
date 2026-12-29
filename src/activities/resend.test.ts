import { describe, expect, it } from 'vitest';
import { howItWent } from './resend.ts';

const waitingFor = (target: string) => ({ target, attempts: 1, nextAttemptAt: null, lastError: 'failed' });
const both = { garmin: null, strava: 'https://strava.example/1', ridewithgps: 'https://ridewithgps.example/1' };

describe('howItWent', () => {
  it('names every place the name went to', () => {
    expect(howItWent(['strava', 'ridewithgps'], { pendingTitlePushes: [], links: both })).toBe('Name sent to Strava and Ride with GPS.');
    expect(howItWent(['strava'], { pendingTitlePushes: [], links: { ...both, ridewithgps: null } })).toBe('Name sent to Strava.');
  });

  it('says where it still has to go', () => {
    expect(howItWent(['strava', 'ridewithgps'], { pendingTitlePushes: [waitingFor('strava')], links: both })).toBe(
      'Name sent to Ride with GPS. Still to send to Strava: the hub tries again by itself.',
    );
  });

  it('says where the activity is not', () => {
    expect(howItWent(['strava', 'ridewithgps'], { pendingTitlePushes: [], links: { ...both, strava: null } })).toBe(
      'Name sent to Ride with GPS. The activity is not on Strava.',
    );
  });
});
