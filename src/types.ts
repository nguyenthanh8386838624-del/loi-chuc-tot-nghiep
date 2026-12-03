export type Relationship =
  | 'Bạn bè'
  | 'Gia đình'
  | 'Anh chị'
  | 'Em'
  | 'Thầy cô'
  | 'Đồng nghiệp'
  | 'Khác';

export type RsvpStatus = 'pending' | 'attending' | 'maybe' | 'declined';

export interface EventSettings {
  graduate_name: string;
  university: string;
  ceremony_date: string;
  ceremony_day_label: string;
  ceremony_time: string;
  ceremony_location: string;
  contact_phone: string;
  event_iso_start: string;
  event_iso_end: string;
}

export interface InvitationPublic {
  token: string;
  guest_name: string;
  rsvp_status: RsvpStatus;
  rsvp_note: string;
  responded_at: string | null;
}

export interface MemoryImage {
  id: number;
  url: string;
  thumbnail_url: string;
  mime_type: string;
  original_filename?: string;
  file_size?: number;
  download_url?: string;
}

export interface PublicMemory {
  id: number;
  sender_name: string;
  relationship: Relationship;
  message: string;
  memory_story: string;
  is_favorite: boolean;
  created_at: string;
  images: MemoryImage[];
}

export interface AdminWish {
  id: number;
  invitation_id: number | null;
  invited_guest_name: string | null;
  sender_name: string;
  relationship: Relationship;
  message: string;
  memory_story: string;
  visibility: 'private' | 'public';
  moderation_status: 'pending' | 'approved' | 'hidden';
  is_read: boolean;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
  images: MemoryImage[];
}

export interface AdminInvitation {
  id: number;
  token: string;
  guest_name: string;
  rsvp_status: RsvpStatus;
  rsvp_note: string;
  created_at: string;
  responded_at: string | null;
  revoked_at: string | null;
  invite_url: string;
  qr_data_url: string;
}

export interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  isDaily: boolean;
}
