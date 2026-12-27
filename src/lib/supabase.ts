import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { OutboxTransport } from './outbox';
import type { AllowedPhotoMimeType, Database, PendingConfirmation, PendingReport, ReportRecord } from './types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-ref'),
);

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

function extFromMime(mimeType: AllowedPhotoMimeType): string {
  return mimeType === 'image/jpeg' ? 'jpg' : 'webp';
}

export function createSupabaseTransport(): OutboxTransport | null {
  if (!supabase) return null;

  return {
    uploadPhoto: async (
      reportId: string,
      blob: Blob,
      mimeType: AllowedPhotoMimeType,
    ): Promise<string> => {
      const path = `${reportId}.${extFromMime(mimeType)}`;
      const { error } = await supabase.storage
        .from('charger-photos')
        .upload(path, blob, { upsert: false, contentType: mimeType });

      if (error && !error.message.toLowerCase().includes('already exists')) {
        throw new Error(error.message);
      }

      const { data } = supabase.storage.from('charger-photos').getPublicUrl(path);
      return data.publicUrl;
    },

    insertReport: async (report: PendingReport, photoUrl: string | null) => {
      const { error } = await supabase.from('reports').insert({
        id: report.id,
        station_name: report.stationName.trim(),
        cpo: report.cpo,
        reasons: report.reasons,
        vehicle_model: report.vehicleModel.trim(),
        description: report.description?.trim() ? report.description.trim() : null,
        latitude: report.latitude,
        longitude: report.longitude,
        photo_url: photoUrl,
        created_at: report.createdAt,
      });

      if (!error) return { ok: true };
      return { ok: false, code: error.code, message: error.message };
    },

    insertConfirmation: async (confirmation: PendingConfirmation) => {
      const { error } = await supabase.from('working_confirmations').insert({
        id: confirmation.id,
        report_id: confirmation.reportId,
        created_at: confirmation.createdAt,
      });

      if (!error) return { ok: true };
      return { ok: false, code: error.code, message: error.message };
    },
  };
}

export async function fetchRemoteReports(): Promise<ReportRecord[] | null> {
  if (!supabase) return null;

  const { data: reportsData, error: reportsError } = await supabase
    .from('reports')
    .select(
      'id, station_name, cpo, reasons, vehicle_model, description, latitude, longitude, photo_url, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(150);

  if (reportsError || !reportsData) {
    return null;
  }

  const reportIds = reportsData.map((row) => row.id);
  const confirmationMap = new Map<string, { count: number; latest: string }>();

  if (reportIds.length > 0) {
    const { data: confData } = await supabase
      .from('working_confirmations')
      .select('report_id, created_at')
      .in('report_id', reportIds)
      .order('created_at', { ascending: false });

    if (confData) {
      for (const row of confData) {
        const existing = confirmationMap.get(row.report_id);
        if (!existing) {
          confirmationMap.set(row.report_id, { count: 1, latest: row.created_at });
        } else {
          existing.count += 1;
        }
      }
    }
  }

  return reportsData.map((row) => {
    const conf = confirmationMap.get(row.id);
    return {
      id: row.id,
      stationName: row.station_name,
      cpo: row.cpo,
      reasons: row.reasons,
      vehicleModel: row.vehicle_model,
      description: row.description,
      latitude: row.latitude,
      longitude: row.longitude,
      photoUrl: row.photo_url,
      createdAt: row.created_at,
      confirmationCount: conf?.count ?? 0,
      lastConfirmedAt: conf?.latest ?? null,
    };
  });
}
