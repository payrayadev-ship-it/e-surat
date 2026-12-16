export type UserRole = "Super Admin" | "Direktur" | "Manager" | "Staff" | "Viewer";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  signatureUrl?: string; // Base64 PNG signature
  createdAt?: string;
  passkeyStatus?: "Aktif" | "Perlu Reset" | "Belum Didaftarkan";
  lastPasswordChange?: string;
}

export interface LetterIn {
  id: string;
  agendaNumber: string;
  letterNumber: string;
  letterDate: string;
  receivedDate: string;
  sender: string;
  senderInstitution: string;
  subject: string;
  category: string; // e.g. Legal, Keuangan, HRD, Memo, dll.
  urgency: "Biasa" | "Penting" | "Rahasia" | "Sangat Rahasia";
  attachmentName?: string;
  attachmentUrl?: string;
  status: "Baru" | "Diproses" | "Didisposisi" | "Selesai";
  validUntil?: string; // Masa berlaku dokumen (e.g. YYYY-MM-DD or "PERMANEN")
  createdBy: string;
  createdAt: string;
  dispositions?: Disposition[];
}

export interface LetterOut {
  id: string;
  letterNumber: string;
  letterDate: string;
  city?: string; // Kota pembuatan/penerbitan surat, default: "Jakarta"
  recipient: string;
  recipientInstitution: string;
  recipientEmail?: string; // Target email for official dispatch
  recipientCcEmail?: string; // Target CC email for official copy dispatch
  tembusan?: string; // Daftar pihak tembusan resmi di dalam dokumen surat (pisahkan per baris)
  subject: string;
  content: string;
  category?: string; // e.g. "Undangan", "Penawaran", "Tugas", "Keputusan", "Pemberitahuan", "Lainnya"
  status: "Draft" | "Review" | "Approved Manager" | "Approved Direktur" | "Terkirim";
  signatureEnabled: boolean;
  signatureUrl?: string; // Base64 signature image
  signatureType?: "Canvas" | "QR"; // Type of e-signature used
  verificationCode: string; // DOC-YYYYMMDD-XXX
  signatory: string; // Name of person signing
  draftBy: string;
  createdAt: string;
  validUntil?: string; // Masa berlaku dokumen (e.g. YYYY-MM-DD or "PERMANEN")
  approvalHistory?: {
    role: UserRole;
    user: string;
    action: string; // Approved, Rejected, Edited, etc.
    note?: string;
    timestamp: string;
  }[];
}

export interface Disposition {
  id: string;
  letterId: string;
  letterSubject: string;
  notes: string;
  priority: "Rendah" | "Sedang" | "Tinggi" | "Mendesak";
  targetRole: string; // e.g., Manager, Supervisor, Staff, dll.
  senderId: string;
  senderName: string;
  status: string; // e.g., Sent, Read, Completed
  createdAt: string;
}

export interface Memo {
  id: string;
  memoNumber: string;
  senderId: string;
  senderName: string;
  recipientRole: string;
  subject: string;
  content: string;
  status: "Draft" | "Terkirim" | "Dibaca";
  createdAt: string;
}

export interface Meeting {
  id: string;
  title: string;
  date: string;
  time: string;
  attendees: string;
  agenda: string;
  results: string;
  actions: string;
  status: "Direncanakan" | "Selesai";
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userEmail: string;
  activity: string;
  actionType: "Login" | "Logout" | "Tambah Surat" | "Edit Surat" | "Hapus Surat" | "Approval" | "Cetak Surat" | "Simpan Surat" | "Salin Tautan";
  ipAddress: string;
  timestamp: string;
}

export interface CompanySetting {
  id: string;
  companyName: string;
  companyAddress: string;
  city?: string; // Kota domisili / pembuatan surat default
  companyEmail: string;
  companyPhone: string;
  letterNumberFormat: string; // e.g., SPD/YYYY/MM/[SEQ]
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  companyLogo?: string; // Base64 or URL of the corporate logo
  // Passkey & Password Security Settings
  minPasswordLength?: number;
  requireComplexPassword?: boolean;
  passkeyExpirationDays?: number;
  enablePasskeyAuth?: boolean;
  maxFailedPasskeyAttempts?: number;
  masterPasskeyPIN?: string;
}
