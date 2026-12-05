export type LicenceId = 'standard' | 'extended';

export interface Licence {
  id: LicenceId;
  name: string;
  summary: string[];
}

export interface LicenceInfo {
  termsVersion: string;
  licences: Licence[];
}
