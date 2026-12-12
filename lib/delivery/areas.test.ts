import { describe, expect, it } from 'vitest';
import { lookupPincode } from './areas';

describe('lookupPincode', () => {
  it('maps the five districts', () => {
    expect(lookupPincode('530017')).toEqual({ district: 'Visakhapatnam', zone: 'A' });
    expect(lookupPincode('531001')).toEqual({ district: 'Visakhapatnam', zone: 'B' });
    expect(lookupPincode('535002')).toEqual({ district: 'Vizianagaram', zone: 'B' });
    expect(lookupPincode('532001')).toEqual({ district: 'Srikakulam', zone: 'B' });
    expect(lookupPincode('533101')).toEqual({ district: 'East Godavari', zone: 'B' });
    expect(lookupPincode('534201')).toEqual({ district: 'West Godavari', zone: 'B' });
  });

  it('rejects other or malformed PIN codes', () => {
    expect(lookupPincode('500001')).toBeNull();
    expect(lookupPincode('053001')).toBeNull();
    expect(lookupPincode('53001')).toBeNull();
    expect(lookupPincode(' 530017 ')).toEqual({ district: 'Visakhapatnam', zone: 'A' });
  });
});
