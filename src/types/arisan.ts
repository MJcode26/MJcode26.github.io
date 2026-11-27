export type MulangNaroMode = 'MULANG' | 'NARO';

export type PaymentStatus =
  | 'Lunas'
  | 'Menunggu Pembayaran'
  | 'Segera Jatuh Tempo';

export interface Member {
  id: string;
  nama: string;
  whatsapp: string; // e.g. 6281234567890
  urutan: number;
  aktif: boolean;
}

export interface PeriodMemberEntry {
  naroNominal?: number;
  paid: boolean;
  paidAt?: string;
  waLastSentAt?: string;
  catatan?: string;
}

export interface ArisanPeriod {
  id: string;
  periodeKe: number;
  bulanLabel: string;
  tuanRumahId: string;
  jatuhTempo: string; // ISO local datetime string YYYY-MM-DDTHH:mm
  entries: Record<string, PeriodMemberEntry>;
}

export interface ArisanConfig {
  namaGrup: string;
  kasAnggota: number;
  kasTuanRumah: number;
  biayaAdminTuanRumah: number;
  setoranDasarNaro: number;
  waReminderDaysBefore: number;
  waTemplate: string;
}

export interface PeriodSettlementSummary {
  totalSetoranBrutoPaid: number;
  totalSetoranBrutoTarget: number;
  kasAnggotaPaid: number;
  kasAnggotaTarget: number;
  kasTuanRumah: number;
  biayaAdminTuanRumah: number;
  totalPotonganTuanRumah: number;
  danaBersihTuanRumahPaid: number;
  danaBersihTuanRumahTarget: number;
  totalKasMasukPeriode: number;
}

export interface ComputedLedgerRow {
  member: Member;
  mode: MulangNaroMode;
  modeLabel: string;
  originPeriodLabel?: string;
  nominalSetoran: number;
  nominalKas: number;
  totalTagihan: number;
  paid: boolean;
  paidAt?: string;
  waLastSentAt?: string;
  statusPembayaran: PaymentStatus;
  catatan?: string;
}

export interface MulangNaroPairSummary {
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  amount: number;
  originPeriodLabel: string;
}

export interface MemberDebtBalance {
  member: Member;
  totalPiutangNaro: number;
  totalHutangMulang: number;
  netBalance: number;
  alreadyHosted: boolean;
  hostedPeriodLabel?: string;
}

export interface SheetSyncState {
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  sheetTabName: string | null;
  lastSyncedAt: string | null;
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger' | 'warning';
  onConfirm: () => Promise<void> | void;
}

export interface InvitationLetterData {
  kopJudul: string;
  kopSubJudul: string;
  kopAlamat: string;
  kopTelepon: string;
  nomorUrut: number;
  kodeJenis: string;
  kodeGrup: string;
  kodeRomawi: string;
  tahun: number;
  hal: string;
  kepada: string;
  lokasiTujuan: string;
  namaTuanRumah: string;
  hari: string;
  tanggal: string;
  pukul: string;
  tempat: string;
  acara: string;
  namaPengurusLabel: string;
  ketuaJabatan: string;
  ketuaNama: string;
  sekretarisJabatan: string;
  sekretarisNama: string;
}
