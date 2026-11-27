import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  Mail,
  Menu,
  MessageCircle,
  Plus,
  RefreshCw,
  Settings2,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ArisanConfig,
  ArisanPeriod,
  ComputedLedgerRow,
  ConfirmDialogState,
  InvitationLetterData,
  Member,
  SheetSyncState,
} from './types/arisan';
import {
  INITIAL_CONFIG,
  INITIAL_MEMBERS,
  INITIAL_PERIODS,
  computeMulangNaroPairs,
  computePeriodRows,
  computePeriodSettlement,
  formatRupiah,
} from './data/initialArisan';
import { getAccessToken, googleSignIn, initAuth, logout } from './services/googleAuth';
import {
  SheetTabInfo,
  createArisanSpreadsheet,
  fetchSpreadsheetMetadata,
  readSheetValues,
  syncPeriodToSpreadsheet,
} from './services/googleSheets';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { ConfirmModal } from './components/ConfirmModal';
import { LedgerTable } from './components/LedgerTable';
import { MulangNaroMatrix } from './components/MulangNaroMatrix';
import { WhatsAppCenter } from './components/WhatsAppCenter';
import { ReportPreviewPanel } from './components/ReportPreviewModal';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { InvitationLetterPanel } from './components/InvitationLetterPanel';
import { MembersCrudPanel } from './components/MembersCrudPanel';
import { toRomanNumeral } from './services/invitationExport';

type ActiveTab =
  | 'ledger'
  | 'members'
  | 'matrix'
  | 'whatsapp'
  | 'invitation'
  | 'report'
  | 'sheets';

const STORAGE_KEY = 'kasarisan_state_v3';

const INITIAL_INVITATION: InvitationLetterData = {
  kopJudul: 'ARISAN SILATURAHIM ALUMNI SARADAN IV',
  kopSubJudul: '(ASAS IV)',
  kopAlamat: 'Sasak Panjang Kec. Tajurhalang Kab. Bogor, 16320',
  kopTelepon: '0895372367110',
  nomorUrut: 55,
  kodeJenis: 'SU',
  kodeGrup: 'KA',
  kodeRomawi: 'XXIX',
  tahun: 2026,
  hal: 'Undangan',
  kepada: 'Anggota Arisan ASAS IV',
  lokasiTujuan: 'Di Tempat',
  namaTuanRumah: 'Sdr. Hendrian',
  hari: 'Minggu',
  tanggal: '4 April 2026',
  pukul: '17:30 s.d Selesai',
  tempat: 'Rumah Sdr. Hendrian',
  acara: 'Tarikan ke-24 (hendrian)',
  namaPengurusLabel: 'Pengurus Arisan ASAS IV',
  ketuaJabatan: 'Ketua',
  ketuaNama: 'Romliyadi',
  sekretarisJabatan: 'Sekretaris',
  sekretarisNama: 'Muktorib Jailani',
};

interface PersistedData {
  config: ArisanConfig;
  members: Member[];
  periods: ArisanPeriod[];
  activePeriodId: string;
  syncMeta: SheetSyncState;
  invitation: InvitationLetterData;
}

function loadInitialState(): PersistedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (parsed.config && parsed.members && parsed.periods && parsed.periods.length > 0) {
        return {
          config: { ...INITIAL_CONFIG, ...parsed.config },
          members: parsed.members,
          periods: parsed.periods,
          activePeriodId: parsed.activePeriodId || parsed.periods[parsed.periods.length - 1].id,
          syncMeta: parsed.syncMeta || {
            spreadsheetId: null,
            spreadsheetTitle: null,
            spreadsheetUrl: null,
            sheetTabName: null,
            lastSyncedAt: null,
          },
          invitation: { ...INITIAL_INVITATION, ...(parsed.invitation || {}) },
        };
      }
    }
  } catch {
    // Fallback to initial data
  }
  return {
    config: INITIAL_CONFIG,
    members: INITIAL_MEMBERS,
    periods: INITIAL_PERIODS,
    activePeriodId: INITIAL_PERIODS[INITIAL_PERIODS.length - 1].id,
    syncMeta: {
      spreadsheetId: null,
      spreadsheetTitle: null,
      spreadsheetUrl: null,
      sheetTabName: null,
      lastSyncedAt: null,
    },
    invitation: INITIAL_INVITATION,
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);

  const [config, setConfig] = useState<ArisanConfig>(initial.config);
  const [members, setMembers] = useState<Member[]>(initial.members);
  const [periods, setPeriods] = useState<ArisanPeriod[]>(initial.periods);
  const [activePeriodId, setActivePeriodId] = useState<string>(initial.activePeriodId);
  const [syncState, setSyncState] = useState<SheetSyncState>(initial.syncMeta);
  const [invitationData, setInvitationData] = useState<InvitationLetterData>(initial.invitation);

  const [activeTab, setActiveTab] = useState<ActiveTab>('ledger');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showGroupNameModal, setShowGroupNameModal] = useState(false);
  const [draftGroupName, setDraftGroupName] = useState(initial.config.namaGrup);
  const [syncKopSurat, setSyncKopSurat] = useState(true);
  const [showNewPeriodModal, setShowNewPeriodModal] = useState(false);
  const [newPeriodMonth, setNewPeriodMonth] = useState('Desember 2026');
  const [newPeriodDue, setNewPeriodDue] = useState('2026-12-28T23:59');
  const [newPeriodHostId, setNewPeriodHostId] = useState(members[4]?.id || members[0]?.id || '');

  // Auth & Sheets state
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [availableTabs, setAvailableTabs] = useState<SheetTabInfo[]>([]);
  const [liveSheetPreview, setLiveSheetPreview] = useState<string[][]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Confirmation dialog state
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // Clock tick for due-date proximity indicator (H-2 / melewati jatuh tempo)
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // Persist local arisan data (excluding any OAuth tokens)
  useEffect(() => {
    try {
      const payload: PersistedData = {
        config,
        members,
        periods,
        activePeriodId,
        syncMeta: syncState,
        invitation: invitationData,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [config, members, periods, activePeriodId, syncState, invitationData]);

  // Initialize Firebase Auth listener
  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const activePeriod = useMemo(
    () => periods.find((p) => p.id === activePeriodId) || periods[periods.length - 1],
    [periods, activePeriodId]
  );

  const memberMap = useMemo(
    () => Object.fromEntries(members.map((m) => [m.id, m.nama])),
    [members]
  );

  const activeHostName = memberMap[activePeriod.tuanRumahId] || 'Tuan Rumah';

  const activeRows = useMemo(
    () => computePeriodRows(activePeriod, periods, members, config, now),
    [activePeriod, periods, members, config, now]
  );

  const allRowsByPeriod = useMemo(() => {
    const map: Record<string, ComputedLedgerRow[]> = {};
    for (const p of periods) {
      map[p.id] = computePeriodRows(p, periods, members, config, now);
    }
    return map;
  }, [periods, members, config, now]);

  const cumulativeKas = useMemo(() => {
    return Object.values(allRowsByPeriod).reduce(
      (total, pRows) => total + computePeriodSettlement(pRows, config).totalKasMasukPeriode,
      0
    );
  }, [allRowsByPeriod, config]);

  const { pairs, balances } = useMemo(
    () => computeMulangNaroPairs(periods, members, config),
    [periods, members, config]
  );

  const settlement = useMemo(
    () => computePeriodSettlement(activeRows, config),
    [activeRows, config]
  );

  // Period KPI totals
  const paidCount = activeRows.filter((r) => r.paid).length;

  // Auth handlers
  const handleLogin = async () => {
    setIsLoggingIn(true);
    setSyncError(null);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setNeedsAuth(false);
      showToast(`Berhasil terhubung sebagai ${res.user.email}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login Google gagal.';
      setSyncError(message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    showToast('Sesi Google Sheets ditutup.');
  };

  // Ledger mutations
  const handleTogglePaid = (memberId: string) => {
    setPeriods((prev) =>
      prev.map((p) => {
        if (p.id !== activePeriod.id) return p;
        const current = p.entries[memberId] ?? { paid: false };
        const nextPaid = !current.paid;
        return {
          ...p,
          entries: {
            ...p.entries,
            [memberId]: {
              ...current,
              paid: nextPaid,
              paidAt: nextPaid ? new Date().toISOString() : undefined,
            },
          },
        };
      })
    );
  };

  const handleUpdateNaroNominal = (memberId: string, newAmount: number) => {
    setPeriods((prev) =>
      prev.map((p) => {
        if (p.id !== activePeriod.id) return p;
        const current = p.entries[memberId] ?? { paid: false };
        return {
          ...p,
          entries: {
            ...p.entries,
            [memberId]: {
              ...current,
              naroNominal: newAmount,
            },
          },
        };
      })
    );
    showToast(`Nominal Naro diperbarui ke ${formatRupiah(newAmount)}`);
  };

  const handleMarkWaSent = (memberId: string) => {
    setPeriods((prev) =>
      prev.map((p) => {
        if (p.id !== activePeriod.id) return p;
        const current = p.entries[memberId] ?? { paid: false };
        return {
          ...p,
          entries: {
            ...p.entries,
            [memberId]: {
              ...current,
              waLastSentAt: new Date().toISOString(),
            },
          },
        };
      })
    );
  };

  const handleChangeHost = (newHostId: string) => {
    setPeriods((prev) =>
      prev.map((p) => (p.id === activePeriod.id ? { ...p, tuanRumahId: newHostId } : p))
    );
    showToast(
      `Tuan Rumah diubah ke ${memberMap[newHostId] || 'Anggota'}. Namanya otomatis dikeluarkan dari daftar setoran.`
    );
  };

  const handleChangeDueDate = (newDue: string) => {
    setPeriods((prev) =>
      prev.map((p) =>
        p.id === activePeriod.id
          ? {
              ...p,
              jatuhTempo: newDue,
            }
          : p
      )
    );
  };

  // Members CRUD handlers
  const handleCreateMember = (payload: {
    nama: string;
    whatsapp: string;
    urutan: number;
    aktif: boolean;
  }) => {
    const newId = `m_${Date.now()}`;
    const newMember: Member = {
      id: newId,
      nama: payload.nama,
      whatsapp: payload.whatsapp,
      urutan: payload.urutan,
      aktif: payload.aktif,
    };
    setMembers((prev) => [...prev, newMember].sort((a, b) => a.urutan - b.urutan));
    showToast(`Anggota "${payload.nama}" berhasil ditambahkan.`);
  };

  const handleUpdateMember = (
    memberId: string,
    payload: {
      nama: string;
      whatsapp: string;
      urutan: number;
      aktif: boolean;
    }
  ) => {
    setMembers((prev) =>
      prev
        .map((m) =>
          m.id === memberId
            ? {
                ...m,
                nama: payload.nama,
                whatsapp: payload.whatsapp,
                urutan: payload.urutan,
                aktif: payload.aktif,
              }
            : m
        )
        .sort((a, b) => a.urutan - b.urutan)
    );
    showToast(`Data anggota "${payload.nama}" berhasil diperbarui.`);
  };

  const handleToggleActiveMember = (memberId: string) => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return;
    const nextAktif = !target.aktif;
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, aktif: nextAktif } : m))
    );
    showToast(
      `${target.nama} sekarang berstatus ${nextAktif ? 'Aktif' : 'Nonaktif'}.`
    );
  };

  const handleDeleteMember = (memberId: string) => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return;
    setConfirmDialog({
      open: true,
      title: `Hapus ${target.nama} Secara Permanen?`,
      description:
        'Anggota akan dihapus dari daftar arisan dan tidak lagi muncul pada pencatatan atau pengingat WhatsApp.',
      details: [
        `Nama: ${target.nama}`,
        `No. WhatsApp: +${target.whatsapp}`,
        'Tips: Gunakan tombol Nonaktifkan jika ingin menyimpan riwayat anggota tanpa menghapus.',
      ],
      confirmLabel: 'Hapus Permanen',
      variant: 'danger',
      onConfirm: () => {
        setMembers((prev) => prev.filter((m) => m.id !== memberId));
        setConfirmDialog(null);
        showToast(`${target.nama} telah dihapus dari daftar anggota.`);
      },
    });
  };

  // Create New Period
  const handleCreatePeriod = (e: React.FormEvent) => {
    e.preventDefault();
    const nextKe = Math.max(...periods.map((p) => p.periodeKe)) + 1;
    const newId = `p_${Date.now()}`;
    const created: ArisanPeriod = {
      id: newId,
      periodeKe: nextKe,
      bulanLabel: newPeriodMonth.trim() || `Periode ${nextKe}`,
      tuanRumahId: newPeriodHostId,
      jatuhTempo: newPeriodDue,
      entries: {},
    };
    setPeriods((prev) => [...prev, created].sort((a, b) => a.periodeKe - b.periodeKe));
    setActivePeriodId(newId);
    const hostLabel = memberMap[newPeriodHostId] || 'Tuan Rumah';
    const shortHost = hostLabel.replace(/^(Ibu|Bapak|Sdr\.?|Sdri\.?)\s+/i, '').trim();
    setInvitationData((prev) => ({
      ...prev,
      nomorUrut: prev.nomorUrut + 1,
      kodeRomawi: toRomanNumeral(nextKe),
      namaTuanRumah: hostLabel,
      tempat: `Rumah ${hostLabel}`,
      acara: `Tarikan ke-${nextKe} (${shortHost || hostLabel})`,
    }));
    setShowNewPeriodModal(false);
    showToast(`Periode ${created.bulanLabel} berhasil dibuat & nomor surat otomatis diperbarui.`);
  };

  const handleUpdatePeriod = (
    periodId: string,
    payload: {
      periodeKe: number;
      bulanLabel: string;
      tuanRumahId: string;
      jatuhTempo: string;
    }
  ) => {
    setPeriods((prev) =>
      prev
        .map((p) =>
          p.id === periodId
            ? {
                ...p,
                periodeKe: payload.periodeKe,
                bulanLabel: payload.bulanLabel,
                tuanRumahId: payload.tuanRumahId,
                jatuhTempo: payload.jatuhTempo,
              }
            : p
        )
        .sort((a, b) => a.periodeKe - b.periodeKe)
    );
    showToast(`Periode "${payload.bulanLabel}" berhasil diperbarui.`);
  };

  const handleDeletePeriod = (periodId: string) => {
    if (periods.length <= 1) return;
    const target = periods.find((p) => p.id === periodId);
    if (!target) return;
    const targetRows = allRowsByPeriod[periodId] || [];
    const targetPaid = targetRows.filter((r) => r.paid).length;
    const targetHost = memberMap[target.tuanRumahId] || 'Tuan Rumah';

    setConfirmDialog({
      open: true,
      title: `Hapus Periode ${target.bulanLabel}?`,
      description:
        'Seluruh catatan setoran dan status pembayaran pada periode ini akan dihapus permanen.',
      details: [
        `Periode: Bulan ke-${target.periodeKe} — ${target.bulanLabel}`,
        `Tuan Rumah: ${targetHost}`,
        `Catatan pembayaran: ${targetPaid}/${targetRows.length} penyetor lunas`,
      ],
      confirmLabel: 'Hapus Periode',
      variant: 'danger',
      onConfirm: () => {
        const remaining = periods.filter((p) => p.id !== periodId);
        setPeriods(remaining);
        if (activePeriodId === periodId && remaining.length > 0) {
          setActivePeriodId(remaining[remaining.length - 1].id);
        }
        setConfirmDialog(null);
        showToast(`Periode "${target.bulanLabel}" telah dihapus.`);
      },
    });
  };

  // Google Sheets Operations (ALWAYS gated by ConfirmModal per workspace-integration skill!)
  const ensureTokenOrPromptLogin = async (): Promise<string | null> => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setSyncError('Silakan Sign in with Google terlebih dahulu untuk mengakses Google Sheets.');
      return null;
    }
    return token;
  };

  const handleRefreshSheetPreview = async (
    targetId = syncState.spreadsheetId,
    targetTab = syncState.sheetTabName
  ) => {
    if (!targetId) return;
    const token = await ensureTokenOrPromptLogin();
    if (!token) return;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const meta = await fetchSpreadsheetMetadata(targetId, token);
      setAvailableTabs(meta.sheets);
      const tabToRead =
        meta.sheets.find((s) => s.title === targetTab)?.title || meta.sheets[0]?.title;
      if (tabToRead) {
        const values = await readSheetValues(targetId, tabToRead, token);
        setLiveSheetPreview(values);
        setSyncState((prev) => ({
          ...prev,
          spreadsheetId: meta.spreadsheetId,
          spreadsheetTitle: meta.title,
          spreadsheetUrl: meta.spreadsheetUrl,
          sheetTabName: tabToRead,
        }));
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Gagal membaca Google Sheets.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRequestCreateSheet = () => {
    setConfirmDialog({
      open: true,
      title: 'Buat Google Sheets Arisan Baru?',
      description:
        'Aplikasi akan membuat file Google Spreadsheet baru di akun Google Anda dengan data keuangan arisan saat ini.',
      details: [
        `Nama file: ${config.namaGrup} — Pencatatan Arisan Mulang-Naro`,
        `Tab 1: Laporan ${activePeriod.bulanLabel} (${activeRows.length} penyetor + potongan kas/admin tuan rumah)`,
        'Tab 2: Matriks Mulang-Naro (Saldo hutang-piutang antar anggota)',
        'Tab 3: Riwayat Periode & Kas Kumulatif',
      ],
      confirmLabel: 'Buat Google Sheets',
      variant: 'primary',
      onConfirm: async () => {
        const token = await ensureTokenOrPromptLogin();
        if (!token) {
          setConfirmDialog(null);
          return;
        }
        setIsSyncing(true);
        setSyncError(null);
        try {
          const meta = await createArisanSpreadsheet({
            accessToken: token,
            config,
            activePeriod,
            activeRows,
            hostName: activeHostName,
            pairs,
            balances,
            allPeriods: periods,
            allRowsByPeriod,
            memberMap,
          });
          setAvailableTabs(meta.sheets);
          const firstTab = meta.sheets[0]?.title || null;
          setSyncState({
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.title,
            spreadsheetUrl: meta.spreadsheetUrl,
            sheetTabName: firstTab,
            lastSyncedAt: new Date().toISOString(),
          });
          if (firstTab) {
            const values = await readSheetValues(meta.spreadsheetId, firstTab, token);
            setLiveSheetPreview(values);
          }
          showToast('Google Sheets arisan berhasil dibuat dan disinkronkan.');
        } catch (err) {
          setSyncError(
            err instanceof Error ? err.message : 'Gagal membuat Google Sheets.'
          );
        } finally {
          setIsSyncing(false);
          setConfirmDialog(null);
        }
      },
    });
  };

  const handleRequestLinkSheet = (spreadsheetId: string) => {
    setConfirmDialog({
      open: true,
      title: 'Hubungkan Google Sheets yang Sudah Ada?',
      description:
        'Aplikasi akan membaca struktur tab spreadsheet tujuan agar siap disinkronkan dengan data arisan.',
      details: [`ID Spreadsheet: ${spreadsheetId}`],
      confirmLabel: 'Hubungkan Spreadsheet',
      variant: 'primary',
      onConfirm: async () => {
        const token = await ensureTokenOrPromptLogin();
        if (!token) {
          setConfirmDialog(null);
          return;
        }
        setIsSyncing(true);
        setSyncError(null);
        try {
          const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
          setAvailableTabs(meta.sheets);
          const firstTab = meta.sheets[0]?.title || null;
          setSyncState({
            spreadsheetId: meta.spreadsheetId,
            spreadsheetTitle: meta.title,
            spreadsheetUrl: meta.spreadsheetUrl,
            sheetTabName: firstTab,
            lastSyncedAt: null,
          });
          if (firstTab) {
            const values = await readSheetValues(meta.spreadsheetId, firstTab, token);
            setLiveSheetPreview(values);
          }
          showToast(`Terhubung ke "${meta.title}"`);
        } catch (err) {
          setSyncError(
            err instanceof Error
              ? err.message
              : 'Gagal membuka spreadsheet. Pastikan URL/ID benar dan Anda memiliki akses edit.'
          );
        } finally {
          setIsSyncing(false);
          setConfirmDialog(null);
        }
      },
    });
  };

  const handleRequestSyncSheet = (targetTab?: string) => {
    if (!syncState.spreadsheetId) {
      setActiveTab('sheets');
      showToast('Pilih Buat atau Hubungkan Google Sheets terlebih dahulu.');
      return;
    }
    const tabLabel = targetTab || `Laporan ${activePeriod.bulanLabel}`;
    setConfirmDialog({
      open: true,
      title: 'Perbarui & Sinkronkan Data ke Google Sheets?',
      description: `Operasi ini akan menulis ulang data periode ${activePeriod.bulanLabel}, Matriks Mulang-Naro, dan Riwayat Periode ke dalam Google Spreadsheet Anda.`,
      details: [
        `Spreadsheet: ${syncState.spreadsheetTitle || syncState.spreadsheetId}`,
        `Tab Target: ${tabLabel} (${activeRows.length} baris anggota penyetor)`,
        `Tuan Rumah: ${activeHostName} (tidak masuk daftar setoran; dipotong Kas ${formatRupiah(config.kasTuanRumah)} + Admin ${formatRupiah(config.biayaAdminTuanRumah)})`,
      ],
      confirmLabel: 'Konfirmasi & Sinkronkan',
      variant: 'primary',
      onConfirm: async () => {
        const token = await ensureTokenOrPromptLogin();
        if (!token || !syncState.spreadsheetId) {
          setConfirmDialog(null);
          return;
        }
        setIsSyncing(true);
        setSyncError(null);
        try {
          const { metadata, usedTabTitle } = await syncPeriodToSpreadsheet({
            spreadsheetId: syncState.spreadsheetId,
            targetTabTitle: targetTab,
            accessToken: token,
            config,
            activePeriod,
            activeRows,
            hostName: activeHostName,
            pairs,
            balances,
            allPeriods: periods,
            allRowsByPeriod,
            memberMap,
          });
          setAvailableTabs(metadata.sheets);
          const values = await readSheetValues(metadata.spreadsheetId, usedTabTitle, token);
          setLiveSheetPreview(values);
          setSyncState({
            spreadsheetId: metadata.spreadsheetId,
            spreadsheetTitle: metadata.title,
            spreadsheetUrl: metadata.spreadsheetUrl,
            sheetTabName: usedTabTitle,
            lastSyncedAt: new Date().toISOString(),
          });
          showToast(`Data berhasil disinkronkan ke tab "${usedTabTitle}".`);
        } catch (err) {
          setSyncError(
            err instanceof Error ? err.message : 'Gagal menyinkronkan ke Google Sheets.'
          );
        } finally {
          setIsSyncing(false);
          setConfirmDialog(null);
        }
      },
    });
  };

  const handleResetDemo = () => {
    setConfirmDialog({
      open: true,
      title: 'Kembalikan Data Awal Contoh?',
      description:
        'Semua perubahan lokal pada anggota, nominal, dan status pembayaran akan dikembalikan ke contoh awal.',
      confirmLabel: 'Reset Data',
      variant: 'danger',
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEY);
        setConfig(INITIAL_CONFIG);
        setMembers(INITIAL_MEMBERS);
        setPeriods(INITIAL_PERIODS);
        setActivePeriodId(INITIAL_PERIODS[INITIAL_PERIODS.length - 1].id);
        setConfirmDialog(null);
        setShowConfigModal(false);
        showToast('Data dikembalikan ke pengaturan contoh awal.');
      },
    });
  };

  const openGroupNameModal = () => {
    setDraftGroupName(config.namaGrup);
    setShowGroupNameModal(true);
    setMobileNavOpen(false);
  };

  const handleSaveGroupName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftGroupName.trim();
    if (!trimmed) return;
    setConfig((prev) => ({ ...prev, namaGrup: trimmed }));
    if (syncKopSurat) {
      setInvitationData((prev) => ({
        ...prev,
        kopJudul: trimmed.toUpperCase(),
      }));
    }
    setShowGroupNameModal(false);
    showToast(`Nama grup arisan diperbarui menjadi "${trimmed}".`);
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'ledger', label: 'Pencatatan Bulanan', icon: <LayoutGrid className="h-4 w-4" /> },
    { id: 'members', label: 'Anggota', icon: <Users className="h-4 w-4" /> },
    { id: 'matrix', label: 'Mulang-Naro', icon: <ArrowRightLeft className="h-4 w-4" /> },
    { id: 'whatsapp', label: 'Pengingat WhatsApp', icon: <MessageCircle className="h-4 w-4" /> },
    { id: 'invitation', label: 'Surat Undangan', icon: <Mail className="h-4 w-4" /> },
    { id: 'report', label: 'Rekap PDF & JPG', icon: <FileText className="h-4 w-4" /> },
    { id: 'sheets', label: 'Google Sheets', icon: <FileSpreadsheet className="h-4 w-4" /> },
  ];

  // Countdown text
  const dueDiffMs = new Date(activePeriod.jatuhTempo).getTime() - now.getTime();
  const countdownText =
    dueDiffMs <= 0
      ? 'Melewati Batas'
      : dueDiffMs < 86400000
        ? `${Math.ceil(dueDiffMs / 3600000)} jam tersisa`
        : `${Math.floor(dueDiffMs / 86400000)} hari ${Math.floor((dueDiffMs % 86400000) / 3600000)} jam lagi`;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            KasArisan
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className={active ? 'text-emerald-700' : 'text-slate-400'}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="my-2 border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={openGroupNameModal}
              className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
            >
              <Edit3 className="h-4 w-4 text-slate-400" />
              <span className="truncate">Edit Nama Grup</span>
            </button>
          </div>
        </nav>

        {/* Bottom Arisan Policy Summary */}
        <div className="border-t border-slate-200 p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Aturan Tarif Aktif</span>
            <button
              type="button"
              onClick={() => setShowConfigModal(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Ubah</span>
            </button>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Kas Anggota</dt>
              <dd className="font-mono font-semibold text-slate-800 tabular-nums">
                {formatRupiah(config.kasAnggota)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Kas Tuan Rumah</dt>
              <dd className="font-mono font-semibold text-emerald-700 tabular-nums">
                {formatRupiah(config.kasTuanRumah)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Admin Tuan Rumah</dt>
              <dd className="font-mono font-semibold text-slate-800 tabular-nums">
                {formatRupiah(config.biayaAdminTuanRumah)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Naro Dasar</dt>
              <dd className="font-mono font-semibold text-slate-800 tabular-nums">
                {formatRupiah(config.setoranDasarNaro)}
              </dd>
            </div>
          </dl>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left, primary action on right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold text-slate-900">{config.namaGrup}</span>
              <button
                type="button"
                onClick={openGroupNameModal}
                title="Edit nama grup arisan"
                aria-label="Edit nama grup arisan"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-emerald-700"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="truncate text-slate-600">
                Bulan ke-{activePeriod.periodeKe} · {activePeriod.bulanLabel}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {needsAuth || !user ? (
              <GoogleSignInButton
                onClick={handleLogin}
                disabled={isLoggingIn}
                label={isLoggingIn ? 'Menghubungkan...' : 'Sign in with Google'}
              />
            ) : (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() =>
                  syncState.spreadsheetId
                    ? handleRequestSyncSheet()
                    : handleRequestCreateSheet()
                }
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>
                  {syncState.spreadsheetId ? 'Sinkronkan Sheets' : 'Buat Google Sheets'}
                </span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 md:p-8">
          {/* Toast Notification */}
          {toastMsg && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>{toastMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastMsg(null)}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Tutup
              </button>
            </div>
          )}

          {activeTab === 'ledger' && (
            <div className="space-y-6">
              {/* Period Controls & Settlement Policy Banner */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        Periode Arisan
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          value={activePeriod.id}
                          onChange={(e) => setActivePeriodId(e.target.value)}
                          className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                        >
                          {periods.map((p) => (
                            <option key={p.id} value={p.id}>
                              Bulan {p.periodeKe} — {p.bulanLabel}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setShowNewPeriodModal(true)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Periode Baru</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        Tuan Rumah (Otomatis Keluar dari Daftar Setoran)
                      </label>
                      <select
                        value={activePeriod.tuanRumahId}
                        onChange={(e) => handleChangeHost(e.target.value)}
                        className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nama}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        Batas Jatuh Tempo
                      </label>
                      <input
                        type="datetime-local"
                        value={activePeriod.jatuhTempo}
                        onChange={(e) => handleChangeDueDate(e.target.value)}
                        className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-medium text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3 xl:border-t-0 xl:pt-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab('report')}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <FileText className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Ekspor PDF / JPG</span>
                    </button>
                  </div>
                </div>

                {/* Host Exclusion & Kas/Admin Deduction Notice */}
                <div className="mt-4 flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>
                      Tuan Rumah (<strong>{activeHostName}</strong>) otomatis tidak masuk daftar setoran. Kas Anggota ({formatRupiah(config.kasAnggota)}), Kas Tuan Rumah ({formatRupiah(config.kasTuanRumah)}), dan Biaya Admin ({formatRupiah(config.biayaAdminTuanRumah)}) dipotong langsung dari dana setoran yang terkumpul.
                    </span>
                  </div>
                  <span className="shrink-0 font-mono font-semibold tabular-nums">
                    {countdownText}
                  </span>
                </div>
              </div>

              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Setoran Bruto Terkumpul
                  </div>
                  <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {formatRupiah(settlement.totalSetoranBrutoPaid)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    Target peserta: {formatRupiah(settlement.totalSetoranBrutoTarget)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Potongan Kas &amp; Admin Host
                  </div>
                  <div className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                    -{formatRupiah(settlement.totalPotonganTuanRumah)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    Kas Host {formatRupiah(settlement.kasTuanRumah)} + Admin{' '}
                    {formatRupiah(settlement.biayaAdminTuanRumah)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Dana Bersih Tuan Rumah
                  </div>
                  <div className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                    {formatRupiah(settlement.danaBersihTuanRumahPaid)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    Estimasi penuh: {formatRupiah(settlement.danaBersihTuanRumahTarget)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Total Kas (Anggota + Host)
                  </div>
                  <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {formatRupiah(settlement.totalKasMasukPeriode)}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    {paidCount}/{activeRows.length} selesai · Saldo kas: {formatRupiah(cumulativeKas)}
                  </div>
                </div>
              </div>

              {/* Ledger Table */}
              <LedgerTable
                period={activePeriod}
                rows={activeRows}
                hostName={activeHostName}
                config={config}
                onTogglePaid={handleTogglePaid}
                onUpdateNaroNominal={handleUpdateNaroNominal}
                onMarkWaSent={handleMarkWaSent}
              />
            </div>
          )}

          {activeTab === 'members' && (
            <MembersCrudPanel
              members={members}
              balances={balances}
              onCreateMember={handleCreateMember}
              onUpdateMember={handleUpdateMember}
              onToggleActiveMember={handleToggleActiveMember}
              onDeleteMember={handleDeleteMember}
            />
          )}

          {activeTab === 'matrix' && (
            <MulangNaroMatrix
              pairs={pairs}
              balances={balances}
              onGoToMembers={() => setActiveTab('members')}
            />
          )}

          {activeTab === 'whatsapp' && (
            <WhatsAppCenter
              period={activePeriod}
              rows={activeRows}
              hostName={activeHostName}
              hostMember={members.find((m) => m.id === activePeriod.tuanRumahId)}
              config={config}
              settlement={settlement}
              onUpdateConfig={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
              onMarkWaSent={handleMarkWaSent}
            />
          )}

          {activeTab === 'invitation' && (
            <InvitationLetterPanel
              data={invitationData}
              activePeriod={activePeriod}
              members={members}
              hostName={activeHostName}
              onChange={setInvitationData}
            />
          )}

          {activeTab === 'report' && (
            <ReportPreviewPanel
              config={config}
              period={activePeriod}
              periods={periods}
              allRowsByPeriod={allRowsByPeriod}
              members={members}
              rows={activeRows}
              hostName={activeHostName}
              cumulativeKas={cumulativeKas}
              onSelectPeriod={(id) => setActivePeriodId(id)}
              onCreatePeriod={() => setShowNewPeriodModal(true)}
              onUpdatePeriod={handleUpdatePeriod}
              onDeletePeriod={handleDeletePeriod}
            />
          )}

          {activeTab === 'sheets' && (
            <GoogleSheetsPanel
              user={user}
              needsAuth={needsAuth}
              isLoggingIn={isLoggingIn}
              isSyncing={isSyncing}
              syncError={syncError}
              syncState={syncState}
              availableTabs={availableTabs}
              liveSheetPreview={liveSheetPreview}
              periodLabel={activePeriod.bulanLabel}
              onLogin={handleLogin}
              onLogout={handleLogout}
              onRequestCreateSheet={handleRequestCreateSheet}
              onRequestLinkSheet={handleRequestLinkSheet}
              onRequestSyncSheet={handleRequestSyncSheet}
              onRefreshPreview={() => handleRefreshSheetPreview()}
            />
          )}
        </main>
      </div>

      {/* Config / Tarif Arisan Modal */}
      {showConfigModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-emerald-700" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pengaturan Aturan & Tarif Arisan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Grup Arisan
                </label>
                <input
                  type="text"
                  value={config.namaGrup}
                  onChange={(e) => setConfig((c) => ({ ...c, namaGrup: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nominal Kas Anggota (Rp)
                </label>
                <input
                  type="number"
                  value={config.kasAnggota}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, kasAnggota: Number(e.target.value) || 0 }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nominal Kas Tuan Rumah (Dipotong dari Dana Terkumpul)
                </label>
                <input
                  type="number"
                  value={config.kasTuanRumah}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, kasTuanRumah: Number(e.target.value) || 0 }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Biaya Admin Tuan Rumah (Dipotong dari Dana Terkumpul)
                </label>
                <input
                  type="number"
                  value={config.biayaAdminTuanRumah}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      biayaAdminTuanRumah: Number(e.target.value) || 0,
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nominal Default Naro Baru (Rp)
                </label>
                <input
                  type="number"
                  value={config.setoranDasarNaro}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      setoranDasarNaro: Number(e.target.value) || 0,
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handleResetDemo}
                className="text-xs font-semibold text-red-600 hover:underline"
              >
                Reset Data Contoh
              </button>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="h-10 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Period Modal */}
      {showNewPeriodModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Buka Periode Arisan Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowNewPeriodModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePeriod} className="mt-4 space-y-3.5 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Label Bulan / Periode
                </label>
                <input
                  type="text"
                  required
                  value={newPeriodMonth}
                  onChange={(e) => setNewPeriodMonth(e.target.value)}
                  placeholder="Desember 2026"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Pilih Tuan Rumah Bulan Ini
                </label>
                <select
                  value={newPeriodHostId}
                  onChange={(e) => setNewPeriodHostId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tanggal & Jam Jatuh Tempo
                </label>
                <input
                  type="datetime-local"
                  required
                  value={newPeriodDue}
                  onChange={(e) => setNewPeriodDue(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="mt-5 flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewPeriodModal(false)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Buat Periode
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Nama Grup Arisan Modal */}
      {showGroupNameModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4 w-4 text-emerald-700" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Edit Nama Grup Arisan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGroupNameModal(false)}
                aria-label="Tutup dialog"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGroupName} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Grup Arisan
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={draftGroupName}
                  onChange={(e) => setDraftGroupName(e.target.value)}
                  placeholder="Contoh: Arisan Silaturahim Alumni Saradan IV"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Nama ini tampil pada judul aplikasi, pesan pengingat WhatsApp, rekap PDF/JPG, dan file Google Sheets.
                </p>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={syncKopSurat}
                  onChange={(e) => setSyncKopSurat(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>Perbarui juga judul Kop Surat Undangan secara otomatis</span>
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowGroupNameModal(false)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Simpan Nama Grup
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Sheets Writes & Member Deletion */}
      <ConfirmModal
        dialog={confirmDialog}
        isLoading={isSyncing}
        onClose={() => setConfirmDialog(null)}
      />
    </div>
  );
}
