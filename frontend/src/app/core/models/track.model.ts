export type VersionLabel = 'Full' | '60s' | '30s' | '15s' | 'Loop';

export interface TrackVersion {
  id: string;
  label: VersionLabel;
  durationSec: number;
  previewUrl: string; // low-quality public preview — never the purchasable master
}

export interface Stem {
  id: string;
  name: string; // e.g. "Drums", "Pads", "Textures"
}

export interface Track {
  id: string;
  slug: string;
  title: string;
  bpm: number;
  key: string;
  moods: string[];
  description: string;
  cover: string; // CSS gradient for now; real artwork later
  priceSek: number; // all versions
  stemsPriceSek: number; // stems add-on
  versions: TrackVersion[];
  stems: Stem[];
}
