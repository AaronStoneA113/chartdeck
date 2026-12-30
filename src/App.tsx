import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { BarChart3, Download, Moon, Plus, Sun, Trash2, Upload, X } from 'lucide-react';

type ChartKind = 'bar' | 'line' | 'area' | 'pie';

interface DataPoint {
  label: string;
  value: number;
}

const SAMPLES: Record<string, { title: string; subtitle: string; csv: string }> = {
  revenue: {
    title: 'Monthly Revenue',
    subtitle: 'Net recurring revenue (USD)',
    csv: 'Jan,4200\nFeb,4850\nMar,5120\nApr,5890\nMay,6410\nJun,7250',
  },
  users: {
    title: 'Weekly Active Users',
    subtitle: 'Unique local sessions',
    csv: 'Mon,820\nTue,940\nWed,1120\nThu,1080\nFri,1290\nSat,760\nSun,690',
  },
  latency: {
    title: 'API Latency (ms)',
    subtitle: 'P95 response time',
    csv: 'Auth,38\nSearch,64\nExport,92\nSync,45\nRender,29',
  },
  sheet: {
    title: 'Q1–Q2 Sheet Export',
    subtitle: 'Multi-column spreadsheet',
    csv: 'Month,Revenue,Expenses,Users\nJan,4200,2100,820\nFeb,4850,2300,940\nMar,5120,2450,1120\nApr,5890,2600,1080\nMay,6410,2750,1290',
  },
};

const PALETTE = ['#4f46e5', '#0d9488', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#10b981'];

interface ParsedTable {
  headers: string[];
  rows: string[][];
}

function splitCsvRow(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseTable(raw: string): ParsedTable {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map(splitCsvRow);
  if (lines.length === 0) return { headers: [], rows: [] };

  const firstRow = lines[0];
  const hasHeader =
    lines.length > 1 &&
    firstRow.slice(1).some((cell) => Number.isNaN(Number(cell)));

  if (hasHeader) {
    return { headers: firstRow, rows: lines.slice(1) };
  }
  const colCount = Math.max(...lines.map((r) => r.length));
  const headers = Array.from({ length: colCount }, (_, i) => `Column ${i + 1}`);
  return { headers, rows: lines };
}

export default function App() {
  const [darkShell, setDarkShell] = useState(false);
  const [kind, setKind] = useState<ChartKind>('bar');
  const [title, setTitle] = useState(SAMPLES.revenue.title);
  const [subtitle, setSubtitle] = useState(SAMPLES.revenue.subtitle);
  const [csv, setCsv] = useState(SAMPLES.revenue.csv);
  const [dataMode, setDataMode] = useState<'csv' | 'table'>('csv');
  const [showLabels, setShowLabels] = useState(false);
  const [labelCol, setLabelCol] = useState(0);
  const [valueCol, setValueCol] = useState(1);
  const [accent, setAccent] = useState('#4f46e5');
  const [itemColors, setItemColors] = useState<Record<string, string>>({});
  const [smokeOpen, setSmokeOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);

  const chartRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const table = useMemo(() => parseTable(csv), [csv]);
  const safeLabelCol = labelCol < table.headers.length ? labelCol : 0;
  const safeValueCol =
    valueCol < table.headers.length ? valueCol : Math.min(1, table.headers.length - 1);

  const data = useMemo<DataPoint[]>(() => {
    return table.rows
      .map((row) => {
        const label = (row[safeLabelCol] ?? '').trim();
        const rawVal = (row[safeValueCol] ?? '0').replace(/[^0-9.-]/g, '');
        const value = Number(rawVal);
        return { label, value: Number.isFinite(value) ? value : 0 };
      })
      .filter((d) => d.label.length > 0);
  }, [table, safeLabelCol, safeValueCol]);

  const stats = useMemo(() => {
    if (data.length === 0) return { total: 0, avg: 0, peak: 0 };
    const total = data.reduce((s, d) => s + d.value, 0);
    const avg = total / data.length;
    const peak = Math.max(...data.map((d) => d.value));
    return { total, avg, peak };
  }, [data]);

  useEffect(() => {
    if (!chartRef.current) return;
    const chart = echarts.init(chartRef.current);
    instanceRef.current = chart;
    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;

    const textColor = darkShell ? '#94a3b8' : '#5b6478';
    const gridColor = darkShell ? '#23283d' : '#e2e5ef';

    const option: echarts.EChartsOption =
      kind === 'pie'
        ? {
            tooltip: { trigger: 'item' },
            series: [
              {
                type: 'pie',
                radius: ['42%', '72%'],
                itemStyle: { borderRadius: 6, borderWidth: 2, borderColor: darkShell ? '#131622' : '#ffffff' },
                label: {
                  show: true,
                  color: textColor,
                  formatter: showLabels ? '{b}: {c}' : '{b}',
                },
                data: data.map((d, i) => ({
                  name: d.label,
                  value: d.value,
                  itemStyle: { color: itemColors[d.label] || PALETTE[i % PALETTE.length] },
                })),
              },
            ],
          }
        : {
            tooltip: { trigger: 'axis' },
            grid: { left: 42, right: 20, top: showLabels ? 30 : 20, bottom: 28 },
            xAxis: {
              type: 'category',
              data: data.map((d) => d.label),
              axisLabel: { color: textColor },
              axisLine: { lineStyle: { color: gridColor } },
            },
            yAxis: {
              type: 'value',
              axisLabel: { color: textColor },
              splitLine: { lineStyle: { color: gridColor } },
            },
            series: [
              {
                type: kind === 'area' ? 'line' : kind,
                data: data.map((d) => ({
                  value: d.value,
                  itemStyle: {
                    color: itemColors[d.label] || accent,
                    borderRadius: kind === 'bar' ? [6, 6, 0, 0] : 0,
                  },
                })),
                label: {
                  show: showLabels,
                  position: 'top',
                  color: textColor,
                  fontSize: 11,
                },
                smooth: kind === 'line' || kind === 'area',
                lineStyle: kind === 'line' || kind === 'area' ? { color: accent } : undefined,
                areaStyle: kind === 'area' ? { color: accent, opacity: 0.16 } : undefined,
              },
            ],
          };

    chart.setOption(option, true);
  }, [data, kind, accent, itemColors, showLabels, darkShell]);

  useEffect(() => {
    if (!smokeOpen && !lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSmokeOpen(false);
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [smokeOpen, lightboxOpen]);

  const loadCsvFile = async (file: File) => {
    const text = await file.text();
    if (text.trim()) {
      setCsv(text.trim());
    }
  };

  const exportPng = () => {
    const chart = instanceRef.current;
    if (!chart) return;
    const url = chart.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: darkShell ? '#131622' : '#ffffff',
    });
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chart'}.png`;
    a.click();
  };

  const exportSvg = () => {
    const chart = instanceRef.current;
    if (!chart) return;
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;width:800px;height:420px;';
    document.body.appendChild(host);
    const svgChart = echarts.init(host, null, { renderer: 'svg' });
    svgChart.setOption(chart.getOption());
    const svgDataUrl = svgChart.getDataURL({
      type: 'svg',
      backgroundColor: darkShell ? '#131622' : '#ffffff',
    });
    svgChart.dispose();
    host.remove();
    const a = document.createElement('a');
    a.href = svgDataUrl;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chart'}.svg`;
    a.click();
  };

  const exportFullCard = async () => {
    const chart = instanceRef.current;
    if (!chart) return;
    const chartUrl = chart.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: darkShell ? '#131622' : '#ffffff',
    });
    const img = new Image();
    img.src = chartUrl;
    await new Promise<void>((res) => {
      img.onload = () => res();
    });

    const w = 1600;
    const h = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bg = darkShell ? '#131622' : '#ffffff';
    const boxBg = darkShell ? '#0b0d14' : '#f5f6fa';
    const border = darkShell ? '#23283d' : '#e2e5ef';
    const ink = darkShell ? '#f3f4f6' : '#111827';
    const muted = darkShell ? '#94a3b8' : '#5b6478';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = ink;
    ctx.font = '600 38px Inter, system-ui, sans-serif';
    ctx.fillText(title || 'Untitled Chart', 64, 88);
    ctx.fillStyle = muted;
    ctx.font = '400 24px Inter, system-ui, sans-serif';
    ctx.fillText(subtitle || '', 64, 126);

    const kpis = [
      { label: 'Total', value: stats.total.toLocaleString() },
      { label: 'Average', value: Math.round(stats.avg).toLocaleString() },
      { label: 'Peak', value: stats.peak.toLocaleString() },
    ];
    const boxW = (w - 128 - 48) / 3;
    kpis.forEach((k, idx) => {
      const x = 64 + idx * (boxW + 24);
      const y = 164;
      ctx.fillStyle = boxBg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, 120, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = muted;
      ctx.font = '500 20px Inter, system-ui, sans-serif';
      ctx.fillText(k.label, x + 26, y + 44);
      ctx.fillStyle = ink;
      ctx.font = '600 38px Inter, system-ui, sans-serif';
      ctx.fillText(k.value, x + 26, y + 92);
    });

    const chartTop = 320;
    const chartH = h - chartTop - 48;
    const scale = Math.min((w - 128) / img.width, chartH / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (w - dw) / 2, chartTop + (chartH - dh) / 2, dw, dh);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chart'}-card.png`;
    a.click();
  };

  const syncTableToCsv = (headers: string[], rows: string[][], includeHeader: boolean) => {
    const lines = includeHeader ? [headers, ...rows] : rows;
    setCsv(lines.map((r) => r.join(',')).join('\n'));
  };

  const hasExplicitHeader = useMemo(() => {
    const lines = csv
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map(splitCsvRow);
    return lines.length > 1 && lines[0].slice(1).some((cell) => Number.isNaN(Number(cell)));
  }, [csv]);

  return (
    <div
      data-theme={darkShell ? 'dark' : 'light'}
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--shell-bg)', color: 'var(--shell-text)' }}
    >
      <header
        className="px-6 py-3 flex items-center justify-between border-b"
        style={{ background: 'var(--shell-surface)', borderColor: 'var(--shell-border)' }}
      >
        <div className="flex items-center gap-2.5">
          <BarChart3 className="w-5 h-5" style={{ color: 'var(--shell-accent)' }} />
          <h1 className="text-base font-semibold tracking-tight">ChartDeck</h1>
        </div>
        <button
          type="button"
          onClick={() => setDarkShell((d) => !d)}
          aria-label={darkShell ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-9 h-9 rounded-lg border inline-flex items-center justify-center cursor-pointer"
          style={{
            borderColor: 'var(--shell-border)',
            background: 'var(--shell-bg)',
            color: 'var(--shell-text)',
          }}
        >
          {darkShell ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 space-y-4">
          <section className="card p-4 space-y-3">
            <h2 className="text-xs font-semibold" style={{ color: 'var(--shell-muted)' }}>
              Chart Type
            </h2>
            <div className="grid grid-cols-4 gap-2">
              {(['bar', 'line', 'area', 'pie'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className="py-1.5 rounded-lg text-xs font-medium border capitalize cursor-pointer"
                  style={{
                    borderColor: kind === k ? 'var(--shell-accent)' : 'var(--shell-border)',
                    background: kind === k ? 'var(--shell-accent)' : 'transparent',
                    color: kind === k ? 'var(--shell-accent-fg)' : 'var(--shell-text)',
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
          </section>

          <section
            className="card p-4 space-y-3 transition-colors"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingCsv(true);
            }}
            onDragLeave={() => setIsDraggingCsv(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingCsv(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void loadCsvFile(file);
            }}
            style={{
              borderColor: isDraggingCsv ? 'var(--shell-accent)' : 'var(--shell-border)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold" style={{ color: 'var(--shell-muted)' }}>
                  Data
                </h2>
                <div
                  className="inline-flex rounded-md border p-0.5 text-[11px]"
                  style={{ borderColor: 'var(--shell-border)', background: 'var(--shell-bg)' }}
                >
                  {(['csv', 'table'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDataMode(m)}
                      className="px-2 py-0.5 rounded uppercase font-medium cursor-pointer"
                      style={{
                        background: dataMode === m ? 'var(--shell-surface)' : 'transparent',
                        color: dataMode === m ? 'var(--shell-text)' : 'var(--shell-muted)',
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void loadCsvFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2 py-0.5 rounded border text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: 'var(--shell-border)' }}
                >
                  <Upload className="w-3 h-3" />
                  CSV
                </button>
                {Object.entries(SAMPLES).map(([key, s]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setTitle(s.title);
                      setSubtitle(s.subtitle);
                      setCsv(s.csv);
                    }}
                    className="px-2 py-0.5 rounded border text-[11px] capitalize cursor-pointer"
                    style={{ borderColor: 'var(--shell-border)' }}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Card title"
              className="w-full px-3 py-1.5 rounded-lg border text-xs outline-none"
              style={{
                background: 'var(--shell-bg)',
                borderColor: 'var(--shell-border)',
                color: 'var(--shell-text)',
              }}
            />
            {dataMode === 'csv' ? (
              <textarea
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
                rows={7}
                placeholder="Label,Value"
                className="w-full p-2.5 rounded-lg border text-xs font-mono outline-none"
                style={{
                  background: 'var(--shell-bg)',
                  borderColor: 'var(--shell-border)',
                  color: 'var(--shell-text)',
                }}
              />
            ) : (
              <div className="space-y-2">
                <div
                  className="overflow-x-auto rounded-lg border"
                  style={{ borderColor: 'var(--shell-border)' }}
                >
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr style={{ background: 'var(--shell-bg)' }}>
                        {table.headers.map((h, ci) => (
                          <th key={ci} className="p-1 border-b text-left" style={{ borderColor: 'var(--shell-border)' }}>
                            <input
                              type="text"
                              value={h}
                              onChange={(e) => {
                                const nextH = [...table.headers];
                                nextH[ci] = e.target.value;
                                syncTableToCsv(nextH, table.rows, true);
                              }}
                              className="w-full px-1.5 py-0.5 font-semibold bg-transparent outline-none"
                            />
                          </th>
                        ))}
                        <th className="w-7 border-b" style={{ borderColor: 'var(--shell-border)' }} />
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row, ri) => (
                        <tr key={ri}>
                          {table.headers.map((_, ci) => (
                            <td key={ci} className="p-1 border-b" style={{ borderColor: 'var(--shell-border)' }}>
                              <input
                                type="text"
                                value={row[ci] ?? ''}
                                onChange={(e) => {
                                  const nextRows = table.rows.map((r, idx) =>
                                    idx === ri ? table.headers.map((__, j) => (j === ci ? e.target.value : r[j] ?? '')) : r,
                                  );
                                  syncTableToCsv(table.headers, nextRows, hasExplicitHeader);
                                }}
                                className="w-full px-1.5 py-0.5 font-mono bg-transparent outline-none"
                              />
                            </td>
                          ))}
                          <td className="p-1 border-b text-center" style={{ borderColor: 'var(--shell-border)' }}>
                            <button
                              type="button"
                              aria-label="Delete row"
                              onClick={() => {
                                const nextRows = table.rows.filter((_, idx) => idx !== ri);
                                syncTableToCsv(table.headers, nextRows, hasExplicitHeader);
                              }}
                              className="p-1 rounded hover:opacity-75 cursor-pointer"
                              style={{ color: 'var(--shell-muted)' }}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const emptyRow = table.headers.map((_, i) => (i === 0 ? `Item ${table.rows.length + 1}` : '0'));
                      syncTableToCsv(table.headers, [...table.rows, emptyRow], hasExplicitHeader);
                    }}
                    className="px-2 py-1 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    style={{ borderColor: 'var(--shell-border)' }}
                  >
                    <Plus className="w-3 h-3" /> Row
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextH = [...table.headers, `Col ${table.headers.length + 1}`];
                      const nextRows = table.rows.map((r) => [...r, '0']);
                      syncTableToCsv(nextH, nextRows, true);
                    }}
                    className="px-2 py-1 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    style={{ borderColor: 'var(--shell-border)' }}
                  >
                    <Plus className="w-3 h-3" /> Col
                  </button>
                </div>
              </div>
            )}
            {table.headers.length > 2 && (
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 block">
                  <span className="text-[11px]" style={{ color: 'var(--shell-muted)' }}>
                    Label Column
                  </span>
                  <select
                    value={safeLabelCol}
                    onChange={(e) => setLabelCol(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded-lg border text-xs outline-none"
                    style={{
                      background: 'var(--shell-bg)',
                      borderColor: 'var(--shell-border)',
                      color: 'var(--shell-text)',
                    }}
                  >
                    {table.headers.map((h, i) => (
                      <option key={`${h}-${i}`} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-[11px]" style={{ color: 'var(--shell-muted)' }}>
                    Value Column
                  </span>
                  <select
                    value={safeValueCol}
                    onChange={(e) => setValueCol(Number(e.target.value))}
                    className="w-full px-2 py-1 rounded-lg border text-xs outline-none"
                    style={{
                      background: 'var(--shell-bg)',
                      borderColor: 'var(--shell-border)',
                      color: 'var(--shell-text)',
                    }}
                  >
                    {table.headers.map((h, i) => (
                      <option key={`${h}-${i}`} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <label className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--shell-muted)' }}>
                {kind === 'line' || kind === 'area' ? 'Line / Area Accent' : 'Base Accent'}
              </span>
              <input
                type="color"
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            {data.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--shell-border)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--shell-muted)' }}>
                    {kind === 'pie' ? 'Slice Colors' : kind === 'bar' ? 'Bar Colors' : 'Point Colors'}
                  </span>
                  {Object.keys(itemColors).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setItemColors({})}
                      className="text-[11px] hover:underline cursor-pointer"
                      style={{ color: 'var(--shell-muted)' }}
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.map((d, i) => {
                    const colorVal =
                      itemColors[d.label] ||
                      (kind === 'pie' ? PALETTE[i % PALETTE.length] : accent);
                    return (
                      <label
                        key={`${d.label}-${i}`}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] cursor-pointer"
                        style={{
                          borderColor: 'var(--shell-border)',
                          background: 'var(--shell-bg)',
                        }}
                      >
                        <input
                          type="color"
                          value={colorVal}
                          onChange={(e) =>
                            setItemColors((prev) => ({ ...prev, [d.label]: e.target.value }))
                          }
                          className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span>{d.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </aside>

        <section className="lg:col-span-8 card p-6 flex flex-col justify-start space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{title || 'Untitled Chart'}</h2>
              <p className="text-sm" style={{ color: 'var(--shell-muted)' }}>
                {subtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className="px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  borderColor: showLabels ? 'var(--shell-accent)' : 'var(--shell-border)',
                  color: showLabels ? 'var(--shell-accent)' : 'var(--shell-text)',
                }}
              >
                Labels
              </button>
              <button
                type="button"
                onClick={exportSvg}
                className="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ borderColor: 'var(--shell-border)' }}
              >
                <Download className="w-3.5 h-3.5" />
                SVG
              </button>
              <button
                type="button"
                onClick={exportPng}
                className="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ borderColor: 'var(--shell-border)' }}
              >
                <Download className="w-3.5 h-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => void exportFullCard()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--shell-accent)', color: 'var(--shell-accent-fg)' }}
              >
                <Download className="w-3.5 h-3.5" />
                Card PNG
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            {[
              { label: 'Total', value: stats.total.toLocaleString() },
              { label: 'Average', value: Math.round(stats.avg).toLocaleString() },
              { label: 'Peak', value: stats.peak.toLocaleString() },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="p-3.5 rounded-xl border"
                style={{ background: 'var(--shell-bg)', borderColor: 'var(--shell-border)' }}
              >
                <div className="text-xs" style={{ color: 'var(--shell-muted)' }}>
                  {kpi.label}
                </div>
                <div className="text-xl font-semibold mt-0.5 tabular-nums">{kpi.value}</div>
              </div>
            ))}
          </div>

          <div ref={chartRef} className="w-full flex-1 min-h-[340px]" />
        </section>
      </main>

      <footer
        className="px-6 py-4 text-xs flex flex-wrap items-center justify-between gap-3 border-t"
        style={{ borderColor: 'var(--shell-border)', color: 'var(--shell-muted)' }}
      >
        <span>
          ChartDeck · 100% Offline ·{' '}
          <a
            href="https://toolchest.pages.dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline font-medium"
            style={{ color: 'var(--shell-accent)' }}
          >
            ToolChest
          </a>
        </span>
        <div className="flex items-center gap-4">
          <div className="relative">
            {smokeOpen && (
              <div
                role="dialog"
                aria-label="Buy me a smoke UPI QR"
                className="absolute bottom-8 left-0 sm:left-auto sm:right-0 w-56 p-3 rounded-xl border shadow-xl z-40 space-y-2"
                style={{
                  background: 'var(--shell-surface)',
                  borderColor: 'var(--shell-border)',
                  color: 'var(--shell-text)',
                }}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-xs font-semibold">Scan &amp; Pay</strong>
                  <button
                    type="button"
                    onClick={() => setSmokeOpen(false)}
                    aria-label="Close QR popup"
                    className="p-1 rounded hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--shell-muted)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSmokeOpen(false);
                    setLightboxOpen(true);
                  }}
                  aria-label="Open full-screen QR"
                  className="w-full p-2 rounded-lg bg-black cursor-zoom-in block"
                >
                  <img
                    src="/assets/smoke-qr.png"
                    alt="Abhishek Roy UPI QR Code"
                    className="w-full h-auto rounded"
                  />
                </button>
                <p className="text-[11px] text-center" style={{ color: 'var(--shell-muted)' }}>
                  Click QR for full screen · Any UPI app
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSmokeOpen((v) => !v)}
              aria-expanded={smokeOpen}
              className="hover:underline cursor-pointer"
              style={{ color: 'var(--shell-text)' }}
            >
              🚬 Buy me a smoke
            </button>
          </div>
          <a
            href="https://buymeachai.in/roy_a13"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
            style={{ color: 'var(--shell-text)' }}
          >
            ☕ Buy me a chai
          </a>
          <a
            href="https://www.buymeacoffee.com/roy_a13"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
            style={{ color: 'var(--shell-text)' }}
          >
            🍺 Buy me a coffee
          </a>
        </div>
      </footer>

      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen QR Preview"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-xl border p-4 max-w-sm w-full space-y-3"
            style={{
              background: 'var(--shell-surface)',
              borderColor: 'var(--shell-border)',
              color: 'var(--shell-text)',
            }}
          >
            <div className="flex items-center justify-between text-xs font-medium">
              <span>🚬 Buy me a smoke · Scan with any UPI app</span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="px-2.5 py-1 rounded-md border text-xs cursor-pointer"
                style={{ borderColor: 'var(--shell-border)' }}
              >
                Close
              </button>
            </div>
            <img
              src="/assets/smoke-qr.png"
              alt="Abhishek Roy UPI QR Code"
              className="w-full h-auto rounded-lg bg-black p-2"
            />
          </div>
        </div>
      )}
    </div>
  );
}
