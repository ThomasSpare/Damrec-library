export type VersionLabel = 'Full' | '60s' | '30s' | '15s' | 'Loop';

export interface TrackVersion {
  id: number;
  label: VersionLabel;
  durationSec: number;
  previewUrl: string; // low-quality public preview — never the purchasable master
}

export interface Stem {
  id: number;
  name: string; // e.g. "Drums", "Pads", "Textures"
}

export interface Track {
  id: number;
  slug: string;
  title: string;
  bpm: number;
  key: string;
  moods: string[];
  description: string;
  cover: string; // CSS gradient for now; real artwork later
  priceSek: number; // Standard licence, all versions
  extendedPriceSek: number; // Extended licence, all versions
  stemsPriceSek: number; // stems add-on
  versions: TrackVersion[];
  stems: Stem[];
  purchasable: boolean; // false for preview-only tracks (no master uploaded)
}
