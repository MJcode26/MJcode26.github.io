import React from 'react';
import { ArrowRightLeft, UserCheck, Users } from 'lucide-react';
import { MemberDebtBalance, MulangNaroPairSummary } from '../types/arisan';
import { formatRupiah } from '../data/initialArisan';

interface MulangNaroMatrixProps {
  pairs: MulangNaroPairSummary[];
  balances: MemberDebtBalance[];
  onGoToMembers: () => void;
}

export const MulangNaroMatrix: React.FC<MulangNaroMatrixProps> = ({
  pairs,
  balances,
  onGoToMembers,
}) => {
  return (
    <div className="space-y-6">
      {/* Explanation Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Buku Besar Hutang-Piutang (Mulang - Naro)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Setiap setoran <strong className="text-slate-900">Naro</strong> dicatat sebagai piutang terhadap Tuan Rumah periode tersebut. Saat giliran anggota pemberi menjadi Tuan Rumah, penerima wajib <strong className="text-amber-700">Mulang</strong> tepat sebesar nominal yang pernah dinarokan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
            <div>
              <div className="text-xs font-medium text-slate-500">Kewajiban Aktif</div>
              <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                {pairs.length} Pasang
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Total Nilai Mulang</div>
              <div className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                {formatRupiah(pairs.reduce((s, p) => s + p.amount, 0))}
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToMembers}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5 text-emerald-700" />
              <span>Kelola Anggota</span>
            </button>
          </div>
        </div>
      </div>

      {/* Two Columns: Saldo Anggota & Daftar Pasangan Mulang */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Saldo per Anggota */}
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-700" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Posisi Hutang-Piutang Anggota
              </h3>
            </div>
            <span className="text-xs text-slate-500">{balances.length} Anggota Terdaftar</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-5 pr-3">Anggota</th>
                  <th className="px-3 py-3">Giliran Tuan Rumah</th>
                  <th className="px-3 py-3 text-right">Piutang (Naro)</th>
                  <th className="px-3 py-3 text-right">Kewajiban (Mulang)</th>
                  <th className="py-3 pl-3 pr-5 text-right">Saldo Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {balances.map((b) => (
                  <tr key={b.member.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-semibold text-slate-900">{b.member.nama}</div>
                      <div className="font-mono text-xs text-slate-400">+{b.member.whatsapp}</div>
                    </td>
                    <td className="px-3 py-3">
                      {b.alreadyHosted ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Sudah ({b.hostedPeriodLabel})</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Menunggu Giliran</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-emerald-700 tabular-nums">
                      {formatRupiah(b.totalPiutangNaro)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-amber-700 tabular-nums">
                      {formatRupiah(b.totalHutangMulang)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono font-bold tabular-nums">
                      <span
                        className={
                          b.netBalance > 0
                            ? 'text-emerald-700'
                            : b.netBalance < 0
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }
                      >
                        {b.netBalance > 0 ? `+${formatRupiah(b.netBalance)}` : formatRupiah(b.netBalance)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Active Mulang Pairs */}
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-amber-600" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Kewajiban Mulang Belum Lunas
              </h3>
            </div>
            <span className="text-xs text-slate-500">Wajib sesuai Naro</span>
          </div>
          <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
            {pairs.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Semua kewajiban Mulang sudah terselesaikan.
              </div>
            ) : (
              pairs.map((p, i) => (
                <div
                  key={`${p.debtorId}-${p.creditorId}-${i}`}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">
                      {p.debtorName} <span className="font-normal text-slate-400">→</span>{' '}
                      {p.creditorName}
                    </div>
                    <div className="text-xs text-slate-500">
                      Asal Naro: {p.originPeriodLabel}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-sm font-bold text-amber-700 tabular-nums">
                    {formatRupiah(p.amount)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
