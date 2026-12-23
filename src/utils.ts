import QRCode from "qrcode";
import type { jsPDF } from "jspdf";
import { LetterIn, LetterOut, Memo, Meeting, CompanySetting, AuditLog, Disposition } from "./types";
import { DEFAULT_LOGO_BASE64 } from "./assets/logoBase64";

/**
 * Real Vector QR Code generator using standard qrcode package.
 * Generates highly scannable, valid QR code SVG paths dynamically.
 */
export function generateVerificationQR(code: string, width = 120, height = 120): string {
  try {
    const qrObj = QRCode.create(code);
    const size = qrObj.modules.size;
    const rects: string[] = [];
    
    const margin = Math.max(6, Math.round(width * 0.08)); // automatic quiet zone
    const innerWidth = width - margin * 2;
    const innerHeight = height - margin * 2;
    
    const cellW = innerWidth / size;
    const cellH = innerHeight / size;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (qrObj.modules.get(r, c)) {
          const x = margin + c * cellW;
          const y = margin + r * cellH;
          // Draw rect with slight overlap to prevent hairline cracks in some SVG renderers
          rects.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cellW + 0.05).toFixed(2)}" height="${(cellH + 0.05).toFixed(2)}" fill="#000000" />`);
        }
      }
    }

    return `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="${width}" height="${height}" fill="#FFFFFF" />
        ${rects.join("\n")}
      </svg>
    `;
  } catch (err) {
    console.error("Error generating real QR Code:", err);
    return `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg" class="text-slate-400">
        <rect width="${width}" height="${height}" rx="6" fill="#F8FAFC" />
        <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="10" font-family="sans-serif">QR Error</text>
      </svg>
    `;
  }
}

/**
 * Generates a real PNG Data URL of a QR Code for embedding into PDF documents via jsPDF addImage.
 */
export async function generateVerificationQRDataURL(code: string, width = 300): Promise<string> {
  try {
    return await QRCode.toDataURL(code, {
      width,
      margin: 1,
      color: {
        dark: "#000000",
        light: "#ffffff"
      }
    });
  } catch (err) {
    console.error("Error generating real QR Code Data URL for PDF:", err);
    return "";
  }
}

/**
 * Generates a high-resolution printable PNG badge for physical document verification.
 */
export async function downloadVerificationQRPNG(
  letter: { verificationCode?: string; letterNumber: string; id: string; subject?: string },
  type: "in" | "out"
) {
  const code = letter.verificationCode || letter.letterNumber || letter.id;
  const baseUrl = window.location.origin + window.location.pathname;
  const verifyUrl = `${baseUrl}?letterId=${encodeURIComponent(letter.id)}&type=${type}`;

  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 480,
    margin: 2,
    color: {
      dark: "#000000",
      light: "#ffffff"
    }
  });

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = 600;
  canvas.height = 760;

  // Background card
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer border
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

  // Header Box
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(20, 20, canvas.width - 40, 90);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("STIKER VERIFIKASI DOKUMEN FISIK", canvas.width / 2, 58);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "14px sans-serif";
  ctx.fillText("FORSDIG DIGITAL SIGNATURE & E-OFFICE HUB", canvas.width / 2, 85);

  // Draw QR Image
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = qrDataUrl;

  await new Promise((resolve) => {
    img.onload = resolve;
  });

  const qrSize = 400;
  ctx.drawImage(img, (canvas.width - qrSize) / 2, 135, qrSize, qrSize);

  // Text details below QR
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 18px monospace";
  ctx.fillText(`KODE: ${code}`, canvas.width / 2, 575);

  ctx.fillStyle = "#334155";
  ctx.font = "14px sans-serif";
  const numText = `No. Surat: ${letter.letterNumber}`;
  ctx.fillText(numText.length > 45 ? numText.substring(0, 42) + "..." : numText, canvas.width / 2, 610);

  ctx.fillStyle = "#64748b";
  ctx.font = "12px sans-serif";
  ctx.fillText("Pindai QR ini untuk verifikasi keabsahan dokumen fisik", canvas.width / 2, 645);

  // Footer stamp line
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(20, 675, canvas.width - 40, 60);

  ctx.fillStyle = "#475569";
  ctx.font = "bold 12px sans-serif";
  ctx.fillText("Diterbitkan Oleh Sistem e-Office FORSDIG", canvas.width / 2, 710);

  // Trigger download
  const downloadUrl = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  const cleanNum = letter.letterNumber.replace(/[/\\?%*:|"<>]/g, "_");
  link.download = `QR_Verifikasi_${cleanNum}.png`;
  link.href = downloadUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Automates corporate registration numbers.
 * Format e.g., FORESYNDO/UND/2026/08/0001
 */
export function generateLetterNumber(
  index: number, 
  setting?: CompanySetting, 
  category?: string,
  targetDate?: Date | string | null
): string {
  let date = new Date();
  if (targetDate) {
    const parsed = new Date(targetDate);
    if (!isNaN(parsed.getTime())) {
      date = parsed;
    }
  }
  const year = date.getFullYear();
  const monthNum = date.getMonth() + 1;
  const month = String(monthNum).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const sequential = String(index + 1).padStart(4, "0");

  const romanMonths = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  const romanMonth = romanMonths[date.getMonth()] || month;

  let prefix = "FORESYNDO"; // default company fallback
  if (setting?.companyName && (setting.companyName.includes("FORESYNDO") || setting.companyName.includes("FORSDIG"))) {
    prefix = setting.companyName.includes("FORESYNDO") ? "FORESYNDO" : "FORSDIG";
  } else if (setting?.companyName) {
    const words = setting.companyName.replace(/^(PT|CV)\s+/i, "").split(/\s+/);
    if (words.length > 0) {
      prefix = words.map(w => w[0]).join("").toUpperCase();
    }
  }

  // Choose subcode based on category/type
  let subCode = "KOR"; // default korespondensi
  const catLower = (category || "").toLowerCase();
  if (catLower.includes("undangan") || catLower === "tpl_undangan") {
    subCode = "UND";
  } else if (catLower.includes("penawaran") || catLower === "tpl_penawaran") {
    subCode = "PNW";
  } else if (catLower.includes("tugas") || catLower === "tpl_tugas" || catLower.includes("perintah")) {
    subCode = "TGS";
  } else if (catLower.includes("keputusan") || catLower === "sk") {
    subCode = "SK";
  } else if (catLower.includes("pemberitahuan") || catLower === "pbt") {
    subCode = "PBT";
  } else if (catLower.includes("pengumuman") || catLower === "pgm") {
    subCode = "PGM";
  } else if (catLower.includes("memo")) {
    subCode = "MEMO";
  }

  // Standard Indonesian style format fallback: PREFIX/SUBCODE/YYYY/MM/[SEQ]
  // e.g., FORESYNDO/UND/2026/08/0001
  let format = setting?.letterNumberFormat?.trim() || "PREFIX/SUBCODE/YYYY/MM/[SEQ]";

  // Clean token replacements
  return format
    .replace("SUBCODE", subCode)
    .replace("PREFIX", prefix)
    .replace("YYYY", String(year))
    .replace("YY", String(year).slice(-2))
    .replace("ROMAN_MM", romanMonth)
    .replace("MM", month)
    .replace("DD", day)
    .replace("[SEQ]", sequential);
}

/**
 * Injects contextual variables into document templates.
 */
export function injectTemplateVariables(template: string, vars: {
  nomor_surat: string;
  tanggal: string;
  nama_penerima: string;
  alamat: string;
  jabatan: string;
  perihal: string;
  nama_direktur: string;
}): string {
  let output = template;
  output = output.replace(/\{\{nomor_surat\}\}/g, vars.nomor_surat || "[Nomor Surat]");
  output = output.replace(/\{\{tanggal\}\}/g, vars.tanggal || "[Tanggal]");
  output = output.replace(/\{\{nama_penerima\}\}/g, vars.nama_penerima || "[Nama Penerima]");
  output = output.replace(/\{\{alamat\}\}/g, vars.alamat || "[Alamat Penerima]");
  output = output.replace(/\{\{jabatan\}\}/g, vars.jabatan || "[Jabatan Penerima]");
  output = output.replace(/\{\{perihal\}\}/g, vars.perihal || "[Perihal]");
  output = output.replace(/\{\{nama_direktur\}\}/g, vars.nama_direktur || "[Nama Penandatangan]");
  return output;
}

export interface DocumentValidityInfo {
  isValid: boolean;
  isPermanent: boolean;
  statusBadgeText: string;
  statusDetailText: string;
  validUntilFormatted: string;
  daysRemainingOrExpired: number;
}

/**
 * Validates document expiration date and calculates remaining days or expired duration.
 */
export function getDocumentValidityStatus(letterDate?: string, validUntil?: string): DocumentValidityInfo {
  if (!validUntil || validUntil.toUpperCase() === "PERMANEN" || validUntil.toUpperCase() === "SELAMANYA") {
    // If explicit PERMANEN
    if (validUntil && (validUntil.toUpperCase() === "PERMANEN" || validUntil.toUpperCase() === "SELAMANYA")) {
      return {
        isValid: true,
        isPermanent: true,
        statusBadgeText: "BERLAKU PERMANEN",
        statusDetailText: "Dokumen resmi ini berlaku selamanya tanpa batas waktu kedaluwarsa.",
        validUntilFormatted: "Permanen (Berlaku Selamanya)",
        daysRemainingOrExpired: 999999
      };
    }

    // Default: If letterDate available, 1 year validity from letterDate
    if (letterDate) {
      const lDate = new Date(letterDate);
      if (!isNaN(lDate.getTime())) {
        const defaultExpiry = new Date(lDate);
        defaultExpiry.setFullYear(defaultExpiry.getFullYear() + 1);
        const yyyy = defaultExpiry.getFullYear();
        const mm = String(defaultExpiry.getMonth() + 1).padStart(2, "0");
        const dd = String(defaultExpiry.getDate()).padStart(2, "0");
        return getDocumentValidityStatus(letterDate, `${yyyy}-${mm}-${dd}`);
      }
    }

    return {
      isValid: true,
      isPermanent: true,
      statusBadgeText: "BERLAKU PERMANEN",
      statusDetailText: "Dokumen resmi ini berlaku selamanya tanpa batas waktu kedaluwarsa.",
      validUntilFormatted: "Permanen (Berlaku Selamanya)",
      daysRemainingOrExpired: 999999
    };
  }

  const expiryDate = new Date(validUntil);
  if (isNaN(expiryDate.getTime())) {
    return {
      isValid: true,
      isPermanent: true,
      statusBadgeText: "BERLAKU PERMANEN",
      statusDetailText: "Dokumen resmi ini berlaku selamanya tanpa batas waktu kedaluwarsa.",
      validUntilFormatted: "Permanen (Berlaku Selamanya)",
      daysRemainingOrExpired: 999999
    };
  }

  expiryDate.setHours(23, 59, 59, 999);
  const now = new Date();

  const diffMs = expiryDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  const monthsIndo = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  const day = expiryDate.getDate();
  const month = monthsIndo[expiryDate.getMonth()];
  const year = expiryDate.getFullYear();
  const formattedExpiry = `${day} ${month} ${year}`;

  if (diffDays >= 0) {
    return {
      isValid: true,
      isPermanent: false,
      statusBadgeText: "DOKUMEN MASIH AKTIF",
      statusDetailText: `Masa berlaku dokumen ini masih aktif sampai dengan ${formattedExpiry} (${diffDays} hari lagi).`,
      validUntilFormatted: formattedExpiry,
      daysRemainingOrExpired: diffDays
    };
  } else {
    const expiredDays = Math.abs(diffDays);
    return {
      isValid: false,
      isPermanent: false,
      statusBadgeText: "DOKUMEN KEDALUWARSA",
      statusDetailText: `Masa berlaku dokumen telah berakhir pada ${formattedExpiry} (Kedaluwarsa ${expiredDays} hari yang lalu).`,
      validUntilFormatted: formattedExpiry,
      daysRemainingOrExpired: diffDays
    };
  }
}

/**
 * Hardcoded initial mock seeds for fallback and direct demonstration,
 * guaranteeing offline robustness.
 */
export const seedCompanySetting: CompanySetting = {
  id: "company_setting_default",
  companyName: "PT. Foresyndo Global Indonesia",
  companyAddress: "Maspion Plaza Lt. 18, Jl. Gunung Sahari No.18, Jakarta Utara, 14420",
  companyEmail: "office@forsdig-teknologi.com",
  companyPhone: "+62 21-5099-8800",
  letterNumberFormat: "FORSDIG/YYYY/MM/[SEQ]",
  companyLogo: DEFAULT_LOGO_BASE64,
  smtpHost: "smtp.forsdig-teknologi.com",
  smtpPort: 587,
  smtpUser: "notifications@forsdig-teknologi.com",
  minPasswordLength: 8,
  requireComplexPassword: true,
  passkeyExpirationDays: 90,
  enablePasskeyAuth: true,
  maxFailedPasskeyAttempts: 5,
  masterPasskeyPIN: "889900"
};

export const seedUsers = [
  { id: "user_dir", name: "Ir. Joko Sutrisno, M.T.", email: "joko.sutrisno@forsdig.com", role: "Direktur" as const, avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150", passkeyStatus: "Aktif" as const, lastPasswordChange: "2026-07-15" },
  { id: "user_mng", name: "Dewi Lestari, S.E.", email: "dewi.lestari@forsdig.com", role: "Manager" as const, avatarUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150", passkeyStatus: "Aktif" as const, lastPasswordChange: "2026-07-20" },
  { id: "user_adm", name: "Andi Wijaya", email: "payrayadev@gmail.com", role: "Super Admin" as const, avatarUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150", passkeyStatus: "Aktif" as const, lastPasswordChange: "2026-08-01" },
  { id: "user_stf", name: "Budi Pratama", email: "budi.pratama@forsdig.com", role: "Staff" as const, avatarUrl: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150", passkeyStatus: "Perlu Reset" as const, lastPasswordChange: "2026-05-10" },
  { id: "user_vwr", name: "Siti Rahma", email: "siti@forsdig.com", role: "Viewer" as const, avatarUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150", passkeyStatus: "Belum Didaftarkan" as const, lastPasswordChange: "2026-06-01" }
];

export const seedLettersIn: LetterIn[] = [
  {
    id: "in_001",
    agendaNumber: "001/A-SM/VI/2026",
    letterNumber: "102/KEMENKES/V/2026",
    letterDate: "2026-05-18",
    receivedDate: "2026-06-02",
    sender: "dr. Budi Gunadi Sadikin, CHFC, CLU",
    senderInstitution: "Kementerian Kesehatan RI",
    subject: "Himbauan Vaksinasi Booster Karyawan Swasta Tahap II",
    category: "Legal",
    urgency: "Penting",
    attachmentName: "Surat_Edaran_Vaksinasi.pdf",
    status: "Didisposisi",
    createdBy: "Andi Wijaya",
    createdAt: "2026-06-02T10:00:00Z"
  },
  {
    id: "in_002",
    agendaNumber: "002/A-SM/VI/2026",
    letterNumber: "FIN-99/BANK-MDR/2026",
    letterDate: "2026-06-10",
    receivedDate: "2026-06-12",
    sender: "Sandiaga Uno, M.B.A.",
    senderInstitution: "PT Bank Mandiri (Persero) Tbk",
    subject: "Penawaran Pembiayaan Ekspansi Kredit Corporate",
    category: "Keuangan",
    urgency: "Biasa",
    attachmentName: "Katalog_Kredit.xlsx",
    status: "Baru",
    createdBy: "Andi Wijaya",
    createdAt: "2026-06-12T09:12:00Z"
  },
  {
    id: "in_003",
    agendaNumber: "003/A-SM/VI/2026",
    letterNumber: "SRT/LEG/V/204",
    letterDate: "2026-06-14",
    receivedDate: "2026-06-15",
    sender: "Prof. Dr. Mahfud MD",
    senderInstitution: "Kadin Indonesia",
    subject: "Undangan Rapat Evaluasi Aturan Pajak Perusahaan",
    category: "Legal",
    urgency: "Sangat Rahasia",
    attachmentName: "Undangan_Rapat.docx",
    status: "Selesai",
    createdBy: "Andi Wijaya",
    createdAt: "2026-06-15T08:30:00Z"
  }
];

export const seedLettersOut: LetterOut[] = [
  {
    id: "out_001",
    letterNumber: "FORSDIG/2026/06/0001",
    letterDate: "2026-06-15",
    recipient: "Ibu Sri Mulyani, S.E., M.Sc.",
    recipientInstitution: "Kementerian Keuangan RI",
    subject: "Surat Penawaran Jasa Sistem ERP Digitalisasi Office",
    content: "Dengan hormat,\n\nSehubungan dengan upaya modernisasi tata kelola administrasi pemerintahan, kami dari PT. Foresyndo Global Indonesia bermaksud untuk menawarkan solusi Sistem ERP FORSDIG OFFICE.\n\nSistem e-Office yang kami kembangkan dirancang khusus untuk memotong waktu pemrosesan agenda surat masuk, disposisi instan, dan penandatanganan digital berbasis QR verifikasi secara otomatis. Kami siap mendemonstrasikan sistem ini di hadapan tim IT Kementerian.\n\nHormat kami,\nPT. Foresyndo Global Indonesia",
    status: "Terkirim",
    signatureEnabled: true,
    verificationCode: "DOC-20260615-001",
    signatory: "Ir. Joko Sutrisno, M.T.",
    draftBy: "Andi Wijaya",
    createdAt: "2026-06-15T07:45:00Z",
    validUntil: "2027-06-15",
    approvalHistory: [
      { role: "Staff", user: "Budi Pratama", action: "Draft Surat Keluar", timestamp: "2026-06-15T06:00:00Z" },
      { role: "Manager", user: "Dewi Lestari, S.E.", action: "Review & Setujui", note: "Format teks sudah rapi, silakan ke Direktur", timestamp: "2026-06-15T07:00:00Z" },
      { role: "Direktur", user: "Ir. Joko Sutrisno, M.T.", action: "Tanda Tangan & Approve", note: "Sangat baik, kirim segera hari ini", timestamp: "2026-06-15T07:45:00Z" }
    ]
  },
  {
    id: "out_002",
    letterNumber: "FORSDIG/2026/06/0002",
    letterDate: "2026-06-15",
    recipient: "PT Maju Mundur Sentosa",
    recipientInstitution: "Direktur Pengadaan",
    subject: "Surat Perjanjian Kerja Sama Kemitraan Strategis Cloud",
    content: "Dengan hormat,\n\nSebagai kelanjutan dari nota kesepahaman (MoU) yang ditandatangani bulan lalu, melalui surat ini kami menyampaikan draf final hak dan kewajiban masing-masing pihak dalam penyediaan layanan cloud computing.\n\nFORSDIG bertindak sebagai integrator sistem dan penjamin SLA (Service Level Agreement) infrastruktur.\n\nAtas perhatian kawan-kawan, kami mengucapkan terima kasih.",
    status: "Terkirim",
    signatureEnabled: true,
    verificationCode: "DOC-20260615-002",
    signatory: "Ir. Joko Sutrisno, M.T.",
    draftBy: "Budi Pratama",
    createdAt: "2026-06-15T08:00:00Z",
    validUntil: "PERMANEN",
    approvalHistory: [
      { role: "Staff", user: "Budi Pratama", action: "Draft Surat Keluar", timestamp: "2026-06-15T08:00:00Z" }
    ]
  },
  {
    id: "out_003",
    letterNumber: "FORSDIG/2025/01/0088",
    letterDate: "2025-01-10",
    recipient: "CV Techno Mandiri",
    recipientInstitution: "Divisi Operasional",
    subject: "Sertifikat Lisensi Penggunaan Perangkat Lunak Sementara (Kedaluwarsa)",
    content: "Dengan hormat,\n\nBersama surat ini kami menerbitkan Sertifikat Izin Lisensi Sementara untuk pengujian fitur beta e-Office FORSDIG selama periode kerja terbatas 6 bulan.\n\nLisensi ini berakhir secara otomatis setelah masa berlaku terlewati.",
    status: "Terkirim",
    signatureEnabled: true,
    verificationCode: "DOC-20250110-088",
    signatory: "Ir. Joko Sutrisno, M.T.",
    draftBy: "Andi Wijaya",
    createdAt: "2025-01-10T09:00:00Z",
    validUntil: "2025-07-10",
    approvalHistory: [
      { role: "Staff", user: "Andi Wijaya", action: "Draft Surat", timestamp: "2025-01-10T09:00:00Z" }
    ]
  }
];

export const seedDispositions: Disposition[] = [
  {
    id: "disp_001",
    letterId: "in_001",
    letterSubject: "Himbauan Vaksinasi Booster Karyawan Swasta Tahap II",
    notes: "Tolong koordinasikan dengan divisi Personalia/HRD segera untuk jadwalkan pelaksanaan.",
    priority: "Mendesak",
    targetRole: "Manager",
    senderId: "user_dir",
    senderName: "Ir. Joko Sutrisno, M.T.",
    status: "Terkirim",
    createdAt: "2026-06-15T05:45:00Z"
  }
];

export const seedMemos: Memo[] = [
  {
    id: "memo_001",
    memoNumber: "MEMO-01/IT/FORSDIG/VI/2026",
    senderId: "user_mng",
    senderName: "Dewi Lestari, S.E.",
    recipientRole: "Staff",
    subject: "Pembaruan Patch Keamanan Sistem e-Office Intranet",
    content: "Diberitahukan kepada seluruh tim operasional IT dan administrasi bahwa pemeliharaan server database Firestore akan dilakukan malam ini pukul 22:00 WIB. Harap simpan draf pekerjaan Anda sebelum jam tersebut.",
    status: "Terkirim",
    createdAt: "2026-06-15T04:20:00Z"
  }
];

export const seedMeetings: Meeting[] = [
  {
    id: "meet_001",
    title: "Rapat Koordinasi Evaluasi Aplikasi FORSDIG Office",
    date: "2026-06-15",
    time: "09:00 - 11:30 WIB",
    attendees: "Ir. Joko Sutrisno, M.T., Dewi Lestari, S.E., Andi Wijaya, Budi Pratama",
    agenda: "Keamanan database, validasi tanda tangan elektronik QR, integrasi draf asisten AI.",
    results: "1. Modul AI Generator diintegrasikan ke asisten backend.\n2. Alur approval 4-step divalidasi.\n3. Desain UI disepakati menggunakan warna biru korporat profesional.",
    actions: "- Budi Pratama memperbarui format nomor surat otomatis.\n- Andi Wijaya memastikan rule keamanan terdeploy di cloud run.",
    status: "Selesai",
    createdAt: "2026-06-15T02:00:00Z"
  }
];

export const seedAuditLogs: AuditLog[] = [
  {
    id: "audit_001",
    userId: "user_adm",
    userEmail: "payrayadev@gmail.com",
    activity: "Login berhasil ke sistem administrasi FORSDIG Office",
    actionType: "Login",
    ipAddress: "192.168.1.100",
    timestamp: "2026-06-15T05:10:00Z"
  },
  {
    id: "audit_002",
    userId: "user_dir",
    userEmail: "joko.sutrisno@forsdig.com",
    activity: "Memberikan disposisi 'Mendesak' untuk surat agenda Kemenkes",
    actionType: "Approval",
    ipAddress: "192.168.1.18",
    timestamp: "2026-06-15T05:46:00Z"
  }
];

/**
 * Recursively removes any object keys whose values are `undefined`,
 * preventing Firestore `setDoc`, `addDoc`, or `updateDoc` from throwing errors.
 */
export function sanitizeForFirestore<T>(obj: T): T {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeForFirestore) as unknown as T;
  }
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj as Record<string, any>)) {
    if (value !== undefined) {
      cleaned[key] = typeof value === "object" && value !== null ? sanitizeForFirestore(value) : value;
    }
  }
  return cleaned as T;
}

export interface PdfTableCell {
  text: string;
  isHeader: boolean;
  isBold: boolean;
  colspan: number;
  rowspan: number;
  align: "left" | "center" | "right";
}

export interface PdfTableRow {
  cells: PdfTableCell[];
  isHeaderRow: boolean;
}

export type PdfContentBlock =
  | { type: "paragraph"; text: string; isHeading?: boolean }
  | { type: "table"; rows: PdfTableRow[] };

const IGNORED_HTML_TAGS = new Set(["SCRIPT", "STYLE", "META", "LINK", "TITLE", "COLGROUP", "COL", "NOSCRIPT"]);

function extractCleanTextFromNode(node: Node): string {
  if (node.nodeType === 3) {
    return (node.textContent || "").replace(/\u00a0/g, " ").replace(/&nbsp;/gi, " ");
  }
  if (node.nodeType !== 1) return "";
  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (IGNORED_HTML_TAGS.has(tag)) return "";
  if (tag === "BR") return "\n";
  if (tag === "LI") {
    const inner = Array.from(el.childNodes).map(extractCleanTextFromNode).join("");
    return `• ${inner.trim()}\n`;
  }
  const inner = Array.from(el.childNodes).map(extractCleanTextFromNode).join("");
  if (["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "TR"].includes(tag)) {
    return `${inner}\n`;
  }
  return inner;
}

function detectCellAlign(el: HTMLElement): "left" | "center" | "right" {
  const styleAlign = (el.style?.textAlign || "").toLowerCase();
  const attrAlign = (el.getAttribute("align") || "").toLowerCase();
  const cls = (el.getAttribute("class") || "").toLowerCase();
  const combined = `${styleAlign} ${attrAlign}`;
  if (combined.includes("center") || cls.includes("text-center")) return "center";
  if (combined.includes("right") || cls.includes("text-right")) return "right";
  return "left";
}

function isCellBold(el: HTMLElement, isHeader: boolean, cleanText: string): boolean {
  if (isHeader) return true;
  const fw = (el.style?.fontWeight || "").toLowerCase();
  if (fw === "bold" || (parseInt(fw, 10) || 0) >= 600) return true;
  const cls = (el.getAttribute("class") || "").toLowerCase();
  if (cls.includes("font-bold") || cls.includes("font-semibold") || cls.includes("font-extrabold")) return true;
  const trimmed = cleanText.trim();
  if (!trimmed) return false;
  const boldEls = el.querySelectorAll("strong, b");
  if (boldEls.length > 0) {
    const boldLen = Array.from(boldEls).reduce((acc, b) => acc + (b.textContent || "").trim().length, 0);
    if (boldLen >= trimmed.length * 0.9) return true;
  }
  return false;
}

function parseTableElement(tableEl: HTMLTableElement): PdfTableRow[] {
  const rows: PdfTableRow[] = [];

  const collectRows = (parent: Element, inThead: boolean) => {
    Array.from(parent.children).forEach((child) => {
      const tag = child.tagName.toUpperCase();
      if (tag === "THEAD") {
        collectRows(child, true);
      } else if (tag === "TBODY" || tag === "TFOOT") {
        collectRows(child, false);
      } else if (tag === "TR") {
        const cellEls = Array.from(child.children).filter((c) => {
          const ct = c.tagName.toUpperCase();
          return ct === "TD" || ct === "TH";
        }) as HTMLElement[];

        if (cellEls.length === 0) return;

        const cells: PdfTableCell[] = cellEls.map((cellEl) => {
          const isHeader = inThead || cellEl.tagName.toUpperCase() === "TH";
          const rawText = extractCleanTextFromNode(cellEl);
          const cleanText = rawText
            .split("\n")
            .map((line) => line.replace(/[ \t]+/g, " ").trim())
            .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
            .join("\n")
            .trim();

          return {
            text: cleanText,
            isHeader,
            isBold: isCellBold(cellEl, isHeader, cleanText),
            colspan: Math.max(1, parseInt(cellEl.getAttribute("colspan") || "1", 10) || 1),
            rowspan: Math.max(1, parseInt(cellEl.getAttribute("rowspan") || "1", 10) || 1),
            align: detectCellAlign(cellEl)
          };
        });

        rows.push({
          cells,
          isHeaderRow: inThead || cells.every((c) => c.isHeader)
        });
      }
    });
  };

  collectRows(tableEl, false);
  return rows;
}

/**
 * Parses rich HTML content (or plain text) into ordered paragraphs and structured tables
 * so PDF exports and previews faithfully preserve table structure and cell contents.
 */
export function parseHtmlToPdfBlocks(rawHtml: string): PdfContentBlock[] {
  if (!rawHtml) return [];
  const normalized = rawHtml.replace(/\u00a0/g, " ");

  if (!/<[a-z][\s\S]*>/i.test(normalized) || typeof DOMParser === "undefined") {
    return normalized
      .replace(/&nbsp;/gi, " ")
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((text) => ({ type: "paragraph", text }));
  }

  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(normalized, "text/html");
  const blocks: PdfContentBlock[] = [];
  let inlineBuffer = "";

  const flushInline = () => {
    const cleaned = inlineBuffer
      .replace(/&nbsp;/gi, " ")
      .split(/\n+/)
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .filter(Boolean);
    cleaned.forEach((text) => blocks.push({ type: "paragraph", text }));
    inlineBuffer = "";
  };

  const walkNodes = (nodes: NodeListOf<ChildNode> | ChildNode[]) => {
    Array.from(nodes).forEach((node) => {
      if (node.nodeType === 3) {
        inlineBuffer += (node.textContent || "").replace(/\u00a0/g, " ");
        return;
      }
      if (node.nodeType !== 1) return;

      const el = node as HTMLElement;
      const tag = el.tagName.toUpperCase();

      if (IGNORED_HTML_TAGS.has(tag)) return;
      if (el.classList?.contains("page-break-element")) return;

      if (tag === "BR") {
        inlineBuffer += "\n";
        return;
      }

      if (tag === "HR") {
        flushInline();
        return;
      }

      if (tag === "TABLE") {
        flushInline();
        const rows = parseTableElement(el as HTMLTableElement);
        if (rows.length > 0) {
          blocks.push({ type: "table", rows });
        }
        return;
      }

      if (tag === "UL" || tag === "OL") {
        flushInline();
        const isOrdered = tag === "OL";
        let itemIndex = 1;
        Array.from(el.children).forEach((child) => {
          if (child.tagName.toUpperCase() !== "LI") return;
          const liEl = child as HTMLElement;
          if (liEl.querySelector("table")) {
            walkNodes(liEl.childNodes);
            flushInline();
          } else {
            const text = extractCleanTextFromNode(liEl)
              .replace(/^•\s*/, "")
              .replace(/[ \t]+/g, " ")
              .trim();
            if (text) {
              const prefix = isOrdered ? `${itemIndex}. ` : "• ";
              blocks.push({ type: "paragraph", text: `${prefix}${text}` });
              itemIndex++;
            }
          }
        });
        return;
      }

      const isBlock = ["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "SECTION", "ARTICLE", "HEADER", "FOOTER", "PRE"].includes(tag);
      if (isBlock) {
        flushInline();
        if (el.querySelector("table, ul, ol")) {
          walkNodes(el.childNodes);
          flushInline();
        } else {
          const isHeading = /^H[1-6]$/.test(tag);
          const rawText = extractCleanTextFromNode(el);
          const lines = rawText
            .split(/\n+/)
            .map((line) => line.replace(/[ \t]+/g, " ").trim())
            .filter(Boolean);
          lines.forEach((text) => blocks.push({ type: "paragraph", text, isHeading }));
        }
        return;
      }

      if (el.querySelector("table, ul, ol")) {
        flushInline();
        walkNodes(el.childNodes);
        flushInline();
      } else {
        inlineBuffer += extractCleanTextFromNode(el);
      }
    });
  };

  walkNodes(parsedDoc.body.childNodes);
  flushInline();

  return blocks;
}

interface PlacedTableCell {
  cell: PdfTableCell;
  row: number;
  col: number;
  colspan: number;
  rowspan: number;
}

/**
 * Renders rich HTML (including multi-column tables, lists, headings, and paragraphs)
 * directly onto a jsPDF document with automatic page breaks and repeated table headers.
 */
export function renderHtmlContentToPDF(
  doc: jsPDF,
  htmlContent: string,
  options: {
    startY: number;
    currentPage: number;
    leftMargin: number;
    contentWidth: number;
    pageLimitY?: number;
    paragraphGap?: number;
    drawLetterhead: (pageNumber: number) => number;
  }
): { y: number; lastContentY: number; currentPage: number; hasContent: boolean } {
  const {
    startY,
    leftMargin,
    contentWidth,
    pageLimitY = 262,
    paragraphGap = 5.5,
    drawLetterhead
  } = options;

  let bodyY = startY;
  let lastContentY = startY;
  let currentPage = options.currentPage;

  const blocks = parseHtmlToPdfBlocks(htmlContent);
  if (blocks.length === 0) {
    return { y: bodyY, lastContentY, currentPage, hasContent: false };
  }

  const restoreBodyFont = () => {
    doc.setFont("times", "normal");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
  };

  const startNewPage = () => {
    doc.addPage();
    currentPage++;
    bodyY = drawLetterhead(currentPage) + 12;
  };

  restoreBodyFont();

  for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
    const block = blocks[bIdx];

    if (block.type === "paragraph") {
      if (block.isHeading) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
      } else {
        restoreBodyFont();
      }

      const lineH = block.isHeading ? 5.5 : 5.25;
      const wrappedLines = doc.splitTextToSize(block.text, contentWidth) as string[];
      const pHeight = wrappedLines.length * lineH;

      if (bodyY + pHeight <= pageLimitY) {
        doc.text(wrappedLines, leftMargin, bodyY, {
          align: block.isHeading ? "left" : "justify",
          maxWidth: contentWidth,
          lineHeightFactor: 1.35
        });
        lastContentY = bodyY + pHeight;
        bodyY = lastContentY + paragraphGap;
      } else {
        const availableHeight = pageLimitY - bodyY;
        const linesThatFit = Math.floor(availableHeight / lineH);

        if (linesThatFit >= 2 && linesThatFit < wrappedLines.length) {
          const firstPart = wrappedLines.slice(0, linesThatFit);
          const secondPart = wrappedLines.slice(linesThatFit);

          doc.text(firstPart, leftMargin, bodyY, {
            align: block.isHeading ? "left" : "justify",
            maxWidth: contentWidth,
            lineHeightFactor: 1.35
          });

          startNewPage();
          if (block.isHeading) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.setTextColor(15, 23, 42);
          } else {
            restoreBodyFont();
          }

          doc.text(secondPart, leftMargin, bodyY, {
            align: block.isHeading ? "left" : "justify",
            maxWidth: contentWidth,
            lineHeightFactor: 1.35
          });
          lastContentY = bodyY + secondPart.length * lineH;
          bodyY = lastContentY + paragraphGap;
        } else {
          startNewPage();
          if (block.isHeading) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.setTextColor(15, 23, 42);
          } else {
            restoreBodyFont();
          }

          doc.text(wrappedLines, leftMargin, bodyY, {
            align: block.isHeading ? "left" : "justify",
            maxWidth: contentWidth,
            lineHeightFactor: 1.35
          });
          lastContentY = bodyY + pHeight;
          bodyY = lastContentY + paragraphGap;
        }
      }
    } else if (block.type === "table" && block.rows.length > 0) {
      // Build 2D occupancy map to handle colspan & rowspan accurately
      const occupied = new Set<string>();
      const placedCells: PlacedTableCell[] = [];
      let numCols = 0;

      block.rows.forEach((row, rIdx) => {
        let cIdx = 0;
        row.cells.forEach((cell) => {
          while (occupied.has(`${rIdx},${cIdx}`)) {
            cIdx++;
          }
          const spanC = Math.max(1, cell.colspan);
          const spanR = Math.max(1, Math.min(cell.rowspan, block.rows.length - rIdx));
          placedCells.push({ cell, row: rIdx, col: cIdx, colspan: spanC, rowspan: spanR });
          for (let dr = 0; dr < spanR; dr++) {
            for (let dc = 0; dc < spanC; dc++) {
              occupied.add(`${rIdx + dr},${cIdx + dc}`);
            }
          }
          cIdx += spanC;
          if (cIdx > numCols) numCols = cIdx;
        });
      });

      if (numCols === 0) continue;

      const fontSize = numCols <= 5 ? 9 : numCols <= 7 ? 8 : 7;
      const lineH = fontSize === 9 ? 4.0 : fontSize === 8 ? 3.6 : 3.2;
      const padX = fontSize === 9 ? 2.4 : fontSize === 8 ? 1.8 : 1.4;
      const padY = fontSize === 9 ? 2.0 : 1.6;
      const minRowHeight = lineH + padY * 2;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(fontSize);

      // Compute balanced column widths proportional to content length
      const minColW = Math.min(18, contentWidth / numCols);
      const naturalWidths = new Array<number>(numCols).fill(minColW);

      placedCells.forEach(({ cell, col, colspan }) => {
        if (colspan !== 1) return;
        doc.setFont("helvetica", cell.isBold ? "bold" : "normal");
        doc.setFontSize(fontSize);
        const lines = cell.text ? cell.text.split("\n") : [""];
        const maxLineW = lines.reduce((m, line) => Math.max(m, doc.getTextWidth(line)), 0);
        const desired = Math.min(contentWidth * 0.6, Math.max(minColW, maxLineW + padX * 2 + 2));
        if (desired > naturalWidths[col]) {
          naturalWidths[col] = desired;
        }
      });

      const totalNatural = naturalWidths.reduce((a, b) => a + b, 0);
      const colWidths = naturalWidths.map((w) => (w / totalNatural) * contentWidth);

      const getColX = (colIndex: number) => {
        let x = leftMargin;
        for (let i = 0; i < colIndex; i++) x += colWidths[i];
        return x;
      };

      const getSpanWidth = (colIndex: number, colspan: number) => {
        let w = 0;
        for (let i = colIndex; i < Math.min(colIndex + colspan, numCols); i++) {
          w += colWidths[i];
        }
        return w;
      };

      // Pre-wrap text and calculate exact row heights
      const wrappedMap = new Map<PlacedTableCell, string[]>();
      const rowHeights = new Array<number>(block.rows.length).fill(minRowHeight);

      placedCells.forEach((placed) => {
        doc.setFont("helvetica", placed.cell.isBold ? "bold" : "normal");
        doc.setFontSize(fontSize);
        const cellW = Math.max(6, getSpanWidth(placed.col, placed.colspan) - padX * 2);
        const rawLines = placed.cell.text ? placed.cell.text.split("\n") : [""];
        const lines: string[] = [];
        rawLines.forEach((rl) => {
          if (!rl) {
            lines.push("");
          } else {
            const split = doc.splitTextToSize(rl, cellW) as string[];
            lines.push(...split);
          }
        });
        if (lines.length === 0) lines.push("");
        wrappedMap.set(placed, lines);

        const neededH = Math.max(minRowHeight, lines.length * lineH + padY * 2);
        if (placed.rowspan === 1 && neededH > rowHeights[placed.row]) {
          rowHeights[placed.row] = neededH;
        }
      });

      // Ensure rowspan cells fit vertically across their spanned rows
      placedCells.forEach((placed) => {
        if (placed.rowspan <= 1) return;
        const lines = wrappedMap.get(placed) || [""];
        const neededH = Math.max(minRowHeight, lines.length * lineH + padY * 2);
        let spanH = 0;
        for (let dr = 0; dr < placed.rowspan; dr++) {
          spanH += rowHeights[placed.row + dr];
        }
        if (neededH > spanH) {
          rowHeights[placed.row + placed.rowspan - 1] += neededH - spanH;
        }
      });

      const drawSingleCell = (placed: PlacedTableCell, cellY: number, cellH: number) => {
        const cellX = getColX(placed.col);
        const cellW = getSpanWidth(placed.col, placed.colspan);
        const isHeader = placed.cell.isHeader;

        // Background fill
        if (isHeader) {
          doc.setFillColor(241, 245, 249);
          doc.rect(cellX, cellY, cellW, cellH, "F");
        } else {
          doc.setFillColor(255, 255, 255);
          doc.rect(cellX, cellY, cellW, cellH, "F");
        }

        // Crisp border
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.25);
        doc.rect(cellX, cellY, cellW, cellH, "S");

        // Cell text
        const lines = wrappedMap.get(placed) || [""];
        doc.setFont("helvetica", placed.cell.isBold ? "bold" : "normal");
        doc.setFontSize(fontSize);
        doc.setTextColor(15, 23, 42);

        const textHeight = lines.length * lineH;
        const startTextY = cellY + Math.max(padY, (cellH - textHeight) / 2) + lineH * 0.72;

        lines.forEach((line, lIdx) => {
          if (!line) return;
          const drawY = startTextY + lIdx * lineH;
          if (placed.cell.align === "center") {
            doc.text(line, cellX + cellW / 2, drawY, { align: "center" });
          } else if (placed.cell.align === "right") {
            doc.text(line, cellX + cellW - padX, drawY, { align: "right" });
          } else {
            doc.text(line, cellX + padX, drawY, { align: "left" });
          }
        });
      };

      const drawRowAt = (rowIdx: number, yPos: number) => {
        const rH = rowHeights[rowIdx];
        placedCells
          .filter((p) => p.row === rowIdx)
          .forEach((placed) => {
            let drawH = rH;
            if (placed.rowspan > 1) {
              drawH = 0;
              for (let dr = 0; dr < placed.rowspan; dr++) {
                drawH += rowHeights[rowIdx + dr];
              }
            }
            drawSingleCell(placed, yPos, drawH);
          });
      };

      // Small top margin before table
      bodyY += 1.5;

      const hasExplicitHeader = block.rows[0]?.isHeaderRow;
      const firstTwoRowsH = rowHeights[0] + (hasExplicitHeader && rowHeights.length > 1 ? rowHeights[1] : 0);
      if (bodyY + firstTwoRowsH > pageLimitY) {
        startNewPage();
      }

      for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
        const rH = rowHeights[rIdx];
        if (bodyY + rH > pageLimitY) {
          startNewPage();
          if (hasExplicitHeader && rIdx > 0) {
            drawRowAt(0, bodyY);
            bodyY += rowHeights[0];
          }
        }
        drawRowAt(rIdx, bodyY);
        bodyY += rH;
      }

      lastContentY = bodyY;
      bodyY = lastContentY + paragraphGap + 1.5;
      restoreBodyFont();
    }
  }

  restoreBodyFont();
  return { y: bodyY, lastContentY, currentPage, hasContent: true };
}


