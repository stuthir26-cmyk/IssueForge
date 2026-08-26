'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import {
  GitBranch,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Filter,
  CheckCircle2,
  Flame,
  Info,
  ChevronRight,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  GraphData,
  GraphLink,
  GraphNode,
  Issue,
  RelationType,
} from '@/types';
import {
  PRIORITY_CONFIG,
  RELATION_CONFIG,
  SEVERITY_CONFIG,
  STATUS_CONFIG,
} from '@/lib/constants';

interface BugGraphViewProps {
  onOpenIssue: (issue: Partial<Issue>) => void;
  onRefreshData?: () => void;
}

export const BugGraphView: React.FC<BugGraphViewProps> = ({ onOpenIssue, onRefreshData }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [filterRelation, setFilterRelation] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Fetch graph data
  const fetchGraphData = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/graph');
      const data = await res.json();
      if (data.success) {
        setGraphData({
          nodes: data.nodes || [],
          links: data.links || [],
        });
      }
    } catch (err) {
      console.error('Error loading graph:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchGraphData();
  }, []);

  // Filtered links and connected nodes
  const filteredData = useMemo(() => {
    let links = graphData.links;
    if (filterRelation === 'AI_ONLY') {
      links = links.filter((l) => !l.confirmedByHuman);
    } else if (filterRelation === 'CONFIRMED_ONLY') {
      links = links.filter((l) => l.confirmedByHuman);
    } else if (filterRelation !== 'ALL') {
      links = links.filter((l) => l.relationType === filterRelation);
    }

    return {
      nodes: graphData.nodes,
      links,
    };
  }, [graphData, filterRelation]);

  // Handle 1-Click Human Confirmation of AI Suggestion
  const handleConfirmRelation = async (relationId: string) => {
    setConfirmingId(relationId);
    try {
      const res = await fetch('/api/relations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relationId }),
      });
      const data = await res.json();
      if (data.success) {
        // Update local state immediately
        setGraphData((prev) => ({
          ...prev,
          links: prev.links.map((l) =>
            l.id === relationId ? { ...l, confirmedByHuman: true } : l
          ),
        }));
        if (onRefreshData) onRefreshData();
      }
    } catch (err) {
      console.error('Error confirming relation:', err);
    } finally {
      setConfirmingId(null);
    }
  };

  // Render D3 Simulation
  useEffect(() => {
    if (!svgRef.current || !containerRef.current || filteredData.nodes.length === 0) return;

    const width = containerRef.current.clientWidth || 900;
    const height = containerRef.current.clientHeight || 650;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    // Setup zoom container
    const g = svg.append('g').attr('class', 'graph-container');

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
      });

    svg.call(zoom);

    // Arrow markers for relationship directions
    const defs = svg.append('defs');
    ['DUPLICATE_OF', 'BLOCKS', 'DEPENDS_ON', 'CAUSED_BY', 'RELATED_TO'].forEach((rel) => {
      const cfg = RELATION_CONFIG[rel as RelationType];
      defs
        .append('marker')
        .attr('id', `arrow-${rel}`)
        .attr('viewBox', '0 -5 10 10')
        .attr('refX', 24)
        .attr('refY', 0)
        .attr('markerWidth', 6)
        .attr('markerHeight', 6)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M0,-5L10,0L0,5')
        .attr('fill', cfg.color);
    });

    // Deep clone data for D3 mutation
    const nodes: GraphNode[] = filteredData.nodes.map((d) => ({ ...d }));
    const links: GraphLink[] = filteredData.links.map((d) => ({ ...d }));

    // Create D3 Force Simulation
    const simulation = d3
      .forceSimulation<GraphNode>(nodes)
      .force(
        'link',
        d3
          .forceLink<GraphNode, GraphLink>(links)
          .id((d) => d.id)
          .distance((d) => (d.relationType === 'DUPLICATE_OF' ? 90 : 130))
      )
      .force('charge', d3.forceManyBody().strength(-350))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(45));

    // Render Links
    const linkGroup = g.append('g').attr('class', 'links');
    const link = linkGroup
      .selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke', (d) => {
        const cfg = RELATION_CONFIG[d.relationType];
        return cfg ? cfg.color : '#94a3b8';
      })
      .attr('stroke-width', (d) => (d.confirmedByHuman ? 2.5 : 1.8))
      .attr('stroke-dasharray', (d) => (d.confirmedByHuman ? '0' : '6,4'))
      .attr('stroke-opacity', (d) => (d.confirmedByHuman ? 0.85 : 0.65))
      .attr('marker-end', (d) => `url(#arrow-${d.relationType})`);

    // Render Link Confidence Labels for AI-suggested relations
    const linkLabels = g
      .append('g')
      .attr('class', 'link-labels')
      .selectAll('g')
      .data(links.filter((l) => !l.confirmedByHuman))
      .enter()
      .append('g')
      .style('cursor', 'pointer')
      .on('click', (event, d) => {
        event.stopPropagation();
        handleConfirmRelation(d.id);
      });

    linkLabels
      .append('rect')
      .attr('rx', 4)
      .attr('ry', 4)
      .attr('width', 46)
      .attr('height', 16)
      .attr('fill', '#451a03')
      .attr('stroke', '#f97316')
      .attr('stroke-width', 1);

    linkLabels
      .append('text')
      .attr('dx', 23)
      .attr('dy', 11)
      .attr('text-anchor', 'middle')
      .attr('fill', '#fdba74')
      .attr('font-size', '9px')
      .attr('font-family', 'monospace')
      .attr('font-weight', 'bold')
      .text((d) => `${Math.round(d.confidenceScore * 100)}%`);

    // Render Nodes
    const nodeGroup = g.append('g').attr('class', 'nodes');
    const node = nodeGroup
      .selectAll('g')
      .data(nodes)
      .enter()
      .append('g')
      .style('cursor', 'pointer')
      .call(
        d3
          .drag<SVGGElement, GraphNode>()
          .on('start', (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on('drag', (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on('end', (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      )
      .on('click', (event, d) => {
        event.stopPropagation();
        setSelectedNode(d);
      });

    // Node Outer Glow Ring
    node
      .append('circle')
      .attr('r', 18)
      .attr('fill', (d) => {
        if (d.priority === 'P1_BLOCKER') return '#881337';
        if (d.priority === 'P2_HIGH') return '#431407';
        return '#0f172a';
      })
      .attr('stroke', (d) => {
        if (d.priority === 'P1_BLOCKER') return '#f43f5e';
        if (d.priority === 'P2_HIGH') return '#f97316';
        if (d.status === 'RESOLVED') return '#10b981';
        return '#38bdf8';
      })
      .attr('stroke-width', 2);

    // Node Inner Center
    node
      .append('circle')
      .attr('r', 12)
      .attr('fill', (d) => {
        if (d.status === 'RESOLVED') return '#064e3b';
        if (d.status === 'IN_PROGRESS') return '#164e63';
        return '#1e293b';
      });

    // Node Label (Key e.g. BUG-101)
    node
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '.3em')
      .attr('fill', '#ffffff')
      .attr('font-size', '8.5px')
      .attr('font-family', 'monospace')
      .attr('font-weight', 'bold')
      .text((d) => d.key.replace('BUG-', '#'));

    // Node Title Text Below
    node
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '2.6em')
      .attr('fill', '#cbd5e1')
      .attr('font-size', '10px')
      .attr('font-weight', '500')
      .text((d) => (d.title.length > 22 ? d.title.slice(0, 20) + '...' : d.title));

    // Simulation Tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d: any) => d.source.x)
        .attr('y1', (d: any) => d.source.y)
        .attr('x2', (d: any) => d.target.x)
        .attr('y2', (d: any) => d.target.y);

      linkLabels.attr('transform', (d: any) => {
        const x = (d.source.x + d.target.x) / 2 - 23;
        const y = (d.source.y + d.target.y) / 2 - 8;
        return `translate(${x}, ${y})`;
      });

      node.attr('transform', (d: any) => `translate(${d.x}, ${d.y})`);
    });

    return () => {
      simulation.stop();
    };
  }, [filteredData]);

  // Connected relations for selected node
  const selectedNodeRelations = useMemo(() => {
    if (!selectedNode) return [];
    return graphData.links.filter(
      (l) =>
        (typeof l.source === 'object' ? (l.source as any).id : l.source) === selectedNode.id ||
        (typeof l.target === 'object' ? (l.target as any).id : l.target) === selectedNode.id
    );
  }, [selectedNode, graphData]);

  return (
    <div ref={containerRef} className="relative w-full h-[720px] bg-slate-950 border border-slate-800 rounded-xl overflow-hidden shadow-2xl flex">
      {/* Top Floating Legend & Filter Toolbar */}
      <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2 bg-slate-900/90 backdrop-blur-md p-2 rounded-lg border border-slate-800 text-xs shadow-lg">
        <div className="flex items-center gap-1.5 px-2 font-semibold text-slate-300 border-r border-slate-800">
          <GitBranch className="w-4 h-4 text-amber-400" />
          <span>Graph View</span>
        </div>

        {/* Filter Dropdown */}
        <div className="flex items-center gap-1">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={filterRelation}
            onChange={(e) => setFilterRelation(e.target.value)}
            aria-label="Filter Relationships"
            className="bg-slate-950 text-slate-200 border border-slate-700/60 rounded px-2 py-1 text-xs font-mono focus:outline-none"
          >
            <option value="ALL">All Relations ({graphData.links.length})</option>
            <option value="AI_ONLY">AI Suggested Only (Dashed)</option>
            <option value="CONFIRMED_ONLY">Human Confirmed Only (Solid)</option>
            <option value="DUPLICATE_OF">Duplicates (Orange)</option>
            <option value="BLOCKS">Blocks (Red)</option>
            <option value="CAUSED_BY">Caused By (Purple)</option>
          </select>
        </div>

        {/* Legend Indicators */}
        <div className="hidden lg:flex items-center gap-3 pl-2 border-l border-slate-800 text-[11px] font-mono">
          <span className="flex items-center gap-1 text-slate-300">
            <span className="w-4 h-0.5 border-t-2 border-dashed border-orange-500" />
            AI Suggestion (Click badge to confirm)
          </span>
          <span className="flex items-center gap-1 text-slate-300">
            <span className="w-4 h-0.5 bg-emerald-500" />
            Human Confirmed
          </span>
        </div>
      </div>

      {/* D3 SVG Canvas */}
      <svg
        ref={svgRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        onClick={() => setSelectedNode(null)}
      />

      {/* Selected Node Detail Drawer */}
      {selectedNode && (
        <div className="absolute top-0 right-0 bottom-0 w-80 sm:w-96 bg-slate-900/95 backdrop-blur-xl border-l border-slate-800 p-5 z-30 shadow-2xl flex flex-col justify-between overflow-y-auto">
          <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-mono font-bold text-sky-400">
                  {selectedNode.key}
                </span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                    PRIORITY_CONFIG[selectedNode.priority]?.bg
                  } ${PRIORITY_CONFIG[selectedNode.priority]?.text} ${
                    PRIORITY_CONFIG[selectedNode.priority]?.border
                  }`}
                >
                  {PRIORITY_CONFIG[selectedNode.priority]?.code}
                </span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                    STATUS_CONFIG[selectedNode.status]?.bg
                  } ${STATUS_CONFIG[selectedNode.status]?.text} ${
                    STATUS_CONFIG[selectedNode.status]?.border
                  }`}
                >
                  {STATUS_CONFIG[selectedNode.status]?.label}
                </span>
              </div>

              <button
                onClick={() => setSelectedNode(null)}
                className="text-slate-400 hover:text-slate-200 text-xs px-2 py-1 rounded hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            {/* Title */}
            <h3 className="text-sm font-semibold text-slate-100 leading-snug">
              {selectedNode.title}
            </h3>

            {/* Meta */}
            <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-xs space-y-1.5 font-mono">
              <div className="flex justify-between text-slate-400">
                <span>Assignee:</span>
                <span className="text-slate-200">{selectedNode.assigneeName || 'Unassigned'}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Community Votes:</span>
                <span className="text-amber-400 font-bold">{selectedNode.votesCount}</span>
              </div>
            </div>

            {/* Connected Relations Section */}
            <div className="space-y-2">
              <span className="text-xs font-mono font-bold text-slate-300 uppercase block">
                Connected Relationships ({selectedNodeRelations.length})
              </span>

              {selectedNodeRelations.length === 0 ? (
                <p className="text-xs text-slate-500 font-mono">No direct graph connections.</p>
              ) : (
                <div className="space-y-2">
                  {selectedNodeRelations.map((rel) => {
                    const cfg = RELATION_CONFIG[rel.relationType];
                    return (
                      <div
                        key={rel.id}
                        className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${
                          rel.confirmedByHuman
                            ? 'bg-slate-950 border-slate-800'
                            : 'bg-amber-950/20 border-amber-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="font-mono text-[11px] font-semibold"
                            style={{ color: cfg.color }}
                          >
                            {cfg.label}
                          </span>
                          {rel.confirmedByHuman ? (
                            <span className="flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" /> Confirmed
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              AI Suggested ({Math.round(rel.confidenceScore * 100)}%)
                            </span>
                          )}
                        </div>

                        {rel.reason && (
                          <p className="text-[11px] text-slate-400 leading-snug">
                            "{rel.reason}"
                          </p>
                        )}

                        {!rel.confirmedByHuman && (
                          <button
                            type="button"
                            disabled={confirmingId === rel.id}
                            onClick={() => handleConfirmRelation(rel.id)}
                            className="w-full py-1 rounded text-[11px] font-mono font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 flex items-center justify-center gap-1.5 transition-all"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {confirmingId === rel.id ? 'Confirming...' : '1-Click Confirm Relationship'}
                            </span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Action to open full issue */}
          <div className="pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                onOpenIssue(selectedNode);
                setSelectedNode(null);
              }}
              className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center gap-1.5 transition-all"
            >
              <span>View Full Issue Details</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
