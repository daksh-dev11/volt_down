import type { CpoName, FailureReason } from './constants';

export type { CpoName, FailureReason };

export type AllowedPhotoMimeType = 'image/webp' | 'image/jpeg';

export interface WorkingConfirmationRecord {
  id: string;
  reportId: string;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  stationName: string;
  cpo: CpoName;
  reasons: FailureReason[];
  vehicleModel: string;
  description: string | null;
  latitude: number;
  longitude: number;
  photoUrl: string | null;
  createdAt: string;
  confirmationCount: number;
  lastConfirmedAt: string | null;
}

export interface PendingReport {
  id: string;
  stationName: string;
  cpo: CpoName;
  reasons: FailureReason[];
  vehicleModel: string;
  description: string | null;
  latitude: number;
  longitude: number;
  photoBlob: Blob | null;
  photoMimeType: AllowedPhotoMimeType | null;
  photoUrl: string | null;
  createdAt: string;
  syncAttempts: number;
}

export interface PendingConfirmation {
  id: string;
  reportId: string;
  createdAt: string;
}

export interface ReportWithStatus extends ReportRecord {
  isPendingSync: boolean;
  localPhotoBlob?: Blob | null;
}

export interface ReportFormInput {
  stationName: string;
  cpo: CpoName | '';
  reasons: FailureReason[];
  vehicleModel: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
}

export interface ValidationErrors {
  stationName?: string;
  cpo?: string;
  reasons?: string;
  vehicleModel?: string;
  description?: string;
  location?: string;
}

export interface CompressedPhoto {
  blob: Blob;
  mimeType: AllowedPhotoMimeType;
  width: number;
  height: number;
  originalSize: number;
  compressedSize: number;
}

export type AppScreen = 'home' | 'report' | 'share';

export interface Database {
  public: {
    Tables: {
      reports: {
        Row: {
          id: string;
          station_name: string;
          cpo: CpoName;
          reasons: FailureReason[];
          vehicle_model: string;
          description: string | null;
          latitude: number;
          longitude: number;
          photo_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          station_name: string;
          cpo: CpoName;
          reasons: FailureReason[];
          vehicle_model: string;
          description?: string | null;
          latitude: number;
          longitude: number;
          photo_url?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      working_confirmations: {
        Row: {
          id: string;
          report_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          report_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
