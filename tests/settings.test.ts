import {describe, expect, it} from 'vitest';
import {validateSettings} from '../src/state/settingsStore';

const saved = {
  theme: 'dark',
  welcomed: true,
  lastRoute: '/performance',
  completedLessons: ['forwarding'],
};

describe('settings migration', () => {
  it('maps legacy guided and expert preferences to explanations', () => {
    expect(validateSettings({...saved, experience: 'guided'})).toMatchObject({
      explanations: true,
      welcomed: true,
      lastRoute: '/performance',
    });
    expect(validateSettings({...saved, experience: 'expert'})).toMatchObject({explanations: false});
  });

  it('prefers the explicit explanation choice and validates the rest of the payload', () => {
    expect(validateSettings({...saved, experience: 'expert', explanations: true})).toMatchObject({explanations: true});
    expect(validateSettings({...saved, explanations: 'sometimes'})).toMatchObject({explanations: true});
    expect(validateSettings({...saved, lastRoute: '//evil.example', completedLessons: ['ok', 7]})).toMatchObject({
      lastRoute: '/explorer',
      completedLessons: ['ok'],
    });
    expect(validateSettings(null)).toBeNull();
  });
});
