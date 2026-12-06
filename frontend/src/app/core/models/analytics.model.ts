/** A "top list" row from the API: the grouped values (e.g. [city, country]) and a count. */
export interface TopRow {
  values: (string | null)[];
  count: number;
}

export interface TrackRow extends TopRow {
  listeners: number;
  completes: number;
}

export interface RecentEvent {
  at: string;
  kind: 'pageview' | 'play' | 'complete';
  path: string;
  entry: boolean;
  source: string | null;
  referrer: string | null;
  trackTitle: string | null;
  version: string | null;
  country: string | null;
  city: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  visitor: string;
}

export interface AnalyticsStats {
  days: number;
  geoip: boolean;
  totals: { visitors: number; visits: number; pageviews: number; plays: number; completes: number; listeners: number };
  daily: { date: string; pageviews: number; visitors: number; plays: number }[];
  sources: TopRow[];
  referrers: TopRow[];
  campaigns: TopRow[];
  countries: TopRow[];
  regions: TopRow[];
  cities: TopRow[];
  pages: TopRow[];
  entryPages: TopRow[];
  tracks: TrackRow[];
  versions: TopRow[];
  browsers: TopRow[];
  os: TopRow[];
  devices: TopRow[];
  languages: TopRow[];
  recent: RecentEvent[];
}

export interface IgnoredIps {
  current: string | null;
  currentIgnored: boolean;
  ips: { ip: string; label: string; createdAt: string }[];
}
