"use client";
/**
 * Grafik bileşenleri (Recharts). Kategorik renkler sabit sırayla atanır (doğrulanmış palet):
 * lacivert, turuncu, camgöbeği, mor. Tek eksen, ince işaretler, ızgara geri planda, her zaman ipucu (tooltip).
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const SERIES = ["#24518f", "#f26b1d", "#0e9f8e", "#9b59b6"];
const AXIS = { fontSize: 11, fill: "#64748b" };
const nf = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const cf = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });

type Row = Record<string, string | number>;
type S = { key: string; label: string };

function fmt(money?: boolean) {
  return (v: unknown) => (money ? cf.format(Number(v)) : nf.format(Number(v)));
}

export function LineSeries({ data, x, series, money, height = 260 }: { data: Row[]; x: string; series: S[]; money?: boolean; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eef2f7" vertical={false} />
        <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={fmt(money)} width={money ? 80 : 40} />
        <Tooltip formatter={fmt(money)} cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3" }} />
        {series.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={SERIES[i]} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function AreaSeries({ data, x, series, money, height = 260 }: { data: Row[]; x: string; series: S[]; money?: boolean; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#eef2f7" vertical={false} />
        <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={fmt(money)} width={money ? 80 : 40} />
        <Tooltip formatter={fmt(money)} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stackId="1" stroke={SERIES[i]} strokeWidth={2} fill={SERIES[i]} fillOpacity={0.15} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BarSeries({ data, x, series, money, stacked, height = 260 }: { data: Row[]; x: string; series: S[]; money?: boolean; stacked?: boolean; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
        <CartesianGrid stroke="#eef2f7" vertical={false} />
        <XAxis dataKey={x} tick={AXIS} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={fmt(money)} width={money ? 80 : 40} />
        <Tooltip formatter={fmt(money)} cursor={{ fill: "#f1f5f9" }} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES[i]} stackId={stacked ? "a" : undefined} radius={stacked ? (i === series.length - 1 ? [4, 4, 0, 0] : 0) : [4, 4, 0, 0]} stroke="#fff" strokeWidth={stacked ? 1 : 0} maxBarSize={36} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, money, height = 240 }: { data: { name: string; value: number }[]; money?: boolean; height?: number }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="#fff" strokeWidth={2}>
            {data.map((_, i) => <Cell key={i} fill={SERIES[i % SERIES.length]} />)}
          </Pie>
          <Tooltip formatter={fmt(money)} />
        </PieChart>
      </ResponsiveContainer>
      <ul className="mt-2 space-y-1 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-slate-700"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} />{d.name}</span>
            <span className="font-medium text-slate-800">{money ? cf.format(d.value) : nf.format(d.value)} <span className="text-xs text-slate-500">({total ? Math.round((d.value / total) * 100) : 0}%)</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
