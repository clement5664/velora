import { useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney } from '../domain/money';
import type { Cents } from '../domain/types';
import { useBank } from '../store/bank';

function useFmt() {
  const currency = useBank((s) => s.settings.currency);
  const hidden = useBank((s) => s.settings.hideBalances);
  return (c: Cents, compact = false) => (hidden ? '••••' : formatMoney(c, currency, { compact, decimals: !compact }));
}

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="min-w-[150px] rounded-xl border border-line bg-surface px-3 py-2.5 shadow-pop">
      <div className="mb-1.5 text-[11.5px] font-medium text-ink-3">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4 text-[13px]">
          <span className="flex items-center gap-1.5 text-ink-2">
            {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
            {r.label}
          </span>
          <span className="tnum font-semibold text-ink">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

const axisTick = { fill: 'var(--ink-3)', fontSize: 11.5 };

/** Balance evolution: single series area, crosshair + tooltip. */
export function BalanceChart({ data, height = 220, days }: { data: { t: number; balance: Cents }[]; height?: number; days: number }) {
  const fmt = useFmt();
  const values = data.map((d) => d.balance);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max((max - min) * 0.15, 1000);
  const tickFmt = (t: number) => {
    const d = new Date(t);
    return days <= 31 ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : d.toLocaleDateString('fr-FR', { month: 'short' });
  };
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={`Évolution du solde sur ${days} jours, de ${fmt(values[0] ?? 0)} à ${fmt(values[values.length - 1] ?? 0)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="balFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} scale="time" tickFormatter={tickFmt} tick={axisTick} axisLine={false} tickLine={false} minTickGap={36} tickMargin={8} />
          <YAxis hide domain={[min - pad, max + pad]} />
          <Tooltip
            cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1, strokeDasharray: '3 3' }}
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <TooltipBox
                  title={new Date(payload[0].payload.t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}
                  rows={[{ label: 'Solde', value: fmt(payload[0].payload.balance) }]}
                />
              ) : null
            }
          />
          <Area
            type="monotone"
            dataKey="balance"
            stroke="var(--accent)"
            strokeWidth={2}
            fill="url(#balFill)"
            activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)', fill: 'var(--accent)' }}
            animationDuration={700}
            isAnimationActive
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Small inline trend line used in account rows. */
export function Sparkline({ data, color = 'var(--accent)', height = 36 }: { data: { t: number; balance: Cents }[]; color?: string; height?: number }) {
  const id = useMemo(() => `sp${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <div style={{ height }} className="w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.2} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Area type="monotone" dataKey="balance" stroke={color} strokeWidth={1.6} fill={`url(#${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export const INCOME_COLOR = '#008a17';
export const EXPENSE_COLOR = 'var(--accent)';

/** Monthly income vs expenses. Clicking a month selects it. */
export function IncomeExpenseChart({
  data,
  selected,
  onSelect,
  height = 240,
}: {
  data: { key: string; label: string; income: Cents; expenses: Cents }[];
  selected?: string;
  onSelect?: (key: string) => void;
  height?: number;
}) {
  const fmt = useFmt();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%" onClick={(s) => s?.activeLabel !== undefined && onSelect?.(data.find((d) => d.label === s.activeLabel)?.key ?? '')}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} tickMargin={8} />
          <YAxis tick={axisTick} axisLine={false} tickLine={false} width={48} tickFormatter={(v) => fmt(v, true)} />
          <Tooltip
            cursor={{ fill: 'var(--surface-2)', radius: 8 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TooltipBox
                  title={payload[0].payload.label}
                  rows={[
                    { label: 'Revenus', value: fmt(payload[0].payload.income), color: INCOME_COLOR },
                    { label: 'Dépenses', value: fmt(payload[0].payload.expenses), color: EXPENSE_COLOR },
                    { label: 'Solde net', value: fmt(payload[0].payload.income - payload[0].payload.expenses) },
                  ]}
                />
              ) : null
            }
          />
          <Bar dataKey="income" name="Revenus" radius={[4, 4, 0, 0]} maxBarSize={18} animationDuration={600} style={{ cursor: 'pointer' }}>
            {data.map((d) => (
              <Cell key={d.key} fill={INCOME_COLOR} fillOpacity={!selected || selected === d.key ? 1 : 0.35} />
            ))}
          </Bar>
          <Bar dataKey="expenses" name="Dépenses" radius={[4, 4, 0, 0]} maxBarSize={18} animationDuration={600} style={{ cursor: 'pointer' }}>
            {data.map((d) => (
              <Cell key={d.key} fill={EXPENSE_COLOR} fillOpacity={!selected || selected === d.key ? 1 : 0.35} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Spending distribution donut with hover highlight and centered total. */
export function CategoryDonut({ data, total, size = 200 }: { data: { key: string; label: string; color: string; amount: Cents }[]; total: Cents; size?: number }) {
  const fmt = useFmt();
  const [hover, setHover] = useState<number | null>(null);
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="amount"
            nameKey="label"
            innerRadius="72%"
            outerRadius="100%"
            paddingAngle={data.length > 1 ? 1.5 : 0}
            stroke="var(--surface)"
            strokeWidth={2}
            cornerRadius={4}
            startAngle={90}
            endAngle={-270}
            onMouseEnter={(_, i) => setHover(i)}
            onMouseLeave={() => setHover(null)}
            animationDuration={700}
          >
            {data.map((d, i) => (
              <Cell key={d.key} fill={d.color} fillOpacity={hover === null || hover === i ? 1 : 0.35} style={{ transition: 'fill-opacity .2s', outline: 'none' }} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-[12px] text-ink-3">{h ? h.label : 'Dépenses'}</div>
          <div className="tnum mt-0.5 text-[19px] font-semibold tracking-[-0.02em]">{fmt(h ? h.amount : total)}</div>
          {h && total > 0 && <div className="tnum text-[12px] text-ink-3">{Math.round((h.amount / total) * 100)} %</div>}
        </div>
      </div>
    </div>
  );
}
