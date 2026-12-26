import { expect, it } from 'vitest';
import { decoded } from './polyline.ts';

it('reads the example of the format, longitude first', () => {
  expect(decoded('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
  expect(decoded('')).toEqual([]);
});
