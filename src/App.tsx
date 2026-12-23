import React, { useState, useEffect } from "react";
import { 
  Building2, LayoutDashboard, Mail, Send, MessageSquare, Archive, Settings, QrCode,
  LogOut, Sun, Moon, Sparkles, User, ShieldAlert, ShieldCheck, CheckCircle, Bell, RefreshCw, Plus,
  Search, X, ExternalLink, FileDown, Calendar, Tag, Hash, Paperclip, ChevronRight, CornerDownRight, CheckCircle2, AlertTriangle, Menu,
  Link, Check, Copy, Share2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { jsPDF } from "jspdf";

import { 
  LetterIn, LetterOut, Disposition, Memo, Meeting, 
  CompanySetting, AuditLog, UserProfile, UserRole 
} from "./types";

import { 
  seedLettersIn, seedLettersOut, seedDispositions, 
  seedMemos, seedMeetings, seedAuditLogs,
  generateVerificationQR, downloadVerificationQRPNG, generateVerificationQRDataURL,
  sanitizeForFirestore, renderHtmlContentToPDF, parseHtmlToPdfBlocks
} from "./utils";

import Dashboard from "./components/Dashboard";
import SuratMasuk from "./components/SuratMasuk";
import SuratKeluar from "./components/SuratKeluar";
import MemosMeetings from "./components/MemosMeetings";
import ArsipDigital from "./components/ArsipDigital";
import SettingsAudit from "./components/SettingsAudit";
import AIKontrak from "./components/AIKontrak";
import VerificationScanner from "./components/VerificationScanner";
import FgiLogo from "./components/FgiLogo";
import { DEFAULT_LOGO_BASE64 } from "./assets/logoBase64";
import { 
  collection, doc, setDoc, getDocs, onSnapshot, updateDoc, deleteDoc 
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";

// Mock Active profiles for quick demo selection
const WORKSPACE_USERS: UserProfile[] = [
  {
    id: "user_adm",
    name: "Andi Wijaya, S.Kom.",
    email: "admin@forsdig-office.co.id",
    role: "Super Admin",
    avatarUrl: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&q=80&w=120",
    passkeyStatus: "Aktif",
    lastPasswordChange: "2026-08-01"
  },
  {
    id: "user_dir",
    name: "Ir. Joko Sutrisno, M.T.",
    email: "joko.sutrisno@forsdig.com",
    role: "Direktur",
    avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120",
    passkeyStatus: "Aktif",
    lastPasswordChange: "2026-07-15"
  },
  {
    id: "user_mng",
    name: "Dewi Lestari, S.E.",
    email: "dewi.lestari@forsdig.com",
    role: "Manager",
    avatarUrl: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=120",
    passkeyStatus: "Aktif",
    lastPasswordChange: "2026-07-20"
  },
  {
    id: "user_stf",
    name: "Budi Pratama",
    email: "budi.pratama@forsdig.com",
    role: "Staff",
    avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=120",
    passkeyStatus: "Perlu Reset",
    lastPasswordChange: "2026-05-10"
  },
  {
    id: "user_vwr",
    name: "Tamu Peninjau",
    email: "viewer@forsdig-office.co.id",
    role: "Viewer",
    avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=120",
    passkeyStatus: "Belum Didaftarkan",
    lastPasswordChange: "2026-06-01"
  }
];

const DEFAULT_SETTING: CompanySetting = {
  id: "company_setting_1",
  companyName: "PT. Foresyndo Global Indonesia",
  companyAddress: "Maspion Plaza Lantai 18, Jl. Gunung Sahari No.18, Jakarta Utara, DKI Jakarta 14420",
  companyPhone: "+62 21-5088-2940",
  companyEmail: "sekretariat@forsdig.com",
  letterNumberFormat: "SPD/2026/06/[SEQ]",
  companyLogo: DEFAULT_LOGO_BASE64,
  smtpHost: "smtp.forsdig-office.co.id",
  smtpPort: 587,
  smtpUser: "notifications@forsdig.com",
  minPasswordLength: 8,
  requireComplexPassword: true,
  passkeyExpirationDays: 90,
  enablePasskeyAuth: true,
  maxFailedPasskeyAttempts: 5,
  masterPasskeyPIN: "889900"
};

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    return localStorage.getItem("theme") === "dark";
  });

  // State arrays persisted in Firestore (with seed data as immediate fallback during load)
  const [lettersIn, setLettersIn] = useState<LetterIn[]>(seedLettersIn);
  const [lettersOut, setLettersOut] = useState<LetterOut[]>(seedLettersOut);
  const [dispositions, setDispositions] = useState<Disposition[]>(seedDispositions);
  const [memos, setMemos] = useState<Memo[]>(seedMemos);
  const [meetings, setMeetings] = useState<Meeting[]>(seedMeetings);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(seedAuditLogs);
  const [companySetting, setCompanySetting] = useState<CompanySetting>(DEFAULT_SETTING);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem("current_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [workspaceUsers, setWorkspaceUsers] = useState<UserProfile[]>(WORKSPACE_USERS);

  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isBottomMenuOpen, setIsBottomMenuOpen] = useState<boolean>(false);
  const [initialVerifyCode, setInitialVerifyCode] = useState<string | null>(null);
  const [isPublicVerify, setIsPublicVerify] = useState<boolean>(false);

  // Global Search & Share states
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedSearchLetter, setSelectedSearchLetter] = useState<{ letter: any; type: "in" | "out" } | null>(null);
  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isDownloadingQR, setIsDownloadingQR] = useState<boolean>(false);

  const handleCopyShareLink = (letter: any, type: "in" | "out") => {
    if (!letter) return;
    const baseUrl = window.location.origin + window.location.pathname;
    const shareUrl = `${baseUrl}?letterId=${encodeURIComponent(letter.id)}&type=${type}`;

    const performCopy = async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        } else {
          const textArea = document.createElement("textarea");
          textArea.value = shareUrl;
          textArea.style.position = "fixed";
          textArea.style.left = "-999999px";
          document.body.appendChild(textArea);
          textArea.select();
          document.execCommand("copy");
          document.body.removeChild(textArea);
        }
        setCopySuccess(true);
        setToastMessage(`Tautan surat [${letter.letterNumber}] telah disalin ke papan klip.`);
        setTimeout(() => setCopySuccess(false), 2500);
        setTimeout(() => setToastMessage(null), 3800);
        addAuditLog(`Salin Tautan Surat [No: ${letter.letterNumber}] untuk kolaborasi antar departemen`, "Salin Tautan");
      } catch (err) {
        console.error("Gagal menyalin tautan:", err);
        setToastMessage(`Tautan: ${shareUrl}`);
        setTimeout(() => setToastMessage(null), 4000);
      }
    };

    performCopy();
  };

  const handleDownloadQRCode = async (letter: any, type: "in" | "out") => {
    if (!letter) return;
    setIsDownloadingQR(true);
    try {
      await downloadVerificationQRPNG(letter, type);
      const code = letter.verificationCode || letter.letterNumber || letter.id;
      setToastMessage(`Stiker QR Code Verifikasi (${code}) berhasil diunduh!`);
      setTimeout(() => setToastMessage(null), 4000);
      addAuditLog(`Unduh Stiker QR Code Verifikasi [No: ${letter.letterNumber}] dari Quick View`, "Cetak Surat");
    } catch (err) {
      console.error("Gagal mengunduh QR Code:", err);
      setToastMessage("Gagal mengunduh stiker QR Code verifikasi.");
      setTimeout(() => setToastMessage(null), 3000);
    } finally {
      setIsDownloadingQR(false);
    }
  };

  const formatIndoDateGlobal = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr || "-";
      return d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric"
      });
    } catch {
      return dateStr || "-";
    }
  };

  const generateGlobalPDFDoc = async (letter: any, type: "in" | "out"): Promise<jsPDF | null> => {
    if (!letter) return null;
    
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4"
    });

    const pageHeight = 297;
    const pageWidth = 210;
    const leftMargin = 20;
    const rightMargin = 190;
    const contentWidth = 170;

    const drawLetterhead = (pageNumber: number) => {
      // Draw Corporate Letter Head Logo (always present, defaults to the beautiful vector logo)
      const logoToUse = companySetting.companyLogo;
      if (logoToUse && logoToUse.startsWith("data:image/")) {
        try {
          const format = logoToUse.includes("png") ? "PNG" : "JPEG";
          doc.addImage(logoToUse, format, 20, 14, 38, 12, undefined, "FAST");
        } catch (logoErr) {
          console.error("Failed to add company logo to PDF:", logoErr);
          // Clean vector fallback: Navy blue circle outline with Navy blue FGI text
          doc.setDrawColor(30, 41, 142);
          doc.setLineWidth(1.0);
          doc.circle(27, 21, 6.5, "S");
          doc.setTextColor(30, 41, 142);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(10.5);
          doc.text("FGI", 27, 24.5, { align: "center" });
        }
      } else {
        // Clean vector fallback: Navy blue circle outline with Navy blue FGI text
        doc.setDrawColor(30, 41, 142);
        doc.setLineWidth(1.0);
        doc.circle(27, 21, 6.5, "S");
        doc.setTextColor(30, 41, 142);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10.5);
        doc.text("FGI", 27, 24.5, { align: "center" });
      }

      // Company Name and Details (always offset x to 62 because logo is always shown)
      const textStartX = 62;
      doc.setTextColor(15, 23, 42); // Navy / Dark slate
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(companySetting.companyName.toUpperCase(), textStartX, 19.5);

      doc.setTextColor(71, 85, 105); // Slate Dark Grey
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      
      const addrWithFormat = companySetting.companyAddress;
      const addressLines = doc.splitTextToSize(addrWithFormat, 140);
      doc.text(addressLines, textStartX, 24);
      
      const detailsLineY = 24 + (addressLines.length * 3.8);
      
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 41, 142);
      doc.text("e-Office & Digital Signature Hub", textStartX, detailsLineY);
      
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(` |  Telp: ${companySetting.companyPhone}  |  Email: ${companySetting.companyEmail}`, textStartX + 47, detailsLineY);

      // Premium Double Divider borders
      const lineY = detailsLineY + 3.5;
      doc.setDrawColor(30, 41, 142);
      doc.setLineWidth(1.0);
      doc.line(20, lineY, 190, lineY);
      
      // Thin slate line
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.line(20, lineY + 0.95, 190, lineY + 0.95);

      // Page numbering indicator
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(`Hal ${pageNumber}`, 190, 287, { align: "right" });
      
      return lineY + 5;
    };

    let currentY = drawLetterhead(1);
    let currentPage = 1;

    if (type === "in") {
      // TITLE: LEMBAR DISPOSISI & AGENDA SURAT MASUK
      currentY += 5;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text("LEMBAR AGENDA & DISPOSISI SURAT MASUK", 105, currentY, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Dicetak secara resmi pada: ${new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`, 105, currentY + 4.5, { align: "center" });

      currentY += 12;

      // SECTION I: AGENDA REGISTRATION
      doc.setFillColor(241, 245, 249);
      doc.rect(20, currentY, 170, 7, "F");
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 142);
      doc.text("I. INFORMASI AGENDA KANTOR & REGISTRASI", 24, currentY + 5);

      currentY += 10;

      // Metadata Grid (Table-like structure)
      doc.setFontSize(8.5);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);

      const drawMetaRow = (label1: string, val1: string, label2: string, val2: string, yPos: number) => {
        doc.setFillColor(248, 250, 252);
        doc.rect(20, yPos, 40, 7, "F");
        doc.rect(105, yPos, 35, 7, "F");

        doc.rect(20, yPos, 170, 7);
        doc.line(60, yPos, 60, yPos + 7);
        doc.line(105, yPos, 105, yPos + 7);
        doc.line(140, yPos, 140, yPos + 7);

        doc.setFont("helvetica", "bold");
        doc.setTextColor(71, 85, 105);
        doc.text(label1, 23, yPos + 4.8);
        doc.text(label2, 108, yPos + 4.8);

        doc.setFont("helvetica", "normal");
        doc.setTextColor(15, 23, 42);
        doc.text(val1, 63, yPos + 4.8);
        doc.text(val2, 143, yPos + 4.8);
      };

      drawMetaRow("No. Agenda", letter.agendaNumber || "-", "Tgl. Diterima", letter.receivedDate ? formatIndoDateGlobal(letter.receivedDate) : "-", currentY);
      currentY += 7;
      drawMetaRow("Sifat Surat", letter.urgency || "-", "Kategori", letter.category || "-", currentY);
      currentY += 7;
      drawMetaRow("No. Surat Asal", letter.letterNumber || "-", "Tgl. Surat Asal", letter.letterDate ? formatIndoDateGlobal(letter.letterDate) : "-", currentY);
      currentY += 7;
      drawMetaRow("Status Berkas", letter.status || "-", "Diinput Oleh", "Sistem e-Office", currentY);

      currentY += 12;

      // SECTION II: SENDER & SUBJECT DETAILS
      doc.setFillColor(241, 245, 249);
      doc.rect(20, currentY, 170, 7, "F");
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 142);
      doc.text("II. DETIL PENGIRIM & PERIHAL SURAT", 24, currentY + 5);

      currentY += 10;

      // Sender Details Group Box
      doc.setDrawColor(203, 213, 225);
      doc.rect(20, currentY, 170, 34);

      doc.setFontSize(8.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(71, 85, 105);
      doc.text("Nama Pengirim / Kontak:", 24, currentY + 5);
      doc.text("Nama Instansi / Perusahaan:", 24, currentY + 14);
      doc.text("Isi Ringkasan Perihal:", 24, currentY + 23);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(15, 23, 42);
      doc.text(letter.sender || "-", 24, currentY + 9);
      doc.text(letter.senderInstitution || "-", 24, currentY + 18);

      const subjectTextWrapped = doc.splitTextToSize(letter.subject || "-", 162);
      doc.text(subjectTextWrapped, 24, currentY + 27);

      currentY += 41;

      // SECTION III: DISPOSITION INSTRUCTIONS LOG
      doc.setFillColor(241, 245, 249);
      doc.rect(20, currentY, 170, 7, "F");
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 142);
      doc.text("III. INSTRUKSI DISPOSISI & TINDAK LANJUT", 24, currentY + 5);

      currentY += 10;

      const dispositionsList = letter.dispositions || [];
      if (dispositionsList.length === 0) {
        doc.setDrawColor(226, 232, 240);
        doc.rect(20, currentY, 170, 16);
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text("Belum ada instruksi disposisi terdaftar untuk lembar agenda surat masuk ini.", 24, currentY + 9.5);
        currentY += 21;
      } else {
        dispositionsList.forEach((disp: any, idx: number) => {
          if (currentY > 230) {
            doc.addPage();
            currentPage++;
            currentY = drawLetterhead(currentPage) + 5;
          }

          doc.setDrawColor(203, 213, 225);
          doc.setFillColor(248, 250, 252);
          doc.rect(20, currentY, 170, 28, "F");
          doc.rect(20, currentY, 170, 28);

          doc.setFont("helvetica", "bold");
          doc.setFontSize(8.5);
          doc.setTextColor(30, 41, 142);
          doc.text(`DISPOSISI #${idx + 1} - Ditujukan Kepada: ${disp.targetRole}`, 24, currentY + 5.5);

          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.5);
          doc.setTextColor(100, 116, 139);
          doc.text(`Dari Pimpinan: ${disp.senderName}  |  Prioritas: ${disp.priority}  |  Tgl: ${formatIndoDateGlobal(disp.createdAt)}`, 24, currentY + 9.5);

          // Divider inside card
          doc.setDrawColor(226, 232, 240);
          doc.line(24, currentY + 11.5, 186, currentY + 11.5);

          // Notes body
          doc.setFont("helvetica", "bold");
          doc.setTextColor(71, 85, 105);
          doc.text("Petunjuk / Instruksi Khusus:", 24, currentY + 16);

          doc.setFont("times", "italic");
          doc.setFontSize(9);
          doc.setTextColor(15, 23, 42);
          const dispNotesWrapped = doc.splitTextToSize(disp.notes || "-", 160);
          doc.text(dispNotesWrapped, 24, currentY + 20.5);

          currentY += 33;
        });
      }
    } else {
      // OUTGOING LETTER EXPORT
      const metaY = currentY + 5;
      doc.setTextColor(15, 23, 42); // Dark Charcoal
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const letterCity = letter.city || companySetting.city || "Jakarta";
      const dateOutput = `${letterCity}, ${letter.letterDate ? formatIndoDateGlobal(letter.letterDate) : formatIndoDateGlobal(new Date().toISOString())}`;
      doc.text(dateOutput, 190, metaY, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.text("Nomor :", 20, metaY);
      doc.text("Sifat  :", 20, metaY + 5.5);
      doc.text("Hal    :", 20, metaY + 11);

      doc.setFont("courier", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(30, 41, 142);
      doc.text(letter.letterNumber || "-", 36, metaY);
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);
      doc.text("Biasa / Terbuka", 36, metaY + 5.5);
      
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      const subjectWrapped = doc.splitTextToSize(letter.subject || "-", 105);
      doc.text(subjectWrapped, 36, metaY + 11);

      const recipientY = metaY + 13 + (subjectWrapped.length * 4.8);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text("Kepada Yth,", 20, recipientY);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(letter.recipient || "-", 20, recipientY + 5);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);
      doc.text(letter.recipientInstitution || "-", 20, recipientY + 9.5);
      doc.text("Di tempat", 20, recipientY + 14);

      let bodyY = recipientY + 22;
      doc.setFont("times", "normal");
      doc.setFontSize(11);
      doc.setTextColor(30, 41, 59);

      // Simple template replacements
      let rawContent = letter.content || "";
      const replacements = {
        nomor_surat: letter.letterNumber || "-",
        tanggal: letter.letterDate ? formatIndoDateGlobal(letter.letterDate) : formatIndoDateGlobal(new Date().toISOString()),
        nama_penerima: letter.recipient || "-",
        alamat: letter.recipientInstitution || "-",
        jabatan: letter.signatory || "-",
        perihal: letter.subject || "-",
        nama_direktur: letter.signatory || "-"
      };
      
      Object.entries(replacements).forEach(([key, val]) => {
        const regex = new RegExp(`\\[${key}\\]|\\{\\{${key}\\}\\}`, "gi");
        rawContent = rawContent.replace(regex, val);
      });

      const tembusanItems = (letter.tembusan && typeof letter.tembusan === "string" && letter.tembusan.trim())
        ? letter.tembusan.split(/\r?\n/).map((item: string) => item.trim()).filter(Boolean)
        : [];

      let tembusanBlockHeight = 0;
      if (tembusanItems.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        const totalTembusanLines = tembusanItems.reduce((acc: number, item: string) => {
          const wrapped = doc.splitTextToSize(item, contentWidth - 4) as string[];
          return acc + wrapped.length;
        }, 0);
        tembusanBlockHeight = 4.2 + totalTembusanLines * 3.6;
      }

      const maxBottomY = 281;
      const neededAfterFooterY = tembusanItems.length > 0 ? (42 + tembusanBlockHeight) : 31;
      const maxFooterY = maxBottomY - neededAfterFooterY;

      const rendered = renderHtmlContentToPDF(doc, rawContent, {
        startY: bodyY,
        currentPage,
        leftMargin,
        contentWidth,
        pageLimitY: 262,
        paragraphGap: 5.5,
        drawLetterhead
      });
      bodyY = rendered.y;
      currentPage = rendered.currentPage;

      const lastContentY = rendered.hasContent ? rendered.lastContentY : bodyY;
      const minFooterY = lastContentY + 9;
      let footerY: number;

      if (minFooterY > maxFooterY) {
        doc.addPage();
        currentPage++;
        const finalHeaderY = drawLetterhead(currentPage);
        footerY = Math.min(finalHeaderY + 14, maxFooterY);
      } else {
        footerY = minFooterY;
      }

      // Draw modern background card for authenticity code
      const qrBoxSize = 25;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.roundedRect(20, footerY - 2, 78, qrBoxSize + 8, 2, 2, "FD");

      const qrCodeVal = letter.verificationCode || `TTE-${Date.now()}`;
      const qrPayload = `DOKUMEN TERVERIFIKASI SAH\nSERTIFIKAT SAH\nKode: ${qrCodeVal}\nVerifikasi: ${window.location.origin}${window.location.pathname}?verify=${encodeURIComponent(qrCodeVal)}`;

      try {
        const qrDataUrl = await generateVerificationQRDataURL(qrPayload, 300);
        if (qrDataUrl) {
          doc.addImage(qrDataUrl, "PNG", 24, footerY + 1.5, qrBoxSize, qrBoxSize);
        }
      } catch (err) {
        console.error("Gagal menambahkan QR code di handleGlobalExportPDF:", err);
      }

      // Text credentials
      doc.setTextColor(16, 185, 129); // Emerald Green
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("DOKUMEN TERVERIFIKASI SAH", 54, footerY + 5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 142);
      doc.text("SERTIFIKAT SAH", 54, footerY + 9);
      
      doc.setFont("courier", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text(qrCodeVal, 54, footerY + 13.5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(16, 185, 129);
      doc.text("✓ TERVERIFIKASI SISTEM", 54, footerY + 18.5);

      // Digital signee text
      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.text("Hormat kami,", 120, footerY + 1);
      doc.setFont("helvetica", "bold");
      doc.text(companySetting.companyName || "PT Foresyndo Global Indonesia", 120, footerY + 5.5);

      doc.setDrawColor(30, 41, 142);
      doc.setLineWidth(0.6);
      doc.line(120, footerY + 15, 180, footerY + 15);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(letter.signatory || "Direktur Utama", 120, footerY + 19.5);
      
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text("Direktur Penandatangan TTE", 120, footerY + 23.5);

      if (tembusanItems.length > 0) {
        let tembusanY = footerY + 42;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text("Tembusan Yth.:", leftMargin, tembusanY);
        tembusanY += 4.2;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(51, 65, 85);
        tembusanItems.forEach((item: string) => {
          const wrapped = doc.splitTextToSize(item, contentWidth - 4) as string[];
          if (tembusanY + wrapped.length * 3.6 > maxBottomY) {
            doc.addPage();
            currentPage++;
            tembusanY = drawLetterhead(currentPage) + 10;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(51, 65, 85);
          }
          doc.text(wrapped, leftMargin + 2, tembusanY);
          tembusanY += wrapped.length * 3.6;
        });
      }
    }

    return doc;
  };

  const handleGlobalExportPDF = async (letter: any, type: "in" | "out") => {
    const doc = await generateGlobalPDFDoc(letter, type);
    if (doc) {
      addAuditLog(`Mengunduh berkas surat [No: ${letter.letterNumber}] dari Quick View Global Search`, "Cetak Surat");
      doc.save(`FGI_Surat_${(letter.letterNumber || "doc").replace(/[^a-zA-Z0-9]/g, "_")}.pdf`);
    }
  };

  // Form states login
  const [typedEmail, setTypedEmail] = useState("");
  const [typedPassword, setTypedPassword] = useState("");

  // Sync to tailwind dark class & Storage
  useEffect(() => {
    const root = window.document.documentElement;
    if (isDark) {
      root.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  // URL Query verification parameter interceptor
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const verifyCode = params.get("verify");
      if (verifyCode) {
        setInitialVerifyCode(verifyCode);
        setActiveTab("verification_scanner");
        setIsPublicVerify(true);
      }
    }
  }, []);

  // Intercept deep link URL parameter to auto-open Quick View modal for inter-departmental collaboration
  useEffect(() => {
    if (typeof window !== "undefined" && (lettersIn.length > 0 || lettersOut.length > 0)) {
      const params = new URLSearchParams(window.location.search);
      const letterId = params.get("letterId") || params.get("letter") || params.get("surat");
      const letterType = params.get("type");

      if (letterId) {
        const foundIn = lettersIn.find(l => l.id === letterId || l.letterNumber === letterId || l.verificationCode === letterId);
        const foundOut = lettersOut.find(l => l.id === letterId || l.letterNumber === letterId || l.verificationCode === letterId);

        if (letterType === "in" && foundIn) {
          setSelectedSearchLetter({ letter: foundIn, type: "in" });
        } else if (letterType === "out" && foundOut) {
          setSelectedSearchLetter({ letter: foundOut, type: "out" });
        } else if (foundIn) {
          setSelectedSearchLetter({ letter: foundIn, type: "in" });
        } else if (foundOut) {
          setSelectedSearchLetter({ letter: foundOut, type: "out" });
        }
      }
    }
  }, [lettersIn, lettersOut]);

  // Keep active user session local to the device
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem("current_user", JSON.stringify(currentUser));
    } else {
      localStorage.removeItem("current_user");
    }
  }, [currentUser]);

  // --- REAL-TIME FIRESTORE MULTI-DEVICE SYNCHRONIZATION ---

  // 1. Letters In (Surat Masuk)
  useEffect(() => {
    const colRef = collection(db, "letters_in");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      if (snapshot.empty) {
        seedLettersIn.forEach(async (letter) => {
          try {
            await setDoc(doc(db, "letters_in", letter.id), sanitizeForFirestore(letter));
          } catch (err) {
            console.error("Error seeding letters_in to Firestore:", err);
          }
        });
      } else {
        const list: LetterIn[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as LetterIn);
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setLettersIn(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "letters_in");
    });
    return () => unsubscribe();
  }, []);

  // 2. Letters Out (Surat Keluar)
  useEffect(() => {
    const colRef = collection(db, "letters_out");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      if (snapshot.empty) {
        seedLettersOut.forEach(async (letter) => {
          try {
            await setDoc(doc(db, "letters_out", letter.id), sanitizeForFirestore(letter));
          } catch (err) {
            console.error("Error seeding letters_out to Firestore:", err);
          }
        });
      } else {
        const list: LetterOut[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as LetterOut);
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setLettersOut(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "letters_out");
    });
    return () => unsubscribe();
  }, []);

  // 3. Dispositions
  useEffect(() => {
    const colRef = collection(db, "dispositions");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      if (snapshot.empty) {
        seedDispositions.forEach(async (disp) => {
          try {
            await setDoc(doc(db, "dispositions", disp.id), disp);
          } catch (err) {
            console.error("Error seeding dispositions to Firestore:", err);
          }
        });
      } else {
        const list: Disposition[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as Disposition);
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setDispositions(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "dispositions");
    });
    return () => unsubscribe();
  }, []);

  // 4. Memos
  useEffect(() => {
    const colRef = collection(db, "memos");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      if (snapshot.empty) {
        seedMemos.forEach(async (memo) => {
          try {
            await setDoc(doc(db, "memos", memo.id), memo);
          } catch (err) {
            console.error("Error seeding memos to Firestore:", err);
          }
        });
      } else {
        const list: Memo[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as Memo);
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setMemos(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "memos");
    });
    return () => unsubscribe();
  }, []);

  // 5. Meetings
  useEffect(() => {
    const colRef = collection(db, "meetings");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      if (snapshot.empty) {
        seedMeetings.forEach(async (meet) => {
          try {
            await setDoc(doc(db, "meetings", meet.id), meet);
          } catch (err) {
            console.error("Error seeding meetings to Firestore:", err);
          }
        });
      } else {
        const list: Meeting[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as Meeting);
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setMeetings(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "meetings");
    });
    return () => unsubscribe();
  }, []);

  // 6. Audit Logs
  useEffect(() => {
    const colRef = collection(db, "audit_logs");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      if (snapshot.empty) {
        seedAuditLogs.forEach(async (log) => {
          try {
            await setDoc(doc(db, "audit_logs", log.id), log);
          } catch (err) {
            console.error("Error seeding audit_logs to Firestore:", err);
          }
        });
      } else {
        const list: AuditLog[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as AuditLog);
        });
        list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        setAuditLogs(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "audit_logs");
    });
    return () => unsubscribe();
  }, []);

  // 7. Settings (Global)
  useEffect(() => {
    const docRef = doc(db, "settings", "global");
    const unsubscribe = onSnapshot(docRef, async (snapshot) => {
      if (!snapshot.exists()) {
        try {
          await setDoc(docRef, DEFAULT_SETTING);
        } catch (err) {
          console.error("Error seeding settings to Firestore:", err);
        }
      } else {
        const data = snapshot.data() as CompanySetting;
        if (!data.companyLogo) {
          data.companyLogo = DEFAULT_LOGO_BASE64;
          try {
            await setDoc(docRef, data);
          } catch (err) {
            console.error("Error updating settings logo in Firestore:", err);
          }
        }
        setCompanySetting(data);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "settings/global");
    });
    return () => unsubscribe();
  }, []);

  // 8. Workspace Users
  useEffect(() => {
    const colRef = collection(db, "users");
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      if (snapshot.empty) {
        WORKSPACE_USERS.forEach(async (user) => {
          try {
            await setDoc(doc(db, "users", user.id), user);
          } catch (err) {
            console.error("Error seeding workspace users to Firestore:", err);
          }
        });
      } else {
        const list: UserProfile[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as UserProfile);
        });
        setWorkspaceUsers(list);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, "users");
    });
    return () => unsubscribe();
  }, []);

  // Insert Audit helper
  const addAuditLog = async (activity: string, actionType: AuditLog["actionType"]) => {
    const newLog: AuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      userId: currentUser?.id || "anonymous",
      userEmail: currentUser?.email || "anonymous",
      activity,
      actionType,
      ipAddress: "192.168.1." + Math.floor(Math.random() * 254 + 1),
      timestamp: new Date().toISOString()
    };
    try {
      await setDoc(doc(db, "audit_logs", newLog.id), sanitizeForFirestore(newLog));
    } catch (err) {
      console.error("Failed to write audit log to Firestore:", err);
    }
  };

  // Auth Quick Select
  const handleSelectMockProfile = (profile: UserProfile) => {
    setCurrentUser(profile);
    addAuditLog(`User logged in as ${profile.name} [${profile.role}]`, "Login");
  };

  // Custom Form Login
  const handleCustomLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const preMatch = workspaceUsers.find(u => u.email === typedEmail);
    const resolvedUser = preMatch || workspaceUsers[0];
    setCurrentUser(resolvedUser);
    addAuditLog(`User logged in with email: ${resolvedUser.email}`, "Login");
  };

  const handleLogout = () => {
    if (currentUser) {
      addAuditLog(`User logged out: ${currentUser.name}`, "Logout");
    }
    setCurrentUser(null);
    setActiveTab("dashboard");
  };

  // Core Mutation Operations connected directly to Firestore
  const handleAddLetterIn = async (newLetter: Omit<LetterIn, "id" | "createdAt" | "createdBy">) => {
    const letter: LetterIn = {
      ...newLetter,
      id: `in-${Date.now()}`,
      createdAt: new Date().toISOString(),
      createdBy: currentUser?.name || "System",
      attachmentName: newLetter.attachmentName ?? "",
      attachmentUrl: newLetter.attachmentUrl ?? "",
      dispositions: newLetter.dispositions ?? []
    };
    try {
      await setDoc(doc(db, "letters_in", letter.id), sanitizeForFirestore(letter));
      addAuditLog(`Menambahkan surat masuk agenda: ${letter.agendaNumber}`, "Simpan Surat");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `letters_in/${letter.id}`);
    }
  };

  const handleUpdateStatusIn = async (letterId: string, status: LetterIn["status"]) => {
    try {
      await updateDoc(doc(db, "letters_in", letterId), sanitizeForFirestore({ status }));
      addAuditLog(`Mengubah status surat masuk [ID: ${letterId}] menjadi ${status}`, "Edit Surat");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `letters_in/${letterId}`);
    }
  };

  const handleAddDisposition = async (letterId: string, disp: Omit<Disposition, "id" | "senderId" | "senderName" | "createdAt" | "letterSubject">) => {
    const selectedLetter = lettersIn.find(l => l.id === letterId);
    const newDisp: Disposition = {
      ...disp,
      id: `disp-${Date.now()}`,
      letterSubject: selectedLetter?.subject || "Subject",
      senderId: currentUser?.id || "sender_id",
      senderName: currentUser?.name || "Sender",
      createdAt: new Date().toISOString()
    };

    try {
      // 1. Save disposition
      await setDoc(doc(db, "dispositions", newDisp.id), sanitizeForFirestore(newDisp));

      // 2. Add to letter's internal dispositions list
      const itemDisps = selectedLetter?.dispositions ? [...selectedLetter.dispositions, newDisp] : [newDisp];
      await updateDoc(doc(db, "letters_in", letterId), sanitizeForFirestore({ 
        dispositions: itemDisps,
        status: "Didisposisi"
      }));

      addAuditLog(`Mengirim disposisi instruksi kepada ${disp.targetRole}`, "Approval");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `dispositions/${newDisp.id}`);
    }

    // Automated function to send Resend email notification to the relevant department head
    try {
      const getRecipientInfo = (role: string) => {
        const roleLower = role.toLowerCase();
        if (roleLower.includes("direktur")) {
          return {
            name: "Ir. Joko Sutrisno, M.T.",
            email: "joko.sutrisno@forsdig.com"
          };
        } else if (roleLower.includes("manager") || roleLower.includes("supervisor")) {
          return {
            name: "Dewi Lestari, S.E.",
            email: "dewi.lestari@forsdig.com"
          };
        } else if (roleLower.includes("staff") || roleLower.includes("admin") || roleLower.includes("umum") || roleLower.includes("sekretaris")) {
          return {
            name: "Budi Pratama",
            email: "budi.pratama@forsdig.com"
          };
        }
        return {
          name: "Dewi Lestari, S.E.",
          email: "dewi.lestari@forsdig.com"
        };
      };

      const recipient = getRecipientInfo(disp.targetRole);
      const senderRole = currentUser?.role || "Super Admin";
      const emailSubject = `[DISPOSISI BARU - ${disp.priority.toUpperCase()}] ${newDisp.letterSubject}`;
      
      const emailBody = `Yth. ${recipient.name},

Anda telah menerima Lembaran Disposisi Digital Baru dari ${newDisp.senderName} (${senderRole}).

Berikut adalah rincian instruksi disposisi:
• Perihal Surat: ${newDisp.letterSubject}
• Target Delegasi: ${disp.targetRole}
• Derajat Urgensi: ${disp.priority}
• Tanggal Disposisi: ${new Date(newDisp.createdAt).toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}

Catatan & Instruksi Khusus:
"${disp.notes}"

Mohon segera mengakses Portal e-Office FORSDIG untuk memeriksa lampiran berkas asli dan memberikan laporan progres tindak lanjut.

Hormat kami,
Sistem Otomatis e-Office FORSDIG`;

      // Generate PDF data for disposition email attachment
      let pdfBase64 = "";
      if (selectedLetter) {
        try {
          const doc = await generateGlobalPDFDoc(selectedLetter, "in");
          if (doc) {
            pdfBase64 = doc.output("datauristring").split(",")[1];
          }
        } catch (pdfErr) {
          console.error("Failed to generate PDF for disposition email:", pdfErr);
        }
      }

      const letterNumClean = (selectedLetter?.letterNumber || "Disposisi").replace(/[^a-zA-Z0-9]/g, "_");
      const finalAttachmentName = `Disposisi_${letterNumClean}.pdf`;

      fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: recipient.email,
          subject: emailSubject,
          body: emailBody,
          attachmentName: finalAttachmentName,
          pdfData: pdfBase64 || undefined,
          letterData: {
            letterNumber: selectedLetter?.letterNumber || "-",
            letterDate: selectedLetter?.letterDate || "-",
            recipient: recipient.name,
            recipientInstitution: disp.targetRole,
            signatory: newDisp.senderName,
            verificationCode: newDisp.id,
            status: "Didisposisi"
          }
        })
      })
      .then(async res => {
        const text = await res.text();
        try {
          return JSON.parse(text);
        } catch {
          throw new Error(res.ok ? "Respons server tidak valid" : `HTTP ${res.status}: ${text.slice(0, 120)}`);
        }
      })
      .then(resp => {
        if (resp.success) {
          const isSimulation = resp.deliveryMethod && resp.deliveryMethod.includes("SIMULATION");
          if (isSimulation) {
            console.log(`[Email Simulation] Disposition email successfully simulated for ${recipient.email}`);
          } else {
            console.log(`[Email Success] Disposition email sent via Resend to ${recipient.email}`);
          }
        } else {
          console.error("Gagal mengirim email disposisi:", resp.error);
        }
      })
      .catch(err => {
        console.error("Error sending disposition email:", err);
      });
    } catch (err) {
      console.error("Failed to trigger automated disposition email:", err);
    }
  };

  const handleAddLetterOut = async (newLetter: Omit<LetterOut, "id" | "createdAt">) => {
    const letter: LetterOut = {
      ...newLetter,
      id: `out-${Date.now()}`,
      createdAt: new Date().toISOString(),
      signatureUrl: newLetter.signatureUrl ?? "",
      recipientEmail: newLetter.recipientEmail ?? "",
      category: newLetter.category ?? "Surat Keluar",
      signatureType: newLetter.signatureType ?? "Canvas",
      approvalHistory: newLetter.approvalHistory ?? []
    };
    try {
      await setDoc(doc(db, "letters_out", letter.id), sanitizeForFirestore(letter));
      addAuditLog(`Membuat konsep surat keluar nomor: ${letter.letterNumber}`, "Simpan Surat");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `letters_out/${letter.id}`);
    }
  };

  const handleUpdateLetterOut = async (letterId: string, updatedFields: Partial<LetterOut>) => {
    const targetLetter = lettersOut.find(l => l.id === letterId);
    if (!targetLetter) return;

    const hNode = {
      role: currentUser?.role || "Staff",
      user: currentUser?.name || "User",
      action: "Edited",
      note: "Konsep draft surat diperbarui.",
      timestamp: new Date().toISOString()
    };
    const hist = targetLetter.approvalHistory ? [...targetLetter.approvalHistory, hNode] : [hNode];

    try {
      await updateDoc(doc(db, "letters_out", letterId), sanitizeForFirestore({
        ...updatedFields,
        approvalHistory: hist
      }));
      addAuditLog(`Mengedit konsep draft surat keluar nomor: ${updatedFields.letterNumber || targetLetter.letterNumber}`, "Edit Surat");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `letters_out/${letterId}`);
    }
  };

  const handleUpdateStatusOut = async (letterId: string, status: LetterOut["status"], note?: string) => {
    const targetLetter = lettersOut.find(l => l.id === letterId);
    if (!targetLetter) return;

    const hNode = {
      role: currentUser?.role || "Staff",
      user: currentUser?.name || "User",
      action: `Setuju status ${status}`,
      note: note || "",
      timestamp: new Date().toISOString()
    };
    const hist = targetLetter.approvalHistory ? [...targetLetter.approvalHistory, hNode] : [hNode];

    try {
      await updateDoc(doc(db, "letters_out", letterId), sanitizeForFirestore({ status, approvalHistory: hist }));
      addAuditLog(`Workflow status surat keluar [ID: ${letterId}] disetujui ke: ${status}`, "Approval");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `letters_out/${letterId}`);
    }
  };

  const handleAddMemo = async (newMemo: Omit<Memo, "id" | "createdAt" | "senderId" | "senderName">) => {
    const memo: Memo = {
      ...newMemo,
      id: `memo-${Date.now()}`,
      senderId: currentUser?.id || "sender_id",
      senderName: currentUser?.name || "Manager",
      createdAt: new Date().toISOString()
    };
    try {
      await setDoc(doc(db, "memos", memo.id), sanitizeForFirestore(memo));
      addAuditLog(`Mengirim memo internal perihal: ${memo.subject}`, "Simpan Surat");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `memos/${memo.id}`);
    }
  };

  const handleAddMeeting = async (newMeeting: Omit<Meeting, "id" | "createdAt">) => {
    const meet: Meeting = {
      ...newMeeting,
      id: `meet-${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    try {
      await setDoc(doc(db, "meetings", meet.id), sanitizeForFirestore(meet));
      addAuditLog(`Penerbitan berita acara notulen rapat: ${meet.title}`, "Simpan Surat");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `meetings/${meet.id}`);
    }
  };

  const handleUpdateCompany = async (newSetting: CompanySetting) => {
    try {
      await setDoc(doc(db, "settings", "global"), sanitizeForFirestore(newSetting));
      addAuditLog("Mengubah pengaturan instansi perusahaan", "Edit Surat");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "settings/global");
    }
  };

  const handleClearAuditLogs = async () => {
    try {
      const colRef = collection(db, "audit_logs");
      const snapshot = await getDocs(colRef);
      snapshot.forEach(async (d) => {
        await deleteDoc(doc(db, "audit_logs", d.id));
      });
      addAuditLog("Membersihkan seluruh riwayat audit log keamanan", "Logout");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, "audit_logs");
    }
  };

  const handleUpdateUsers = async (updatedUsers: UserProfile[]) => {
    try {
      for (const u of updatedUsers) {
        await setDoc(doc(db, "users", u.id), sanitizeForFirestore(u));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "users");
    }
  };

  // Render main sub components based on current route
  const renderTabContent = () => {
    if (!currentUser) return null;

    switch (activeTab) {
      case "dashboard":
        return (
          <Dashboard 
            lettersIn={lettersIn} 
            lettersOut={lettersOut} 
            dispositions={dispositions} 
            auditLogs={auditLogs}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        );
      case "surat_masuk":
        return (
          <SuratMasuk 
            letters={lettersIn} 
            currentRole={currentUser.role}
            currentUser={currentUser}
            onAddLetter={handleAddLetterIn}
            onUpdateStatus={handleUpdateStatusIn}
            onAddDisposition={handleAddDisposition}
          />
        );
      case "surat_keluar":
        return (
          <SuratKeluar 
            letters={lettersOut}
            currentRole={currentUser.role}
            currentUser={currentUser}
            companySetting={companySetting}
            onAddLetter={handleAddLetterOut}
            onUpdateLetter={handleUpdateLetterOut}
            onUpdateStatus={handleUpdateStatusOut}
          />
        );
      case "memos":
        return (
          <MemosMeetings 
            memos={memos}
            meetings={meetings}
            currentRole={currentUser.role}
            currentUser={currentUser}
            onAddMemo={handleAddMemo}
            onAddMeeting={handleAddMeeting}
          />
        );
      case "arsip":
        return (
          <ArsipDigital 
            lettersIn={lettersIn} 
            lettersOut={lettersOut} 
            memos={memos} 
          />
        );
      case "settings":
        return (
          <SettingsAudit 
            companySetting={companySetting}
            auditLogs={auditLogs}
            currentRole={currentUser.role}
            users={workspaceUsers}
            onUpdateCompany={handleUpdateCompany}
            onClearAuditLogs={handleClearAuditLogs}
            onUpdateUsers={handleUpdateUsers}
          />
        );
      case "verification_scanner":
        return (
          <VerificationScanner
            lettersOut={lettersOut}
            lettersIn={lettersIn}
            companySetting={companySetting}
            onNavigate={(tab) => setActiveTab(tab)}
            initialVerifyCode={initialVerifyCode}
          />
        );
      case "ai_kontrak":
        return (
          <AIKontrak 
            currentRole={currentUser.role}
            currentUser={currentUser}
          />
        );
      default:
        return <div>Dashboard Under Active Refactoring</div>;
    }
  };

  // If NOT Logged In, check if public verification portal is requested
  if (!currentUser) {
    if (isPublicVerify || initialVerifyCode) {
      return (
        <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8">
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm gap-4">
              <div className="flex items-center space-x-3">
                {companySetting.companyLogo ? (
                  <img src={companySetting.companyLogo} alt="Logo" className="h-10 object-contain" referrerPolicy="no-referrer" />
                ) : (
                  <FgiLogo size={36} />
                )}
                <div>
                  <h1 className="font-extrabold text-base md:text-lg text-slate-900 dark:text-white">
                    Portal Verifikasi Sertifikat & Dokumen Publik
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    PT Foresyndo Global Indonesia - Layanan Akses Verifikasi Eksternal
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold text-xs py-2 px-3.5 rounded-xl shadow-xs">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Portal Verifikasi Eksternal Terisolasi</span>
              </div>
            </div>

            <VerificationScanner
              lettersOut={lettersOut}
              lettersIn={lettersIn}
              companySetting={companySetting}
              onNavigate={(tab) => {
                if (tab !== "verification_scanner") {
                  setIsPublicVerify(false);
                  setInitialVerifyCode(null);
                }
              }}
              initialVerifyCode={initialVerifyCode}
              isPublicMode={true}
            />
          </div>
        </div>
      );
    }

    return (
      <div className="relative min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col md:flex-row justify-center items-center p-4">
        {/* Decorative ambient vector glows */}
        <div className="absolute top-10 left-10 w-72 h-72 bg-blue-500/10 dark:bg-blue-600/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-10 w-96 h-96 bg-indigo-500/10 dark:bg-indigo-600/5 rounded-full blur-3xl pointer-events-none" />

        <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-8 z-10" id="login-stage">
          {/* Brand/Hero section column block */}
          <div className="md:col-span-5 flex flex-col justify-center space-y-6 text-slate-800 dark:text-slate-100 pr-0 md:pr-4">
            <div className="flex flex-col space-y-2">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-2xl shadow-sm w-fit">
                {companySetting.companyLogo ? (
                  <img src={companySetting.companyLogo} alt="Logo" className="h-12 object-contain" referrerPolicy="no-referrer" />
                ) : (
                  <FgiLogo size={42} />
                )}
              </div>
              <div className="font-sans font-extrabold tracking-tight">
                <span className="text-xs tracking-widest text-slate-400 dark:text-slate-500 block uppercase mt-1">e-Office & Correspondence Hub</span>
              </div>
            </div>

            <div className="space-y-3">
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight font-sans leading-tight">Surat Menyurat Digital Perusahaan</h1>
              <p className="text-xs md:text-sm text-slate-500 leading-relaxed font-medium">Platfom otomasi kantor untuk mempercepat administrasi surat masuk, konsep draf keluar, disposisi cepat pimpinan, serta audit persetujuan terenkripsi QR Code secara modern.</p>
            </div>

            <div className="flex items-center space-x-2 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 p-3 rounded-lg border border-blue-100 w-fit">
              <Sparkles className="h-4 w-4 animate-pulse shrink-0" />
              <span>Didukung Asisten Penyusun Surat Gemini AI</span>
            </div>

            {/* Public Verification Shortcut */}
            <div className="pt-2">
              <button
                onClick={() => setIsPublicVerify(true)}
                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Verifikasi Sertifikat / Dokumen (Tanpa Login)</span>
              </button>
            </div>
          </div>

          {/* Form and profile selector column block */}
          <div className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-2xl shadow-xl overflow-hidden">
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-850 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-450 uppercase tracking-wider font-mono">Gateway Masuk Portal Utama</span>
              <button onClick={() => setIsDark(!isDark)} className="p-1 px-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded">
                {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
              </button>
            </div>

            <div className="p-6 md:p-8 space-y-6">
              <form onSubmit={handleCustomLogin} className="space-y-4 text-xs md:text-sm">
                <div>
                  <label className="block text-slate-500 font-semibold mb-1">Email Pegawai</label>
                  <input 
                    type="email" 
                    required 
                    placeholder="nama@forsdig.com"
                    value={typedEmail}
                    onChange={(e) => setTypedEmail(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 font-semibold mb-1">Kunci Sandi</label>
                  <input 
                    type="password" 
                    required 
                    value={typedPassword}
                    onChange={(e) => setTypedPassword(e.target.value)}
                    placeholder="••••••••••••••"
                    className="w-full p-2.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                  />
                </div>

                <button 
                  type="submit"
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs md:text-sm rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  Otorisasi Keamanan Akun
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Main dashboard page layout
  const matchedIn = searchQuery.trim() 
    ? lettersIn.filter(l => 
        l.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.letterNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (l.agendaNumber && l.agendaNumber.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.sender && l.sender.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.senderInstitution && l.senderInstitution.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.category && l.category.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.urgency && l.urgency.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : [];

  const matchedOut = searchQuery.trim()
    ? lettersOut.filter(l => 
        l.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.letterNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (l.recipient && l.recipient.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.recipientInstitution && l.recipientInstitution.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.category && l.category.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.content && l.content.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.signatory && l.signatory.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : [];

  const totalMatches = matchedIn.length + matchedOut.length;

  const getTabLabel = () => {
    switch (activeTab) {
      case "dashboard": return "Dashboard Overview";
      case "surat_masuk": return "Arsip Surat Masuk";
      case "surat_keluar": return "Surat Keluar (E-Sign)";
      case "memos": return "Memo & Notulen Rapat";
      case "arsip": return "Cabinet Digital";
      case "settings": return "Sistem Pengaturan";
      case "ai_kontrak": return "AI Kontrak & Legal Advisor";
      case "verification_scanner": return "Verifikator & Pemindai TTE";
      default: return "Sistem Administrasi";
    }
  };

  const renderSidebarContent = (isDrawer = false) => {
    return (
      <div className="h-full flex flex-col justify-between">
        {/* Upper Side brand & items */}
        <div className="space-y-6">
          {/* Logo container brand */}
          <div className="p-6 border-b border-blue-800 flex justify-between items-center">
            <div className="flex items-center space-x-2">
              <div className="bg-white p-1 rounded-lg">
                {companySetting.companyLogo ? (
                  <img src={companySetting.companyLogo} alt="Logo" className="h-6 max-w-[110px] object-contain" referrerPolicy="no-referrer" />
                ) : (
                  <FgiLogo size={20} />
                )}
              </div>
              {!companySetting.companyLogo && (
                <span className="font-bold text-sm tracking-tight text-white">FORSDIG <span className="font-light opacity-80">OFFICE</span></span>
              )}
            </div>

            {isDrawer ? (
              <button 
                onClick={() => setIsSidebarOpen(false)}
                className="p-1.5 hover:bg-blue-800/80 rounded text-blue-200 hover:text-white transition-colors cursor-pointer"
                title="Tutup Navigasi"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button onClick={() => setIsDark(!isDark)} className="p-1 px-1.5 hover:bg-blue-800 rounded text-blue-200 hover:text-white transition-colors cursor-pointer">
                {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-350" />}
              </button>
            )}
          </div>

          {/* Navigation link sets */}
          <nav className="px-4 space-y-1" id="major-nav-bar">
            {/* Dashboard Tab */}
            <button 
              onClick={() => {
                setActiveTab("dashboard");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "dashboard" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
            >
              <LayoutDashboard className="h-4.5 w-4.5 shrink-0" />
              <span>Dashboard</span>
            </button>

            {/* Inward Letter Tab */}
            <button 
              onClick={() => {
                setActiveTab("surat_masuk");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "surat_masuk" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
              id="sidebar-nav-inbox"
            >
              <Mail className="h-4.5 w-4.5 shrink-0" />
              <span className="flex-1">Surat Masuk</span>
              <span className="text-[10px] bg-blue-500 text-white font-bold px-1.5 py-0.5 rounded-full font-mono">{lettersIn.length}</span>
            </button>

            {/* Outward Letter Tab */}
            <button 
              onClick={() => {
                setActiveTab("surat_keluar");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "surat_keluar" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
              id="sidebar-nav-outbox"
            >
              <Send className="h-4.5 w-4.5 shrink-0" />
              <span className="flex-1">Surat Keluar</span>
              <span className="text-[10px] bg-blue-500 text-white font-bold px-1.5 py-0.5 rounded-full font-mono">{lettersOut.length}</span>
            </button>

            {/* Memos Tab */}
            <button 
              onClick={() => {
                setActiveTab("memos");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "memos" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
            >
              <MessageSquare className="h-4.5 w-4.5 shrink-0" />
              <span>Memo & Rapat</span>
            </button>

            {/* Digital Archive Tab */}
            <button 
              onClick={() => {
                setActiveTab("arsip");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "arsip" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
            >
              <Archive className="h-4.5 w-4.5 shrink-0" />
              <span>Arsip Digital</span>
            </button>

            {/* AI Kontrak Tab */}
            <button 
              onClick={() => {
                setActiveTab("ai_kontrak");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "ai_kontrak" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
              id="sidebar-nav-ai-kontrak"
            >
              <Sparkles className="h-4.5 w-4.5 shrink-0 text-amber-400 animate-pulse" />
              <span className="flex-1">AI Kontrak & Legal</span>
              <span className="text-[9px] bg-indigo-600 text-white font-extrabold px-1.5 py-0.5 rounded font-sans uppercase scale-95 tracking-wide">AI</span>
            </button>

            {/* Verifikator TTE Scanner Tab */}
            <button 
              onClick={() => {
                setInitialVerifyCode(null);
                setActiveTab("verification_scanner");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "verification_scanner" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
              id="sidebar-nav-verification"
            >
              <QrCode className="h-4.5 w-4.5 shrink-0" />
              <span>Verifikator & Scan TTE</span>
            </button>

            {/* Settings Tab */}
            <button 
              onClick={() => {
                setActiveTab("settings");
                if (isDrawer) setIsSidebarOpen(false);
              }}
              className={`w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-semibold text-left transition-all cursor-pointer ${
                activeTab === "settings" ? "bg-blue-800 text-white font-bold" : "text-slate-350 hover:text-white hover:bg-blue-800/50"
              }`}
            >
              <Settings className="h-4.5 w-4.5 shrink-0" />
              <span>Sistem Pengaturan</span>
            </button>
          </nav>
        </div>

        {/* Brand User Profile Footer strip */}
        <div className="p-4 border-t border-blue-800 w-full flex items-center justify-between" id="user-footer">
          <div className="flex items-center gap-3 min-w-0">
            <img src={currentUser?.avatarUrl} alt={currentUser?.name} className="w-10 h-10 rounded-full object-cover border-2 border-blue-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{currentUser?.name.split(",")[0]}</p>
              <p className="text-[10px] opacity-65 truncate">{currentUser?.role}</p>
            </div>
          </div>

          <button 
            onClick={handleLogout}
            className="p-1 px-1.5 bg-blue-800 hover:bg-rose-900/60 rounded transition-colors text-blue-200 hover:text-white cursor-pointer"
            title="Keluar Sesi"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-905 flex justify-center items-center w-full" id="main-viewport-stage">
      
      {/* Mobile Bottom Sheet Menu (More Drawer) */}
      <AnimatePresence>
        {isBottomMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBottomMenuOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            
            {/* Bottom Sheet Tray */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="relative w-full max-w-[430px] mx-auto bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 rounded-t-2xl shadow-2xl z-10 overflow-hidden border-t border-slate-200 dark:border-slate-800 pb-20"
            >
              {/* Drag Handle accent */}
              <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-850 rounded-full mx-auto my-3" />
              
              {/* Profile Header */}
              <div className="px-5 pb-4 border-b border-slate-100 dark:border-slate-850/60 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src={currentUser?.avatarUrl} alt={currentUser?.name} className="w-11 h-11 rounded-full object-cover border-2 border-blue-500 shadow-sm" referrerPolicy="no-referrer" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">{currentUser?.name}</h4>
                    <p className="text-[10px] text-slate-400 font-medium">{currentUser?.role}</p>
                  </div>
                </div>
                
                {/* Theme toggle & close buttons */}
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setIsDark(!isDark)} 
                    className="p-2 bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                    title="Ubah Tema"
                  >
                    {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-500" />}
                  </button>
                  <button 
                    onClick={() => setIsBottomMenuOpen(false)}
                    className="p-2 bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                    title="Tutup Menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              
              {/* Menu Grid - Mobile Banking Tray Layout */}
              <div className="p-5">
                <h5 className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-4">Fitur Tambahan</h5>
                
                <div className="grid grid-cols-3 gap-4">
                  {/* Memo & Rapat */}
                  <button
                    onClick={() => {
                      setActiveTab("memos");
                      setIsBottomMenuOpen(false);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all cursor-pointer ${
                      activeTab === "memos" 
                        ? "bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900 text-blue-600 dark:text-blue-400" 
                        : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-850/60 dark:hover:bg-slate-800 border-slate-100 dark:border-transparent"
                    }`}
                  >
                    <div className="p-2 bg-white dark:bg-slate-900 rounded-lg shadow-xs mb-2">
                      <MessageSquare className="h-5 w-5 text-indigo-500" />
                    </div>
                    <span className="text-[10px] font-bold text-center leading-tight">Memo &amp; Rapat</span>
                  </button>

                  {/* Arsip Digital */}
                  <button
                    onClick={() => {
                      setActiveTab("arsip");
                      setIsBottomMenuOpen(false);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all cursor-pointer ${
                      activeTab === "arsip" 
                        ? "bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900 text-blue-600 dark:text-blue-400" 
                        : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-850/60 dark:hover:bg-slate-800 border-slate-100 dark:border-transparent"
                    }`}
                  >
                    <div className="p-2 bg-white dark:bg-slate-900 rounded-lg shadow-xs mb-2">
                      <Archive className="h-5 w-5 text-blue-500" />
                    </div>
                    <span className="text-[10px] font-bold text-center leading-tight">Arsip Digital</span>
                  </button>

                  {/* Verifikator TTE Scanner */}
                  <button
                    onClick={() => {
                      setInitialVerifyCode(null);
                      setActiveTab("verification_scanner");
                      setIsBottomMenuOpen(false);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all cursor-pointer ${
                      activeTab === "verification_scanner" 
                        ? "bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900 text-blue-600 dark:text-blue-400" 
                        : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-850/60 dark:hover:bg-slate-800 border-slate-100 dark:border-transparent"
                    }`}
                  >
                    <div className="p-2 bg-white dark:bg-slate-900 rounded-lg shadow-xs mb-2">
                      <QrCode className="h-5 w-5 text-emerald-500" />
                    </div>
                    <span className="text-[10px] font-bold text-center leading-tight font-sans">Scan TTE</span>
                  </button>

                  {/* Sistem Pengaturan */}
                  <button
                    onClick={() => {
                      setActiveTab("settings");
                      setIsBottomMenuOpen(false);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all cursor-pointer ${
                      activeTab === "settings" 
                        ? "bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900 text-blue-600 dark:text-blue-400" 
                        : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-850/60 dark:hover:bg-slate-800 border-slate-100 dark:border-transparent"
                    }`}
                  >
                    <div className="p-2 bg-white dark:bg-slate-900 rounded-lg shadow-xs mb-2">
                      <Settings className="h-5 w-5 text-slate-500" />
                    </div>
                    <span className="text-[10px] font-bold text-center leading-tight">Pengaturan</span>
                  </button>
                </div>

                {/* Logout Button */}
                <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-850/60">
                  <button
                    onClick={() => {
                      setIsBottomMenuOpen(false);
                      handleLogout();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold transition-all cursor-pointer border border-rose-100 dark:border-rose-900/40"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Keluar dari Sesi</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800/80 md:hidden flex items-center justify-around px-2 z-40 shadow-[0_-4px_12px_rgba(0,0,0,0.05)] transition-colors">
        {/* Home Button */}
        <button
          onClick={() => {
            setActiveTab("dashboard");
            setIsBottomMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-bold transition-all duration-250 cursor-pointer ${
            activeTab === "dashboard" ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500 hover:text-slate-500 dark:hover:text-slate-400"
          }`}
        >
          <LayoutDashboard className={`h-5 w-5 mb-0.5 transition-transform duration-250 ${activeTab === "dashboard" ? "scale-110" : ""}`} />
          <span>Home</span>
        </button>

        {/* Surat Masuk Button */}
        <button
          onClick={() => {
            setActiveTab("surat_masuk");
            setIsBottomMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-bold transition-all duration-250 cursor-pointer relative ${
            activeTab === "surat_masuk" ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500 hover:text-slate-500 dark:hover:text-slate-400"
          }`}
        >
          <div className="relative">
            <Mail className={`h-5 w-5 mb-0.5 transition-transform duration-250 ${activeTab === "surat_masuk" ? "scale-110" : ""}`} />
            {lettersIn.length > 0 && (
              <span className="absolute -top-1.5 -right-2 bg-rose-500 text-white font-extrabold text-[8px] leading-none px-1 py-0.5 rounded-full font-mono min-w-[14px] text-center border border-white dark:border-slate-900 shadow-sm animate-pulse">
                {lettersIn.length}
              </span>
            )}
          </div>
          <span>Masuk</span>
        </button>

        {/* Surat Keluar Button */}
        <button
          onClick={() => {
            setActiveTab("surat_keluar");
            setIsBottomMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-bold transition-all duration-250 cursor-pointer relative ${
            activeTab === "surat_keluar" ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500 hover:text-slate-500 dark:hover:text-slate-400"
          }`}
        >
          <div className="relative">
            <Send className={`h-5 w-5 mb-0.5 transition-transform duration-250 ${activeTab === "surat_keluar" ? "scale-110" : ""}`} />
            {lettersOut.length > 0 && (
              <span className="absolute -top-1.5 -right-2 bg-blue-500 text-white font-extrabold text-[8px] leading-none px-1 py-0.5 rounded-full font-mono min-w-[14px] text-center border border-white dark:border-slate-900 shadow-sm">
                {lettersOut.length}
              </span>
            )}
          </div>
          <span>Keluar</span>
        </button>

        {/* AI Kontrak Button */}
        <button
          onClick={() => {
            setActiveTab("ai_kontrak");
            setIsBottomMenuOpen(false);
          }}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-bold transition-all duration-250 cursor-pointer relative ${
            activeTab === "ai_kontrak" ? "text-amber-500 dark:text-amber-400" : "text-slate-400 dark:text-slate-500 hover:text-slate-500 dark:hover:text-slate-400"
          }`}
        >
          <div className="relative">
            <Sparkles className={`h-5 w-5 mb-0.5 transition-all duration-250 ${activeTab === "ai_kontrak" ? "scale-110 text-amber-500 dark:text-amber-400 animate-pulse" : "text-slate-400 dark:text-slate-500"}`} />
            <span className="absolute -top-1.5 -right-2 bg-amber-500 text-white text-[7px] font-extrabold px-1 py-0.25 rounded shadow-sm scale-90">AI</span>
          </div>
          <span>AI Legal</span>
        </button>

        {/* Menu/Lainnya Button */}
        <button
          onClick={() => setIsBottomMenuOpen(!isBottomMenuOpen)}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-bold transition-all duration-250 cursor-pointer ${
            isBottomMenuOpen ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500 hover:text-slate-500 dark:hover:text-slate-400"
          }`}
        >
          <Menu className={`h-5 w-5 mb-0.5 transition-transform duration-250 ${isBottomMenuOpen ? "scale-110 rotate-90" : ""}`} />
          <span>Menu</span>
        </button>
      </nav>

      <div className="w-full max-w-[430px] md:max-w-none md:w-full min-h-screen md:min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col md:flex-row text-slate-800 dark:text-slate-200 shadow-2xl md:shadow-none border-x border-slate-200 dark:border-slate-800/60 md:border-x-0 relative overflow-hidden">
        
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden md:flex w-60 bg-blue-900 text-white shrink-0 flex-col justify-between" id="sidebar">
          {renderSidebarContent(false)}
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden" id="main-content">
          {/* Top Header */}
          <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 md:px-8 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {/* Mini Brand Logo on Mobile */}
              <div className="md:hidden flex items-center space-x-1 mr-1.5 shrink-0 bg-blue-900/10 dark:bg-blue-950/40 p-1.5 rounded-lg border border-blue-500/10 shadow-xs">
                {companySetting.companyLogo ? (
                  <img src={companySetting.companyLogo} alt="Logo" className="h-4.5 max-w-[50px] object-contain" referrerPolicy="no-referrer" />
                ) : (
                  <div className="text-blue-600 dark:text-blue-400 font-extrabold text-[10px] tracking-tighter">FD</div>
                )}
              </div>
              <span className="text-slate-400 text-xs hidden sm:inline">Pages</span>
              <span className="text-slate-400 text-xs hidden sm:inline">/</span>
              <span className="font-bold text-xs md:text-sm text-slate-800 dark:text-white truncate">{getTabLabel()}</span>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-6">
              <div className="relative">
                <div className="relative flex items-center">
                  <Search className="absolute left-3 h-3 w-3 text-slate-400 pointer-events-none" />
                  <input 
                    type="text" 
                    placeholder="Cari surat..." 
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsSearchFocused(true);
                    }}
                    onFocus={() => setIsSearchFocused(true)}
                    className="bg-slate-100 dark:bg-slate-950 border border-transparent focus:border-blue-500 rounded-full py-1.5 pl-8 pr-7 text-[11px] w-24 xs:w-32 sm:w-48 md:w-64 focus:ring-2 focus:ring-blue-500/20 text-slate-700 dark:text-slate-300 outline-none transition-all"
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Backdrop overlay to dismiss dropdown */}
                {isSearchFocused && searchQuery.trim() && (
                  <div 
                    className="fixed inset-0 z-40 bg-transparent" 
                    onClick={() => setIsSearchFocused(false)} 
                  />
                )}

                {/* Search Results Dropdown Popover */}
                {isSearchFocused && searchQuery.trim() && (
                  <div className="absolute right-0 top-10 mt-1 w-80 sm:w-96 md:w-[480px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl z-50 max-h-[420px] overflow-hidden flex flex-col">
                    {/* Results Count Header */}
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800/60 flex justify-between items-center shrink-0">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Hasil Pencarian</span>
                      <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-full">
                        {totalMatches} ditemukan
                      </span>
                    </div>

                    {/* List Content */}
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                      {totalMatches === 0 ? (
                        <div className="p-8 text-center">
                          <p className="text-slate-400 text-xs">Tidak ada hasil pencarian untuk &ldquo;<span className="font-semibold text-slate-600 dark:text-slate-200">{searchQuery}</span>&rdquo;</p>
                          <p className="text-[10px] text-slate-400 mt-1">Coba kata kunci lain atau periksa ejaan Anda.</p>
                        </div>
                      ) : (
                        <>
                          {/* SURAT MASUK */}
                          {matchedIn.length > 0 && (
                            <div>
                              <div className="px-4 py-1.5 bg-slate-50/55 dark:bg-slate-850/30 text-[9px] font-extrabold text-blue-600 dark:text-blue-400 uppercase tracking-widest sticky top-0 backdrop-blur-xs">
                                Surat Masuk ({matchedIn.length})
                              </div>
                              {matchedIn.map(item => (
                                <div 
                                  key={item.id}
                                  onClick={() => {
                                    setSelectedSearchLetter({ letter: item, type: "in" });
                                    setIsSearchFocused(false);
                                  }}
                                  className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors flex items-start gap-3"
                                >
                                  <div className="p-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-lg shrink-0 mt-0.5">
                                    <Mail className="h-3.5 w-3.5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[9px] font-mono text-slate-400 truncate">{item.letterNumber}</span>
                                      <span className="px-1.5 py-0.25 rounded text-[8px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 uppercase shrink-0 scale-90">
                                        {item.urgency || "Biasa"}
                                      </span>
                                    </div>
                                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate mt-0.5">{item.subject}</p>
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                                      <span className="font-medium text-slate-600 dark:text-slate-300">Dari:</span> 
                                      <span className="truncate">{item.sender} - {item.senderInstitution}</span>
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* SURAT KELUAR */}
                          {matchedOut.length > 0 && (
                            <div>
                              <div className="px-4 py-1.5 bg-slate-50/55 dark:bg-slate-850/30 text-[9px] font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest sticky top-0 backdrop-blur-xs">
                                Surat Keluar ({matchedOut.length})
                              </div>
                              {matchedOut.map(item => (
                                <div 
                                  key={item.id}
                                  onClick={() => {
                                    setSelectedSearchLetter({ letter: item, type: "out" });
                                    setIsSearchFocused(false);
                                  }}
                                  className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors flex items-start gap-3"
                                >
                                  <div className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-lg shrink-0 mt-0.5">
                                    <Send className="h-3.5 w-3.5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[9px] font-mono text-slate-400 truncate">{item.letterNumber}</span>
                                      <span className="px-1.5 py-0.25 rounded text-[8px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 uppercase shrink-0 scale-90">
                                        {item.status || "Draft"}
                                      </span>
                                    </div>
                                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate mt-0.5">{item.subject}</p>
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                                      <span className="font-medium text-slate-600 dark:text-slate-300">Kepada:</span> 
                                      <span className="truncate">{item.recipient} - {item.recipientInstitution}</span>
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
              
              <div className="flex items-center gap-1.5 sm:gap-3">
                <button className="p-1.5 text-slate-400 hover:text-blue-600 shrink-0">
                  <Bell className="w-4.5 h-4.5" />
                </button>
                <button 
                  onClick={() => {
                    if (activeTab !== "surat_masuk" && activeTab !== "surat_keluar") {
                      setActiveTab("surat_masuk");
                    }
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg font-medium text-[11px] flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline">Buat Surat</span>
                </button>
              </div>
            </div>
          </header>

          {/* Content Viewport */}
          <div className="flex-1 p-4 md:p-8 pb-20 md:pb-8 overflow-y-auto bg-slate-50 dark:bg-slate-950" id="stage-body">
            {renderTabContent()}
          </div>
        </main>
      </div>

      {/* Modal Quick View Global Search */}
      <AnimatePresence>
        {selectedSearchLetter && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
            onClick={() => setSelectedSearchLetter(null)}
          >
            <motion.div 
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${
                    selectedSearchLetter.type === "in" 
                      ? "bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400" 
                      : "bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400"
                  }`}>
                    {selectedSearchLetter.type === "in" ? <Mail className="h-5 w-5" /> : <Send className="h-5 w-5" />}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm md:text-base">
                      {selectedSearchLetter.type === "in" ? "Detail Surat Masuk (Quick View)" : "Detail Surat Keluar (Quick View)"}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                        No. Surat: {selectedSearchLetter.letter.letterNumber}
                      </p>
                      <span className="text-slate-300 dark:text-slate-700">&bull;</span>
                      <button
                        onClick={() => handleCopyShareLink(selectedSearchLetter.letter, selectedSearchLetter.type)}
                        className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                        title="Salin tautan langsung untuk kolaborasi antar departemen"
                      >
                        <Share2 className="h-2.5 w-2.5" />
                        <span>{copySuccess ? "Tautan Tersalin!" : "Bagikan Tautan"}</span>
                      </button>
                    </div>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedSearchLetter(null)}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs md:text-sm">
                {/* Core Meta Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-950/20 p-4 rounded-xl border border-slate-150 dark:border-slate-850">
                  <div className="space-y-3">
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Perihal</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{selectedSearchLetter.letter.subject}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Kategori</span>
                      <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 rounded text-[11px] font-medium border border-blue-100 dark:border-blue-900/40 inline-block mt-0.5">
                        {selectedSearchLetter.letter.category || "Umum"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Tanggal Surat</span>
                      <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 mt-0.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {formatIndoDateGlobal(selectedSearchLetter.letter.letterDate)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {selectedSearchLetter.type === "in" ? (
                      <>
                        <div>
                          <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">No. Agenda</span>
                          <span className="font-mono text-slate-700 dark:text-slate-200">{selectedSearchLetter.letter.agendaNumber || "-"}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Tgl. Diterima</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200">{formatIndoDateGlobal(selectedSearchLetter.letter.receivedDate)}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Status Berkas</span>
                          <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-450 rounded text-[11px] font-bold border border-emerald-100 dark:border-emerald-900/40 inline-block mt-0.5 uppercase">
                            {selectedSearchLetter.letter.status}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Kode Verifikasi</span>
                          <span className="font-mono text-slate-700 dark:text-slate-200">{selectedSearchLetter.letter.verificationCode || "-"}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Penandatangan TTE</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200">{selectedSearchLetter.letter.signatory || "-"}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Status Keluar</span>
                          <span className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400 rounded text-[11px] font-bold border border-indigo-100 dark:border-indigo-900/40 inline-block mt-0.5 uppercase">
                            {selectedSearchLetter.letter.status}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Sender vs Recipient Block */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-5">
                  <div>
                    <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      {selectedSearchLetter.type === "in" ? "Instansi Pengirim" : "Instansi Penerima"}
                    </span>
                    <p className="font-bold text-slate-800 dark:text-slate-205 mt-0.5">
                      {selectedSearchLetter.type === "in" 
                        ? selectedSearchLetter.letter.senderInstitution 
                        : selectedSearchLetter.letter.recipientInstitution}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {selectedSearchLetter.type === "in" 
                        ? selectedSearchLetter.letter.sender 
                        : selectedSearchLetter.letter.recipient}
                    </p>
                  </div>
                  {selectedSearchLetter.type === "out" && selectedSearchLetter.letter.recipientEmail && (
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Email Tujuan</span>
                      <p className="text-slate-700 dark:text-slate-300 font-mono mt-0.5">{selectedSearchLetter.letter.recipientEmail}</p>
                    </div>
                  )}
                  {selectedSearchLetter.type === "in" && selectedSearchLetter.letter.attachmentName && (
                    <div>
                      <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Lampiran Berkas</span>
                      <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-semibold mt-0.5">
                        <Paperclip className="h-3.5 w-3.5" />
                        <span>{selectedSearchLetter.letter.attachmentName}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Specific Layout Body depending on incoming/outgoing */}
                {selectedSearchLetter.type === "in" ? (
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
                    <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Daftar Instruksi Disposisi</span>
                    {(!selectedSearchLetter.letter.dispositions || selectedSearchLetter.letter.dispositions.length === 0) ? (
                      <div className="p-4 bg-slate-50 dark:bg-slate-950/20 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-slate-400 dark:text-slate-500">
                        Belum ada instruksi disposisi dari pimpinan terdaftar untuk surat masuk ini.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {selectedSearchLetter.letter.dispositions.map((disp: any, idx: number) => (
                          <div 
                            key={disp.id || idx}
                            className="bg-slate-50 dark:bg-slate-950/30 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-850"
                          >
                            <div className="flex justify-between items-start gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 mb-2">
                              <div>
                                <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                                  Ditujukan Kepada: <span className="text-blue-600 dark:text-blue-400">{disp.targetRole}</span>
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  Dari: {disp.senderName} &bull; Tgl: {formatIndoDateGlobal(disp.createdAt)}
                                </p>
                              </div>
                              <span className={`px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase ${
                                disp.priority === "Tinggi" 
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                  : disp.priority === "Sedang"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                  : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300"
                              }`}>
                                Prioritas: {disp.priority}
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-350 italic text-[11px] leading-relaxed">
                              &ldquo;{disp.notes}&rdquo;
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
                    <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Isi Surat Keluar</span>
                    <div className="bg-slate-50 dark:bg-slate-950/40 p-4 rounded-xl border border-slate-150 dark:border-slate-850 font-sans leading-relaxed text-slate-800 dark:text-slate-300 max-h-[260px] overflow-y-auto space-y-2 text-xs">
                      {parseHtmlToPdfBlocks(selectedSearchLetter.letter.content || "").map((block, bIdx) =>
                        block.type === "paragraph" ? (
                          <p
                            key={bIdx}
                            className={block.isHeading ? "font-bold text-slate-900 dark:text-white" : "whitespace-pre-wrap"}
                          >
                            {block.text}
                          </p>
                        ) : (
                          <div key={bIdx} className="overflow-x-auto my-2">
                            <table className="w-full border-collapse border border-slate-300 dark:border-slate-700 text-[11px]">
                              <tbody>
                                {block.rows.map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.cells.map((cell, cIdx) => {
                                      const Tag = cell.isHeader ? "th" : "td";
                                      return (
                                        <Tag
                                          key={cIdx}
                                          colSpan={cell.colspan}
                                          rowSpan={cell.rowspan}
                                          className={`border border-slate-300 dark:border-slate-700 px-2 py-1.5 align-top ${
                                            cell.isHeader
                                              ? "bg-slate-100 dark:bg-slate-800 font-bold text-slate-900 dark:text-white"
                                              : cell.isBold
                                              ? "font-bold"
                                              : ""
                                          } ${
                                            cell.align === "center"
                                              ? "text-center"
                                              : cell.align === "right"
                                              ? "text-right"
                                              : "text-left"
                                          }`}
                                        >
                                          <span className="whitespace-pre-line">{cell.text}</span>
                                        </Tag>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )
                      )}
                    </div>

                    {/* Signature Preview */}
                    <div className="bg-slate-50 dark:bg-slate-950/20 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-850 flex items-center justify-between gap-4">
                      <div>
                        <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Sertifikasi TTE</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5">{selectedSearchLetter.letter.signatory}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Status Keluar: {selectedSearchLetter.letter.status}</p>
                      </div>
                      <div className="p-1 bg-white border border-slate-200 rounded-lg shrink-0">
                        <div 
                          dangerouslySetInnerHTML={{ 
                            __html: generateVerificationQR(
                              selectedSearchLetter.letter.verificationCode || selectedSearchLetter.letter.letterNumber || selectedSearchLetter.letter.id,
                              56,
                              56
                            ) 
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Verification QR Code Sticker Download Card (For both Surat Masuk & Surat Keluar) */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
                  <div className="bg-slate-50 dark:bg-slate-950/30 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div 
                        className="p-1.5 bg-white rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs shrink-0"
                        dangerouslySetInnerHTML={{ 
                          __html: generateVerificationQR(
                            selectedSearchLetter.letter.verificationCode || selectedSearchLetter.letter.letterNumber || selectedSearchLetter.letter.id,
                            64,
                            64
                          ) 
                        }}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200/80 dark:border-emerald-800">
                            QR Verifikasi Fisik
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold">
                            {selectedSearchLetter.letter.verificationCode || selectedSearchLetter.letter.letterNumber}
                          </span>
                        </div>
                        <p className="font-bold text-slate-800 dark:text-slate-100 text-xs mt-1">
                          Stiker QR Code Verifikasi Dokumen
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Unduh gambar QR secara terpisah untuk dicetak &amp; ditempelkan secara manual ke dokumen fisik.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDownloadQRCode(selectedSearchLetter.letter, selectedSearchLetter.type)}
                      disabled={isDownloadingQR}
                      className="w-full sm:w-auto px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shrink-0"
                      title="Unduh file gambar QR Code verifikasi untuk ditempelkan pada fisik dokumen cetak"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>{isDownloadingQR ? "Mengunduh..." : "Unduh QR Code (PNG)"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Modal Footer actions */}
              <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex flex-wrap gap-3 items-center justify-between shrink-0">
                <button
                  onClick={() => {
                    const destTab = selectedSearchLetter.type === "in" ? "surat_masuk" : "surat_keluar";
                    setActiveTab(destTab);
                    setSelectedSearchLetter(null);
                  }}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Buka di Halaman {selectedSearchLetter.type === "in" ? "Surat Masuk" : "Surat Keluar"}</span>
                </button>

                <div className="flex flex-wrap gap-2.5 sm:gap-3">
                  <button
                    onClick={() => handleCopyShareLink(selectedSearchLetter.letter, selectedSearchLetter.type)}
                    className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                      copySuccess 
                        ? "bg-emerald-600 text-white dark:bg-emerald-600 shadow-emerald-500/20" 
                        : "bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80"
                    }`}
                    title="Salin tautan unik surat ini untuk memudahkan kolaborasi antar departemen"
                    id="btn-salin-tautan-quickview"
                  >
                    {copySuccess ? <Check className="h-3.5 w-3.5" /> : <Link className="h-3.5 w-3.5" />}
                    <span>{copySuccess ? "Tautan Tersalin!" : "Salin Tautan"}</span>
                  </button>

                  <button
                    onClick={() => handleDownloadQRCode(selectedSearchLetter.letter, selectedSearchLetter.type)}
                    disabled={isDownloadingQR}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                    title="Unduh stiker QR Code verifikasi secara terpisah untuk penempelan dokumen fisik"
                    id="btn-unduh-qr-quickview"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{isDownloadingQR ? "Proses..." : "Unduh QR Code"}</span>
                  </button>

                  <button
                    onClick={async () => await handleGlobalExportPDF(selectedSearchLetter.letter, selectedSearchLetter.type)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>Ekspor PDF Resmi</span>
                  </button>
                  <button
                    onClick={() => setSelectedSearchLetter(null)}
                    className="px-4 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-350 font-bold text-xs rounded-xl transition-all cursor-pointer"
                  >
                    Tutup Detail
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Toast Notification for Collaboration Links */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-5 right-5 z-50 bg-slate-900/95 dark:bg-slate-800/95 text-white backdrop-blur-md px-4 py-3 rounded-2xl shadow-2xl border border-emerald-500/30 flex items-center gap-3 text-xs md:text-sm font-medium"
          >
            <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-xl">
              <Check className="h-4 w-4" />
            </div>
            <div>
              <p className="font-bold text-white text-xs">Kolaborasi Antar Departemen</p>
              <p className="text-[11px] text-slate-300 mt-0.5">{toastMessage}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
