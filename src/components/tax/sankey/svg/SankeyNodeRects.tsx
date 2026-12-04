import { For } from "solid-js";
import type { Accessor } from "solid-js";
import type { SankeyGraph } from "d3-sankey";
import type { ChartLink, ChartNode } from "~/components/tax/sankey/types/chartTypes";
import { LABEL_RIGHT_RESERVE, SANKEY_WIDTH } from "~/components/tax/sankey/layout/dimensions";
import { nodeFill } from "~/components/tax/sankey/style/sankeyColors";
import { money as sankeyMoney } from "~/lib/format/moneyFormat";

type Props = {
  graph: SankeyGraph<ChartNode, ChartLink>;
  activeNodeId: Accessor<string | null>;
  highlightedNodes: Accessor<Set<string> | null>;
  onNodeHover: (nodeId: string) => void;
  onNodeLeave: () => void;
};

const COMPACT_BAND_HEIGHT = 28;

function sankeyLabelLines(node: ChartNode): {
  compact: boolean;
  title: string;
  line1: string;
  line2?: string;
} {
  const flow = node.value ?? 0;
  const fmt = sankeyMoney.format(flow);
  const h = Math.max(0, (node.y1 ?? 0) - (node.y0 ?? 0));
  const { labels, description } = node;
  const primary = labels.default;
  const shortLabel = labels.compact ?? labels.default;
  const title = description ?? labels.summary ?? `${primary}, ${fmt}`;

  if (h < COMPACT_BAND_HEIGHT) {
    return { compact: true, title, line1: `${shortLabel} · ${fmt}` };
  }
  return { compact: false, title, line1: primary, line2: fmt };
}

export function SankeyNodeRects(props: Props) {
  const width = SANKEY_WIDTH;
  const nodes = () => props.graph.nodes;
  const focusIndex = () => {
    const active = props.activeNodeId();
    if (!active) return 0;
    const idx = nodes().findIndex((n) => n.id === active);
    return idx >= 0 ? idx : 0;
  };
  const moveFocus = (fromId: string, delta: number, currentTarget: EventTarget | null) => {
    const list = nodes();
    const from = list.findIndex((n) => n.id === fromId);
    if (from < 0 || list.length === 0) return;
    const next = (from + delta + list.length) % list.length;
    const nextId = list[next]?.id;
    if (!nextId) return;
    props.onNodeHover(nextId);
    const root = (currentTarget as SVGElement | null)?.ownerSVGElement;
    const nextRect = root?.querySelector<SVGElement>(`rect[data-node="${CSS.escape(nextId)}"]`);
    nextRect?.focus();
  };
  return (
    <For each={props.graph.nodes}>
      {node => {
        const x1 = node.x1 ?? 0;
        const labelInside = x1 > width - LABEL_RIGHT_RESERVE;
        const labelX = labelInside ? (node.x0 ?? 0) - 6 : x1 + 6;
        const y0 = node.y0 ?? 0;
        const y1 = node.y1 ?? y0;
        const midY = (y0 + y1) / 2;
        const anchor = labelInside ? "end" : "start";
        const lines = sankeyLabelLines(node);
        const dimmed = () => {
          const active = props.highlightedNodes();
          return active !== null && !active.has(node.id);
        };
        const tabIndex = () => {
          const list = nodes();
          const idx = list.findIndex((n) => n.id === node.id);
          return idx === focusIndex() ? 0 : -1;
        };

        return (
          <g
            data-node={node.id}
            data-row={node.row}
            data-col={node.col}
            style={{ opacity: dimmed() ? 0.35 : 1, transition: "opacity 150ms ease" }}
          >
            <rect
              x={node.x0}
              y={node.y0}
              width={Math.max(1, (node.x1 ?? 0) - (node.x0 ?? 0))}
              height={Math.max(1, y1 - y0)}
              fill={nodeFill(node)}
              data-node={node.id}
              rx={3}
              class="cursor-pointer"
              onMouseEnter={() => props.onNodeHover(node.id)}
              onFocus={() => props.onNodeHover(node.id)}
              onMouseLeave={() => props.onNodeLeave()}
              onBlur={() => props.onNodeLeave()}
              onClick={() => props.onNodeHover(node.id)}
              onKeyDown={(e: KeyboardEvent) => {
                if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                  e.preventDefault();
                  moveFocus(node.id, 1, e.currentTarget);
                  return;
                }
                if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                  e.preventDefault();
                  moveFocus(node.id, -1, e.currentTarget);
                  return;
                }
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                props.onNodeHover(node.id);
              }}
              tabindex={tabIndex()}
              role="button"
              aria-pressed={props.activeNodeId() === node.id ? "true" : "false"}
              aria-label={lines.title}
            />
            {lines.compact ? (
              <text
                class="fill-sankey-label font-body"
                x={labelX}
                y={midY}
                dominant-baseline="middle"
                text-anchor={anchor}
                font-size="12"
              >
                <title>{lines.title}</title>
                {lines.line1}
              </text>
            ) : (
              <text
                class="fill-sankey-label font-body"
                x={labelX}
                y={midY}
                dominant-baseline="middle"
                text-anchor={anchor}
                font-size="12"
              >
                <title>{lines.title}</title>
                <tspan x={labelX} dy="-0.55em">
                  {lines.line1}
                </tspan>
                {lines.line2 != null ? (
                  <tspan
                    class="fill-muted-foreground"
                    x={labelX}
                    dy="1.15em"
                    font-size="11"
                  >
                    {lines.line2}
                  </tspan>
                ) : null}
              </text>
            )}
          </g>
        );
      }}
    </For>
  );
}
