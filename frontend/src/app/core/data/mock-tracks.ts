import { Stem, Track, TrackVersion, VersionLabel } from '../models/track.model';

// Mock data until the FastAPI backend exists. Every version points at the same
// placeholder preview file — real versions come later.
function versions(slug: string, fullSec: number): TrackVersion[] {
  const lengths: [VersionLabel, number][] = [
    ['Full', fullSec],
    ['60s', 60],
    ['30s', 30],
    ['15s', 15],
    ['Loop', 16],
  ];
  return lengths.map(([label, durationSec]) => ({
    id: `${slug}-${label.toLowerCase()}`,
    label,
    durationSec,
    previewUrl: `/previews/${slug}.wav`,
  }));
}

function stems(slug: string, names: string[]): Stem[] {
  return names.map((name) => ({ id: `${slug}-${name.toLowerCase()}`, name }));
}

export const MOCK_TRACKS: Track[] = [
  {
    id: '1',
    slug: 'hollow-signal',
    title: 'Hollow Signal',
    bpm: 70,
    key: 'A minor',
    moods: ['Dark', 'Tense', 'Cinematic'],
    description: 'Slow-breathing drone with distant metallic pulses. Built for suspense and empty spaces.',
    cover: 'linear-gradient(135deg, #1b1f2a 0%, #3a2f4a 60%, #0c0d10 100%)',
    priceSek: 490,
    stemsPriceSek: 290,
    versions: versions('hollow-signal', 214),
    stems: stems('hollow-signal', ['Drone', 'Pulses', 'Textures', 'Sub']),
  },
  {
    id: '2',
    slug: 'sodium-light',
    title: 'Sodium Light',
    bpm: 84,
    key: 'G minor',
    moods: ['Melancholic', 'Urban', 'Ambient'],
    description: 'Night-time city haze. Warm pads under a cold, flickering arpeggio.',
    cover: 'linear-gradient(135deg, #2a1a0e 0%, #6b3b12 45%, #0f0b08 100%)',
    priceSek: 490,
    stemsPriceSek: 290,
    versions: versions('sodium-light', 187),
    stems: stems('sodium-light', ['Pads', 'Arp', 'Drums', 'Bass', 'FX']),
  },
  {
    id: '3',
    slug: 'under-the-grid',
    title: 'Under the Grid',
    bpm: 120,
    key: 'E minor',
    moods: ['Dark', 'Driving', 'Industrial'],
    description: 'Mechanical low-end and buried rhythms. A machine room nobody visits.',
    cover: 'linear-gradient(135deg, #0d1a17 0%, #1e3b33 55%, #050807 100%)',
    priceSek: 590,
    stemsPriceSek: 340,
    versions: versions('under-the-grid', 241),
    stems: stems('under-the-grid', ['Drums', 'Bass', 'Synths', 'Noise']),
  },
  {
    id: '4',
    slug: 'ash-choir',
    title: 'Ash Choir',
    bpm: 60,
    key: 'C minor',
    moods: ['Ambient', 'Melancholic', 'Cinematic'],
    description: 'Ghostly vocal-like swells drifting over a frozen landscape.',
    cover: 'linear-gradient(135deg, #1c1c1c 0%, #4a4a52 50%, #0a0a0a 100%)',
    priceSek: 490,
    stemsPriceSek: 290,
    versions: versions('ash-choir', 302),
    stems: stems('ash-choir', ['Choir', 'Pads', 'Sub', 'Air']),
  },
];
