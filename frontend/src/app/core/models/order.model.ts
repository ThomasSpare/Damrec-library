import { LicenceId } from './licence.model';

export interface OrderDownload {
  label: string; // "Full", "60s", "Drums", "Everything (zip)"
  kind: 'version' | 'stem' | 'zip';
  url: string; // signed and short-lived
}

export interface OrderItem {
  title: string;
  slug: string;
  cover: string;
  licence: LicenceId;
  licenceName: string;
  licenceCode: string; // e.g. DMR-7KQ2M9XA
  includeStems: boolean;
  priceSek: number;
  downloads: OrderDownload[]; // empty until paid
}

export interface Order {
  token: string;
  status: 'pending' | 'paid';
  email: string | null;
  customerName: string | null;
  totalSek: number;
  termsVersion: string;
  paidAt: string | null;
  items: OrderItem[];
}
