import { fitImageInside, type Placement, type WatermarkLayout } from "../../lib/cardLayout";
import type { NormalizedImage } from "../../lib/normalizeImage";
import { cn } from "../../lib/utils";

export type CardPreviewProps = {
  placements: [Placement, Placement];
  front: NormalizedImage | null;
  back: NormalizedImage | null;
  wmLayout: WatermarkLayout | null;
  isDragging: boolean;
};

/**
 * Xem trước trang A4 (SVG, viewBox mm) — dùng đúng toạ độ mm của `cardLayout` mà PDF xuất ra dùng,
 * nên bản in khớp đúng những gì nhìn thấy trên màn hình.
 */
export function CardPreview({ placements, front, back, wmLayout, isDragging }: CardPreviewProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_16px_40px_-18px_rgba(15,23,42,0.35)] transition-shadow",
        isDragging && "ring-2 ring-brand-400",
      )}
    >
      <svg viewBox="0 0 210 297" className="block h-auto w-full" role="img" aria-label="Xem trước trang A4">
        <rect x="0" y="0" width="210" height="297" fill="#ffffff" />
        {placements.map((box, i) => {
          const img = i === 0 ? front : back;
          const fit = img ? fitImageInside(img.width, img.height, box) : box;
          return (
            <g key={i}>
              <rect
                x={box.x}
                y={box.y}
                width={box.w}
                height={box.h}
                rx={0.6}
                fill="#f8fafc"
                stroke="#cbd5e1"
                strokeWidth={0.25}
                strokeDasharray={img ? undefined : "1.4 1.2"}
              />
              {img ? (
                <image
                  href={img.previewUrl}
                  x={fit.x}
                  y={fit.y}
                  width={fit.w}
                  height={fit.h}
                  preserveAspectRatio="xMidYMid meet"
                />
              ) : (
                <text
                  x={box.x + box.w / 2}
                  y={box.y + box.h / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="3.4"
                  fill="#94a3b8"
                >
                  {i === 0 ? "Mặt trước" : "Mặt sau"}
                </text>
              )}
            </g>
          );
        })}
        {wmLayout && (
          <text
            x={wmLayout.x}
            y={wmLayout.y}
            transform={`rotate(${wmLayout.angleDeg} ${wmLayout.x} ${wmLayout.y})`}
            fontSize={wmLayout.fontSizeMm}
            fill="#0f172a"
            opacity={wmLayout.opacity}
            fontFamily="'Be Vietnam Pro', sans-serif"
            textAnchor="start"
          >
            {wmLayout.text}
          </text>
        )}
      </svg>
    </div>
  );
}
