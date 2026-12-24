import type { Ref } from "react";
import { useLang } from "../../config/language";
import type { buildChronicle } from "./chronicle";

const width = 350, height = 502;
const tokens = ["bg-card", "bg-paper", "bg-well", "border-hairline", "border-divider",
  "ink-primary", "ink-secondary", "accent-indigo", "accent-ochre", "accent-sage", "accent-sage-bg", "accent-sage-border",
  "font-display", "font-body", "font-metrics"];
const text = {
  en: {
    chronicle: { Weekly: "Weekly Chronicle", Monthly: "Monthly Chronicle", Yearly: "Yearly Chronicle" },
    badge: "PUBLIC REPORT", start: "PERIOD START", stats: "Current public stats", highlights: "PERIOD HIGHLIGHTS",
    privacy: "Private Vault data excluded", safe: "Safe to share",
  },
  vi: {
    chronicle: { Weekly: "Báo cáo tuần", Monthly: "Báo cáo tháng", Yearly: "Báo cáo năm" },
    badge: "CÔNG KHAI", start: "BẮT ĐẦU TỪ", stats: "Chỉ số công khai hiện tại", highlights: "ĐIỂM NỔI BẬT TRONG KỲ",
    privacy: "Không gồm dữ liệu Kho cá nhân", safe: "An tâm chia sẻ",
  },
};
const accents = ["accent-sage", "ink-primary", "accent-indigo", "accent-ochre"];

export function PaperCard({ report, cardRef }: {
  report: ReturnType<typeof buildChronicle>;
  cardRef: Ref<SVGSVGElement>;
}) {
  const t = text[useLang()];
  return (
    <svg ref={cardRef} className="chronicle-card" xmlns="http://www.w3.org/2000/svg"
      width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`${t.chronicle[report.period]}, ${report.label}. ${t.stats}: ${report.stats.map(([stat, value]) => `${stat} ${value}`).join(", ")}. ${report.highlights.map(({ label, value, skill }) => `${label}: ${skill ? `${skill} ` : ""}${value}`).join(". ")}. ${t.privacy}.`}>
      <rect x="1" y="1" width="348" height="500" rx="18" fill="var(--bg-card)" stroke="var(--ink-primary)" strokeWidth="1.5" />
      <rect x="8" y="8" width="334" height="486" rx="12" fill="none" stroke="var(--border-hairline)" />
      <rect x="216" y="20" width="110" height="22" rx="11" fill="var(--bg-well)" stroke="var(--border-hairline)" />
      <g fontFamily="var(--font-metrics)" fontWeight="700" fill="var(--ink-primary)">
        <text x="24" y="34" fontSize="10" fill="var(--ink-secondary)">{t.chronicle[report.period].toUpperCase()}</text>
        <text x="271" y="34" fontSize="9" textAnchor="middle">{t.badge}</text>
        <text x="24" y="75" fontFamily="var(--font-display)" fontSize="22">{report.label}</text>
        <text x="24" y="96" fontSize="10" fill="var(--accent-sage)">{t.start}: {report.from}</text>
        <path d="M24 110H326 M24 180H326" stroke="var(--border-divider)" />
        <text x="24" y="128" fontSize="10" fill="var(--ink-secondary)">{t.stats.toUpperCase()}</text>
        {report.stats.map(([stat, value], i) => (
          <text key={stat} x={24 + (i % 3) * 104} y={148 + Math.floor(i / 3) * 20} fontSize="12">{stat} {value}</text>
        ))}
        <text x="24" y="206" fontSize="10" fill="var(--ink-secondary)">{t.highlights}</text>
        {report.highlights.map(({ label, value, skill }, i) => (
          <g key={label} transform={`translate(${24 + (i % 2) * 156},${220 + Math.floor(i / 2) * 80})`}>
            <rect width="146" height="68" rx="10" fill="var(--bg-paper)" stroke="var(--border-hairline)" />
            <svg x="12" y="10" width="122" height="24" overflow="hidden">
              <text x="0" y="19" fontSize="16" fill={`var(--${accents[i]})`}>{value}</text>
            </svg>
            <svg x="12" y="35" width="122" height="22" overflow="hidden">
              <text x="0" y="14" fontSize="11" fontFamily="var(--font-body)" fill="var(--ink-secondary)">{skill ? `Top PROF: ${skill}` : label}</text>
            </svg>
          </g>
        ))}
      </g>
      <rect x="24" y="390" width="302" height="42" rx="10" fill="var(--accent-sage-bg)" stroke="var(--accent-sage-border)" />
      <text x="175" y="416" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11" fontWeight="600" fill="var(--accent-sage)">&#10003; {t.privacy} &#183; {t.safe}</text>
      <text x="175" y="463" textAnchor="middle" fontFamily="var(--font-metrics)" fontSize="10" fill="var(--ink-secondary)">LIFEOS RPG</text>
    </svg>
  );
}

export async function downloadPaperCard(card: SVGSVGElement, filename: string) {
  const svg = card.cloneNode(true) as SVGSVGElement;
  const style = getComputedStyle(card);
  for (const token of tokens) svg.style.setProperty(`--${token}`, style.getPropertyValue(`--${token}`));
  const source = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width * 3;
    canvas.height = height * 3;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (png) => png ? resolve(png) : reject(new Error("PNG encoding failed")), "image/png",
    ));
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } finally {
    URL.revokeObjectURL(source);
  }
}
